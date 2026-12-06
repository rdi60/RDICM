"""Synthetic coverage of the RDI-FMT-20 registration and medical history flow."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import os

from fastapi.testclient import TestClient

with TemporaryDirectory() as directory:
    os.environ['DENTAL_DB'] = str(Path(directory) / 'test.sqlite')
    os.environ['DENTAL_DOCUMENT_ROOT'] = str(Path(directory) / 'documents')
    import app

    password = 'SyntheticRegistrationIntake123!'
    assert app.seed_admin('admin', password)
    with TestClient(app.app) as client:
        def sign_in(username):
            response = client.post('/api/login', json={'username': username, 'password': password})
            assert response.is_success, response.text
            return {'Authorization': 'Bearer ' + response.json()['token']}

        admin = sign_in('admin')

        def request(method, path, data=None, status=200, headers=admin):
            response = client.request(method, '/api' + path, json=data, headers=headers)
            assert response.status_code == status, response.text
            return response.json()

        clinic, trust = [f"/entities/{item['id']}" for item in request('GET', '/entities')]
        doctor = request('POST', clinic + '/doctors', {'name': 'Synthetic Doctor'})['id']
        intake = {
            'doctor_id': doctor, 'gender': 'Female', 'address': 'Sample Road', 'area': 'Sample Area',
            'emergency_name': 'Synthetic Contact', 'emergency_phone': '9000000090',
            'medical_history': True, 'conditions': {
                'respiratory': {'options': ['Asthma', 'TB']},
                'allergies': {'options': ['Medicines'], 'other': 'Latex'},
            },
            'medications': 'Synthetic medication',
            'consent_date': '2026-01-05',
            'patient_signature': [[[10, 20], [30, 40]]],
            'staff_signature': [[[40, 50], [60, 80]]],
        }
        patient = {'name': 'Synthetic Intake', 'dob': '1990-01-01', 'phone': '9000000091'}
        request('POST', trust + '/registrations', {**patient, 'intake': intake}, status=404)
        request('POST', clinic + '/registrations', {**patient, 'intake': {**intake, 'medical_history': False}}, status=422)
        request('POST', clinic + '/registrations', {**patient, 'intake': {**intake, 'conditions': {'allergies': {'options': ['Unknown option']}}}}, status=422)
        request('POST', clinic + '/registrations', {**patient, 'intake': {**intake, 'consent_date': None}}, status=422)
        request('POST', clinic + '/registrations', {**patient, 'intake': {**intake, 'patient_signature': [[[1001, 1]]]}}, status=422)
        assert request('GET', clinic + '/registrations') == []

        data = {'registration': {**patient, 'intake': intake}, 'appointment': {
            'doctor_id':doctor, 'start_time':'2026-01-05T10:00:00+05:30',
            'end_time':'2026-01-05T10:30:00+05:30', 'reason':'Synthetic consultation'}}
        registration = request('POST', clinic + '/registrations/book-appointment', data)['registration']
        with app.db() as connection:
            paper = app.one(connection, 'SELECT * FROM registration_intakes WHERE registration_id=?', (registration['id'],))
        saved = json.loads(paper['form_data'])
        assert paper['form_number'] == 'RDI-FMT-20' and paper['form_revision'] == '1.0'
        assert saved['patient_signature'] == intake['patient_signature'] and saved['staff_signature'] == intake['staff_signature']
        assert saved['recorded_by_username'] == 'admin' and saved['patient']['name'] == patient['name']
        assert 'form_data' not in request('GET', clinic + '/registrations')[0]

        # A failed booking must not leave a clinical intake behind.
        other = {'name': 'Synthetic Linked Intake', 'dob': patient['dob'], 'phone': '9000000092'}
        request('POST', clinic + '/registrations/book-appointment',
                {**data, 'registration': {**other, 'intake': intake}}, status=409)
        with app.db() as connection:
            assert connection.execute('SELECT count(*) FROM registration_intakes').fetchone()[0] == 1

        pending_path = f'/registrations/{registration["id"]}'
        detail = request('GET', clinic + pending_path)
        assert detail['intake_version'] == 0 and detail['intake']['address'] == intake['address']
        assert detail['intake']['patient_signature'] == intake['patient_signature']
        request('GET', trust + pending_path, status=404)
        changed = {**detail['intake'], 'address': 'Corrected Road', 'referrals': ['Google'],
                   'medications': 'Amended synthetic medication',
                   'conditions':{**detail['intake']['conditions'], 'allergies':{'options':['Metals'],'other':'Latex'}}}
        update = {**patient, 'intake':changed, 'intake_version':detail['intake_version']}
        request('PUT', clinic + pending_path, {**update,'intake':{**changed,'patient_signature':None}}, status=409)
        request('PUT', clinic + pending_path, update)
        request('PUT', clinic + pending_path, update, status=409)
        reopened = request('GET', clinic + pending_path)
        assert reopened['intake_version'] == 1 and reopened['intake'] == changed
        request('PUT', clinic + pending_path, {**patient, 'notes':'Corrected remarks'})
        reopened = request('GET', clinic + pending_path)
        assert reopened['intake_version'] == 2 and reopened['intake'] == changed
        with app.db() as connection:
            original=app.one(connection, 'SELECT form_data FROM registration_intakes WHERE registration_id=?',(registration['id'],))
        assert json.loads(original['form_data']) == saved
        pid = request('POST', clinic + '/check-in', {'registration_id': registration['id']})['patient']['id']
        history_path = f'/patients/{pid}/medical-history'
        history = request('GET', clinic + history_path)
        assert len(history) == 1 and history[0]['conditions']['allergies']['other'] == 'Latex'
        assert 'patient_signature' not in history[0] and history[0]['medications'] == changed['medications']
        assert history[0]['conditions']['allergies']['options'] == ['Metals']
        request('GET', clinic + pending_path, status=409)
        request('GET', trust + history_path, status=404)
        with app.db(True) as connection:
            user_id = connection.execute('INSERT INTO users(username,password_hash) VALUES (?,?)',
                                         ('intake_billing', app.password_hash(password))).lastrowid
            connection.execute('INSERT INTO memberships(user_id,entity_id,role) VALUES (?,?,?)',
                               (user_id, int(clinic.split('/')[-1]), 'billing'))
        request('GET', clinic + history_path, status=403, headers=sign_in('intake_billing'))
        request('GET', clinic + pending_path, status=403, headers=sign_in('intake_billing'))

        # New history links to an existing UHID without deleting its previous intake.
        new_record = request('POST', clinic + '/registrations', {**other, 'intake': {
            **intake, 'medical_history': False, 'conditions': {},
        }})
        request('POST', clinic + '/check-in', {'registration_id': new_record['id'], 'existing_patient_id': pid})
        history = request('GET', clinic + history_path)
        assert len(history) == 2 and history[0]['medical_history'] is False
        assert history[1]['conditions']['allergies']['other'] == 'Latex'

        edit = {'expected_version': 0, 'registration_ids': [registration['id'], new_record['id']],
                'medical_history': True, 'conditions': {'allergies': {'other': 'Synthetic allergy'}},
                'medications': 'Updated medication'}
        request('PUT', trust + history_path, edit, status=404)
        request('PUT', clinic + history_path, edit, status=403, headers=sign_in('intake_billing'))
        request('PUT', clinic + history_path, {**edit, 'registration_ids': [registration['id']]}, status=409)
        request('PUT', clinic + history_path, {**edit, 'medical_history': False}, status=422)
        current = request('PUT', clinic + history_path, edit)
        assert current['version'] == 1 and current['conditions']['allergies']['other'] == 'Synthetic allergy'
        request('PUT', clinic + history_path, edit, status=409)
        history = request('GET', clinic + history_path)
        assert history[0] == current and all(record['superseded'] for record in history[1:])
        later = request('POST', clinic + '/registrations', {**other, 'intake': intake})
        request('POST', clinic + '/check-in', {'registration_id': later['id'], 'existing_patient_id': pid})
        history = request('GET', clinic + history_path)
        assert history[1]['registration_id'] == later['id'] and 'superseded' not in history[1]
        with app.db() as connection:
            original = app.one(connection, 'SELECT form_data FROM registration_intakes WHERE registration_id=?', (registration['id'],))
            assert json.loads(original['form_data']) == saved
            assert app.one(connection, "SELECT action FROM audit WHERE object_id=? AND action='medical_history_updated'", (pid,))

        older = request('POST', clinic + '/registrations', {'name': 'Synthetic Legacy Patient', 'phone': '9000000093'})
        legacy_pid = request('POST', clinic + '/check-in', {'registration_id': older['id']})['patient']['id']
        legacy_path = clinic + f'/patients/{legacy_pid}/medical-history'
        assert request('GET', legacy_path) == []
        assert request('PUT', legacy_path, {**edit, 'registration_ids': []})['version'] == 1
        print('PASS intake validation, consent preservation, and medical history revision, access and conflict checks')
