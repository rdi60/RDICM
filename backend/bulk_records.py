"""Validation and writes for the non-procedure bulk-import templates."""
from collections import defaultdict
from datetime import date, datetime, time
import re
import secrets
from zoneinfo import ZoneInfo

from advanced_v02 import ALLOWED_PERMISSIONS, ALLOWED_ROLES
from fastapi import HTTPException


def key(value):
    return value.strip().casefold()


def checked_text(value, label, limit, minimum=0):
    if not minimum <= len(value) <= limit or any(ord(char) < 32 and char not in '\n\t' for char in value):
        raise ValueError(f'{label} must have {minimum}–{limit} characters.')
    return value


def parse_codes(value):
    return sorted({key(code) for code in re.split(r'[;,]', value) if key(code)})


def lookup(rows, column):
    result = defaultdict(list)
    for row in rows:
        result[key(row[column])].append(dict(row))
    return result


def date_text(cell):
    if isinstance(cell, datetime) and cell.time() == time.min:
        return cell.date().isoformat()
    return '' if cell is None else str(cell).strip()


class RecordBatch:
    """Resolve one spreadsheet against a snapshot of the selected entity."""

    def __init__(self, c, eid, kind, helpers, money):
        self.c, self.eid, self.kind = c, eid, kind
        self.helpers, self.money = helpers, money
        self.seen = set()
        entity = c.execute('SELECT name,code FROM entities WHERE id=?', (eid,)).fetchone()
        self.entity_names = {key(entity['code']), key(entity['name']), key(re.split(' [–-] ', entity['name'])[-1])}
        if kind == 'categories':
            self.pricing = list(c.execute('SELECT name,code FROM pricing_categories WHERE entity_id=?', (eid,)))
            self.treatments = lookup(c.execute('SELECT name FROM treatment_categories_v3 WHERE entity_id=?', (eid,)), 'name')
        elif kind == 'staff_doctors':
            self.doctors = lookup(c.execute('SELECT name FROM doctors WHERE entity_id=?', (eid,)), 'name')
            self.usernames = {key(row['username']) for row in c.execute('SELECT username FROM users')}
        elif kind == 'roles_groups':
            self.groups = lookup(c.execute('SELECT id,name,active FROM permission_groups_v2 WHERE entity_id=?', (eid,)), 'name')
            self.group_permissions = defaultdict(list)
            for row in c.execute('SELECT group_id,permission FROM group_permissions_v2 WHERE entity_id=? ORDER BY permission', (eid,)):
                self.group_permissions[row['group_id']].append(row['permission'])
            self.staff = lookup(c.execute('''SELECT u.id,u.username,m.role FROM memberships m JOIN users u ON u.id=m.user_id
                                             WHERE m.entity_id=? AND u.active=1 AND u.is_superadmin=0''', (eid,)), 'username')
            self.staff_roles = defaultdict(set)
            for row in c.execute('SELECT user_id,role FROM membership_roles_v2 WHERE entity_id=?', (eid,)):
                self.staff_roles[row['user_id']].add(row['role'])
            self.staff_groups = {(row['user_id'], row['group_id']) for row in c.execute(
                'SELECT user_id,group_id FROM membership_groups_v2 WHERE entity_id=?', (eid,))}
            self.new_group_permissions = {}
        elif kind in ('patients', 'opening_balances'):
            patients = list(c.execute('SELECT id,uhid,name,phone,dob FROM patients WHERE entity_id=?', (eid,)))
            self.patients = lookup(patients, 'uhid')
            if kind == 'patients':
                normalize = helpers['normalize_phone']
                self.identities = set()
                self.names = set()
                pending = c.execute('SELECT name,phone,dob FROM registrations WHERE entity_id=? AND patient_id IS NULL', (eid,))
                for row in [*patients, *pending]:
                    name = key(row['name'])
                    self.names.add(name)
                    phone = normalize(row['phone'])
                    if phone or row['dob']:
                        self.identities.add((name, phone, row['dob'] or ''))
            else:
                self.references = {row['reference_key'] for row in c.execute('SELECT reference_key FROM opening_imports WHERE entity_id=?', (eid,))}
        elif kind == 'clinical_templates':
            self.shortcuts = {key(row['shortcut']) for row in c.execute(
                'SELECT shortcut FROM clinical_text_templates_v4 WHERE entity_id=?', (eid,))}

    def unique(self, identity, message):
        if identity in self.seen:
            raise ValueError(message)
        self.seen.add(identity)

    def check_entity(self, data):
        entity = key(data.get('Entity', ''))
        if entity and entity not in self.entity_names:
            raise ValueError('This row belongs to a different entity. Use the selected entity name or code.')

    def categories(self, row):
        kind = key(row['Category Type'])
        name = checked_text(row['Category Name'], 'Category name', 100, 2)
        code, default = key(row['Code']), key(row['Default'])
        if kind == 'treatment':
            if code or default:
                raise ValueError('Leave Code and Default blank for treatment categories.')
            if key(name) in self.treatments:
                raise ValueError('This treatment category already exists.')
        elif kind == 'pricing':
            if not re.fullmatch(r'[a-z0-9_-]{1,32}', code):
                raise ValueError('Enter a pricing code of 1–32 letters, digits, underscores or dashes.')
            if default not in ('', 'yes', 'no', 'true', 'false', '1', '0'):
                raise ValueError('Default must be Yes, No or blank.')
            if any(key(item['name']) == key(name) or key(item['code']) == code for item in self.pricing):
                raise ValueError('This pricing name or code already exists.')
            self.unique(('code', code), 'Duplicate pricing code in the file.')
        else:
            raise ValueError('Category Type must be Pricing or Treatment.')
        if key(name) in ('procedure name', 'treatment category') and kind == 'pricing':
            raise ValueError('This name is reserved by the procedures template.')
        is_default = default in ('yes', 'true', '1')
        if is_default:
            self.unique(('default',), 'Choose only one default pricing category.')
        self.unique((kind, key(name)), 'Duplicate category name in the file.')
        return {'kind':kind,'name':name,'code':code,'is_default':is_default}

    def staff_doctors(self, row):
        self.check_entity(row)
        person_type = key(row['Record Type'])
        name = checked_text(row['Full Name'], 'Full name', 120, 2)
        username, role = key(row['Username']), key(row['Role'])
        department = checked_text(row.get('Department', ''), 'Department', 120)
        qualifications = checked_text(row.get('Qualifications', ''), 'Qualifications', 240)
        if person_type == 'doctor':
            if username or role:
                raise ValueError('Leave Username and Role blank for a doctor directory record. Use a separate Staff row for a login.')
            if key(name) in self.doctors:
                raise ValueError('This doctor already exists in the selected entity.')
            self.unique(('doctor', key(name)), 'Duplicate doctor name in the file.')
        elif person_type == 'staff':
            if department or qualifications:
                raise ValueError('Department and qualifications belong on a Doctor row.')
            if role not in ALLOWED_ROLES:
                raise ValueError('Choose admin, reception, doctor, billing or viewer as the staff role.')
            if not re.fullmatch(r'[a-z0-9_.-]{3,60}', username):
                raise ValueError('Use 3–60 letters, digits, dots, underscores or dashes for Username.')
            if username in self.usernames:
                raise ValueError('This username already exists. Use Staff Access to manage an existing account.')
            self.unique(('staff', username), 'Duplicate username in the file.')
        else:
            raise ValueError('Record Type must be Staff or Doctor.')
        return {'kind':person_type,'name':name,'username':username,'role':role,
                'department':department,'qualifications':qualifications}

    def roles_groups(self, row):
        self.check_entity(row)
        group = checked_text(row['Group Name'], 'Group name', 100, 2 if row['Group Name'] else 0)
        permissions = parse_codes(row['Permission Codes'])
        roles = parse_codes(row['Roles'])
        username = key(row['Staff Username'])
        if set(permissions) - ALLOWED_PERMISSIONS:
            raise ValueError('One or more permission codes are unknown.')
        if set(roles) - ALLOWED_ROLES:
            raise ValueError('One or more staff roles are unknown.')
        if not group and (permissions or not roles) or roles and not username:
            raise ValueError('Enter a group or specify roles with a staff username.')
        matches = self.groups.get(key(group), [])
        if len(matches) > 1 or (matches and not matches[0]['active']):
            raise ValueError('This group is inactive or ambiguous.')
        group_id = matches[0]['id'] if matches else None
        create = bool(group and not matches and key(group) not in self.new_group_permissions)
        if group_id and permissions and permissions != self.group_permissions[group_id]:
            raise ValueError('Existing group permissions differ. Leave Permission Codes blank to assign the group as it is.')
        if group and not group_id and not create:
            defined = self.new_group_permissions[key(group)]
            if permissions and permissions != defined:
                raise ValueError('The file specifies different permissions for the same new group.')
            permissions = defined
        if username:
            members = self.staff.get(username, [])
            if len(members) != 1:
                raise ValueError('Choose an active, non-super-admin staff account already assigned to this entity.')
            member = members[0]
            user_id = member['id']
            current_roles = self.staff_roles.get(user_id) or {member['role']}
            added_roles = sorted(set(roles) - current_roles)
            assign_group = bool(group and (user_id, group_id) not in self.staff_groups)
            if not added_roles and not assign_group:
                raise ValueError('The staff account already has the listed roles and group.')
        else:
            if group_id or not create:
                raise ValueError('This group already exists. Enter a staff username to assign the group.')
            user_id, added_roles, assign_group = None, [], False
        self.unique((key(group), username), 'Duplicate staff/group assignment in the file.')
        if create:
            self.new_group_permissions[key(group)] = permissions
        return {'group':group,'group_id':group_id,'create':create,'permissions':permissions,
                'user_id':user_id,'roles':added_roles,'assign_group':assign_group,
                'base_role':member['role'] if username and not self.staff_roles.get(user_id) else None}

    def patients_import(self, row):
        name = checked_text(row['Patient Name'], 'Patient name', 120, 2)
        raw_phone = row['Phone']
        if raw_phone and not re.fullmatch(r'[+\d ().-]+', raw_phone):
            raise ValueError('Enter a valid phone number using digits, optionally with country code.')
        phone, _ = self.helpers['normalize_contact'](raw_phone)
        birth, uhid = row['Date of Birth'], row['UHID'].upper()
        if birth:
            try:
                parsed = date.fromisoformat(birth)
            except ValueError:
                raise ValueError('Enter Date of Birth as YYYY-MM-DD.') from None
            if parsed > datetime.now(ZoneInfo('Asia/Kolkata')).date():
                raise ValueError('Date of Birth cannot be in the future.')
            birth = parsed.isoformat()
        if uhid:
            if not re.fullmatch(r'[A-Z0-9._/-]{1,64}', uhid):
                raise ValueError('UHID may contain up to 64 letters, numbers, dots, underscores, slashes or dashes.')
            if key(uhid) in self.patients:
                raise ValueError('This UHID already exists in the selected entity.')
            self.unique(('uhid', key(uhid)), 'Duplicate UHID in the file.')
        identity = (key(name), phone, birth)
        if not (phone or birth or uhid) and key(name) in self.names:
            raise ValueError('This patient name already exists. Include a UHID, phone or date of birth to distinguish the record.')
        if identity in self.identities:
            raise ValueError('A matching patient name, phone and date of birth already exists.')
        if phone or birth or not uhid:
            self.unique(('patient', *identity), 'Duplicate patient in the file.')
        return {'name':name,'phone':phone,'dob':birth or None,'uhid':uhid}

    def opening_balances(self, row):
        uhid = key(row['Patient UHID'])
        matches = self.patients.get(uhid, [])
        if len(matches) != 1:
            raise ValueError('Patient UHID must identify an existing patient in this entity.')
        outstanding = self.money(row['Opening Outstanding'] or '0')
        advance = self.money(row['Unallocated Advance'] or '0')
        if not outstanding and not advance:
            raise ValueError('Enter an outstanding amount, an advance amount, or both.')
        reference = checked_text(row['Reference'], 'Reference', 100, 3)
        reason = checked_text(row['Reason'], 'Reason', 500, 5)
        if key(reference) in self.references:
            raise ValueError('This opening balance reference has already been imported.')
        self.unique(key(reference), 'Duplicate opening balance reference in the file.')
        return {'patient_id':matches[0]['id'],'outstanding':outstanding,'advance':advance,
                'reference':reference,'reason':reason}

    def clinical_templates(self, row):
        shortcut = key(row['Shortcut'])
        if not 2 <= len(shortcut) <= 30 or not shortcut.replace('_', '').isalnum():
            raise ValueError('Shortcut must contain 2–30 letters, digits or underscores.')
        if shortcut in self.shortcuts:
            raise ValueError('This shortcut already exists.')
        self.unique(shortcut, 'Duplicate shortcut in the file.')
        return {'shortcut':shortcut,'phrase':checked_text(row['Full Text'], 'Full text', 500, 2)}

    def validate(self, row):
        validators = {
            'categories': self.categories, 'staff_doctors': self.staff_doctors,
            'roles_groups': self.roles_groups, 'patients': self.patients_import,
            'opening_balances': self.opening_balances, 'clinical_templates': self.clinical_templates,
        }
        return validators[self.kind](row)


