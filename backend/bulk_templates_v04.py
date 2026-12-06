"""Admin bulk-import templates and procedure catalog uploads."""
import csv
import hashlib
import json
from io import BytesIO, StringIO
from pathlib import PurePath
from zipfile import BadZipFile, ZipFile
from fastapi import Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse

from bulk_records import prepare_staff_credentials, preview_records, save_records

PROCEDURE_COLUMNS = ['Procedure Name', 'Treatment Category']
MAX_UPLOAD = 2 * 1024 * 1024
MAX_ROWS = 1000

COMMON = {
    'categories': ['Category Type', 'Category Name', 'Code', 'Default'],
    'staff_doctors': ['Record Type', 'Full Name', 'Username', 'Role', 'Entity'],
    'roles_groups': ['Entity', 'Group Name', 'Permission Codes', 'Staff Username', 'Roles'],
    'patients': ['Patient Name', 'Phone', 'Date of Birth', 'UHID'],
    'opening_balances': ['Patient UHID', 'Opening Outstanding', 'Unallocated Advance', 'Reference', 'Reason'],
    'clinical_templates': ['Shortcut', 'Full Text'],
}
REQUIRED = {kind: list(columns) for kind, columns in COMMON.items()}
COMMON['staff_doctors'] += ['Department', 'Qualifications']
SUPER_ADMIN_IMPORTS = {'roles_groups', 'opening_balances'}
EXAMPLES = {
    'categories': ['Treatment', 'Endodontics', '', ''],
    'staff_doctors': ['Doctor', 'Dr Example', '', '', '', 'Orthodontics', 'BDS, MDS'],
    'roles_groups': ['', 'Front Desk', 'patients.read;patients.write', '', ''],
    'patients': ['Example Patient', '9000000000', '2000-01-01', ''],
    'opening_balances': ['CL-UHID-000001', '500.00', '100.00', 'MIGRATION-001', 'Verified legacy opening balance'],
    'clinical_templates': ['adv1', 'Advised review after one week.'],
}
TEMPLATE_NOTES = [
    'Instructions',
    'Use a separate file for each entity. Never include real patient information in sample files.',
    'In a Procedures & Pricing file, Procedure Name is first and Treatment Category is second.',
    'Prices are in Indian Rupees with a maximum of two decimal places.',
    'User and financial imports require elevated validation and authorization.',
    'Preview and approval must precede any live import. A template download alone does not import data.',
]

def register(app,helpers):
    db,access,current=[helpers[k] for k in ('db','access','current')]

    @app.get('/api/entities/{eid}/v4/bulk/template/{kind}')
    def template(eid:int,kind:str,format:str='csv',u=Depends(current)):
        access(eid,u,('admin',))
        if kind not in {'procedures',*COMMON} or format not in ('csv','xlsx'):
            raise HTTPException(400,'Unknown template or format')
        if kind in SUPER_ADMIN_IMPORTS and not u['is_superadmin']:
            raise HTTPException(403,'Super Admin required for this template')
        if kind=='procedures':
            with db() as c:
                pricing=procedure_pricing(c,eid)
            names=[x['name'] for x in pricing]
            headers=[*PROCEDURE_COLUMNS,*names]
            sample=['Root Canal Treatment','',*(['6000.00']*len(names))]
        else:
            headers=COMMON[kind]
            sample=EXAMPLES[kind].copy()
            if 'Entity' in headers:
                with db() as c:
                    code=c.execute('SELECT code FROM entities WHERE id=?',(eid,)).fetchone()['code']
                sample[headers.index('Entity')]=code
        filename=f'rajan_dental_{kind}_sample.{format}'
        if format=='csv':
            output=StringIO()
            w=csv.writer(output)
            w.writerow(headers)
            w.writerow(sample)
            data=output.getvalue().encode('utf-8-sig')
            mime='text/csv'
        else:
            from openpyxl import Workbook
            from openpyxl.styles import Font, PatternFill, Alignment
            from openpyxl.utils import get_column_letter
            wb=Workbook()
            ws=wb.active
            ws.title='Import Data'
            ws.append(headers)
            ws.append(sample)
            for cell in ws[1]:
                cell.font=Font(bold=True,color='FFFFFF')
                cell.fill=PatternFill(fill_type='solid',fgColor='D54F1A')
                cell.alignment=Alignment(wrap_text=True)
            for i,h in enumerate(headers,1):
                ws.column_dimensions[get_column_letter(i)].width=min(42,max(19,len(h)+3))
            ws.freeze_panes='A2'
            help_sheet=wb.create_sheet('Instructions')
            for line in TEMPLATE_NOTES:help_sheet.append([line])
            help_sheet.column_dimensions['A'].width=105
            output=BytesIO()
            wb.save(output)
            data=output.getvalue()
            mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        return StreamingResponse(BytesIO(data),media_type=mime,headers={'Content-Disposition':f'attachment; filename="{filename}"','Cache-Control':'no-store'})


