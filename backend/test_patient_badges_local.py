"""Patient badge migration, persistence, and entity isolation with fictional data."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient


with TemporaryDirectory() as temporary:
    os.environ['DENTAL_DB'] = str(Path(temporary) / 'test.sqlite')
    os.environ['DENTAL_DOCUMENT_ROOT'] = str(Path(temporary) / 'documents')
    import app

    password = 'SyntheticBadgesTesting123!'
    assert app.seed_admin('admin', password)
    with TestClient(app.app) as client:
        def sign_in(username):
            response = client.post('/api/login', json={'username': username, 'password': password})
            assert response.status_code == 200, response.text
            return {'Authorization': 'Bearer ' + response.json()['token']}

        admin = sign_in('admin')

        def request(method, path, data=None, headers=admin, status=200):
            response = client.request(method, '/api' + path, json=data, headers=headers)
            assert response.status_code == status, response.text
            return response.json()

        clinic, trust = [f"/entities/{entity['id']}" for entity in request('GET', '/entities')]
        patient = {'name': 'Fictional Badge Patient'}
        registration = request('POST', clinic + '/registrations', patient)['id']
        doctor = request('POST', clinic + '/doctors', {'name': 'Synthetic Doctor'})['id']
        booking = request('POST', clinic + '/appointments', {
            'registration_id': registration, 'doctor_id': doctor,
            'start_time': '2026-12-01T09:00:00+05:30', 'end_time': '2026-12-01T09:30:00+05:30',
        })['id']

        def appointment_badges():
            return next(row for row in request('GET', clinic + '/appointments') if row['id'] == booking)['patient_badge_mask']

        assert appointment_badges() == 0
        patient_id = request('POST', clinic + '/check-in', {'registration_id': registration})['patient']['id']
        profile_path = f'/patients/{patient_id}/profile'

        with app.db(True) as connection:
            connection.execute('ALTER TABLE patients DROP COLUMN badge_mask')
        app.init()
        app.init()
        assert request('GET', clinic + '/patients')[0]['badge_mask'] == 0

        with app.db(True) as connection:
            viewer_id = connection.execute('INSERT INTO users(username,password_hash) VALUES (?,?)',
                                           ('test_viewer', app.password_hash(password))).lastrowid
            connection.execute('INSERT INTO memberships(user_id,entity_id,role) VALUES (?,?,?)',
                               (viewer_id, int(clinic.split('/')[-1]), 'viewer'))

        tagged_profile = {**patient, 'badges': ['extra_assistance', 'vip', 'international']}
        request('PUT', trust + profile_path, tagged_profile, status=404)
        request('PUT', clinic + profile_path, tagged_profile, headers=sign_in('test_viewer'), status=403)
        request('PUT', clinic + profile_path, {**patient, 'badges': ['unknown']}, status=422)
        assert appointment_badges() == 0

        request('PUT', clinic + profile_path, tagged_profile)
        assert request('GET', clinic + '/patients')[0]['badge_mask'] == 7
        assert appointment_badges() == 7
        assert not request('GET', trust + '/patients')
        request('PUT', clinic + profile_path, {**patient, 'notes': 'Legacy profile update'})
        assert appointment_badges() == 7
        request('PUT', clinic + profile_path, {**patient, 'badges': ['vip', 'vip']})
        assert appointment_badges() == 2
        request('PUT', clinic + profile_path, {**patient, 'badges': []})
        assert appointment_badges() == 0

        with app.db() as connection:
            count = connection.execute(
                'SELECT count(*) FROM audit WHERE action=? AND object_id=?',
                ('badges_updated', patient_id),
            ).fetchone()[0]
            assert count == 3
        print('PASS patient badges: additive upgrade, validation, permissions, appointment sync, clearing, and audit')