def preview_records(c, eid, kind, spreadsheet, columns, required, helpers, money):
    reader = iter(spreadsheet)
    _, raw_header, invalid = next(reader, (0, [], False))
    header = [date_text(value) for value in raw_header]
    while header and not header[-1]:
        header.pop()
    if invalid or len(set(header)) != len(header) or set(header) - set(columns) or set(required) - set(header):
        raise HTTPException(400, 'Use the column headings from this module’s template.')
    batch = RecordBatch(c, eid, kind, helpers, money)
    result, records = [], []
    preview_columns = [*header, 'Matched patient'] if kind == 'opening_balances' else header
    for number, raw_row, invalid in reader:
        values = [date_text(value) for value in raw_row]
        if not any(values):
            continue
        errors = []
        if invalid:
            errors.append('Replace formulas or Excel errors with plain values.')
        if any(values[len(header):]):
            errors.append('This row has values beyond the named columns.')
        values = (values + [''] * len(header))[:len(header)]
        if not errors:
            try:
                records.append(batch.validate(dict(zip(header, values))))
            except ValueError as exc:
                errors.append(str(exc))
            except HTTPException as exc:
                errors.append(str(exc.detail))
        if kind == 'opening_balances':
            matches = batch.patients.get(key(values[header.index('Patient UHID')]), [])
            values.append(matches[0]['name'] if len(matches) == 1 else '')
        result.append({'row':number,'values':[value[:500] for value in values],'errors':errors})
    if not result:
        raise HTTPException(400, 'Add at least one record below the headings.')
    return {'columns':preview_columns,'rows':result,'valid_count':len(records)}, records


