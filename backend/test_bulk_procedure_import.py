"""Exercise upload, preview, confirmation and entity isolation with a temporary database."""
import csv
import os
import tempfile
from datetime import datetime
from io import BytesIO, StringIO
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import load_workbook


with tempfile.TemporaryDirectory() as tmp:
    os.environ['DENTAL_DB'] = str(Path(tmp) / 'test.sqlite')
    os.environ['DENTAL_DOCUMENT_ROOT'] = str(Path(tmp) / 'documents')
    import app

    app.seed_admin('admin', 'SyntheticBulkPassword123!')
    with TestClient(app.app) as client:
        def login(username, password):
            response = client.post('/api/login', json={'username': username, 'password': password})
            return {'Authorization': 'Bearer ' + response.json()['token']}

        admin = login('admin', 'SyntheticBulkPassword123!')
        a, b = [entity['id'] for entity in client.get('/api/entities', headers=admin).json()][:2]
        route = f'/api/entities/{a}/v4/bulk/procedures'
        csv_template = client.get(f'/api/entities/{a}/v4/bulk/template/procedures', headers=admin)
        headers = next(csv.reader(StringIO(csv_template.content.decode('utf-8-sig'))))

        def sheet(*rows):
            output = StringIO()
            writer = csv.writer(output)
            writer.writerow(headers)
            writer.writerows(rows)
            return output.getvalue().encode()

        def submit(action, content, preview_token=None, filename='procedures.csv', auth=admin, base=route):
            form = {} if preview_token is None else {'preview_token': preview_token}
            return client.post(base + '/' + action, files={'file': (filename, content)}, data=form, headers=auth)

        def catalog(eid):
            response = client.get(f'/api/entities/{eid}/v2/procedures', headers=admin)
            assert response.is_success, response.text
            return response.json()

        invalid = submit('preview', sheet(['Examination', '', '12.345'], ['examination', 'Unknown', '25'])).json()
        assert invalid['valid_count'] == 0 and invalid['preview_token'] is None
        assert invalid['rows'][0]['errors'] and len(invalid['rows'][1]['errors']) == 2
        assert submit('import', sheet(['Examination', '', '500']), 'unreviewed').status_code == 409
        assert not catalog(a)

        data = sheet(['Examination', '', '500'], ['Cleaning', '', '725.50'])
        preview = submit('preview', data).json()
        assert preview['valid_count'] == 2 and preview['rows'][1]['prices'][0] == 72550
        assert not catalog(a)
        assert submit('import', data, preview['preview_token'], base=f'/api/entities/{b}/v4/bulk/procedures').status_code == 409
        assert submit('import', sheet(['Examination', '', '501']), preview['preview_token']).status_code == 409
        assert not catalog(a) and not catalog(b)
        assert submit('import', data, preview['preview_token']).json() == {'imported': 2}
        assert submit('import', data, preview['preview_token']).status_code == 409
        assert submit('preview', data).json()['valid_count'] == 0
        assert {row['name']: row['unit_price_paise'] for row in catalog(a)} == {'Examination': 50000, 'Cleaning': 72550}

        excel = client.get(f'/api/entities/{a}/v4/bulk/template/procedures?format=xlsx', headers=admin)
        workbook = load_workbook(BytesIO(excel.content))
        worksheet = workbook['Import Data']
        worksheet['C2'] = '=1+2'
        output = BytesIO()
        workbook.save(output)
        result = submit('preview', output.getvalue(), filename='procedures.xlsx').json()
        assert result['valid_count'] == 0
        assert 'formulas' in result['rows'][0]['errors'][0]
        worksheet['C2'] = 850.50
        output = BytesIO()
        workbook.save(output)
        workbook.close()
        preview = submit('preview', output.getvalue(), filename='procedures.xlsx').json()
        assert preview['valid_count'] == 1
        assert submit('import', output.getvalue(), preview['preview_token'], filename='procedures.xlsx').json() == {'imported': 1}
        assert submit('preview', b'not an excel file', filename='invalid.xlsx').status_code == 400
        assert submit('preview', b'0' * (2 * 1024 * 1024 + 1)).status_code == 413

        staff = client.post(f'/api/entities/{a}/staff-accounts', headers=admin,
                            json={'username': 'bulkviewer', 'password': 'SyntheticViewer!123', 'role': 'viewer'})
        assert staff.is_success, staff.text
        viewer = login('bulkviewer', 'SyntheticViewer!123')
        assert submit('preview', data, auth=viewer).status_code == 403
        assert submit('import', data, preview['preview_token'], auth=viewer).status_code == 403
        assert not catalog(b)
        print('PASS CSV/XLSX import, previews, invalid rows, duplicates, stale previews, permissions and entity isolation')

        def workbook_import(kind, rows, expected_status=200, auth=admin, fmt='csv'):
            template = client.get(f'/api/entities/{a}/v4/bulk/template/{kind}?format={fmt}', headers=admin)
            assert template.is_success, template.text
            if fmt == 'csv':
                headings = next(csv.reader(StringIO(template.content.decode('utf-8-sig'))))
                output = StringIO()
                writer = csv.writer(output)
                writer.writerow(headings)
                writer.writerows(rows)
                content = output.getvalue().encode()
            else:
                workbook = load_workbook(BytesIO(template.content))
                worksheet = workbook['Import Data']
                worksheet.delete_rows(2)
                for row in rows:
                    worksheet.append(row)
                output = BytesIO()
                workbook.save(output)
                workbook.close()
                content = output.getvalue()
            base = f'/api/entities/{a}/v4/bulk/{kind}'
            preview = submit('preview', content, base=base, filename=f'batch.{fmt}', auth=auth)
            assert preview.status_code == expected_status, preview.text
            if expected_status != 200:
                return preview
            result = preview.json()
            assert result['valid_count'] == len(rows), result
            committed = submit('import', content, result['preview_token'], base=base, filename=f'batch.{fmt}')
            assert committed.is_success, committed.text
            assert committed.json()['imported'] == len(rows)
            replay = submit('import', content, result['preview_token'], base=base, filename=f'batch.{fmt}')
            assert replay.status_code == 409, replay.text
            return committed.json()

        workbook_import('categories', [
            ['Treatment','Periodontics','',''],
            ['Pricing','Special Tariff','special','yes'],
        ])
        pricing = client.get(f'/api/entities/{a}/v2/pricing-categories', headers=admin).json()
        assert [p['name'] for p in pricing if p['is_default']] == ['Special Tariff']
        missing = submit('preview', sheet(['Deep cleaning', 'Endodontics', '600'])).json()
        assert missing['missing_categories'] == ['Endodontics'] and missing['preview_token'] is None
        treatment = client.post(f'/api/entities/{a}/v3/treatment-categories', headers=admin, json={'name':'Endodontics'})
        assert treatment.is_success, treatment.text
        preview = submit('preview', sheet(['Deep cleaning', 'ENDODONTICS', '600'])).json()
        assert preview['valid_count'] == 1 and not preview['missing_categories']

        staff = workbook_import('staff_doctors', [
            ['Doctor','Dr Synthetic','', '', 'CL','Orthodontics','MDS'],
            ['Staff','Mira Test','mira_test','reception','CL','',''],
        ], fmt='xlsx')
        credential = staff['credentials'][0]
        reception = login(credential['username'], credential['password'])
        doctors = client.get(f'/api/entities/{a}/doctors', headers=admin).json()
        assert any(d['name'] == 'Dr Synthetic' and d['department'] == 'Orthodontics' and d['qualifications'] == 'MDS' for d in doctors)
        assert not client.get(f'/api/entities/{b}/doctors', headers=admin).json()
        accounts = client.get(f'/api/entities/{a}/staff-accounts', headers=admin).json()
        mira = next(account for account in accounts if account['username'] == 'mira_test')
        assert mira['full_name'] == 'Mira Test'
        assert [entity['id'] for entity in client.get('/api/entities', headers=reception).json()] == [a]

        workbook_import('roles_groups', [['CL','Records','patients.read;mystery','','']], auth=viewer, expected_status=403)
        workbook_import('roles_groups', [
            ['CL','Records','patients.read','',''],
            ['CL','Records','','mira_test','viewer'],
        ])
        assignments = client.get(f"/api/v2/superadmin/users/{mira['id']}/assignments", headers=admin).json()
        assert set(assignments['entity_roles'][str(a)]) == {'reception','viewer'}
        assert len(assignments['entity_groups'][str(a)]) == 1
        assert client.get('/api/me', headers=reception).status_code == 401

        workbook_import('patients', [
            ['Synthetic Imported Patient','9000000031',datetime(1991,4,3),'CL-UHID-000001'],
            ['Synthetic Next Patient','9000000032',datetime(1996,6,7),''],
        ], fmt='xlsx')
        patients = client.get(f'/api/entities/{a}/patients', headers=admin).json()
        patient = next(p for p in patients if p['uhid'] == 'CL-UHID-000001')
        assert patient['dob'] == '1991-04-03'
        assert any(p['uhid'] == 'CL-UHID-000002' for p in patients)

        workbook_import('opening_balances', [['CL-UHID-000001','1250.50','300.25','SyntheticRef1','Verified synthetic test balance']])
        finances = client.get(f"/api/entities/{a}/v2/patients/{patient['id']}/finances", headers=admin).json()
        assert finances['amount_to_collect_paise'] == 125050 and finances['available_advance_paise'] == 30025
        workbook_import('clinical_templates', [['post1','Review the patient after one week.']])
        phrases = client.get(f'/api/entities/{a}/v4/clinical-text-templates', headers=admin).json()
        assert any(phrase['shortcut'] == 'post1' for phrase in phrases)
        print('PASS all seven import types, inline category creation, generated staff credentials, revoked sessions, UHIDs and opening ledger balances')