def procedure_pricing(c, eid):
    return list(c.execute('SELECT id,name FROM pricing_categories WHERE entity_id=? AND active=1 ORDER BY id', (eid,)))


def spreadsheet_rows(file):
    extension = PurePath(file.filename or '').suffix.lower()
    if extension not in ('.csv', '.xlsx'):
        raise HTTPException(400, 'Choose a CSV or Excel (.xlsx) file.')
    payload = file.file.read(MAX_UPLOAD + 1)
    if len(payload) > MAX_UPLOAD:
        raise HTTPException(413, 'The file exceeds 2 MB.')
    if extension == '.csv':
        try:
            for number, cells in enumerate(csv.reader(StringIO(payload.decode('utf-8-sig'), newline=''), strict=True), 1):
                if number > MAX_ROWS + 1:
                    raise HTTPException(400, 'The file can contain up to 1,000 data rows.')
                yield number, cells, False
        except (UnicodeError, csv.Error):
            raise HTTPException(400, 'Could not read the CSV. Save it as UTF-8 CSV.')
        return

    from openpyxl import load_workbook
    from openpyxl.utils.exceptions import InvalidFileException
    from xml.etree.ElementTree import ParseError
    try:
        with ZipFile(BytesIO(payload)) as archive:
            entries = archive.infolist()
            if len(entries) > 500 or sum(entry.file_size for entry in entries) > 12 * 1024 * 1024:
                raise HTTPException(413, 'The Excel workbook is too large.')
        with BytesIO(payload) as workbook_file:
            workbook = load_workbook(workbook_file, keep_links=False)
            try:
                sheet = workbook['Import Data'] if 'Import Data' in workbook.sheetnames else workbook.active
                if sheet is None or not hasattr(sheet, 'iter_rows'):
                    raise HTTPException(400, 'The Excel workbook needs a data worksheet.')
                if sheet.max_row > MAX_ROWS + 1 or sheet.max_column > 512:
                    raise HTTPException(400, 'Use at most 1,000 data rows and 512 columns.')
                for number, cells in enumerate(sheet.iter_rows(), 1):
                    yield number, [cell.value for cell in cells], any(cell.data_type in ('f', 'e') for cell in cells)
            finally:
                workbook.close()
    except (BadZipFile, InvalidFileException, ParseError, SyntaxError, ValueError, KeyError, IndexError, OSError, TypeError, RuntimeError):
        raise HTTPException(400, 'Could not read the Excel workbook. Save it again as .xlsx.')


def procedure_batch(c, eid, spreadsheet, money):
    pricing = procedure_pricing(c, eid)
    price_ids = {}
    reserved = {heading.casefold() for heading in PROCEDURE_COLUMNS}
    for category in pricing:
        key = category['name'].strip().casefold()
        if not key or key in price_ids or key in reserved:
            raise HTTPException(409, 'Give each active pricing category a distinct name before importing.')
        price_ids[key] = category['id']
    reader = iter(spreadsheet)
    _, header, invalid = next(reader, (0, [], False))
    header = [str(cell).strip() if cell is not None else '' for cell in header]
    while header and not header[-1]:
        header.pop()
    price_headers = header[2:]
    price_keys = [name.casefold() for name in price_headers]
    if (invalid or header[:2] != PROCEDURE_COLUMNS or not price_keys or len(set(price_keys)) != len(price_keys)
            or any(key not in price_ids for key in price_keys)):
        raise HTTPException(400, 'Use the Procedures & Pricing template for this entity. Keep the first two headings and use active pricing category names for the price columns.')

    treatment = {}
    for cat in c.execute('SELECT id,name,active FROM treatment_categories_v3 WHERE entity_id=?', (eid,)):
        treatment.setdefault(cat['name'].strip().casefold(), []).append(cat)
    missing_categories = {}
    existing = {row['name'].strip().casefold() for row in c.execute('SELECT name FROM procedure_master WHERE entity_id=?', (eid,))}
    seen = set()
    result, records = [], []
    for number, raw, invalid in reader:
        values = [str(cell).strip() if cell is not None else '' for cell in raw]
        if not any(values):
            continue
        errors = []
        if invalid:
            errors.append('Replace formulas or Excel errors with plain values.')
        if any(values[len(header):]):
            errors.append('This row has values beyond the named columns.')
        values = (values + [''] * len(header))[:len(header)]
        name, category_name = values[:2]
        category_id = None
        if not 2 <= len(name) <= 200:
            errors.append('Procedure name must contain 2–200 characters.')
        key = name.casefold()
        if key in seen:
            errors.append('Duplicate procedure name in this file.')
        if key in existing:
            errors.append('A procedure with this name already exists.')
        if key:
            seen.add(key)
        if category_name:
            matches = treatment.get(category_name.casefold(), [])
            if not matches:
                errors.append('Add the treatment category or leave it blank.')
                if 2 <= len(category_name) <= 100:
                    missing_categories.setdefault(category_name.casefold(), category_name)
            elif len(matches) != 1 or not matches[0]['active']:
                errors.append('This treatment category is inactive or ambiguous. Check Treatment Categories.')
            else:
                category_id = matches[0]['id']
                category_name = matches[0]['name']
        prices, price_preview = {}, {}
        for heading, price_key, value in zip(price_headers, price_keys, values[2:]):
            if not value:
                continue
            try:
                amount = money(value)
                prices[price_ids[price_key]] = f'{amount // 100}.{amount % 100:02d}'
                price_preview[heading] = amount
            except ValueError:
                errors.append(f'{heading} must be a non-negative amount with up to two decimal places.')
        if not prices:
            errors.append('Enter at least one valid price.')
        result.append({'row':number,'name':name[:200],'category':category_name[:100],'prices':[price_preview.get(heading) for heading in price_headers],'errors':errors})
        if not errors:
            records.append({'name':name,'treatment_category_id':category_id,'prices':prices})
    if not result:
        raise HTTPException(400, 'Add at least one procedure below the headings.')
    return {'price_columns':price_headers,'rows':result,'valid_count':len(records),
            'missing_categories':list(missing_categories.values())}, records