def prepare_staff_credentials(records, password_hash):
    credentials = {}
    for row in records:
        if row['kind'] == 'staff':
            password = secrets.token_urlsafe(20)
            credentials[row['username']] = (password, password_hash(password))
    return credentials


def save_records(c, eid, u, kind, records, helpers, credentials):
    utc, audit = helpers['utc'], helpers['audit']
    nextnum = helpers['nextnum']
    created_credentials = []
    created_groups = {}
    if kind == 'patients':
        # Explicit UHIDs are reserved before generating any automatic numbers.
        records = sorted(records, key=lambda row: not row['uhid'])
    for row in records:
        now = utc()
        if kind == 'categories':
            if row['kind'] == 'treatment':
                id = c.execute('INSERT INTO treatment_categories_v3(entity_id,name) VALUES(?,?)', (eid,row['name'])).lastrowid
                audit(c,u,eid,'bulk_created','treatment_category',id)
            else:
                if row['is_default']:
                    c.execute('UPDATE pricing_categories SET is_default=0 WHERE entity_id=?', (eid,))
                id = c.execute('INSERT INTO pricing_categories(entity_id,code,name,is_default) VALUES(?,?,?,?)',
                               (eid,row['code'],row['name'],int(row['is_default']))).lastrowid
                audit(c,u,eid,'bulk_created','pricing_category',id)
        elif kind == 'staff_doctors':
            if row['kind'] == 'doctor':
                id = c.execute('INSERT INTO doctors(entity_id,name,department,qualifications) VALUES(?,?,?,?)',
                               (eid,row['name'],row['department'],row['qualifications'])).lastrowid
                audit(c,u,eid,'bulk_created','doctor',id)
            else:
                password, hashed = credentials[row['username']]
                id = c.execute('INSERT INTO users(username,password_hash,full_name) VALUES(?,?,?)',
                               (row['username'],hashed,row['name'])).lastrowid
                c.execute('INSERT INTO memberships(user_id,entity_id,role) VALUES(?,?,?)', (id,eid,row['role']))
                audit(c,u,eid,'bulk_created','staff_account',id)
                created_credentials.append({'username':row['username'],'password':password})
        elif kind == 'roles_groups':
            group_id = row['group_id'] or created_groups.get(key(row['group']))
            if row['create']:
                group_id = c.execute('INSERT INTO permission_groups_v2(entity_id,name) VALUES(?,?)', (eid,row['group'])).lastrowid
                created_groups[key(row['group'])] = group_id
                c.executemany('INSERT INTO group_permissions_v2(entity_id,group_id,permission) VALUES(?,?,?)',
                              ((eid,group_id,permission) for permission in row['permissions']))
                audit(c,u,eid,'bulk_created','group',group_id)
            if row['user_id'] is not None:
                user_id = row['user_id']
                if row['roles']:
                    c.executemany('INSERT OR IGNORE INTO membership_roles_v2(entity_id,user_id,role) VALUES(?,?,?)',
                                  ((eid,user_id,role) for role in [row['base_role'],*row['roles']] if role))
                if row['assign_group']:
                    c.execute('INSERT INTO membership_groups_v2(entity_id,user_id,group_id) VALUES(?,?,?)', (eid,user_id,group_id))
                c.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
                audit(c,u,eid,'bulk_assignments_added','user',user_id)
        elif kind == 'patients':
            uhid = row['uhid'] or helpers['next_patient_uhid'](c,eid)
            id = c.execute('INSERT INTO patients(entity_id,uhid,name,phone,dob,created_at) VALUES(?,?,?,?,?,?)',
                           (eid,uhid,row['name'],row['phone'],row['dob'],now)).lastrowid
            audit(c,u,eid,'bulk_created','patient',id)
        elif kind == 'opening_balances':
            invoice_id, receipt_id = None, None
            if row['outstanding']:
                description = 'Opening outstanding · ' + row['reference']
                invoice_id = c.execute('INSERT INTO invoices(entity_id,invoice_no,patient_id,total_paise,description,created_at) VALUES(?,?,?,?,?,?)',
                                       (eid,nextnum(c,eid,'INV'),row['patient_id'],row['outstanding'],description,now)).lastrowid
                c.execute("INSERT INTO invoice_headers_v2(entity_id,invoice_id,status,created_by,created_at) VALUES(?,?,'issued',?,?)",
                          (eid,invoice_id,u['id'],now))
                c.execute("""INSERT INTO invoice_lines_v2(entity_id,invoice_id,description,unit,quantity,unit_price_paise,adjust_kind,adjust_mode,adjust_value,net_paise,created_at)
                             VALUES(?,?,?,'balance',1,?,'none','rs','0',?,?)""",
                          (eid,invoice_id,description,row['outstanding'],row['outstanding'],now))
                audit(c,u,eid,'bulk_opening_outstanding','invoice',invoice_id)
            if row['advance']:
                receipt_id = c.execute("INSERT INTO receipts(entity_id,receipt_no,patient_id,amount_paise,method,reference,created_at) VALUES(?,?,?,?,'opening',?,?)",
                                       (eid,nextnum(c,eid,'ADV'),row['patient_id'],row['advance'],row['reference'],now)).lastrowid
                audit(c,u,eid,'bulk_opening_advance','receipt',receipt_id)
            c.execute('INSERT INTO opening_imports VALUES(?,?,?,?,?,?,?,?)',
                      (eid,key(row['reference']),row['patient_id'],invoice_id,receipt_id,row['reason'],u['id'],now))
        elif kind == 'clinical_templates':
            id = c.execute('INSERT INTO clinical_text_templates_v4(entity_id,shortcut,phrase,created_by,created_at) VALUES(?,?,?,?,?)',
                           (eid,row['shortcut'],row['phrase'],u['id'],now)).lastrowid
            audit(c,u,eid,'bulk_created','clinical_text_template',id)
    return created_credentials
