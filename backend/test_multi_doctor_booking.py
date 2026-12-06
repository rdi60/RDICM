"""Synthetic search and atomic multi-doctor booking checks."""
import os,sys,tempfile
from pathlib import Path
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as tmp:
 os.environ['DENTAL_DB']=str(Path(tmp)/'synthetic.sqlite')
 os.environ['DENTAL_DOCUMENT_ROOT']=str(Path(tmp)/'documents')
 sys.path.insert(0,str(Path(__file__).parent))
 import app
 assert app.seed_admin('admin','SyntheticTesting123456')
 with TestClient(app.app) as c:
  auth={'Authorization':'Bearer '+c.post('/api/login',json={'username':'admin','password':'SyntheticTesting123456'}).json()['token']}
  def req(method,url,body=None):return c.request(method,'/api'+url,headers=auth,json=body)
  eid=req('GET','/entities').json()[0]['id']
  docs=[]
  for i in range(2):
   r=req('POST',f'/entities/{eid}/doctors',{'name':f'Dr. Example {i+1}'})
   assert r.status_code==200,r.text;docs.append(r.json()['id'])
  r=req('POST',f'/entities/{eid}/registrations',{'name':'Sample Patient','phone':'9000012121'})
  assert r.status_code==200,r.text
  registration=r.json()['id']
  for q in ('sample','900001','CL-TMP'):
   r=req('GET',f'/entities/{eid}/appointment-patient-search?q={q}')
   assert r.status_code==200,r.text
   assert r.json() and r.json()[0]['type']=='registration',r.text
  result=req('POST',f'/entities/{eid}/appointments/batch',{'registration_id':registration,
   'appointments':[{'doctor_id':docs[0],'start_time':'2026-12-01T08:00:00+05:30',
   'end_time':'2026-12-01T08:30:00+05:30','reason':'Before check-in'}]})
  assert result.status_code==200,result.text
  r=req('POST',f'/entities/{eid}/check-in',{'registration_id':registration})
  assert r.status_code==200,r.text; pid=r.json()['patient']['id']
  r=req('GET',f'/entities/{eid}/appointment-patient-search?q=sample')
  assert r.status_code==200 and r.json()[0]['type']=='patient',r.text
  def booking(d,start,end):return {'doctor_id':d,'start_time':f'2026-12-01T{start}:00+05:30','end_time':f'2026-12-01T{end}:00+05:30','reason':'Consultation'}
  existing=req('POST',f'/entities/{eid}/appointments/batch',{'patient_id':pid,'appointments':[booking(docs[1],'08:00','08:30')]})
  assert existing.status_code==409 and 'This patient already has an appointment' in existing.json()['detail'],existing.text
  entries=[booking(docs[0],'09:00','09:30'),booking(docs[1],'10:00','10:30')]
  r=req('POST',f'/entities/{eid}/appointments/batch',{'patient_id':pid,'appointments':entries})
  assert r.status_code==200 and r.json()['count']==2,r.text
  before=len(req('GET',f'/entities/{eid}/appointments').json())
  invalid=[booking(docs[0],'11:00','11:30'),booking(docs[1],'09:00','09:30')]
  r=req('POST',f'/entities/{eid}/appointments/batch',{'patient_id':pid,'appointments':invalid})
  assert r.status_code==409,r.text
  assert len(req('GET',f'/entities/{eid}/appointments').json())==before
  overlapping=[booking(docs[0],'14:00','14:30'),booking(docs[1],'14:15','14:45')]
  assert req('POST',f'/entities/{eid}/appointments/batch',{'patient_id':pid,'appointments':overlapping}).status_code==409
  pending=req('POST',f'/entities/{eid}/registrations',{'name':'Second Sample','phone':'9000012122'}).json()
  base=f'/entities/{eid}'
  day_bookings=req('POST',base+'/appointments/batch',{'registration_id':pending['id'],
    'appointments':[booking(docs[0],'15:00','15:30'),booking(docs[1],'16:00','16:30')]}).json()['appointments']
  pending_directory=req('GET',base+'/patient-directory-search?q='+pending['temp_id']).json()
  assert not pending_directory['patients']
  appointment_path=base+f'/appointments/{day_bookings[0]["id"]}/status'
  trust=[entity['id'] for entity in req('GET','/entities').json() if entity['id']!=eid][0]
  assert req('PATCH',f'/entities/{trust}/appointments/{day_bookings[0]["id"]}/status',{'status':'checked_in'}).status_code==404
  # Older records may already say Checked In while the registration still has no UHID.
  with app.db(True) as connection:
   connection.execute("UPDATE appointments SET status='checked_in' WHERE id=?",(day_bookings[0]['id'],))
  checked=req('PATCH',appointment_path,{'status':'checked_in'})
  assert checked.status_code==200,checked.text
  patient_id=checked.json()['patient_id'];uhid=checked.json()['uhid']
  retry=req('PATCH',appointment_path,{'status':'checked_in'}).json()
  assert retry['patient_id']==patient_id and retry['uhid']==uhid
  previous_day=req('GET',base+'/appointments').json()
  assert all(any(row['id']==appointment['id'] and row['patient_id']==patient_id and row['patient_uhid']==uhid and row['patient_temp_id']==pending['temp_id'] for row in previous_day) for appointment in day_bookings)
  by_temp=req('GET',base+'/patient-directory-search?q='+pending['temp_id']).json()
  assert [row['uhid'] for row in by_temp['patients']]==[uhid] and not by_temp['registrations']
  directory=req('GET',base+'/patient-directory-search').json()
  assert [row['id'] for row in directory['patients']]==[patient_id,pid] and not directory['registrations']
  print('PASS appointment check-in, safe retries, linked appointments, Temp ID lookup and clinic isolation')
  print('PASS searchable patient, two-doctor atomic booking and conflict rollback')