def register_uploads(app, helpers, save_procedure, procedure_model, money):
    db, access, current = (helpers[key] for key in ('db','access','current'))

    def authorize(eid, kind, u):
        access(eid,u,('admin',))
        if kind != 'procedures' and kind not in COMMON:
            raise HTTPException(404, 'Unknown import module.')
        if kind in SUPER_ADMIN_IMPORTS and not u['is_superadmin']:
            raise HTTPException(403, 'Super Admin required for this import.')

    def load(c, eid, kind, spreadsheet, user_id):
        if kind == 'procedures':
            preview, records = procedure_batch(c, eid, spreadsheet, money)
        else:
            preview, records = preview_records(c, eid, kind, spreadsheet, COMMON[kind], REQUIRED[kind], helpers, money)
        payload = json.dumps([eid, kind, user_id, preview, records], ensure_ascii=False, sort_keys=True)
        # Bind confirmation to the reviewed rows, resolved IDs, clinic and operator.
        token = hashlib.sha256(payload.encode()).hexdigest() if preview['valid_count'] == len(preview['rows']) else None
        return preview, records, token

    def checked_records(c, eid, kind, u, spreadsheet, preview_token):
        _, records, token = load(c, eid, kind, spreadsheet, u['id'])
        if not token or token != preview_token:
            raise HTTPException(409, 'The file or existing records changed. Preview the file again before importing.')
        return records

    @app.post('/api/entities/{eid}/v4/bulk/{kind}/preview')
    def preview_upload(eid:int, kind:str, file:UploadFile=File(...), u=Depends(current)):
        authorize(eid, kind, u)
        spreadsheet = list(spreadsheet_rows(file))
        with db() as c:
            c.execute('BEGIN')
            preview, _, token = load(c, eid, kind, spreadsheet, u['id'])
        return JSONResponse({**preview,'preview_token':token}, headers={'Cache-Control':'no-store'})

    @app.post('/api/entities/{eid}/v4/bulk/{kind}/import')
    def import_upload(eid:int, kind:str, file:UploadFile=File(...), preview_token:str=Form(...), u=Depends(current)):
        authorize(eid, kind, u)
        spreadsheet = list(spreadsheet_rows(file))
        credentials = {}
        if kind == 'staff_doctors':
            with db() as c:
                c.execute('BEGIN')
                records = checked_records(c, eid, kind, u, spreadsheet, preview_token)
            # Hash staff passwords before acquiring SQLite's write lock.
            credentials = prepare_staff_credentials(records, helpers['password_hash'])
        with db(True) as c:
            records = checked_records(c, eid, kind, u, spreadsheet, preview_token)
            if kind == 'procedures':
                for record in records:
                    save_procedure(c, eid, u, procedure_model(**record))
                created_credentials = []
            else:
                created_credentials = save_records(c, eid, u, kind, records, helpers, credentials)
        result = {'imported':len(records)}
        if created_credentials:
            result['credentials'] = created_credentials
        return JSONResponse(result, headers={'Cache-Control':'no-store'})
