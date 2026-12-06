import React,{useEffect,useState,useCallback,useId,useRef} from 'react';
import{createRoot}from'react-dom/client';
import{LayoutDashboard,CalendarDays,Users,Stethoscope,ClipboardList,ReceiptText,Wallet,CirclePlus,Building2,Menu,Search,LogOut,Activity,ArrowLeftRight,Armchair,FileText,Plus,CheckCircle2,ArrowRight,HeartPulse,ShieldCheck, X, CalendarClock, FileUp, Download, Database, ZoomIn,ZoomOut,RotateCw,Grid3X3,List,Eye,ChevronRight,Save,Cloud,Clock3,Pencil,ChevronLeft,Phone,UserRound,ChevronDown,ChevronUp,UserRoundPlus}from'lucide-react';
import {PricingAdmin,PlanBuilder,EstimateBuilder,InvoiceBuilder,AdvanceCenter,StaffMultiAccess,PatientFinanceCards,SuperAdvanceTransfers,TreatmentMIS,ClinicalTemplatesAdmin,BulkTemplateAdmin} from './AdvancedUI.jsx';
import {PatientBadges,PatientBadgePicker,selectedPatientBadges} from './PatientBadges.jsx';
import {PatientMedicalHistory,RegistrationIntakeFields,registrationPayload,restoreRegistrationIntake} from './RegistrationIntake.jsx';
import {EntryStatusContext,RepeatEntryContent} from './RepeatEntry.jsx';
import {AppDialogs,confirmAction,promptAction} from './AppDialogs.jsx';
import './style.css';
import {sentenceCase,displayLabel} from './sentenceCase.js';
import './neumorphism.css';
import './layout-system.css';
import AppointmentDayTimeline from './AppointmentDayTimeline.jsx';
const BASE=import.meta.env.VITE_API_URL||'http://localhost:8000';
const APP_VERSION='v0.4-dev';
// Clinic navigation is intentionally short. Clinical records live INSIDE a selected patient's workspace.
const items=[['Dashboard',LayoutDashboard],['Appointments',CalendarDays],['Doctor',DoctorIcon],['Patients',Users],['Staff Accounts',Users],['Staff Access',ShieldCheck],['Advance Transfers',ArrowLeftRight],['Procedure & Pricing',ClipboardList],['Clinical Text Templates',FileText],['Bulk Import',FileUp],['MIS Reports',ClipboardList],['Treatment Plan',ClipboardList],['Estimates',FileText],['Billing',ReceiptText],['Credit Notes',ReceiptText],['Refund Register',ReceiptText],['Finance Summary',Wallet],['Payments',Wallet],['Chairs & OT',Armchair],['Entities',Building2],['Doctor Identity Links',ShieldCheck],['Account Security',ShieldCheck],['Activity Log',Activity],['PostgreSQL Pilot',Database]];
const patientMenu=[['Patient Overview',Users],['Patient Profile',Users],['Appointments',CalendarDays],['Visits & Diagnosis',Stethoscope],['Clinical Notes',FileText],['Dental Chart',HeartPulse],['Treatment Sessions',ClipboardList],['Consents',ShieldCheck],['Documents',FileUp],['Billing',ReceiptText]];

const rupees=p=>(p/100).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const nowlocal=()=>{let d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
async function establishRecoverySecret(username,password){
 try{
  if(!window.crypto?.subtle)return;
  const saltName='rd-recovery-salt-v1';
  let rawSalt=localStorage.getItem(saltName);
  if(!rawSalt){const bytes=crypto.getRandomValues(new Uint8Array(16));rawSalt=Array.from(bytes).map(x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(saltName,rawSalt)}
  const salt=Uint8Array.from(rawSalt.match(/../g).map(v=>parseInt(v,16)));
  const pass=await crypto.subtle.importKey('raw',new TextEncoder().encode(username+'\\0'+password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},pass,256);
  const secret=Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');
  sessionStorage.setItem('rd-recovery-secret-v1',secret);
 }catch(_){/* Server autosave remains available when local encrypted recovery is unavailable. */}
}

function AccountProfile({username,isSuper,onLogout}){
 const [open,setOpen]=useState(false);
 const pinned=useRef(false),profile=useRef(null),trigger=useRef(null);

 function close(){
  pinned.current=false;
  setOpen(false);
 }

 useEffect(()=>{
  if(!open)return;
  const handleOutside=event=>{
   if(!profile.current?.contains(event.target))close();
  };
  document.addEventListener('pointerdown',handleOutside);
  return()=>document.removeEventListener('pointerdown',handleOutside);
 },[open]);

 return <div className="account-profile">
  <div ref={profile} className="account-profile-card" data-open={open}
   onPointerEnter={event=>{if(event.pointerType==='mouse')setOpen(true)}}
   onPointerLeave={()=>{if(!pinned.current)setOpen(false)}}
   onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))close()}}
   onKeyDown={event=>{if(event.key==='Escape'&&open){event.stopPropagation();close();trigger.current?.focus()}}}>
   <button ref={trigger} type="button" className="account-profile-trigger" aria-expanded={open} aria-controls="account-profile-actions"
    onClick={()=>{pinned.current=!pinned.current;setOpen(pinned.current)}}>
    <span className="avatar" aria-hidden="true">{username?.[0]?.toUpperCase()||'A'}</span>
    <span className="account-profile-identity"><b>{displayLabel(username)}</b><small>{isSuper?'Super Admin':'Staff'}</small></span>
   </button>
   <div className="account-profile-reveal" id="account-profile-actions" aria-hidden={!open}>
    <div className="account-profile-action">
     <button type="button" className="account-profile-logout" tabIndex={open?0:-1} onClick={()=>{close();onLogout()}}><LogOut size={15} aria-hidden="true"/> Log out</button>
    </div>
   </div>
  </div>
 </div>;
}

function PatientAppointmentSwitcher({page,onNavigate}){
 return <nav className="rd-patient-appointment-switch" aria-label="Patient and appointment screens">
  <button type="button" aria-current={page==='Patients'?'page':undefined} onClick={()=>onNavigate('Patients')}>Patient Search</button>
  <button type="button" aria-current={page==='Appointments'?'page':undefined} onClick={()=>onNavigate('Appointments')}>Appointments</button>
 </nav>;
}

function App(){
 const [token,setToken]=useState(sessionStorage.getItem('dental_token')||'');const[username,setUsername]=useState('');const [isSuper,setSuper]=useState(false);
 const [feature,setFeature]=useState({chair_ot_enabled:false});
 const[entities,setEntities]=useState([]),[eid,setEid]=useState(null),[page,setPage]=useState('Dashboard'),[sidebar,setSidebar]=useState(false),[patientId,setPatientId]=useState(null);
 const navigationRef=useRef([]);
 const [canGoBack,setCanGoBack]=useState(false);
 const[cache,setCache]=useState({}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState('');
 const [entryError,setEntryError]=useState('');
 const api=useCallback(async(path,body,method)=>{
  const verb=method||(body?'POST':'GET');
  let response;
  try{
   response=await fetch(BASE+'/api'+path,{method:verb,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  }catch(cause){
   const message=verb==='GET'?'Could not reach the clinic server at '+BASE+'.':'The clinic server did not respond. The save could not be confirmed. Check the record list before submitting again.';
   throw new Error(message,{cause});
  }
  let data=await response.json().catch(()=>null);
  if(!response.ok){
   const detail=data?.detail;
   const err=new Error(typeof detail==='string'?detail:(detail?.code==='POSSIBLE_DUPLICATE'?'Possible duplicate patient found. Review matches before proceeding.':'The clinic server returned an error (HTTP '+response.status+').'));
   err.detail=detail;err.status=response.status;throw err;
  }
  if(data===null)throw new Error('The clinic server returned an unreadable response.');
  return data;
 },[token]);
 const refresh=useCallback(async()=>{if(!token)return;try{const [e,me]=await Promise.all([api('/entities'),api('/me')]);setEntities(e);setUsername(me.username);setSuper(!!me.is_superadmin);setEid(v=>e.some(a=>a.id===v)?v:(e[0]?.id||null));}catch(ex){if(/session|Login|expired/i.test(ex.message)){sessionStorage.removeItem('dental_token');setToken('')}setError(ex.message)}},[api,token]);
 useEffect(()=>{refresh()},[refresh]);
 const directoryRequest=useRef(0);
 const load=useCallback(async()=>{
  const request=++directoryRequest.current;
  if(!eid)return;
  const endpoints=['dashboard','patients','registrations','appointments','doctors','resources','visits','treatments','invoices','receipts','doctor-slots','doctor-slots/monthly','doctor-time-off','doctor-booking-rules','estimates','treatment-sessions'];
  const results=await Promise.allSettled(endpoints.map(key=>api('/entities/'+eid+'/'+key)));
  if(request!==directoryRequest.current)return;
  const loaded={},failed={};
  results.forEach((result,index)=>{
   const key=endpoints[index];
   if(result.status==='fulfilled')loaded[key]=result.value;
   else failed[key]=result.reason.message;
  });
  setCache(previous=>({...((previous.__eid===eid)?previous:{}),...loaded,__eid:eid,__failed:failed}));
  const otherFailure=Object.keys(failed).find(key=>key!=='patients'&&key!=='registrations');
  if(otherFailure)setError('Could not refresh '+otherFailure+'. '+failed[otherFailure]);
 },[api,eid]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{if(eid)api(`/entities/${eid}/features`).then(setFeature).catch(()=>setFeature({chair_ot_enabled:false}))},[api,eid]);
 const post=async(path,body,method,onFailure,validateResult)=>{
  setBusy(true);setError('');setEntryError('');setNotice('');
  try{
   const result=await api(path,body,method);
   validateResult?.(result);
   setNotice(result.message||'Saved successfully');
   await refresh();await load();
   return result;
  }catch(error){
   setError(error.message);setEntryError(error.message);onFailure?.(error.message);
   return null;
  }finally{setBusy(false)}
 };
 // Browser Back restores previous page/patient context (without re-creating records).
 useEffect(()=>{const handler=()=>{const previous=navigationRef.current.pop();if(previous&&previous.eid===eid){setPage(previous.page);setPatientId(previous.patientId);setCanGoBack(navigationRef.current.length>0)}};window.addEventListener('popstate',handler);return()=>window.removeEventListener('popstate',handler)},[eid]);
 const logout=async()=>{try{await api('/logout',{},'POST')}catch(_){/* Still clear local session if API is unavailable. */}finally{try{Object.keys(localStorage).filter(k=>k.startsWith('rd-clinical-draft-v1:')).forEach(k=>localStorage.removeItem(k))}catch(_){/* Browser storage may be blocked. */}sessionStorage.removeItem('rd-recovery-secret-v1');sessionStorage.removeItem('dental_token');setToken('');setCache({});setEid(null)}};
 if(!token)return <Login onLogin={async(user,password,otp)=>{try{setError('');const resp=await fetch(BASE+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:user,password,otp:otp||null})});const data=await resp.json();if(!resp.ok)throw Error(data.detail||'Login failed');await establishRecoverySecret(user,password);sessionStorage.setItem('dental_token',data.token);setToken(data.token)}catch(e){setError(e.message)}}} error={error}/>;
 const entity=entities.find(x=>x.id===eid);
 const common={eid,username,post,busy,cache:cache.__eid===eid?cache:{},entity,entities,isSuper,api,feature,patientId,token};
 const remember=()=>{navigationRef.current.push({page,patientId,eid});if(navigationRef.current.length>50)navigationRef.current.shift();setCanGoBack(true);window.history.pushState({rdNavigation:true},'','#'+encodeURIComponent(page).replace(/%20/g,'-'))};
 const openPatient=id=>{remember();if(id===null||id===undefined||id===''){setPage('Patients');setPatientId(null)}else{setPatientId(Number(id));setPage('Patient Dashboard')}setSidebar(false);setError('');setNotice('')};
 const goPage=name=>{if(page===name)return;remember();setPage(name);/* Keep current patient context for treatment, estimate and billing modules. */if(name==='Dashboard'||name==='Patients')setPatientId(null);setSidebar(false);setError('');setNotice('')};
 const goBack=()=>{const previous=navigationRef.current.pop();if(previous&&previous.eid===eid){setPage(previous.page);setPatientId(previous.patientId);setCanGoBack(navigationRef.current.length>0)}else{setPage('Patients');setPatientId(null);setCanGoBack(false)}setSidebar(false)};

 return <EntryStatusContext.Provider value={{busy,notice,error:entryError}}><div className="app-shell">
 <aside className={'side '+(sidebar?'open':'')}><div className="brand"><img src="/rajan-brand.png" alt="Rajan Dental"/></div><nav>{items.filter(([name])=>(name!=='PostgreSQL Pilot'||isSuper)&&(name!=='Staff Access'||isSuper)&&(name!=='Advance Transfers'||isSuper)&&(name!=='Procedure & Pricing'||isSuper)&&(name!=='Clinical Text Templates'||isSuper)&&(name!=='Bulk Import'||isSuper)&&(name!=='Chairs & OT'||feature.chair_ot_enabled)).map(([name,Icon])=><button key={name} className={page===name?'nav active':'nav'} onClick={()=>goPage(name)}><Icon size={19}/><span>{name}</span></button>)}</nav></aside>
 {sidebar&&<div className="overlay" onClick={()=>setSidebar(false)}/>}
 <main className="main"><header className="topbar"><div className="top-start"><button className="icon-btn mobile-toggle" onClick={()=>setSidebar(true)}><Menu size={22}/></button><select aria-label="Select active entity" className="entity-select" value={eid||''} onChange={e=>{setEid(Number(e.target.value));setPatientId(null);setPage('Dashboard');setNotice('');setError('')}}>{entities.map(x=><option key={x.id} value={x.id}>{x.name.replace(/^Rajan Dental\s*[–-]\s*/i,'')} ({x.code})</option>)}</select></div><div className="top-right"><div className="global-search"><Search size={17}/><input aria-label="Search patients by UHID or Temporary ID" placeholder="Search patients or Temp ID…" value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){goPage('Patients')}}}/></div><AccountProfile username={username} isSuper={isSuper} onLogout={logout}/></div></header>
 <div className={`content ${page==='Dashboard'?'content--dashboard':(['Staff Access','Staff Accounts','Account Security','Doctor Identity Links','Clinical Text Templates','Advance Transfers'].includes(page)?'content--compact':['Procedure & Pricing','Bulk Import','Entities','Chairs & OT','Doctor'].includes(page)?'content--medium':'content--wide')}`}>{!['Patients','Appointments'].includes(page)&&<div className="pagehead"><div><div className="eyebrow bread"><button type="button" onClick={()=>goPage('Dashboard')}>{entity?.name||'Choose your entity'}</button><ChevronRight size={13}/>{page==='Patient Dashboard'?<><button type="button" onClick={()=>goPage('Patients')}>Patients</button><ChevronRight size={13}/><span>Patient Dashboard</span></>:<span>{page}</span>}</div><h1>{page==='Dashboard'?((new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening')+', '+displayLabel(username)):page==='Patient Dashboard'?'Patient Dashboard':page}</h1><p>{page==='Dashboard'?"Here's what's happening at your practice today.":page==='Entities'?'Create new legally independent clinics and trusts.':page==='Patient Dashboard'?'Complete clinical and billing history of the selected patient.':page==='Doctor'?'Add doctors, set appointment slots, and manage doctor time off.':'Manage '+page.toLowerCase()+' in the selected entity.'}</p></div><div className="header-mark">✦</div></div>}
 {['Patients','Appointments'].includes(page)&&<PatientAppointmentSwitcher page={page} onNavigate={goPage}/>}
 {notice&&<div className="alert success"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')}><X size={15}/></button></div>}{error&&<div className="alert danger">{error}<button onClick={()=>setError('')}><X size={15}/></button></div>}
 {!eid?<Empty text="No entity assigned to your account. Ask an administrator to assign access."/>:page==='Patient Dashboard'?<PatientWorkspace {...common} token={token} patientId={patientId} onBack={goBack} onHome={()=>goPage('Dashboard')}/>:page==='Dashboard'?<Dashboard {...common} go={goPage} openPatient={openPatient}/>:page==='Account Security'?<AccountSecurity api={api} onRevoked={()=>{sessionStorage.removeItem('dental_token');setToken('')}}/>:page==='Activity Log'?<ActivityLog api={api} eid={eid}/>:page==='PostgreSQL Pilot'?<PgPilot api={api} eid={eid}/>:page==='Entities'?<Entities {...common} entities={entities} onFeaturesChanged={()=>api(`/entities/${eid}/features`).then(setFeature)}/>:page==='Doctor Identity Links'?<DoctorIdentityLinks {...common} entities={entities}/>:page==='Doctor'?<DoctorDirectory key={eid} {...{eid,entity,cache:common.cache,post,busy}}/>:page==='Estimates'?<><EstimateBuilder {...common}/><details className="legacy-details"><summary>Previous estimate records (legacy)</summary><Estimates {...common}/></details></>:page==='Consents'?<Consents {...common}/>:page==='Documents'?<Documents {...common} token={token}/>:page==='Staff Accounts'?<StaffAccounts {...common}/>:page==='Staff Access'?<StaffMultiAccess {...common} entities={entities}/>:page==='Advance Transfers'?<SuperAdvanceTransfers {...common}/>:page==='Procedure & Pricing'?<PricingAdmin {...common}/>:page==='Clinical Text Templates'?<ClinicalTemplatesAdmin {...common}/>:page==='Bulk Import'?<BulkTemplateAdmin key={eid} {...{eid,token,entity,isSuper}}/>:page==='MIS Reports'?<TreatmentMIS {...common}/>:page==='Patients'?<Patients {...common} search={search} setSearch={setSearch} openPatient={openPatient} onHome={()=>goPage('Dashboard')}/>:page==='Patient Overview'?<PatientOverview {...common}/>:page==='Appointments'?<Appointments {...common} openPatient={openPatient} onHome={()=>goPage('Dashboard')}/>:page==='Clinical'?<Clinical {...common}/>:page==='Clinical Notes'?<ClinicalNotes {...common}/>:page==='Dental Chart'?<DentalChart {...common}/>:page==='Treatment Sessions'?<TreatmentSessions {...common}/>:page==='Treatment Plan'?<><PlanBuilder {...common}/><details className="legacy-details"><summary>Previous treatment records (legacy)</summary><Treatments {...common}/></details></>:page==='Billing'?<><InvoiceBuilder {...common}/><details className="legacy-details"><summary>Previous billing records (legacy)</summary><Billing {...common}/></details></>:page==='Credit Notes'?<CreditNotes {...common}/>:page==='Refund Register'?<RefundRegister {...common}/>:page==='Finance Summary'?<FinanceSummary {...common}/>:page==='Payments'?<><AdvanceCenter {...common}/><details className="legacy-details"><summary>Previous payment records (legacy)</summary><Payments {...common}/></details></>:page==='Chairs & OT'?<Resources {...common}/>:null}
 </div><footer className="footer">Rajan Dental · {APP_VERSION} · <span style={{fontWeight:600,color:"#a64b20"}}>Designed by Giri</span> · No real patient data</footer></main>
 <div className="bottom-nav">{[['Dashboard',LayoutDashboard],['Appointments',CalendarDays],['Doctor',DoctorIcon],['Patients',Users],['Billing',ReceiptText]].map(([name,Icon])=><button className={page===name?'active':''} key={name} onClick={()=>goPage(name)}><Icon size={20}/><span>{name}</span></button>)}</div></div></EntryStatusContext.Provider>
}

const patientBillingTabs=['Treatment Plan','Estimates','Invoices','Payments'];

function PatientBillingTabs({tab,onSelect,props}){
 const id=useId(),buttons=useRef([]);
 const content={
  'Treatment Plan':<><PlanBuilder {...props}/><details className="legacy-details"><summary>Previous treatment records</summary><Treatments {...props}/></details></>,
  'Estimates':<><EstimateBuilder {...props}/><details className="legacy-details"><summary>Previous estimate records</summary><Estimates {...props}/></details></>,
  'Invoices':<><InvoiceBuilder {...props}/><details className="legacy-details"><summary>Previous billing records</summary><Billing {...props}/></details></>,
  'Payments':<><AdvanceCenter {...props}/><details className="legacy-details"><summary>Previous payment records</summary><Payments {...props}/></details></>
 };
 return <>
  <div role="tablist" aria-label="Patient billing sections" className="rd-patient-appointment-switch rd-patient-billing-switch">
   {patientBillingTabs.map((label,index)=><button type="button" key={label} id={id+'-'+index} role="tab"
    ref={element=>{buttons.current[index]=element}} aria-controls={id+'-panel'} aria-selected={tab===label} tabIndex={tab===label?0:-1}
    onClick={()=>onSelect(label)} onKeyDown={event=>{
     const last=patientBillingTabs.length-1;
     const next={ArrowLeft:index===0?last:index-1,ArrowRight:index===last?0:index+1,Home:0,End:last}[event.key];
     if(next===undefined)return;
     event.preventDefault();
     onSelect(patientBillingTabs[next]);
     buttons.current[next]?.focus();
    }}>{label}</button>)}
  </div>
  <div role="tabpanel" id={id+'-panel'} aria-labelledby={id+'-'+patientBillingTabs.indexOf(tab)} tabIndex={0}>
   <React.Fragment key={tab}>{content[tab]}</React.Fragment>
  </div>
 </>;
}

function PatientWorkspace({patientId,cache,eid,api,post,busy,entity,token,onBack,onHome,feature}){
 const [section,setSection]=useState('Patient Overview'),[billingTab,setBillingTab]=useState(patientBillingTabs[0]);
 const showBilling=tab=>{setBillingTab(tab);setSection('Billing')};
 useEffect(()=>{setSection('Patient Overview');setBillingTab(patientBillingTabs[0])},[patientId,eid]);
 const cachedPatient=(cache.patients||[]).find(p=>p.id===Number(patientId));
 const [lookup,setLookup]=useState(null);
 const apiPath='/entities/'+eid+'/patients/'+patientId;
 const patientCacheVersion=cache.patients;
 useEffect(()=>{
  if(cachedPatient)return;
  let active=true;
  api(apiPath).then(record=>{if(active)setLookup({apiPath,record})})
   .catch(error=>{if(active)setLookup({apiPath,error:error.message})});
  return()=>{active=false};
 },[api,apiPath,cachedPatient,patientCacheVersion]);
 const currentLookup=lookup?.apiPath===apiPath?lookup:null;
 const patient=cachedPatient||currentLookup?.record;
 if(!patient)return <Card><Heading title={currentLookup?.error?'Patient unavailable':'Loading patient…'}/>{currentLookup?.error&&<p className="helper">{currentLookup.error}</p>}<button className="outline" onClick={onBack}>Back to patients</button></Card>;
 const visits=(cache.visits||[]).filter(v=>v.patient_id===patient.id),visitIds=new Set(visits.map(v=>v.id));
 const patientCache={...cache,patients:[patient],visits,appointments:(cache.appointments||[]).filter(a=>a.patient_id===patient.id),treatments:(cache.treatments||[]).filter(t=>visitIds.has(t.visit_id)),invoices:(cache.invoices||[]).filter(i=>i.patient_id===patient.id),receipts:(cache.receipts||[]).filter(r=>r.patient_id===patient.id),estimates:(cache.estimates||[]).filter(e=>e.patient_id===patient.id)};
 const treatmentIds=new Set(patientCache.treatments.map(t=>t.id));
 patientCache['treatment-sessions']=(cache['treatment-sessions']||[]).filter(t=>treatmentIds.has(t.treatment_id));
 const props={cache:patientCache,eid,api,post,busy,entity,patientId:patient.id,token};
 const due=patientCache.invoices.reduce((total,invoice)=>total+(invoice.balance_paise||0),0);
 const content={
  'Patient Overview':<PatientOverview {...props}/>,'Patient Profile':<><PatientMedicalHistory key={eid+'-'+patient.id} api={api} eid={eid} patientId={patient.id}/><PatientProfileEditor record={patient} eid={eid} api={api} post={post} busy={busy}/></>,'Visits & Diagnosis':<Clinical {...props}/>,'Clinical Notes':<ClinicalNotes {...props}/>,'Dental Chart':<DentalChart {...props}/>,'Treatment Sessions':<TreatmentSessions {...props}/>,'Consents':<Consents {...props}/>,'Documents':<Documents {...props} token={token}/>,'Billing':<PatientBillingTabs tab={billingTab} onSelect={setBillingTab} props={props}/>,
  'Appointments':<Card><Heading title="Patient appointments"/><div className="table-wrap"><table><thead><tr><th>Date / Time</th><th>Doctor</th>{feature?.chair_ot_enabled&&<th>Chair / OT</th>}<th>Status</th><th>Reason</th></tr></thead><tbody>{patientCache.appointments.map(a=><tr key={a.id}><td>{new Date(a.start_time).toLocaleString('en-IN')}</td><td>{a.doctor_name}</td>{feature?.chair_ot_enabled&&<td>{a.resource_name||'—'}</td>}<td><span className="pill">{a.status}</span></td><td>{a.reason||'—'}</td></tr>)}</tbody></table>{!patientCache.appointments.length&&<Empty text="No appointments for this patient."/>}</div></Card>
 };
 return <div className="patient-workspace">
  <div className="patient-banner"><div className="patient-banner-main"><button type="button" className="outline patient-back" onClick={onBack}>← All Patients</button><div className="patient-identity"><div className="patient-avatar"><Users size={25}/></div><div><h2 className="patient-name-with-badges">{patient.name}<PatientBadges mask={patient.badge_mask}/></h2><div className="patient-meta"><span><b>UHID</b> {patient.uhid}</span><span><b>Phone</b> {patient.phone||'—'}</span><span><b>Entity</b> {entity?.name}</span></div></div></div></div><div className="patient-balance"><small>Outstanding balance</small><strong>{rupees(due)}</strong><small>{visits.length} visits · {patientCache.treatments.length} treatments</small></div></div>
  <div className="patient-finance-banner"><PatientFinanceCards api={api} eid={eid} pid={patient.id} onShowInvoices={()=>showBilling('Invoices')} onShowAdvance={()=>showBilling('Payments')}/></div><div className="patient-workspace-body"><nav className="patient-menu" aria-label="Selected patient sections"><div className="patient-menu-title">PATIENT DASHBOARD</div>{patientMenu.map(([label,Icon])=><button type="button" key={label} className={'patient-menu-link '+(section===label?'active':'')} onClick={()=>{if(label==='Billing'&&section!=='Billing')showBilling(patientBillingTabs[0]);else setSection(label)}} aria-current={section===label?'page':undefined}><Icon size={17}/><span>{label}</span></button>)}</nav><section className="patient-panel" aria-label={section}><div className="patient-panel-heading"><div><span className="eyebrow bread"><button onClick={onHome}>{entity?.name}</button><ChevronRight size={13}/><button onClick={onBack}>Patients</button><ChevronRight size={13}/><button onClick={()=>setSection('Patient Overview')}>{patient.uhid} / Patient Dashboard</button><ChevronRight size={13}/><span>{section}</span></span><h2>{section}</h2></div></div><div key={section+patient.id}>{content[section]}</div></section></div>
 </div>;
}

function AccountSecurity({api,onRevoked}){
 const [currentPassword,setCurrent]=useState(''),[newPassword,setNew]=useState(''),[confirm,setConfirm]=useState('');
 const [mfa,setMfa]=useState(null),[mfaSecret,setMfaSecret]=useState(''),[mfaCode,setMfaCode]=useState('');
 useEffect(()=>{api('/me/mfa').then(setMfa).catch(()=>{})},[api]);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const apply=async(e)=>{e.preventDefault();if(newPassword!==confirm){setMessage('New passwords do not match.');return}setBusy(true);setMessage('');try{await api('/me/change-password',{current_password:currentPassword,new_password:newPassword});setCurrent('');setNew('');setConfirm('');onRevoked()}catch(err){setMessage(err.message)}finally{setBusy(false)}};
 const revoke=async()=>{if(!await confirmAction('Log out all devices for this account?'))return;setBusy(true);try{await api('/me/logout-all',{});onRevoked()}catch(err){setMessage(err.message)}finally{setBusy(false)}};
 const enroll=async()=>{try{setMessage('');const x=await api('/me/mfa/enroll',{});setMfaSecret(x.secret)}catch(e){setMessage(e.message)}};
 const enableMfa=async()=>{try{await api('/me/mfa/enable',{otp:mfaCode});setMfaSecret('');setMfaCode('');onRevoked()}catch(e){setMessage(e.message)}};
 return <div className="two-col"><Card><Heading title="Change my password"/><form className="form-grid" onSubmit={apply}><Field label="Current password"><input type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrent(e.target.value)} required/></Field><Field label="New password (12+ characters, letters and numbers)"><input type="password" autoComplete="new-password" minLength={12} value={newPassword} onChange={e=>setNew(e.target.value)} required/></Field><Field label="Confirm new password"><input type="password" autoComplete="new-password" minLength={12} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></Field>{message&&<p role="alert">{message}</p>}<button className="primary" disabled={busy}>Change password and log out all sessions</button></form></Card><Card><Heading title="Active sessions"/><p className="helper">Revoke every currently active session for your account, including this device. Sign in again afterward.</p><button className="outline" onClick={revoke} disabled={busy}><LogOut size={16}/> Log out all devices</button><div style={{marginTop:24}}><Heading title="Authenticator-based MFA"/>
 <p className="helper">Status: {mfa?.enabled?'Enabled':'Not enabled'}. When enabled a 6-digit code is required at each login.</p>
 {!mfa?.enabled&&!mfaSecret&&<button className="outline" onClick={enroll}>Set up authenticator</button>}
 {mfaSecret&&<div className="form-grid"><p className="helper">Store this secret in your authenticator app. It is shown only during enrollment. Keep it confidential.</p><code style={{overflowWrap:'anywhere'}}>{mfaSecret}</code><Field label="Authenticator code"><input inputMode="numeric" maxLength={6} value={mfaCode} onChange={e=>setMfaCode(e.target.value)} /></Field><button className="primary" onClick={enableMfa}>Verify and activate MFA</button></div>}
 </div><p className="helper">Development security; a production security audit and phishing-resistant authentication strategy are still required.</p></Card></div>
}
function ActivityLog({api,eid}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[offset,setOffset]=useState(0);
 useEffect(()=>{let live=true;setError('');setData(null);api(`/entities/${eid}/audit-events?limit=25&offset=${offset}`).then(x=>{if(live)setData(x)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[api,eid,offset]);
 return <Card><Heading title="Entity activity log"/><p className="helper">Visible only to administrators of this entity. Entries are scoped to the selected entity.</p>{error&&<p role="alert" className="alert danger">{error}</p>}<div className="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Record</th></tr></thead><tbody>{(data?.events||[]).map(e=><tr key={e.id}><td>{new Date(e.at).toLocaleString('en-IN')}</td><td>{e.actor}</td><td>{e.action.replaceAll('_',' ')}</td><td>{e.object_type} #{e.object_id??'—'}</td></tr>)}</tbody></table></div>{data&&!data.events.length&&<p className="helper">No recorded activity.</p>}<div className="rd-pagination"><button type="button" className="outline" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-25))}>‹ Previous</button><span>Page {Math.floor(offset/25)+1} of {Math.max(1,Math.ceil((data?.total||0)/25))}</span><button type="button" className="outline" disabled={!data||offset+25>=data.total} onClick={()=>setOffset(offset+25)}>Next ›</button></div></Card>
}

function Login({onLogin,error}){const[user,setUser]=useState('admin'),[pw,setPw]=useState(''),[otp,setOtp]=useState('');return <div className="login-bg"><form className="login-card" onSubmit={e=>{e.preventDefault();onLogin(user,pw,otp)}}><div className="login-mark">✦</div><div className="login-brand">RAJAN <span>Dental</span></div><h1>Welcome back</h1><p>Sign in to your clinic workspace</p>{error&&<div className="alert danger">{error}</div>}<label>Username<input autoComplete="username" value={user} onChange={e=>setUser(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={pw} onChange={e=>setPw(e.target.value)} required/></label><label>Authenticator code (when MFA enabled)<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value)} placeholder="6-digit code" /></label><button className="primary" type="submit">Sign in <ArrowRight size={17}/></button><small>Development build. Admin password is set during backend bootstrap.</small></form></div>}

function Drawer({title,open,onClose,children,className='',dismissOnBackdrop=true,repeatEntry=false,feedbackKey}){
 useEffect(()=>{if(!open)return;const key=e=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[open,onClose]);
 if(!open)return null;
 return <div className="drawer-backdrop" onMouseDown={e=>{if(dismissOnBackdrop&&!repeatEntry&&e.target===e.currentTarget)onClose()}}><aside className={'entry-drawer '+className} role="dialog" aria-modal="true" aria-label={title}><div className="drawer-heading"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close form"><X size={22}/></button></div>{repeatEntry?<RepeatEntryContent feedbackKey={feedbackKey}>{children}</RepeatEntryContent>:children}</aside></div>;
}
function NewAction({children,onClick}){return <button className="primary new-action" type="button" onClick={onClick}><Plus size={16}/>{children}</button>}

function Card({children,className=''}){return <div className={'card '+className}>{children}</div>}
function Stat({label,value,icon:Icon,tone='peach',hint=''}){return <div className={'stat '+tone}><div className="stat-top"><Icon size={24}/><span>{label}</span></div><strong>{value}</strong>{hint&&<small>{hint}</small>}</div>}
function Empty({text='No records found yet.'}){return <div className="empty">{text}</div>}
function Heading({title,action}){return <div className="section-head"><h2>{title}</h2>{action}</div>}
function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function PatientOptions({patients}){return <><option value="">Choose patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.uhid} · {displayLabel(p.name)}</option>)}</>}
function DoctorOptions({doctors}){return <><option value="">Choose doctor</option>{doctors.map(p=><option key={p.id} value={p.id}>{displayLabel(p.name)}</option>)}</>}
function patientRowProps(a,openPatient,fallback){
 const open=()=>a.patient_id?openPatient(a.patient_id):(fallback?fallback():openPatient(null));
 return {className:'patient-open-row',role:'link',tabIndex:0,
  'aria-label':a.patient_id?`Open ${a.patient_name||'patient'} dashboard`:`View registration for ${a.patient_name||'patient'}`,
  onClick:open,onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}};
}
function Dashboard({cache,go,openPatient,feature,entity}){
 const d=cache.dashboard||{};
 const appointments=cache.appointments||[];
 const patients=cache.patients||[];
 const invoices=cache.invoices||[];
 const today=new Date().toLocaleDateString('en-CA');
 const localDate=value=>value?new Date(value).toLocaleDateString('en-CA'):'';
 const todayAppointments=appointments.filter(a=>localDate(a.start_time)===today);
 const todaysAppointments=todayAppointments;
 const recentPatients=[...patients].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,3);
 const dueInvoices=invoices.filter(i=>Number(i.balance_paise||0)>0);
 const totalDue=dueInvoices.reduce((sum,i)=>sum+Number(i.balance_paise||0),0);
 const activeDoctors=[...new Set(todayAppointments.map(a=>a.doctor_name).filter(Boolean))].slice(0,4);
 const fmtTime=value=>new Date(value).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
 return <div className="rd-dashboard" aria-label="Clinic dashboard">
  <div className="stats-grid rd-dashboard-kpis">
   <Stat label="Appointments" value={d.appointments||0} icon={CalendarDays}/>
   <Stat label="Registered Patients" value={d.patients||0} icon={Users}/>
   <Stat label="Visits" value={d.visits||0} icon={Stethoscope}/>
   <Stat label="Collections" value={rupees(d.receipts_paise||0)} icon={Wallet}/>
  </div>
  <div className="rd-dashboard-middle">
   <Card className="rd-dashboard-appointments"><Heading title={`Today's Appointments (${todayAppointments.length})`} action={<button className="link" onClick={()=>go('Appointments')}>View all <ArrowRight size={16}/></button>}/>
    <div className="table-wrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Status</th></tr></thead><tbody>{todaysAppointments.slice(0,7).map(a=><tr key={a.id} {...patientRowProps(a,openPatient,()=>go('Patients'))}><td>{fmtTime(a.start_time)}</td><td>{a.patient_name||'Pending registration'}</td><td>{a.doctor_name||'—'}</td><td><span className="pill">{a.status||'Booked'}</span></td></tr>)}</tbody></table>{!todaysAppointments.length&&<Empty text="No appointments scheduled for today."/>}</div>
   </Card>
   <Card className="rd-dashboard-doctors"><Heading title="Today's Doctor Schedule" action={<button className="link" onClick={()=>go('Doctor')}>View all <ArrowRight size={16}/></button>}/>
    <div className="rd-doctor-list">{activeDoctors.map(name=>{const scheduled=todayAppointments.filter(a=>a.doctor_name===name).sort((x,y)=>String(x.start_time).localeCompare(String(y.start_time)));return <div className="rd-doctor-card" key={name}><div className="rd-doctor-title"><span className="rd-doctor-icon"><Stethoscope size={18}/></span><strong>{name}</strong><span className="pill">{scheduled.length} appts</span></div><div className="rd-doctor-slots">{scheduled.slice(0,3).map(a=><button key={a.id} type="button" onClick={()=>a.patient_id?openPatient(a.patient_id):go('Appointments')}><span>{fmtTime(a.start_time)}</span><span>{a.patient_name||a.reason||'Appointment'}</span></button>)}</div></div>})}{!activeDoctors.length&&<Empty text="No doctor appointments scheduled today."/>}</div>
   </Card>
   <Card className="rd-dashboard-quick"><Heading title="Quick Actions"/><div className="rd-quick-list">{[['New Patient','Patients',Users],['Appointments','Appointments',CalendarDays],['Create Invoice','Billing',ReceiptText],['Record Payment','Payments',Wallet]].map(([name,to,Icon])=><button key={name} type="button" onClick={()=>go(to)}><span className="rd-quick-icon"><Icon size={20}/></span><span>{name}</span><ChevronRight size={16}/></button>)}</div></Card>
  </div>
  <div className="rd-dashboard-bottom">
    <Card className="rd-dashboard-recent"><Heading title="Recent Patients" action={<button className="link" onClick={()=>go('Patients')}>View all <ArrowRight size={16}/></button>}/><div className="rd-patient-list">{recentPatients.map(p=><button className="rd-patient-chip" type="button" key={p.id} onClick={()=>openPatient(p.id)}><span className="rd-patient-avatar">{String(p.name||'P').slice(0,1).toUpperCase()}</span><span><strong>{displayLabel(p.name)}</strong><small>{p.uhid||'Pending UHID'}</small></span><ChevronRight size={16}/></button>)}{!recentPatients.length&&<Empty text="No registered patients yet."/>}</div></Card>
    <button className="card rd-dashboard-summary" type="button" onClick={()=>go('Billing')}><span className="rd-summary-icon"><ReceiptText size={25}/></span><span><strong>Pending Invoices</strong><b>{rupees(totalDue)}</b><small>{dueInvoices.length} outstanding invoices</small></span><ChevronRight size={20}/></button>
    <button className="card rd-dashboard-summary" type="button" onClick={()=>go('Payments')}><span className="rd-summary-icon"><Wallet size={25}/></span><span><strong>Payments & Advances</strong><b>View records</b><small>Open advance management</small></span><ChevronRight size={20}/></button>
  </div>
 </div>;
}

function Entities({entities,isSuper,post,busy,eid,api,feature,onFeaturesChanged}){const [entityOpen,setEntityOpen]=useState(false);const [f,setF]=useState({name:'',code:'',kind:'clinic',chairs:0,ots:0});return <div><div className="patient-action-bar">{isSuper&&<NewAction onClick={()=>setEntityOpen(true)}>New Entity</NewAction>}</div><Card><Heading title="Your entities"/><div className="entity-list">{entities.map(e=><div className="entity-row" key={e.id}><span className="entity-emblem"><Building2 size={21}/></span><div><b>{e.name}</b><small>{e.code} · {e.kind} · {e.chairs} chairs · {e.ots} OTs</small></div><span className="pill green">Active</span></div>)}</div><p className="helper">Separate patient identities, clinical histories, invoice sequences, receipts, and appointment resources. Switching entities does not merge records.</p></Card>{isSuper&&<Card><Heading title="Super Admin · Feature settings"/><p className="helper">Control optional chair and operation theatre functionality for the current entity. Disabled by default; existing data is preserved.</p><label className="feature-toggle"><input type="checkbox" checked={!!feature?.chair_ot_enabled} onChange={async e=>{const next=e.target.checked;await api(`/entities/${eid}/features`,{chair_ot_enabled:next},'PUT');onFeaturesChanged?.()}}/> Enable Chair & OT features for this entity</label></Card>}<Drawer repeatEntry open={entityOpen} title="New Independent Entity" onClose={()=>setEntityOpen(false)}><Card>{!isSuper?<Empty text="Only a super administrator can create a new entity."/>:<form onSubmit={async e=>{e.preventDefault();let r=await post('/entities',f);if(r){setF({name:'',code:'',kind:'clinic',chairs:0,ots:0})}}} className="form-grid"><Field label="Entity name"><input required value={f.name} onChange={e=>setF({...f,name:sentenceCase(e.target.value)})} placeholder="Example: Rajan Dental – Branch 2"/></Field><Field label="Unique prefix (2–12 characters)"><input required value={f.code} maxLength={12} onChange={e=>setF({...f,code:e.target.value.toUpperCase()})} placeholder="RD2"/></Field><Field label="Entity type"><select value={f.kind} onChange={e=>setF({...f,kind:e.target.value})}><option value="clinic">Dental clinic</option><option value="trust">Charity trust</option><option value="other">Other</option></select></Field><div className="inline-2"><Field label="Chairs"><input type="number" min="0" max="100" value={f.chairs} onChange={e=>setF({...f,chairs:Number(e.target.value)})}/></Field><Field label="OTs"><input type="number" min="0" max="30" value={f.ots} onChange={e=>setF({...f,ots:Number(e.target.value)})}/></Field></div><button disabled={busy} className="primary"><Plus size={17}/> Create independent entity</button><p className="helper">Creates dedicated chairs/OTs and independent identifiers. Access is granted to the creating administrator only; assign other users explicitly.</p></form>}</Card></Drawer></div>}
const emptyPatientProfile={name:'',phone:'',email:'',dob:'',notes:''};
function profileFields(record){return {name:record?.name||'',phone:record?.phone||'',email:record?.email||'',dob:record?.dob||'',notes:record?.notes||''}}
function PatientProfileFields({value,onChange}){
 return <div className="form-grid">
  <Field label="Full name"><input required maxLength={120} value={value.name} autoCapitalize="sentences" onChange={e=>onChange({...value,name:sentenceCase(e.target.value)})}/></Field>
  <div className="inline-2"><Field label="Mobile number"><input inputMode="tel" autoComplete="tel" value={value.phone} onChange={e=>onChange({...value,phone:e.target.value})}/></Field><Field label="Email address"><input type="email" autoComplete="email" maxLength={254} value={value.email} onChange={e=>onChange({...value,email:e.target.value})}/></Field></div>
  <Field label="Date of birth"><input type="date" value={value.dob} onChange={e=>onChange({...value,dob:e.target.value})}/></Field>
  <Field label="Patient remarks"><textarea rows={3} maxLength={5000} value={value.notes} onChange={e=>onChange({...value,notes:e.target.value})}/></Field>
 </div>;
}
function usePatientMatches(api,eid,profile,excludeRegistrationId=null,excludePatientId=null,enabled=true){
 const [matches,setMatches]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const phone=(profile.phone||'').replace(/\D/g,''),email=(profile.email||'').trim();
  if(!enabled||((!phone||phone.length<7)&&(!email||!email.includes('@')))){setMatches([]);setError('');setLoading(false);return}
  let active=true;setLoading(true);setError('');
  const timer=setTimeout(()=>{const qs=new URLSearchParams({phone,email});if(excludeRegistrationId)qs.set('exclude_registration_id',excludeRegistrationId);if(excludePatientId)qs.set('exclude_patient_id',excludePatientId);
   api(`/entities/${eid}/patient-duplicate-check?${qs}`).then(r=>{if(active)setMatches(r.matches||[])}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
  },350);
  return()=>{active=false;clearTimeout(timer)};
 },[api,eid,profile.phone,profile.email,excludeRegistrationId,excludePatientId,enabled,attempt]);
 return {matches,setMatches,loading,error,retry:()=>setAttempt(value=>value+1)};
}
function PatientDuplicateWarning({matches,loading,error,retry,onUseExisting,onEditPending,acknowledged,onAcknowledge}){
 if(!matches.length&&!loading&&!error)return null;
 return <div className="patient-duplicate-alert" role="status"><strong><ShieldCheck size={17}/> Duplicate patient check</strong>
 {loading&&<small>Checking mobile and email within this entity…</small>}{error&&<small>{error} {retry&&<button type="button" className="outline" onClick={retry}>Retry Duplicate Check</button>}</small>}
 {!!matches.length&&<><p>A matching phone number or email already exists. Confirm identity before using or creating a patient record.</p><div className="rd-duplicate-matches">{matches.map(m=><div className="rd-duplicate-match" key={m.record_type+m.id}>
 <span><b>{m.name}</b><small>{m.record_type} · {m.uhid} · Matched {m.matched_on.join(' and ')}</small></span>
 {m.record_type==='Patient'&&onUseExisting&&<button type="button" className="outline" onClick={()=>onUseExisting(m.id)}>Use Existing</button>}
 {m.record_type==='Temporary Registration'&&onEditPending&&<button type="button" className="outline" onClick={()=>onEditPending(m.id)}>Open Registration</button>}
 </div>)}</div>
 <label className="rd-acknowledge"><input type="checkbox" checked={acknowledged} onChange={e=>onAcknowledge(e.target.checked)}/> Create or retain a separate record after verifying that this is a different patient</label></>}
 </div>;
}
function PatientProfileEditor({record,eid,api,post,busy}){
 const [profile,setProfile]=useState(()=>profileFields(record)),[ack,setAck]=useState(false);
 const savedBadgeMask=record.badge_mask??0;
 const [badgeMask,setBadgeMask]=useState(savedBadgeMask);
 useEffect(()=>{setProfile(profileFields(record));setAck(false)},[record.id,eid,record.name,record.phone,record.email,record.dob,record.notes]);
 useEffect(()=>setBadgeMask(savedBadgeMask),[record.id,eid,savedBadgeMask]);
 const contactChanged=(profile.phone||'').replace(/\D/g,'')!==(record.phone||'').replace(/\D/g,'')||(profile.email||'').trim().toLowerCase()!==(record.email||'').trim().toLowerCase();
 const {matches,loading,error,retry}=usePatientMatches(api,eid,profile,null,record.id,contactChanged);
 return <Card><Heading title="Patient Profile"/><p className="helper">Patient information is editable independently of clinical notes and financial records. Changes are audited.</p>
 <form className="form-grid" onSubmit={async e=>{e.preventDefault();if(loading||matches.length&&!ack)return;const r=await post(`/entities/${eid}/patients/${record.id}/profile`,{...profile,dob:profile.dob||null,duplicate_acknowledged:ack,...(badgeMask!==savedBadgeMask?{badges:selectedPatientBadges(badgeMask)}:{})},'PUT');if(r)setAck(false)}}>
 <p className="helper"><b>Permanent UHID:</b> {record.uhid} (cannot be edited)</p><PatientProfileFields value={profile} onChange={v=>{setProfile(v);setAck(false)}}/>
 <PatientBadgePicker mask={badgeMask} onChange={setBadgeMask} disabled={busy}/>
 <PatientDuplicateWarning {...{matches,loading,error,retry}} acknowledged={ack} onAcknowledge={setAck}/>
 <div className="rd-form-actions"><button type="submit" className="primary" disabled={busy||loading||matches.length>0&&!ack}><Save size={16}/> Save Profile</button></div></form></Card>;
}
function scheduledOpeningHours(cache,doctorId,date){
 const day=new Date(date+'T12:00:00+05:30');
 const weekday=(day.getUTCDay()+6)%7,monthDay=Number(date.slice(-2));
 return [...(cache['doctor-slots']||[]).filter(slot=>slot.doctor_id===doctorId&&slot.weekday===weekday&&slot.active),
   ...(cache['doctor-slots/monthly']||[]).filter(slot=>slot.doctor_id===doctorId&&slot.month_day===monthDay&&slot.active)]
  .sort((a,b)=>a.start_minute-b.start_minute);
}
const appointmentToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

function RegistrationAppointmentFields({cache,booking,onChange}){
 const doctors=cache.doctors||[],rules=cache['doctor-booking-rules']||[];
 const selectedDoctor=Number(booking.doctor_id),date=booking.date,duration=Number(booking.duration)||30;
 const scheduleRules=rules.find(r=>r.doctor_id===selectedDoctor);
 const scheduled=scheduledOpeningHours(cache,selectedDoctor,date);
 const openings=scheduled.length?scheduled:(!scheduleRules?.enforce_slots?[{start_minute:9*60,end_minute:17*60}]:[]);
 const occupied=cache.appointments||[],blocks=cache['doctor-time-off']||[];
 const options=[];
 if(date&&selectedDoctor){for(const slot of openings){for(let minute=slot.start_minute;minute+duration<=slot.end_minute;minute+=15){
  const hh=String(Math.floor(minute/60)).padStart(2,'0'),mm=String(minute%60).padStart(2,'0'),value=`${hh}:${mm}`;
  const start=new Date(`${date}T${value}:00+05:30`).getTime(),end=start+duration*60000;
  if(blocks.some(b=>b.doctor_id===selectedDoctor&&start<Date.parse(b.end_time)&&end>Date.parse(b.start_time)))continue;
  if(!scheduleRules?.allow_multiple_appointments&&occupied.some(a=>a.doctor_id===selectedDoctor&&!['cancelled','no_show'].includes(a.status)&&start<Date.parse(a.end_time)&&end>Date.parse(a.start_time)))continue;
  if(!options.some(x=>x.value===value))options.push({value,label:new Date(start).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'})});
 }}}
 options.sort((a,b)=>a.value.localeCompare(b.value));
 return <div className="rd-registration-booking-fields">
  <div className="inline-2"><Field label="Doctor"><select required value={booking.doctor_id} onChange={e=>onChange({...booking,doctor_id:e.target.value,time:''})}><option value="">Choose doctor</option>{doctors.map(d=><option key={d.id} value={d.id}>{displayLabel(d.name)}</option>)}</select></Field><Field label="Appointment date"><input required type="date" min={appointmentToday()} value={booking.date} onChange={e=>onChange({...booking,date:e.target.value,time:''})}/></Field></div>
  <div className="inline-2"><Field label="Duration (minutes)"><input type="number" min="5" max="240" step="5" required value={booking.duration} onChange={e=>onChange({...booking,duration:e.target.value,time:''})}/></Field><Field label="Available time"><select required value={booking.time} onChange={e=>onChange({...booking,time:e.target.value})}><option value="">Select time</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field></div>
  <Field label="Reason for appointment"><input required maxLength={1000} value={booking.reason} onChange={e=>onChange({...booking,reason:e.target.value})} placeholder="e.g. Consultation, tooth pain, review"/></Field>
  {!doctors.length&&<p className="helper">Add an active doctor before booking an appointment.</p>}
  {!!doctors.length&&selectedDoctor&&!options.length&&<p className="helper" role="status">No available times for the selected doctor, date and duration. Choose another date or doctor.</p>}
  {selectedDoctor&&options.length>0&&<p className="helper">Available times are preliminary; booking also checks doctor schedules, leave and other clinic conflicts before saving.</p>}
 </div>;
}
function Patients({cache,eid,entity,username,api,post,busy,search,setSearch,openPatient,onHome}){
 const [directoryPage,setDirectoryPage]=useState(0),[searchResult,setSearchResult]=useState(null);
 const [searchAttempt,setSearchAttempt]=useState(0);
 const query=search.trim();
 const cachedPatients=cache.patients;
 const activeResult=searchResult?.eid===eid&&searchResult.query===query?searchResult:null;
 useEffect(()=>{
  let active=true;
  const timer=setTimeout(()=>{
   api('/entities/'+eid+'/patient-directory-search?'+new URLSearchParams({q:query}))
    .then(data=>{if(active)setSearchResult({eid,query,data})})
    .catch(error=>{if(active)setSearchResult({eid,query,error:error.message})});
  },query?250:0);
  return()=>{active=false;clearTimeout(timer)};
 },[api,eid,query,searchAttempt,cachedPatients]);
 const patients=activeResult?.data?.patients||[];
 const pageSize=10,pageCount=Math.max(1,Math.ceil(patients.length/pageSize));
 const currentPage=Math.min(directoryPage,pageCount-1);
 const visiblePatients=patients.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 useEffect(()=>setDirectoryPage(0),[query,eid]);
 return <>
  <div className="rd-list-page-head">
   <div><div className="eyebrow bread"><button type="button" onClick={onHome}>{entity?.name}</button></div><h1>Patient Search</h1></div>
   <PatientRegistrationEntry {...{cache,eid,username,api,post,busy,openPatient}}/>
  </div>
  <section className="rd-patient-directory" aria-label="Patient Search">
   <div className="rd-patient-searchbar"><label className="rd-patient-search" htmlFor="patient-directory-search"><Search size={18}/><input id="patient-directory-search" type="search" autoComplete="off" aria-label="Search by UHID, Temporary ID, name, mobile or email" placeholder="Search by name, UHID, Temp ID, mobile or email" value={search} onChange={event=>setSearch(event.target.value)}/></label>{search&&<button type="button" className="outline rd-patient-search-reset" onClick={()=>setSearch('')}>Clear</button>}</div>
   {activeResult?.error?<Card><p role="alert">Patient search failed. {activeResult.error}</p><button type="button" className="outline" onClick={()=>{setSearchResult(null);setSearchAttempt(attempt=>attempt+1)}}>Retry Search</button></Card>:
   <Card className="rd-directory-list">{visiblePatients.map(patient=>{
    const age=appointmentAge(patient.dob),initials=patient.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
    const meta=[patient.dob&&new Date(patient.dob+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}),patient.phone,patient.email,patient.area].filter(Boolean);
    return <button type="button" key={patient.id} className="rd-directory-patient" onClick={()=>openPatient(patient.id)} aria-label={'Open patient dashboard for '+patient.name}>
     <span className="rd-directory-avatar" aria-hidden="true">{initials}</span>
     <span className="rd-directory-details"><span className="rd-directory-name"><strong className="patient-name-with-badges">{displayLabel(patient.name)}<PatientBadges mask={patient.badge_mask}/></strong><span>{[patient.gender,age!==null&&age+' yrs'].filter(Boolean).join(' · ')}</span></span>
      {meta.length>0&&<span className="rd-directory-meta">{meta.map((item,index)=><span key={index}>{item}</span>)}</span>}
     </span>
     <span className="rd-directory-id">{patient.uhid}</span><ChevronRight size={15} className="rd-directory-arrow" aria-hidden="true"/>
    </button>;
   })}
   {!patients.length&&<Empty text={!activeResult?'Loading patients…':query?'No matching patients.':'No patients registered yet.'}/>}
   {patients.length>0&&<div className="rd-pagination rd-directory-footer"><span>Showing {currentPage*pageSize+1}–{Math.min((currentPage+1)*pageSize,patients.length)} of {patients.length}{patients.length===100?' results':' patients'}</span>{pageCount>1&&<>
    <button type="button" className="outline" disabled={currentPage===0} onClick={()=>setDirectoryPage(currentPage-1)}>‹ Previous</button>
    <button type="button" className="outline" disabled={currentPage+1>=pageCount} onClick={()=>setDirectoryPage(currentPage+1)}>Next ›</button>
   </>}</div>}
   </Card>}
  </section>
 </>;
}
function PatientRegistrationEntry({cache,eid,username,api,post,busy,openPatient,registrationId,onClose}){
 const [createOpen,setCreateOpen]=useState(!!registrationId),[editingReg,setEditingReg]=useState(registrationId?{id:registrationId}:null),[f,setF]=useState(emptyPatientProfile),[ack,setAck]=useState(false);
 const [intakeRecord,setIntakeRecord]=useState(null),[intakeLoadError,setIntakeLoadError]=useState('');
 const [intakeLoadAttempt,setIntakeLoadAttempt]=useState(0);
 const [formError,setFormError]=useState('');
 const [bookDuringRegistration,setBookDuringRegistration]=useState(false),[booking,setBooking]=useState({doctor_id:'',date:appointmentToday(),time:'',duration:30,reason:''});
 const contactChanged=!editingReg||(f.phone||'').replace(/\D/g,'')!==(editingReg.phone||'').replace(/\D/g,'')||(f.email||'').trim().toLowerCase()!==(editingReg.email||'').trim().toLowerCase();
 const {matches,loading,error,retry}=usePatientMatches(api,eid,f,editingReg?.id,null,contactChanged);
 const editingId=editingReg?.id;
 useEffect(()=>{
  if(!createOpen||!editingId)return;
  let active=true;
  api('/entities/'+eid+'/registrations/'+editingId).then(record=>{
   if(!active)return;
   setEditingReg(record);
   setF({...profileFields(record),...(record.intake?{intake:restoreRegistrationIntake(record.intake)}:{})});
   setIntakeRecord(record);
  }).catch(error=>{if(active)setIntakeLoadError(error.message)});
  return()=>{active=false};
 },[api,eid,editingId,createOpen,intakeLoadAttempt]);
 const openRegistration=registration=>{
  setEditingReg(registration);setF(profileFields(registration));setAck(false);setFormError('');
  setIntakeRecord(null);setIntakeLoadError('');setIntakeLoadAttempt(attempt=>attempt+1);setCreateOpen(true);
 };
 const [intakeRevision,setIntakeRevision]=useState(0);
 const startNew=()=>{setIntakeRevision(value=>value+1);setEditingReg(null);setF(emptyPatientProfile);setAck(false);setFormError('');setBookDuringRegistration(false);setBooking({doctor_id:'',date:appointmentToday(),time:'',duration:30,reason:''});setCreateOpen(true)};
 const closeRegistration=()=>{setCreateOpen(false);onClose?.()};
 const editMatchingRegistration=id=>openRegistration({id});
 return <>
 {!registrationId&&<div className="patient-action-bar"><NewAction onClick={startNew}>New Patient</NewAction></div>}
 <Drawer repeatEntry={!editingReg} open={createOpen} className={!editingReg||intakeRecord?.intake?'rd-intake-drawer':''} title={editingReg?'Review & Edit Temporary Patient Profile':'New Patient · Temporary Registration'} onClose={closeRegistration}><Card>
 <Heading title={editingReg?(editingReg.temp_id?'Edit '+editingReg.temp_id:'Saved registration'):'New patient registration'}/><p className="helper">{editingReg?'Verify the patient details before check-in.':'Fields marked * are required. RDICM assigns the permanent UHID at check-in.'}</p>
 {formError&&<div className="alert danger" role="alert">{formError}</div>}
 {editingReg&&!intakeRecord?(intakeLoadError?<><p className="alert danger" role="alert">{intakeLoadError}</p><button type="button" className="outline" onClick={()=>{setIntakeLoadError('');setIntakeLoadAttempt(attempt=>attempt+1)}}>Retry Loading Registration</button></>:<p role="status">Loading saved registration…</p>):
 <form className="form-grid" onSubmit={async e=>{
  e.preventDefault();setFormError('');if(loading||error||matches.length&&!ack){setFormError('Choose an existing patient or confirm this is a different patient.');return}
  const path=editingReg?`/entities/${eid}/registrations/${editingReg.id}`:`/entities/${eid}/registrations`;
  const payload=editingReg&&!intakeRecord?.intake?{...f,dob:f.dob||null,duplicate_acknowledged:ack}:registrationPayload(f,ack);
  if(editingReg&&intakeRecord?.intake)payload.intake_version=intakeRecord.intake_version;
  let r;
  if(bookDuringRegistration&&!editingReg){
   if(!booking.doctor_id||!booking.date||!booking.time||!booking.reason.trim()||Number(booking.duration)<5||Number(booking.duration)>240){setFormError('Select a doctor, available time, valid duration and appointment reason.');return}
   const start=new Date(`${booking.date}T${booking.time}:00+05:30`);
   if(!Number.isFinite(start.getTime())){setFormError('Please select a valid appointment date and time.');return}
   const end=new Date(start.getTime()+Number(booking.duration)*60000);
   r=await post(`/entities/${eid}/registrations/book-appointment`,{registration:payload,appointment:{doctor_id:Number(booking.doctor_id),start_time:start.toISOString(),end_time:end.toISOString(),reason:booking.reason.trim()}});
  }else{
   r=await post(path,payload,editingReg?'PUT':'POST',editingReg?setFormError:undefined);
  }
  if(r){if(editingReg){closeRegistration();setEditingReg(null)}else startNew()}
 }}>
 {editingReg&&!intakeRecord?.intake?<><PatientProfileFields value={f} onChange={v=>{setF(v);setAck(false)}}/>
 <PatientDuplicateWarning {...{matches,loading,error,retry}} acknowledged={ack} onAcknowledge={setAck} onUseExisting={id=>{closeRegistration();openPatient(id)}} onEditPending={editMatchingRegistration}/>
 <div className="rd-form-actions"><button className="primary" type="submit" disabled={busy||loading||!!error||matches.length>0&&!ack}><Save size={16}/>Save &amp; Confirm Profile</button></div></>:
 <RegistrationIntakeFields key={editingReg?editingReg.id:intakeRevision} value={f} doctors={cache.doctors||[]} username={editingReg?intakeRecord?.recorded_by_username:username} consentReadOnly={!!editingReg} onChange={v=>{setF(v);setAck(false)}}>
 <PatientDuplicateWarning {...{matches,loading,error,retry}} acknowledged={ack} onAcknowledge={setAck} onUseExisting={id=>{closeRegistration();openPatient(id)}} onEditPending={editMatchingRegistration}/>
 {!editingReg&&<section className="rd-registration-booking"><label className="rd-register-book-checkbox"><input type="checkbox" checked={bookDuringRegistration} onChange={e=>setBookDuringRegistration(e.target.checked)}/><span>Book Appointment Along With Registration</span></label>{bookDuringRegistration&&<RegistrationAppointmentFields cache={cache} booking={booking} onChange={setBooking}/>}</section>}
 <div className="rd-form-actions"><button className="primary" type="submit" disabled={busy||loading||!!error||matches.length>0&&!ack||(bookDuringRegistration&&!editingReg&&(!booking.doctor_id||!booking.time||!booking.reason.trim()))}><Save size={16}/>{editingReg?'Save & Confirm Profile':bookDuringRegistration?'Register & Book Appointment':'Register Temporary Patient'}</button></div>
 </RegistrationIntakeFields>}
 </form>}</Card></Drawer>
 </>;
}
function DoctorMultiPicker({doctors,selected,onToggle}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),ref=useRef(null);
 useEffect(()=>{if(!open)return;const outside=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false)};const escape=e=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[open]);
 const filtered=doctors.filter(d=>d.name.toLowerCase().includes(query.toLowerCase()));
 return <div className="rd-multi-doctor" ref={ref}><label className="rd-multi-doctor-label">Search / Select Doctors</label><button type="button" className="rd-multi-doctor-trigger" aria-expanded={open} aria-haspopup="listbox" onClick={()=>setOpen(x=>!x)}><span>{selected.length?`${selected.length} doctor${selected.length===1?'':'s'} selected`:'Choose doctors'}</span>{open?<ChevronUp size={20} color="#a64b20" aria-hidden="true"/>:<ChevronDown size={20} color="#a64b20" aria-hidden="true"/>}</button>{open&&<div className="rd-multi-doctor-panel"><input type="search" autoFocus placeholder="Search doctor name…" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search doctors"/><div role="listbox" aria-multiselectable="true" className="rd-multi-doctor-options">{filtered.map(d=><label key={d.id} className="rd-multi-doctor-option"><input type="checkbox" checked={selected.includes(d.id)} onChange={()=>onToggle(d.id)}/><span>{displayLabel(d.name)}</span></label>)}{!filtered.length&&<p className="helper">No matching doctors.</p>}</div><div className="rd-multi-doctor-footer"><button type="button" className="outline" onClick={()=>setOpen(false)}>Done</button></div></div>}</div>
}
const bookingMinutes=t=>/^\d{2}:\d{2}$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3,5)):NaN;
const bookingEnd=(time,duration)=>{const n=bookingMinutes(time)+Number(duration);return duration!==''&&Number.isInteger(n)&&n>=0&&n<1440?String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'):''};
function Appointments({cache,eid,entity,username,api,post,busy,openPatient,onHome,feature}){
 const doctors=cache.doctors||[],resources=cache.resources||[];
 const [appointmentOpen,setAppointmentOpen]=useState(false),[reviewRegistrationId,setReviewRegistrationId]=useState(null);
 const appointmentViews=['List','Day','Week','Month'];
 const [view,setView]=useState(appointmentViews[0]);
 const [patientSearch,setPatientSearch]=useState(''),[patientMatches,setPatientMatches]=useState([]),[chosenPatient,setChosenPatient]=useState(null),[patientSearchOpen,setPatientSearchOpen]=useState(false);
 const [chosenDoctors,setChosenDoctors]=useState([]),[bookingRows,setBookingRows]=useState({}),[formError,setFormError]=useState('');
 const [newPatientOpen,setNewPatientOpen]=useState(false),[newProfile,setNewProfile]=useState(emptyPatientProfile),[newAck,setNewAck]=useState(false),[newError,setNewError]=useState('');
 const duplicate=usePatientMatches(api,eid,newProfile,null,null,appointmentOpen&&newPatientOpen);
 const selectBookingPatient=p=>{setChosenPatient(p);setPatientSearch(p.name+' · '+p.identifier);setPatientSearchOpen(false);setNewPatientOpen(false);setNewError('')};
 const useDuplicate=(id,type)=>{const m=duplicate.matches.find(x=>x.id===id&&x.record_type===(type==='patient'?'Patient':'Temporary Registration'));if(m)selectBookingPatient({id:m.id,type,name:m.name,identifier:m.uhid})};
 const registerBookingPatient=async e=>{e.preventDefault();setNewError('');if(duplicate.loading||duplicate.error||duplicate.matches.length&&!newAck)return;const result=await post(`/entities/${eid}/registrations`,registrationPayload(newProfile,newAck));if(result?.id&&result.temp_id){selectBookingPatient({id:result.id,type:'registration',name:newProfile.name.trim(),identifier:result.temp_id});setNewProfile(emptyPatientProfile);setNewAck(false)}else setNewError('Registration was not saved. Check the error and try again.')};
 useEffect(()=>{if(!appointmentOpen||patientSearch.trim().length<2){setPatientMatches([]);return}let alive=true;const handle=setTimeout(()=>{api(`/entities/${eid}/appointment-patient-search?q=${encodeURIComponent(patientSearch.trim())}`).then(v=>{if(alive)setPatientMatches(v)}).catch(e=>{if(alive)setFormError(e.message)})},200);return()=>{alive=false;clearTimeout(handle)}},[appointmentOpen,patientSearch,api,eid]);
 const toggleDoctor=id=>{setChosenDoctors(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);setBookingRows(rows=>({...rows,[id]:rows[id]||{date:appointmentToday(),time:'09:00',duration:30,reason:'',resource_id:''}}))};
 const updateRow=(id,field,value)=>setBookingRows(old=>({...old,[id]:{...old[id],[field]:value}}));
 const updateEnd=(id,value)=>setBookingRows(old=>({...old,[id]:{...old[id],duration:value?bookingMinutes(value)-bookingMinutes(old[id].time):''}}));
 const reset=()=>{setPatientSearch('');setPatientMatches([]);setChosenPatient(null);setChosenDoctors([]);setBookingRows({});setFormError('');setPatientSearchOpen(false);setNewPatientOpen(false);setNewProfile(emptyPatientProfile);setNewAck(false);setNewError('')};
 const submit=async e=>{e.preventDefault();setFormError('');if(!chosenPatient){setFormError('Select a patient from search results.');return}if(!chosenDoctors.length){setFormError('Select at least one doctor.');return}
  const booked=[];for(const id of chosenDoctors){const row=bookingRows[id];if(!row||!row.date||!row.time||!row.reason.trim()||!(Number.isInteger(Number(row.duration))&&Number(row.duration)>=5&&Number(row.duration)<=240&&bookingEnd(row.time,row.duration))){setFormError('Set date, time, duration and reason for every selected doctor.');return}
   const start=new Date(`${row.date}T${row.time}:00+05:30`),end=new Date(start.getTime()+Number(row.duration)*60000);if(!Number.isFinite(start.getTime())){setFormError('Invalid appointment time.');return}
   booked.push({doctor_id:Number(id),start_time:start.toISOString(),end_time:end.toISOString(),reason:row.reason.trim(),resource_id:Number(row.resource_id)||null})}
  const result=await post(`/entities/${eid}/appointments/batch`,{patient_id:chosenPatient.type==='patient'?Number(chosenPatient.id):null,registration_id:chosenPatient.type==='registration'?Number(chosenPatient.id):null,appointments:booked});if(result)reset()};
 const list=cache.appointments||[];
 return <><div className="rd-list-page-head">
  <div><div className="eyebrow bread"><button type="button" onClick={onHome}>{entity?.name}</button></div><h1>Appointments</h1></div>
  <NewAction onClick={()=>{reset();setAppointmentOpen(true)}}>New Appointment</NewAction>
 </div>
 <Drawer repeatEntry open={appointmentOpen} feedbackKey={JSON.stringify([chosenPatient?.id,chosenPatient?.type,chosenDoctors,bookingRows,newPatientOpen])} className={newPatientOpen?'rd-intake-drawer':''} title="New Appointment" onClose={()=>{setAppointmentOpen(false);setNewPatientOpen(false)}}><Card>{newPatientOpen&&<form className="form-grid rd-doctor-booking-card" onSubmit={registerBookingPatient}><Heading title="New Patient Registration"/><RegistrationIntakeFields value={newProfile} doctors={doctors} username={username} onChange={v=>{setNewProfile(v);setNewAck(false)}}><PatientDuplicateWarning {...duplicate} acknowledged={newAck} onAcknowledge={setNewAck} onUseExisting={id=>useDuplicate(id,'patient')} onEditPending={id=>useDuplicate(id,'registration')}/>{newError&&<p role="alert" className="alert danger">{newError}</p>}<div className="inline-2"><button type="button" className="outline" onClick={()=>setNewPatientOpen(false)}>Cancel</button><button type="submit" className="primary" disabled={busy||duplicate.loading||!!duplicate.error||duplicate.matches.length>0&&!newAck}>Register &amp; Select</button></div></RegistrationIntakeFields></form>}<form style={newPatientOpen?{display:"none"}:undefined} onSubmit={submit} className="form-grid rd-book-multiple"><div className="rd-patient-picker"><div style={{display:"flex",justifyContent:"flex-end",marginBottom:6}}><button type="button" className="outline" onClick={()=>{setNewProfile(emptyPatientProfile);setNewAck(false);setNewError("");setNewPatientOpen(true)}}><UserRoundPlus size={16}/> New Patient</button></div><Field label="Search Patient (UHID, Name or Phone)"><input type="search" autoComplete="off" placeholder="Type at least 2 characters…" value={patientSearch} onChange={e=>{setPatientSearch(e.target.value);setChosenPatient(null);setPatientSearchOpen(true)}} onFocus={()=>setPatientSearchOpen(true)}/></Field>{patientSearchOpen&&patientSearch.trim().length>=2&&<div className="rd-patient-matches">{patientMatches.map(p=><button type="button" key={p.type+':'+p.id} onClick={()=>{setChosenPatient(p);setPatientSearch(`${p.name} · ${p.identifier}`);setPatientSearchOpen(false)}}><strong>{displayLabel(p.name)}</strong><small>{p.identifier} · {p.phone||'No phone'} · {p.type==='registration'?'Temporary':'Permanent'}</small></button>)}{!patientMatches.length&&<p className="helper">No matching patients.</p>}</div>}{chosenPatient&&<small className="rd-book-selected">✓ {chosenPatient.name} · {chosenPatient.identifier}</small>}</div>
 <DoctorMultiPicker doctors={doctors} selected={chosenDoctors} onToggle={toggleDoctor}/>
 {chosenDoctors.map((id,index)=>{const doctor=doctors.find(d=>d.id===id),row=bookingRows[id];if(!row)return null;
 const enforced=(cache['doctor-booking-rules']||[]).some(rule=>rule.doctor_id===id&&rule.enforce_slots);
 const slots=enforced&&row.date?scheduledOpeningHours(cache,id,row.date):[];
 const times=[...new Set(slots.map(slot=>doctorTime(slot.start_minute)+'–'+doctorTime(slot.end_minute)))];
 return <section className="rd-doctor-booking-card" key={id}><div className="rd-doctor-booking-head"><strong>{index+1}. {displayLabel(doctor?.name||'Doctor')}</strong><button type="button" className="outline" onClick={()=>toggleDoctor(id)} aria-label={'Remove '+doctor?.name}>Remove</button></div><Field label="Appointment Date"><input required type="date" value={row.date} onChange={e=>updateRow(id,'date',e.target.value)}/></Field>{enforced&&row.date&&<p className="helper">{times.length?'Opening hours (IST) '+times.join(', '):'No opening hours scheduled for this date.'}</p>}<div className="inline-2"><Field label="Start Time"><input required type="time" value={row.time} onChange={e=>updateRow(id,'time',e.target.value)}/></Field><Field label="End Time"><input required type="time" value={bookingEnd(row.time,row.duration)} onChange={e=>updateEnd(id,e.target.value)}/></Field></div><div className="inline-2"><Field label="Duration (minutes)"><input required type="number" min="5" max="240" step="1" value={row.duration} onChange={e=>updateRow(id,'duration',e.target.value)}/></Field>{feature?.chair_ot_enabled&&<Field label="Chair / OT"><select value={row.resource_id} onChange={e=>updateRow(id,'resource_id',e.target.value)}><option value="">No resource</option>{resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}</div><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{[15,30,45,60,90].map(n=><button key={n} type="button" className={Number(row.duration)===n?'primary':'outline'} style={{flex:1,padding:'5px 8px',minWidth:0}} aria-pressed={Number(row.duration)===n} onClick={()=>updateRow(id,'duration',n)}>{n}m</button>)}</div>{(!bookingEnd(row.time,row.duration)||Number(row.duration)<5||Number(row.duration)>240)&&<small className="alert danger" role="alert">Choose an end time after the start on the same day, with a duration of 5–240 minutes.</small>}<Field label="Reason for Appointment"><input required value={row.reason} onChange={e=>updateRow(id,'reason',e.target.value)} placeholder="Consultation, review, treatment…"/></Field></section>})}
 {formError&&<p className="alert danger" role="alert">{formError}</p>}<p className="helper">Each doctor receives a separate appointment. All bookings are saved together only when every appointment passes availability checks.</p><button className="primary" disabled={busy||!chosenPatient||!chosenDoctors.length}><CalendarClock size={17}/> Book {chosenDoctors.length||''} Appointment{chosenDoctors.length===1?'':'s'}</button>{!doctors.length&&<p className="helper">Add a doctor first.</p>}</form></Card></Drawer><Card><Heading title="Appointment schedule" action={<div className="tabs">{appointmentViews.map(v=><button type="button" key={v} className={view===v?'active':''} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>}/><AppointmentCalendar openRegistration={setReviewRegistrationId} cache={cache} view={view} appointments={list} doctors={doctors} eid={eid} post={post} busy={busy} openPatient={openPatient} showResources={!!feature?.chair_ot_enabled} timeoff={cache['doctor-time-off']||[]}/></Card>{reviewRegistrationId&&<PatientRegistrationEntry key={reviewRegistrationId} {...{cache,eid,username,api,post,busy,openPatient}} registrationId={reviewRegistrationId} onClose={()=>setReviewRegistrationId(null)}/>}</>}
function Clinical({cache,eid,post,busy,patientId}){const [createOpen,setCreateOpen]=useState(false);const[f,setF]=useState({patient_id:String(patientId||''),doctor_id:'',complaint:'',diagnosis:'',notes:''});const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({patient_id:String(patientId||''),doctor_id:'',complaint:'',diagnosis:'',notes:''})}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Visit</NewAction></div><Drawer repeatEntry open={createOpen} title="New Visit" onClose={()=>setCreateOpen(false)}><Card><Heading title="Create clinical visit"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();await saveEntry(`/entities/${eid}/visits`,{...f,patient_id:Number(f.patient_id),doctor_id:Number(f.doctor_id)||null})}}>{!patientId&&<Field label="Patient"><select required value={f.patient_id} onChange={e=>setF({...f,patient_id:e.target.value})}><PatientOptions patients={cache.patients||[]}/></select></Field>}<Field label="Doctor"><select value={f.doctor_id} onChange={e=>setF({...f,doctor_id:e.target.value})}><DoctorOptions doctors={cache.doctors||[]}/></select></Field><Field label="Chief complaint"><textarea required value={f.complaint} onChange={e=>setF({...f,complaint:e.target.value})}/></Field><Field label="Diagnosis"><textarea value={f.diagnosis} onChange={e=>setF({...f,diagnosis:e.target.value})}/></Field><Field label="Clinical notes"><textarea rows="3" value={f.notes} onChange={e=>setF({...f,notes:e.target.value})}/></Field><button className="primary" disabled={busy}>Create visit</button></form></Card></Drawer><Card><Heading title="Recent visits"/>{(cache.visits||[]).map(v=><div key={v.id} className="entity-row"><span className="entity-emblem"><HeartPulse size={20}/></span><div><b>{v.patient_name}</b><small>{v.visit_no} · {v.complaint}</small><small>{v.diagnosis}</small></div></div>)}{!(cache.visits||[]).length&&<Empty/>}</Card></>}
function Treatments({cache,eid,post,busy}){const [createOpen,setCreateOpen]=useState(false);const[f,setF]=useState({visit_id:'',description:'',tooth:'',planned_by:'',performed_by:'',status:'planned',amount:'0'});const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({visit_id:'',description:'',tooth:'',planned_by:'',performed_by:'',status:'planned',amount:'0'})}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Treatment Plan</NewAction></div><Drawer repeatEntry open={createOpen} title="New Treatment Plan" onClose={()=>setCreateOpen(false)}><Card><Heading title="Add treatment plan item"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();await saveEntry(`/entities/${eid}/treatments`,{...f,visit_id:Number(f.visit_id),planned_by:Number(f.planned_by)||null,performed_by:Number(f.performed_by)||null})}}><Field label="Visit"><select required value={f.visit_id} onChange={e=>setF({...f,visit_id:e.target.value})}><option value="">Choose visit</option>{(cache.visits||[]).map(v=><option key={v.id} value={v.id}>{v.visit_no} · {v.patient_name}</option>)}</select></Field><Field label="Procedure"><input required value={f.description} onChange={e=>setF({...f,description:e.target.value})} placeholder="Example: RCT"/></Field><div className="inline-2"><Field label="Tooth (FDI)"><input value={f.tooth} onChange={e=>setF({...f,tooth:e.target.value})} placeholder="16"/></Field><Field label="Estimated amount (₹)"><input type="number" min="0" step=".01" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></Field></div><Field label="Planned by"><select value={f.planned_by} onChange={e=>setF({...f,planned_by:e.target.value})}><DoctorOptions doctors={cache.doctors||[]}/></select></Field><Field label="Performed by"><select value={f.performed_by} onChange={e=>setF({...f,performed_by:e.target.value})}><DoctorOptions doctors={cache.doctors||[]}/></select></Field><Field label="Status"><select value={f.status} onChange={e=>setF({...f,status:e.target.value})}><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></Field><button className="primary" disabled={busy}>Save procedure</button></form></Card></Drawer><Card><Heading title="Treatment records"/>{(cache.treatments||[]).map(t=><div className="entity-row" key={t.id}><span className="entity-emblem"><ClipboardList size={20}/></span><div><b>{t.description} {t.tooth&&`· Tooth ${t.tooth}`}</b><small>{t.visit_no} · {t.status} · {rupees(t.amount_paise)}</small></div></div>)}{!(cache.treatments||[]).length&&<Empty/>}</Card></>}
function Billing({cache,eid,post,busy,patientId,api}){const [report,setReport]=useState(null),[reportError,setReportError]=useState('');const openReport=async id=>{try{setReportError('');setReport(await api(`/entities/${eid}/v3/invoices/${id}/report`))}catch(e){setReportError(e.message)}};const [createOpen,setCreateOpen]=useState(false);const[f,setF]=useState({patient_id:String(patientId||''),description:'',amount:''});const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({patient_id:String(patientId||''),description:'',amount:''})}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Invoice</NewAction></div><Drawer repeatEntry open={createOpen} title="New Invoice" onClose={()=>setCreateOpen(false)}><Card><Heading title="Create invoice"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();await saveEntry(`/entities/${eid}/invoices`,{...f,patient_id:Number(f.patient_id)})}}>{!patientId&&<Field label="Patient"><select required value={f.patient_id} onChange={e=>setF({...f,patient_id:e.target.value})}><PatientOptions patients={cache.patients||[]}/></select></Field>}<Field label="Procedure / invoice description"><textarea required value={f.description} onChange={e=>setF({...f,description:e.target.value})}/></Field><Field label="Invoice total (₹)"><input required type="number" step=".01" min=".01" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></Field><button className="primary" disabled={busy}>Issue invoice</button><p className="helper">This MVP records basic direct invoices. Estimates, tax calculation, credit notes, and signed financial posting are not implemented yet.</p></form></Card></Drawer><Card><Heading title="Invoice ledger"/><div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Patient</th><th>Total</th><th>Balance</th></tr></thead><tbody>{(cache.invoices||[]).map(i=><tr key={i.id} role="button" tabIndex={0} className="clickable-patient-row" onClick={()=>openReport(i.id)} onKeyDown={e=>{if(e.key==='Enter')openReport(i.id)}}><td>{i.invoice_no}</td><td>{i.patient_name}</td><td>{rupees(i.total_paise)}</td><td>{rupees(i.balance_paise)}</td></tr>)}</tbody></table>{!(cache.invoices||[]).length&&<Empty/>}</div></Card>{reportError&&<p className="alert danger">{reportError}</p>}<Drawer open={!!report} onClose={()=>setReport(null)} title={'Read-only Invoice Report · '+(report?.invoice?.invoice_no||'')}><Card><p><strong>{report?.entity?.name}</strong></p><p>{report?.patient?.name} · {report?.patient?.uhid}</p><p>{report?.invoice?.description}</p><div className="scroll-list">{(report?.lines||[]).map(l=><div key={l.id} className="registration"><div><b>{l.description}</b><small>Qty {l.quantity} · {l.adjust_kind} {l.adjust_value}</small></div><b>{rupees(l.net_paise)}</b></div>)}</div><p><strong>Invoice total:</strong> {rupees(report?.invoice?.total_paise||0)}</p><p><strong>Amount to collect:</strong> {rupees(report?.balance_paise||0)}</p><h3>Payment allocations</h3>{(report?.receipts||[]).map(r=><p key={r.id}>{r.receipt_no} · {rupees(r.amount_paise)}</p>)}<h3>Write-offs / Credits</h3>{(report?.writeoffs||[]).map(w=><p key={w.id}>{rupees(w.amount_paise)} · {w.reason}</p>)}{(report?.credits||[]).map(c=><p key={c.id}>{rupees(c.amount_paise)}</p>)}<button className="outline" type="button" onClick={()=>window.print()}>Print</button></Card></Drawer></>}
function Payments({cache,eid,post,busy,patientId}){const [createOpen,setCreateOpen]=useState(false);const[f,setF]=useState({patient_id:String(patientId||''),amount:'',method:'upi',reference:'',allocations:{}});const invoices=(cache.invoices||[]).filter(i=>i.patient_id===Number(f.patient_id)&&i.balance_paise>0);const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({patient_id:String(patientId||''),amount:'',method:'upi',reference:'',allocations:{}})}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>Receive Payment</NewAction></div><Drawer repeatEntry open={createOpen} title="Receive Payment" onClose={()=>setCreateOpen(false)}><Card><Heading title="Receive payment"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();let allocations=Object.entries(f.allocations).filter(([k,v])=>Number(v)>0).map(([k,v])=>({invoice_id:Number(k),amount:String(v)}));await saveEntry(`/entities/${eid}/receipts`,{...f,patient_id:Number(f.patient_id),allocations})}}>{!patientId&&<Field label="Patient"><select required value={f.patient_id} onChange={e=>setF({...f,patient_id:e.target.value,allocations:{}})}><PatientOptions patients={cache.patients||[]}/></select></Field>}<div className="inline-2"><Field label="Amount received (₹)"><input required type="number" min=".01" step=".01" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></Field><Field label="Payment mode"><select value={f.method} onChange={e=>setF({...f,method:e.target.value})}>{['upi','cash','card','bank','other'].map(v=><option key={v} value={v}>{v.toUpperCase()}</option>)}</select></Field></div><Field label="Reference"><input value={f.reference} onChange={e=>setF({...f,reference:e.target.value})}/></Field><div><b>Tag against outstanding invoices</b><p className="helper">Unallocated payment becomes patient advance.</p>{invoices.map(i=><div className="allocation-row" key={i.id}><div><b>{i.invoice_no}</b><small>Due {rupees(i.balance_paise)}</small></div><input aria-label={'Allocation '+i.invoice_no} type="number" step=".01" min="0" max={i.balance_paise/100} placeholder="₹ 0.00" value={f.allocations[i.id]||''} onChange={e=>setF({...f,allocations:{...f.allocations,[i.id]:e.target.value}})}/></div>)}</div><button className="primary" disabled={busy}>Post receipt</button></form></Card></Drawer><Card><Heading title="Recent receipts"/><div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Method</th><th>Amount</th><th>Status / correction</th></tr></thead><tbody>{(cache.receipts||[]).map(r=><tr key={r.id}><td>{r.receipt_no}</td><td>{r.method.toUpperCase()}</td><td>{rupees(r.amount_paise)}</td><td>{r.reversed?<span className="pill">Reversed — {r.reversal_reason}</span>:<button className="outline" disabled={busy} onClick={async()=>{const reason=await promptAction('Reason for reversing '+r.receipt_no+' (minimum 5 characters):',5);if(reason&&reason.trim().length>=5&&await confirmAction('Reverse this receipt and reopen its invoice allocations?',true))post(`/entities/${eid}/receipts/${r.id}/reverse`,{reason:reason.trim()})}}>Reverse (admin)</button>}</td></tr>)}</tbody></table>{!(cache.receipts||[]).length&&<Empty/>}</div></Card></>}
function Resources({cache}){return <Card><Heading title="Dental chairs & operation theatres"/><div className="resource-grid">{(cache.resources||[]).map(r=><div className="resource-tile" key={r.id}>{r.type==='chair'?<Armchair size={29}/>:<Activity size={29}/>}<b>{r.name}</b><span className="pill green">Configured</span></div>)}</div>{!(cache.resources||[]).length&&<Empty text="No chairs or OTs configured for this entity."/>}</Card>}

const weekdayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const dateKey=d=>{const yy=d.getFullYear(),mm=String(d.getMonth()+1).padStart(2,'0'),dd=String(d.getDate()).padStart(2,'0');return `${yy}-${mm}-${dd}`};
function DoctorIcon({size=19}){
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 48 48" fill="none"
  stroke="currentColor" strokeWidth="2.65" strokeLinecap="round" strokeLinejoin="round">
  <circle cx="16.3" cy="12.2" r="6.6"/>
  <path d="M4.5 40v-4a10 10 0 0 1 10-10H19m8-8h-3v6a6 6 0 0 0 12 0v-6h-3m-3 12v6a5.5 5.5 0 0 0 11 0v-3"/>
  <circle cx="41" cy="29.5" r="3.4"/>
 </svg>;
}

const doctorDepartments=['Orthodontics','Pediatric Dentistry','Endodontics','Periodontics','Prosthodontics','Oral and Maxillofacial Surgery','General Dentistry'];
const doctorSections=[['overview','Doctor Overview',DoctorIcon],['slots','Appointment Slots',CalendarDays],['time-off','Doctor Time Off',Clock3]];
const initialDoctorSchedule={recurrence:'weekly',weekdays:[0],month_days:[1],allow_multiple_appointments:false,windows:[{start_time:'09:00',end_time:'13:00',slot_minutes:30}]};
const initialDoctorLeave={start_time:'',end_time:'',reason:''};
const doctorTime=minutes=>[Math.floor(minutes/60),minutes%60].map(part=>String(part).padStart(2,'0')).join(':');
const doctorBlockDate=instant=>new Date(instant).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});

function DoctorCredentials({doctor}){
 if(!doctor.department&&!doctor.qualifications)return null;
 return <span className="rd-doctor-credentials">{doctor.department&&<strong>{doctor.department}</strong>}{doctor.department&&doctor.qualifications&&' · '}{doctor.qualifications}</span>;
}

function DoctorDetailsForm({eid,doctor,post,busy,onClose}){
 const [details,setDetails]=useState(()=>({name:doctor?.name||'',department:doctor?.department||'',qualifications:doctor?.qualifications||''}));
 const [error,setError]=useState(''),[added,setAdded]=useState('');
 const nameInput=useRef(null);
 const update=event=>setDetails(previous=>({...previous,[event.target.name]:event.target.value}));
 const save=async event=>{
  event.preventDefault();
  if(busy)return;
  setError('');setAdded('');
  const data=Object.fromEntries(Object.entries(details).map(([field,value])=>[field,value.trim()]));
  if(data.name.length<2){setError('Enter the doctor’s name.');nameInput.current?.focus();return}
  const endpoint='/entities/'+eid+'/doctors'+(doctor?'/'+doctor.id:'');
  if(!await post(endpoint,data,doctor?'PUT':'POST')){
   setError(doctor?'Could not save the doctor’s details.':'Could not add the doctor.');
   nameInput.current?.focus();
   return;
  }
  if(doctor){onClose();return}
  setDetails({name:'',department:'',qualifications:''});
  setAdded(data.name);
  nameInput.current?.focus();
 };
 return <Drawer open title={doctor?'Edit Doctor':'Add Doctor'} onClose={()=>{if(!busy)onClose()}} dismissOnBackdrop={false}>
  <Card><form className="form-grid" onSubmit={save}>
   <Field label="Doctor's name"><input ref={nameInput} name="name" required minLength={2} maxLength={120} placeholder="Dr. ..." value={details.name} onChange={update} readOnly={busy} autoFocus/></Field>
   <Field label="Department"><input name="department" list="doctor-departments" maxLength={120} placeholder="Select or enter a department" value={details.department} onChange={update} readOnly={busy}/></Field>
   <datalist id="doctor-departments">{doctorDepartments.map(department=><option key={department} value={department}/>)}</datalist>
   <Field label="Qualifications"><input name="qualifications" maxLength={240} placeholder="e.g. BDS, MDS (Orthodontics)" value={details.qualifications} onChange={update} readOnly={busy}/></Field>
   {added&&<p className="alert success" role="status">{added} added. Enter the next doctor’s name.</p>}
   {error&&<p className="alert danger" role="alert">{error}</p>}
   <div className="rd-form-actions"><button className="primary" disabled={busy}>{doctor?<Save size={16}/>:<Plus size={16}/>} {doctor?'Save Changes':'Add Doctor'}</button></div>
  </form></Card>
 </Drawer>;
}

function DoctorDirectory({eid,entity,cache,post,busy}){
 const [query,setQuery]=useState(''),[doctorId,setDoctorId]=useState(null),[adding,setAdding]=useState(false);
 const searchInput=useRef(null);
 const doctors=cache.doctors||[];
 const selected=doctors.find(doctor=>doctor.id===doctorId);
 const canManage=Boolean(entity?.can_manage_doctors);
 const match=query.trim().toLocaleLowerCase();
 const visible=doctors.filter(doctor=>[doctor.name,doctor.department].some(value=>value?.toLocaleLowerCase().includes(match)))
  .sort((a,b)=>a.name.localeCompare(b.name,'en-IN'));
 const back=()=>{
  setDoctorId(null);
  requestAnimationFrame(()=>searchInput.current?.focus({preventScroll:true}));
 };
 if(selected)return <DoctorProfile key={selected.id} doctor={selected} {...{eid,entity,cache,post,busy,canManage}} onBack={back}/>;
 return <>
  {canManage&&<div className="patient-action-bar"><NewAction onClick={()=>setAdding(true)}>Add Doctor</NewAction></div>}
  <div className="rd-patient-searchbar"><label className="rd-patient-search">
   <Search size={18} aria-hidden="true"/><input ref={searchInput} type="search" aria-label="Search doctors by name or department" placeholder="Search by name or department…" value={query} onChange={event=>setQuery(event.target.value)}/>
  </label></div>
  <Card><div className="rd-doctor-directory-label">Doctor Name</div>
   {visible.map(doctor=><button type="button" className="rd-doctor-directory-row" key={doctor.id} onClick={()=>setDoctorId(doctor.id)}>
    <span className="patient-avatar"><DoctorIcon size={23}/></span>
    <span className="rd-doctor-row-name"><b>{doctor.name}</b><DoctorCredentials doctor={doctor}/></span>
    <ChevronRight size={17} aria-hidden="true"/>
   </button>)}
   {!visible.length&&<Empty text={doctors.length?'No matching doctors.':'No doctors added yet.'}/>}
  </Card>
  {adding&&canManage&&<DoctorDetailsForm {...{eid,post,busy}} onClose={()=>setAdding(false)}/>}
 </>;
}

function DoctorProfile({doctor,eid,entity,cache,post,busy,canManage,onBack}){
 const [section,setSection]=useState('overview'),[openForm,setOpenForm]=useState(null);
 const [f,setF]=useState(initialDoctorSchedule),[leave,setLeave]=useState(initialDoctorLeave);
 const [slotError,setSlotError]=useState(''),[leaveError,setLeaveError]=useState('');
 const [monthPreview,setMonthPreview]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const nameHeading=useRef(null);
 useEffect(()=>{nameHeading.current?.focus({preventScroll:true})},[]);
 const closeForm=()=>{if(!busy)setOpenForm(null)};
 const slots=(cache['doctor-slots']||[]).filter(slot=>slot.doctor_id===doctor.id);
 const monthlySlots=(cache['doctor-slots/monthly']||[]).filter(slot=>slot.doctor_id===doctor.id);
 const timeoff=(cache['doctor-time-off']||[]).filter(block=>block.doctor_id===doctor.id);
 const rule=(cache['doctor-booking-rules']||[]).find(rule=>rule.doctor_id===doctor.id);
 const upcoming=timeoff.find(block=>Date.parse(block.end_time)>Date.now());
 const hours=rule?.enforce_slots?'Opening hours enforced':'Opening hours advisory';
 const booking=rule?.allow_multiple_appointments?'Multiple appointments allowed':'Single appointment at a time';
 const monthOffset=(monthPreview.getDay()+6)%7;
 const monthLast=new Date(monthPreview.getFullYear(),monthPreview.getMonth()+1,0).getDate();
 const toggleSlotDay=(key,day)=>setF(old=>({...old,[key]:old[key].includes(day)?old[key].filter(x=>x!==day):[...old[key],day].sort((a,b)=>a-b)}));
 const setSlotWindow=(i,key,value)=>setF(old=>({...old,windows:old.windows.map((w,n)=>i===n?{...w,[key]:value}:w)}));
 const schedule=[...slots.map(slot=>({...slot,day:weekdayNames[slot.weekday],path:String(slot.id)})),
  ...monthlySlots.map(slot=>({...slot,day:'Monthly · '+slot.month_day,path:'monthly/'+slot.id}))];
 const openSlots=()=>{
  setF({...initialDoctorSchedule,allow_multiple_appointments:Boolean(rule?.allow_multiple_appointments)});
  setSlotError('');
  setOpenForm('slot');
 };
 return <div className="rd-doctor-profile">
  <button type="button" className="outline patient-back" onClick={onBack}>← All Doctors</button>
  <div className="patient-banner rd-doctor-banner"><div className="patient-identity">
   <span className="patient-avatar"><DoctorIcon size={27}/></span>
   <div><h2 tabIndex={-1} ref={nameHeading}>{doctor.name}</h2><DoctorCredentials doctor={doctor}/><small>{entity.name}</small></div>
  </div></div>
  <div className="patient-workspace-body">
   <nav className="patient-menu rd-doctor-nav" aria-label="Doctor profile sections">
    {doctorSections.map(([key,label,Icon])=><button type="button" className={'patient-menu-link'+(section===key?' active':'')} key={key} aria-current={section===key?'page':undefined} onClick={()=>setSection(key)}><Icon size={16} aria-hidden="true"/>{label}</button>)}
   </nav>
   <section className="rd-doctor-section" aria-label={doctorSections.find(([key])=>key===section)[1]}>
    {section==='overview'&&<Card>
     <Heading title="Doctor Overview" action={canManage&&<button type="button" className="outline" onClick={()=>setOpenForm('edit')}><Pencil size={16}/> Edit Doctor</button>}/>
     <div className="rd-doctor-summary"><strong>Opening Hours</strong><span>{hours} · {booking}</span></div>
     <div className="rd-doctor-summary"><strong>Upcoming Time Off</strong><span>{upcoming?[doctorBlockDate(upcoming.start_time),doctorBlockDate(upcoming.end_time)].join(' – '):'No upcoming time off.'}</span></div>
    </Card>}
    {section==='slots'&&<Card>
     <Heading title="Appointment Slots" action={canManage&&<NewAction onClick={openSlots}>Add Slot</NewAction>}/>
     <div className="rd-doctor-summary"><strong>{hours}</strong><span>{booking}. Times are shown in India Standard Time.</span></div>
     {schedule.length>0?<div className="table-wrap"><table><thead><tr><th>Day</th><th>Hours</th>{canManage&&<th>Action</th>}</tr></thead><tbody>
      {schedule.map(slot=><tr key={slot.path}><td>{slot.day}</td><td>{doctorTime(slot.start_minute)} – {doctorTime(slot.end_minute)}</td>
       {canManage&&<td><button type="button" className="outline" disabled={busy} onClick={()=>post('/entities/'+eid+'/doctor-slots/'+slot.path,null,'DELETE')}>Disable</button></td>}
      </tr>)}
     </tbody></table></div>:<Empty text="No opening slots configured."/>}
    </Card>}
    {section==='time-off'&&<Card>
     <Heading title="Doctor Time Off" action={canManage&&<NewAction onClick={()=>{setLeave(initialDoctorLeave);setLeaveError('');setOpenForm('time-off')}}>Block Time</NewAction>}/>
     {timeoff.length>0?<div className="table-wrap"><table><thead><tr><th>From</th><th>Until</th><th>Reason</th><th>Booking</th></tr></thead><tbody>
      {timeoff.map(block=><tr key={block.id}><td>{doctorBlockDate(block.start_time)}</td><td>{doctorBlockDate(block.end_time)}</td><td>{block.reason||'—'}</td><td><span className="rd-doctor-blocked">Blocked</span></td></tr>)}
     </tbody></table></div>:<Empty text="No time off recorded."/>}
    </Card>}
   </section>
  </div>
  {openForm==='edit'&&canManage&&<DoctorDetailsForm {...{eid,doctor,post,busy}} onClose={closeForm}/>}
  {canManage&&<>
 <Drawer repeatEntry open={openForm==='slot'} title="Add Doctor Slots" onClose={closeForm}><Card><Heading title={doctor.name}/><p className="helper">Add multiple opening windows for a doctor. Times follow Asia/Kolkata; overlapping slots are not allowed.</p>
 <form className="form-grid rd-slot-form" onSubmit={async e=>{e.preventDefault();if(busy)return;setSlotError('');if(f.recurrence==='weekly'&&!f.weekdays.length){setSlotError('Select at least one weekday.');return}if(f.recurrence==='monthly'&&!f.month_days.length){setSlotError('Select at least one calendar date.');return}
 const windows=f.windows.map(w=>({...w,slot_minutes:30}));if(windows.some(w=>{const start=Number(w.start_time.slice(0,2))*60+Number(w.start_time.slice(3,5)),end=Number(w.end_time.slice(0,2))*60+Number(w.end_time.slice(3,5));return !w.start_time||!w.end_time||end<=start})){setSlotError('Opening hours must end after the starting time.');return}
 const ordered=[...windows].sort((a,b)=>a.start_time.localeCompare(b.start_time));if(ordered.some((w,i)=>i&&w.start_time<ordered[i-1].end_time)){setSlotError('Time windows cannot overlap.');return}
 const result=await post(`/entities/${eid}/doctor-slots/batch`,{...f,doctor_id:doctor.id,windows});if(result)setF({...initialDoctorSchedule,allow_multiple_appointments:f.allow_multiple_appointments});else setSlotError('Unable to save. Check existing overlapping slots.')} }>
 <Field label="Recurrence"><div className="rd-slot-recurrence" role="group" aria-label="Schedule recurrence">{[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly']].map(([value,label])=><button type="button" key={value} aria-pressed={f.recurrence===value} className={f.recurrence===value?'active':''} onClick={()=>{setSlotError('');setF(old=>({...old,recurrence:value}))}}>{label}</button>)}</div></Field>
 {f.recurrence==='daily'&&<p className="helper">Every day, Monday through Sunday.</p>}
 {f.recurrence==='weekly'&&<fieldset className="rd-slot-day-selector"><legend>Select one or more weekdays</legend><div className="rd-slot-days">{weekdayNames.map((day,i)=><label key={i} className={f.weekdays.includes(i)?'selected':''}><input type="checkbox" checked={f.weekdays.includes(i)} onChange={()=>toggleSlotDay('weekdays',i)}/>{day.slice(0,3)}</label>)}</div></fieldset>}
 {f.recurrence==='monthly'&&<fieldset className="rd-slot-day-selector rd-month-calendar"><legend>Recurring calendar dates</legend><div className="rd-month-top"><strong>{monthPreview.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</strong><div><button type="button" aria-label="Previous month preview" className="outline" onClick={()=>setMonthPreview(d=>new Date(d.getFullYear(),d.getMonth()-1,1))}>‹</button><button type="button" aria-label="Next month preview" className="outline" onClick={()=>setMonthPreview(d=>new Date(d.getFullYear(),d.getMonth()+1,1))}>›</button></div></div><div className="rd-month-grid">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><span key={day} className="rd-month-weekday">{day}</span>)}{Array.from({length:monthOffset},(_,i)=><span key={'blank-'+i} aria-hidden="true"/>)}{Array.from({length:monthLast},(_,i)=>i+1).map(day=><button type="button" key={day} className={f.month_days.includes(day)?'selected':''} aria-pressed={f.month_days.includes(day)} aria-label={'Recurring day '+day} onClick={()=>toggleSlotDay('month_days',day)}>{day}</button>)}</div><div className="rd-month-footer"><span>{f.month_days.length} dates selected · repeats each month</span><button type="button" className="link" onClick={()=>setF(old=>({...old,month_days:[]}))}>Clear</button></div><p className="helper">Select dates of the month; preview arrows do not change the recurring date numbers. Days 29–31 are skipped in shorter months.</p></fieldset>}
 <label className="rd-slot-multi-toggle"><input type="checkbox" checked={f.allow_multiple_appointments} onChange={e=>setF(old=>({...old,allow_multiple_appointments:e.target.checked}))}/><span><strong>Allow Multiple Appointments</strong><small>{f.allow_multiple_appointments?'Multiple patients may have overlapping appointment times.':'One appointment per doctor at a time.'}</small></span></label>
 <div className="rd-slot-window-header"><strong>Opening windows</strong><button type="button" className="outline" disabled={f.windows.length>=12} onClick={()=>setF(old=>({...old,windows:[...old.windows,{start_time:'14:00',end_time:'17:00',slot_minutes:30}]}))}><Plus size={15}/> Add Time Slot</button></div>
 {f.windows.map((w,i)=><div key={i} className="rd-slot-window"><span className="rd-slot-window-number">Slot {i+1}</span><div className="rd-slot-window-fields"><Field label="Opens"><input type="time" required value={w.start_time} onChange={e=>setSlotWindow(i,'start_time',e.target.value)}/></Field><Field label="Closes"><input type="time" required value={w.end_time} onChange={e=>setSlotWindow(i,'end_time',e.target.value)}/></Field></div>{f.windows.length>1&&<button type="button" className="outline rd-slot-remove" onClick={()=>setF(old=>({...old,windows:old.windows.filter((_,j)=>i!==j)}))}>Remove</button>}</div>)}
 {slotError&&<p role="alert" className="rd-slot-error">{slotError}</p>}
 <div className="rd-form-actions"><button disabled={busy} className="primary"><Plus size={17}/> Save {f.recurrence==='daily'?'Daily':f.recurrence==='weekly'?'Weekly':'Monthly'} Slots</button></div></form></Card></Drawer>
   <Drawer repeatEntry open={openForm==='time-off'} title="Doctor Time Off" onClose={closeForm}><Card>
    <Heading title={doctor.name}/>
    <form className="form-grid" onSubmit={async event=>{
     event.preventDefault();
     if(busy)return;
     setLeaveError('');
     const start=new Date(leave.start_time),end=new Date(leave.end_time);
     if(!(start<end)){setLeaveError('Time off must end after the starting time.');return}
     const result=await post('/entities/'+eid+'/doctor-time-off',{doctor_id:doctor.id,start_time:start.toISOString(),end_time:end.toISOString(),reason:leave.reason});
     if(result)setLeave(initialDoctorLeave);
    }}>
     <div className="inline-2"><Field label="From"><input required type="datetime-local" value={leave.start_time} onChange={e=>setLeave({...leave,start_time:e.target.value})}/></Field><Field label="Until"><input required type="datetime-local" value={leave.end_time} onChange={e=>setLeave({...leave,end_time:e.target.value})}/></Field></div>
     <Field label="Reason"><input value={leave.reason} onChange={e=>setLeave({...leave,reason:e.target.value})}/></Field>
     {leaveError&&<p className="alert danger" role="alert">{leaveError}</p>}
     <div className="rd-form-actions"><button disabled={busy} className="primary">Block doctor availability</button></div>
    </form>
   </Card></Drawer>
  </>}
 </div>;
}
const appointmentStatusOptions=[
 {value:'booked',label:'Scheduled',color:'scheduled'},
 {value:'confirmed',label:'Confirmed',color:'confirmed'},
 {value:'checked_in',label:'Checked In',action:'Check In',color:'checkin'},
 {value:'completed',label:'Checked Out',action:'Check Out',color:'checkout'},
 {value:'reschedule',label:'Reschedule',color:'reschedule'},
 {value:'cancelled',label:'Cancelled',color:'cancelled'}
];
const normalizedStatus=s=>({arrived:'checked_in',waiting:'booked',in_treatment:'checked_in',no_show:'cancelled'}[s]||s);
const appointmentDayMs=86_400_000;
const istOffset=330*60_000;
const appointmentTodayCursor=()=>new Date(appointmentToday()+'T00:00:00Z');
function appointmentInputValue(value){return new Date(Date.parse(value)+istOffset).toISOString().slice(0,16)}
const appointmentClock=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'});
const appointmentDateLabel=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'});
function appointmentAge(dob){if(!dob)return null;const d=new Date(String(dob).slice(0,10)+'T12:00:00'),now=new Date();if(Number.isNaN(d.getTime()))return null;let age=now.getFullYear()-d.getFullYear();if(now.getMonth()<d.getMonth()||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate()))age--;return age>=0&&age<125?age:null}
function AppointmentStatusMenu({value,patientName,needsUhid,disabled,onChange}){
 const [open,setOpen]=useState(false),root=useRef(null),trigger=useRef(null);
 useEffect(()=>{
  if(!open)return;
  const close=event=>{if(!root.current?.contains(event.target))setOpen(false)};
  document.addEventListener('pointerdown',close);
  return()=>document.removeEventListener('pointerdown',close);
 },[open]);
 const chosen=appointmentStatusOptions.find(option=>option.value===value)||appointmentStatusOptions[0];
 return <div className="rd-status-dropdown" ref={root} onKeyDown={event=>{
  if(open&&event.key==='Escape'){event.stopPropagation();setOpen(false);trigger.current?.focus()}
 }}>
  <button type="button" ref={trigger} className={'rd-appointment-status rd-status-'+chosen.color}
   aria-label={'Status for '+patientName} aria-haspopup="listbox" aria-expanded={open}
   disabled={disabled} onClick={()=>setOpen(value=>!value)}>
   <span>{needsUhid&&value==='checked_in'?'Check In':chosen.label}</span><span className="rd-status-caret" aria-hidden="true"/>
  </button>
  {open&&<div className="rd-status-menu" role="listbox" aria-label={'Change appointment status for '+patientName}>
   {appointmentStatusOptions.map(option=><button role="option" type="button" key={option.value}
    aria-selected={chosen.value===option.value} className={'rd-status-menu-item rd-status-'+option.color}
    onClick={()=>{setOpen(false);trigger.current?.focus();onChange(option.value)}}>
    <span>{chosen.value===option.value&&!(needsUhid&&option.value==='checked_in')?option.label:option.action||option.label}</span>{chosen.value===option.value&&<CheckCircle2 className="rd-status-check" size={12} aria-hidden="true"/>}
   </button>)}
  </div>}
 </div>;
}
let nextAppointmentBadgeReplay=0;

function AppointmentRow({item,view,openPatient,openRegistration,busy,onStatusChange,showResources}){
 const [badgeReplay,setBadgeReplay]=useState(0);
 const {a,at}=item;
 const replayBadges=()=>{
  if(a.patient_badge_mask)setBadgeReplay(++nextAppointmentBadgeReplay);
 };
 const openRecord=()=>a.patient_id?openPatient(a.patient_id):openRegistration(a.registration_id);
 return <article className="rd-appointment-row" onClick={event=>{
  if(!event.target.closest('a, .rd-status-dropdown'))openRecord();
 }} onPointerEnter={event=>{if(event.pointerType==='mouse')replayBadges()}}
  onFocus={event=>{if(!event.currentTarget.contains(event.relatedTarget))replayBadges()}}>
  <div className="rd-appointment-time"><strong>{appointmentClock.format(at)}</strong>
   <small>{Math.round((Date.parse(a.end_time)-at.getTime())/60000)} min</small>
   {!['Day','List'].includes(view)&&<small>{appointmentDateLabel.format(at)}</small>}
  </div>
  <div className="rd-appointment-patient">
   <div className="rd-appointment-identity">
    <button type="button" className="rd-appointment-patient-link" aria-label={(a.patient_id?'Open patient dashboard for ':'Review temporary patient ')+a.patient_name}><strong className="patient-name-with-badges">{displayLabel(a.patient_name)}<PatientBadges mask={a.patient_badge_mask} replay={badgeReplay}/></strong></button>
    <span className="rd-directory-id">{a.patient_uhid}</span>
   </div>
   <div className="rd-appointment-second"><span>{a.reason||'Consultation'}</span>{a.patient_phone&&<a href={'tel:'+a.patient_phone} aria-label={'Call '+a.patient_name}><Phone size={12} aria-hidden="true"/> {a.patient_phone}</a>}</div>
  </div>
  <div className="rd-appointment-doctor"><strong>{displayLabel(a.doctor_name)}</strong>{showResources&&a.resource_name&&<small>{displayLabel(a.resource_name)}</small>}</div>
  <div className="rd-appointment-action"><AppointmentStatusMenu patientName={a.patient_name} needsUhid={!a.patient_id} value={normalizedStatus(a.status)} disabled={busy} onChange={onStatusChange}/></div>
 </article>;
}

function AppointmentCalendar({view,cache,appointments,doctors,eid,post,busy,openPatient,openRegistration,showResources,timeoff=[]}){
 const [cursor,setCursor]=useState(appointmentTodayCursor),[doctor,setDoctor]=useState('all'),[statusFilter,setStatusFilter]=useState('all'),[appointmentQuery,setAppointmentQuery]=useState('');
 const [selected,setSelected]=useState(null),[form,setForm]=useState(null);
 useEffect(()=>{if(view==='List')setCursor(appointmentTodayCursor())},[view]);
 const dayKey=cursor.toISOString().slice(0,10);
 const startDate=new Date(cursor);
 if(view==='Week')startDate.setUTCDate(startDate.getUTCDate()-(startDate.getUTCDay()+6)%7);
 if(view==='Month')startDate.setUTCDate(1);
 const endDate=new Date(startDate);
 if(view==='Month')endDate.setUTCMonth(endDate.getUTCMonth()+1);
 else endDate.setUTCDate(endDate.getUTCDate()+(view==='Week'?7:1));
 const start=new Date(startDate.getTime()-istOffset),end=new Date(endDate.getTime()-istOffset);
 const change=delta=>{
  const day=new Date(cursor);
  if(view==='Month'){
   const selectedDay=day.getUTCDate();
   day.setUTCDate(1);day.setUTCMonth(day.getUTCMonth()+delta);
   const last=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,0)).getUTCDate();
   day.setUTCDate(Math.min(selectedDay,last));
  }else day.setUTCDate(day.getUTCDate()+delta*(view==='Week'?7:1));
  setCursor(day);
 };
 const term=appointmentQuery.trim().toLocaleLowerCase();
 const matchingAppointments=appointments.filter(a=>{
  const date=new Date(a.start_time);
  return (view==='Day'?new Date(a.end_time)>start:date>=start)&&date<end&&(doctor==='all'||String(a.doctor_id)===doctor)&&
   (!term||[a.patient_name,a.patient_uhid,a.patient_temp_id].some(value=>String(value||'').toLocaleLowerCase().includes(term)));
 });
 const filteredEvents=matchingAppointments.filter(a=>statusFilter==='all'||normalizedStatus(a.status)===statusFilter||(statusFilter==='reschedule'&&a.was_rescheduled));
 const blocks=timeoff.filter(t=>(doctor==='all'||String(t.doctor_id)===doctor)&&new Date(t.start_time)<end&&new Date(t.end_time)>start).flatMap(t=>{
  const out=[];
  const first=Math.max(Date.parse(t.start_time),start.getTime());
  const last=Math.min(Date.parse(t.end_time),end.getTime());
  for(let day=Math.floor((first+istOffset)/appointmentDayMs)*appointmentDayMs-istOffset;day<last;day+=appointmentDayMs){
   out.push({kind:'block',id:'b-'+t.id+'-'+day,at:new Date(Math.max(day,first)),end:new Date(Math.min(day+appointmentDayMs,last)),block:t});
  }
  return out;
 });
 const visibleBlocks=appointmentQuery.trim()?[]:blocks;
 const items=[...(statusFilter==='all'||statusFilter==='blocked'?visibleBlocks:[]),...(statusFilter==='blocked'?[]:filteredEvents.map(a=>({kind:'appointment',id:`a-${a.id}`,at:new Date(a.start_time),a})))].sort((x,y)=>x.at-y.at||String(x.id).localeCompare(String(y.id)));
 const counts=appointmentStatusOptions.map(option=>({...option,count:matchingAppointments.filter(a=>option.value==='reschedule'?a.was_rescheduled:normalizedStatus(a.status)===option.value).length}));
 const allFilterOptions=[{value:'all',label:'All',count:matchingAppointments.length+visibleBlocks.length},...counts,{value:'blocked',label:'Time Off',count:visibleBlocks.length}];
 const [rescheduleError,setRescheduleError]=useState('');
 const beginReschedule=(appointment,newTime)=>{
  setRescheduleError('');
  const duration=Math.max(5,Math.round((Date.parse(appointment.end_time)-Date.parse(appointment.start_time))/60000));
  setSelected(appointment);setForm({doctor_id:String(appointment.doctor_id),start_time:appointmentInputValue(newTime instanceof Date?newTime.toISOString():appointment.start_time),duration:String(duration),reason:''});
 };
 const handleStatus=async(appointment,status)=>{
  if(status==='reschedule'){beginReschedule(appointment);return}
  if(status===appointment.status&&(status!=='checked_in'||appointment.patient_id))return;
  const needsUhid=status==='checked_in'&&!appointment.patient_id;
  const result=await post('/entities/'+eid+'/appointments/'+appointment.id+'/status',{status},'PATCH',undefined,needsUhid?response=>{
   if(!response.patient_id||!response.uhid||response.uhid===appointment.patient_temp_id||response.uhid===appointment.patient_uhid){
    throw new Error('Check-in did not return a UHID. Update and restart the RDICM backend, then choose Check In again.');
   }
  }:undefined);
  if(result&&status==='checked_in'&&statusFilter!=='all'&&statusFilter!=='checked_in')setStatusFilter('all');
 };
 const submitReschedule=async e=>{e.preventDefault();if(!selected||!form)return;setRescheduleError('');const startDate=new Date(form.start_time+'+05:30');if(!Number.isFinite(startDate.getTime()))return;const en=new Date(startDate.getTime()+Number(form.duration)*60000);const result=await post(`/entities/${eid}/appointments/${selected.id}/reschedule`,{doctor_id:Number(form.doctor_id),start_time:startDate.toISOString(),end_time:en.toISOString(),reason:form.reason.trim()},'POST',setRescheduleError);if(result){setSelected(null);setForm(null)}};
 const timelineDoctors=[...doctors];
 if(view==='Day'){
  for(const appointment of matchingAppointments){
   if(!timelineDoctors.some(item=>item.id===appointment.doctor_id))timelineDoctors.push({id:appointment.doctor_id,name:appointment.doctor_name});
  }
 }
 const schedules=Object.fromEntries(timelineDoctors.map(item=>{
  const rule=(cache['doctor-booking-rules']||[]).find(record=>record.doctor_id===item.id);
  return [item.id,{enforced:rule?.enforce_slots,allowMultiple:rule?.allow_multiple_appointments,windows:scheduledOpeningHours(cache,item.id,dayKey)}];
 }));
 const renderTimelineAppointment=item=>{
  const appointment=item.a,status=normalizedStatus(appointment.status);
  const colour=appointmentStatusOptions.find(option=>option.value===status)?.color||'scheduled';
  return <div className={'rd-day-card rd-status-'+colour}>
   <div className="rd-day-patient">
    <strong className="patient-name-with-badges">{displayLabel(appointment.patient_name)}<PatientBadges mask={appointment.patient_badge_mask}/></strong>
    <small title={appointment.reason||'Consultation'}>{appointmentClock.format(new Date(appointment.start_time))} – {appointmentClock.format(new Date(appointment.end_time))} · {appointment.reason||'Consultation'}</small>
   </div>
   <div className="rd-day-status"><AppointmentStatusMenu patientName={appointment.patient_name} needsUhid={!appointment.patient_id} value={status} disabled={busy} onChange={value=>handleStatus(appointment,value)}/></div>
  </div>;
 };
 return <div className="rd-appointment-workspace">
  <div className="rd-calendar-top"><div className="calendar-pager"><button type="button" className="outline" onClick={()=>change(-1)} aria-label="Previous date">‹</button><label className="rd-calendar-date-jump" title="Choose a date"><CalendarDays size={17}/><strong>{cursor.toLocaleDateString('en-IN',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})}</strong><input type="date" aria-label="Jump to appointment date" onClick={e=>{try{e.currentTarget.showPicker?.()}catch{/* Native date input remains available. */}}} value={dayKey} onChange={event=>{if(event.target.value)setCursor(new Date(event.target.value+'T00:00:00Z'))}}/></label><button type="button" className="outline" onClick={()=>change(1)} aria-label="Next date">›</button><button type="button" className="outline" onClick={()=>setCursor(appointmentTodayCursor())}>Today</button></div><div className="rd-calendar-right-controls"><label className="rd-calendar-doctor">Doctor<select value={doctor} onChange={e=>setDoctor(e.target.value)} aria-label="Select doctor"><option value="all">All Doctors</option>{doctors.map(d=><option key={d.id} value={String(d.id)}>{displayLabel(d.name)}</option>)}</select></label><label className="rd-calendar-appointment-search"><Search size={16}/><input type="search" placeholder="Search patient name, UHID or Temp ID" aria-label="Search appointments by name, UHID or Temp ID" value={appointmentQuery} onChange={e=>setAppointmentQuery(e.target.value)}/></label></div></div>
  <div className="rd-calendar-filters" aria-label="Filter appointments by status">
   {allFilterOptions.map(option=><button type="button" key={option.value} aria-pressed={statusFilter===option.value} onClick={()=>setStatusFilter(option.value)}>{option.label} <strong>{option.count}</strong></button>)}
  </div>
  {view==='Day'?<AppointmentDayTimeline doctors={timelineDoctors} {...{doctor,items,appointments,timeoff,schedules,busy}}
   chooseDoctor={setDoctor} dayStart={start} onReschedule={beginReschedule} renderAppointment={renderTimelineAppointment}
   onOpenPatient={appointment=>appointment.patient_id?openPatient(appointment.patient_id):openRegistration(appointment.registration_id)}/>:
  <div className="rd-appointment-rows">{items.map(item=>{
   if(item.kind!=='block')return <AppointmentRow key={item.id} {...{item,view,openPatient,openRegistration,showResources,busy}} onStatusChange={value=>handleStatus(item.a,value)}/>;
   const clock=date=>appointmentClock.format(date);
   return <article key={item.id} className="rd-appointment-block">
    <div className="rd-appointment-time"><strong>{clock(item.at)}</strong>{view!=='List'&&<small>{appointmentDateLabel.format(item.at)}</small>}</div>
    <div className="rd-appointment-patient"><strong>Doctor time off</strong><div className="rd-appointment-second">{clock(item.at)} – {clock(item.end)}{item.block.reason&&' · '+item.block.reason}</div></div>
    <div className="rd-appointment-doctor"><strong>{displayLabel(doctors.find(d=>d.id===item.block.doctor_id)?.name||'Doctor')}</strong></div>
    <div className="rd-appointment-action"><span className="rd-status-tag rd-status-blocked">Blocked</span></div>
   </article>;
  })}{!items.length&&<Empty text="No matching appointments or doctor blocks for this period."/>}</div>}
  <Drawer open={!!selected} title="Reschedule Appointment" onClose={()=>{setSelected(null);setForm(null)}}>{selected&&form&&<Card><div className="rd-reschedule-summary"><strong>{selected.patient_name} · {selected.patient_uhid||'Temporary registration'}</strong><small>Previously: {new Date(selected.start_time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} · {selected.doctor_name}</small></div><form className="form-grid" onSubmit={submitReschedule} onChange={()=>setRescheduleError('')}>{rescheduleError&&<p className="alert danger" role="alert">{rescheduleError}</p>}<Field label="New doctor"><select required value={form.doctor_id} onChange={e=>setForm(p=>({...p,doctor_id:e.target.value}))}>{doctors.filter(d=>d.active||String(d.id)===form.doctor_id).map(d=><option key={d.id} value={d.id}>{displayLabel(d.name)}</option>)}</select></Field><Field label="New date and start time (IST)"><input required type="datetime-local" value={form.start_time} onChange={e=>setForm(p=>({...p,start_time:e.target.value}))}/></Field><Field label="Duration (minutes)"><input type="number" required min="5" max="480" step="5" value={form.duration} onChange={e=>setForm(p=>({...p,duration:e.target.value}))}/></Field><Field label="Reason for rescheduling (required)"><textarea required minLength={3} maxLength={1000} rows={3} value={form.reason} onChange={e=>setForm(p=>({...p,reason:e.target.value}))} placeholder="Enter reason for changing the appointment"/></Field><div className="rd-form-actions"><button type="button" className="outline" onClick={()=>{setSelected(null);setForm(null)}}>Cancel</button><button className="primary" disabled={busy||form.reason.trim().length<3}>Confirm Reschedule</button></div></form><p className="helper">Original doctor/time, new doctor/time, reason and editor are stored for MIS reporting.</p></Card>}</Drawer>
 </div>
}
function Estimates({cache,eid,post,busy,patientId:scopedPatientId}){const [createOpen,setCreateOpen]=useState(false);
 const [patientId,setPatientId]=useState(String(scopedPatientId||'')),[selected,setSelected]=useState([]);
 const visits=(cache.visits||[]).filter(v=>v.patient_id===Number(patientId));
 const visitIds=new Set(visits.map(v=>v.id));
 const treatments=(cache.treatments||[]).filter(t=>visitIds.has(t.visit_id));
 const estimates=cache.estimates||[];
 const saveEntry=async(...args)=>{const result=await post(...args);if(result){setPatientId(String(scopedPatientId||''))}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Estimate</NewAction></div><Drawer repeatEntry open={createOpen} title="New Estimate" onClose={()=>setCreateOpen(false)}><Card><Heading title="Create treatment estimate"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();const r=await saveEntry(`/entities/${eid}/estimates`,{patient_id:Number(patientId),treatment_ids:selected});if(r)setSelected([])}}>{!scopedPatientId&&<Field label="Patient"><select required value={patientId} onChange={e=>{setPatientId(e.target.value);setSelected([])}}><PatientOptions patients={cache.patients||[]}/></select></Field>}<div className="estimate-choices">{treatments.map(t=><label key={t.id} className="estimate-option"><input type="checkbox" checked={selected.includes(t.id)} onChange={e=>setSelected(p=>e.target.checked?[...p,t.id]:p.filter(x=>x!==t.id))}/><span><b>{t.description}</b><small>{t.visit_no} · Tooth {t.tooth||'—'}</small></span><strong>{rupees(t.amount_paise)}</strong></label>)}{!treatments.length&&<Empty text="Select a patient with saved treatment plan items."/>}</div><div className="estimate-total"><b>Estimate total</b><b>{rupees(treatments.filter(t=>selected.includes(t.id)).reduce((a,t)=>a+t.amount_paise,0))}</b></div><button className="primary" disabled={busy||!selected.length}><FileText size={17}/> Create draft estimate</button><p className="helper">Choose selected treatment lines for partial invoicing. Discounts, taxes, and verified digital acceptance remain out of scope for this development build.</p></form></Card></Drawer><Card><Heading title="Estimate approval & conversion"/><div className="scroll-list">{estimates.map(e=><div className="estimate-record" key={e.id}><div className="entity-row"><span className="entity-emblem"><FileText size={18}/></span><div><b>{e.estimate_no} · {e.patient_name}</b><small>{e.items?.length||0} procedures · {rupees(e.total_paise)}</small></div><span className="pill">{e.status}</span></div><div className="estimate-buttons">{e.status==='draft'&&<button className="outline" disabled={busy} onClick={()=>post(`/entities/${eid}/estimates/${e.id}/approve`,{})}>Approve</button>}{e.status==='approved'&&<button className="outline" disabled={busy||e.invoiced_paise>0} onClick={()=>post(`/entities/${eid}/estimates/${e.id}/invoice`,{})}>Invoice all (unbilled only)</button>}{e.status!=='draft'&&<PartialInvoice eid={eid} estimate={e} busy={busy} post={post}/>}</div></div>)}{!estimates.length&&<Empty text="No estimates yet."/>}</div></Card></>
}


function PatientOverview({eid,cache,api,patientId}){
 const [pid,setPid]=useState(String(patientId||'')),[record,setRecord]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{setPid(String(patientId||''));setRecord(null);setError('')},[eid,patientId]);
 useEffect(()=>{if(!eid||!pid){setRecord(null);return}let current=true;setBusy(true);setRecord(null);setError('');api(`/entities/${eid}/patients/${pid}/clinical-summary`).then(d=>{if(current)setRecord(d)}).catch(e=>{if(current)setError(e.message)}).finally(()=>{if(current)setBusy(false)});return()=>{current=false}},[eid,pid,api,cache['treatment-sessions']]);
 return <><Card><Heading title="Patient clinical overview"/>{busy&&<p className="helper">Loading patient record…</p>}{error&&<div className="alert danger">{error}</div>}</Card>{record&&<><div className="stats-grid"><Stat label="Visits" value={record.visits.length} icon={Stethoscope}/><Stat label="Procedures" value={record.treatments.length} icon={ClipboardList} tone="lavender"/><Stat label="Dental findings" value={record.findings.length} icon={HeartPulse}/><Stat label="Open invoices" value={rupees(record.invoices.reduce((a,i)=>a+i.balance_paise,0))} icon={ReceiptText} tone="lavender"/></div><div className="two-col"><Card><Heading title={record.patient.name+' · '+record.patient.uhid}/><p className="helper">Phone: {record.patient.phone||'Not provided'} · DOB: {record.patient.dob||'Not provided'}</p><Heading title="Visit history"/>{record.visits.map(v=><div className="entity-row" key={v.id}><span className="entity-emblem"><Stethoscope size={18}/></span><div><b>{v.visit_no} · {v.doctor_name||'Doctor not assigned'}</b><small>{v.diagnosis||v.complaint||'No diagnosis entered'} · {v.created_at.slice(0,10)}</small></div></div>)}{!record.visits.length&&<Empty text="No visits recorded."/>}</Card><Card><Heading title="Treatments and progress"/>{record.treatments.map(t=><div className="entity-row" key={t.id}><span className="entity-emblem">{t.tooth||'—'}</span><div><b>{t.description}</b><small>{t.status.replaceAll('_',' ')} · {rupees(t.amount_paise)}</small></div></div>)}{!record.treatments.length&&<Empty text="No treatment plans recorded."/>}<Heading title="Latest clinical findings"/>{record.findings.slice(0,8).map(f=><div className="entity-row" key={f.id}><span className="entity-emblem">{f.tooth_code}</span><div><b>{f.condition}</b><small>{f.notes||f.surface}</small></div></div>)}{!record.findings.length&&<Empty text="No tooth chart findings."/>}</Card></div><Card><Heading title="Session history"/><div className="table-wrap"><table><thead><tr><th>Date</th><th>Procedure</th><th>Performed by</th><th>Progress</th><th>Clinical notes</th></tr></thead><tbody>{record.sessions.map(x=><tr key={x.id}><td>{new Date(x.performed_at).toLocaleDateString('en-IN')}</td><td>{x.treatment_name}</td><td>{x.performed_by_name}</td><td>{x.progress}</td><td>{x.procedure_notes}</td></tr>)}</tbody></table>{!record.sessions.length&&<Empty text="No treatment sessions."/>}</div></Card></>}</>
}
const adultToothRows=[['18','17','16','15','14','13','12','11','21','22','23','24','25','26','27','28'],['48','47','46','45','44','43','42','41','31','32','33','34','35','36','37','38']];
const childToothRows=[['55','54','53','52','51','61','62','63','64','65'],['85','84','83','82','81','71','72','73','74','75']];
function DentalChart({cache,eid,post,busy,patientId}){
 const [patient,setPatient]=useState(String(patientId||'')),[visit,setVisit]=useState(''),[tooth,setTooth]=useState('16'),[dentition,setDentition]=useState('adult');
 const [surface,setSurface]=useState('whole'),[condition,setCondition]=useState('caries'),[notes,setNotes]=useState('');
 const [findings,setFindings]=useState([]),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState('');
 useEffect(()=>{setPatient(String(patientId||''));setVisit('');setFindings([])},[eid,patientId]);
 useEffect(()=>{if(!eid||!patient){setFindings([]);return}let live=true;setLoading(true);setLoadError('');
 fetch(BASE+`/api/entities/${eid}/tooth-findings?patient_id=${patient}`,{headers:{Authorization:'Bearer '+sessionStorage.getItem('dental_token')}}).then(async r=>{let d=await r.json();if(!r.ok)throw Error(d.detail||'Unable to load chart');if(live)setFindings(d)}).catch(e=>{if(live)setLoadError(e.message)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}
 },[eid,patient,cache['treatment-sessions']]);
 const visits=(cache.visits||[]).filter(v=>v.patient_id===Number(patient));const displayed=dentition==='adult'?adultToothRows:childToothRows;
 return <><div className="two-col"><Card><Heading title="Patient odontogram"/>{!patientId&&<Field label="Patient"><select value={patient} onChange={e=>{setPatient(e.target.value);setVisit('')}}><PatientOptions patients={cache.patients||[]}/></select></Field>}<div className="tabs chart-switch">{['adult','child'].map(v=><button type="button" key={v} className={dentition===v?'active':''} onClick={()=>{setDentition(v);setTooth(v==='adult'?'16':'55')}}>{v==='adult'?'Permanent teeth':'Primary teeth'}</button>)}</div><p className="helper">Select a tooth using the FDI numbering system. Recorded findings are preserved as a clinical history.</p>{displayed.map((line,i)=><div className="tooth-line" key={i}>{line.map(code=><button type="button" key={code} aria-label={'Tooth '+code} aria-pressed={tooth===code} className={'tooth '+(tooth===code?'selected ':'')+(findings.some(f=>f.tooth_code===code)?'has-finding':'')} onClick={()=>setTooth(code)}><span>♧</span><small>{code}</small></button>)}</div>)}<p className="helper">Selected tooth: <b>{tooth}</b> · Existing findings: {findings.filter(f=>f.tooth_code===tooth).length}</p>{loading&&<p className="helper">Loading chart…</p>}{loadError&&<p className="alert danger">{loadError}</p>}</Card><Card><Heading title="Record clinical finding"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();const r=await post(`/entities/${eid}/tooth-findings`,{patient_id:Number(patient),visit_id:Number(visit),tooth_code:tooth,surface,condition,notes});if(r){setNotes('');setFindings(old=>[...old,{id:r.id,tooth_code:tooth,surface,condition,notes}])}}}><Field label="Visit"><select value={visit} onChange={e=>setVisit(e.target.value)} required><option value="">Choose visit</option>{visits.map(v=><option value={v.id} key={v.id}>{v.visit_no} · {v.diagnosis||'Consultation'}</option>)}</select></Field><Field label="FDI tooth number"><input value={tooth} readOnly/></Field><Field label="Surface"><select value={surface} onChange={e=>setSurface(e.target.value)}>{['whole','mesial','distal','occlusal','buccal','lingual','palatal','incisal'].map(x=><option key={x} value={x}>{x}</option>)}</select></Field><Field label="Finding"><select value={condition} onChange={e=>setCondition(e.target.value)}>{['caries','restoration','missing','fracture','impacted','mobility','periodontal finding','healthy','other'].map(x=><option key={x} value={x}>{x}</option>)}</select></Field><Field label="Clinical notes"><textarea rows="3" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Clinical observations and advice…"/></Field><button className="primary" disabled={busy||!patient||!visit}>Save finding</button></form><Heading title="Finding history"/>{findings.slice(0,15).map(f=><div className="entity-row" key={f.id}><span className="entity-emblem">{f.tooth_code}</span><div><b>{f.condition} · {f.surface}</b><small>{f.notes||'No additional notes'}</small></div></div>)}{!findings.length&&<Empty text="No findings for this patient yet."/>}</Card></div></>
}
function TreatmentSessions({cache,eid,post,busy,patientId}) {
 const [createOpen,setCreateOpen]=useState(false);
 const [patient,setPatient]=useState(String(patientId||'')),[f,setF]=useState({treatment_id:'',visit_id:'',performed_by:'',performed_at:nowlocal(),procedure_notes:'',progress:'in_progress'});
 useEffect(()=>{setPatient(String(patientId||''));setF(x=>({...x,treatment_id:'',visit_id:''}))},[eid,patientId]);
 const visits=(cache.visits||[]).filter(v=>v.patient_id===Number(patient));const tids=new Set(visits.map(v=>v.id));
 const treatments=(cache.treatments||[]).filter(t=>tids.has(t.visit_id));const chosen=treatments.find(t=>t.id===Number(f.treatment_id));
 const sessions=(cache['treatment-sessions']||[]).filter(x=>!patient||treatments.some(t=>t.id===x.treatment_id));
 const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({treatment_id:'',visit_id:'',performed_by:'',performed_at:nowlocal(),procedure_notes:'',progress:'in_progress'});if(!patientId)setPatient('')}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Session</NewAction></div><Drawer repeatEntry open={createOpen} title="New Treatment Session" onClose={()=>setCreateOpen(false)}><Card><Heading title="Record treatment session"/><form className="form-grid" onSubmit={async e=>{e.preventDefault();const r=await saveEntry(`/entities/${eid}/treatment-sessions`,{...f,treatment_id:Number(f.treatment_id),visit_id:Number(f.visit_id),performed_by:Number(f.performed_by),performed_at:new Date(f.performed_at).toISOString()});if(r)setF(x=>({...x,procedure_notes:'',progress:'in_progress'}))}}>{!patientId&&<Field label="Patient"><select required value={patient} onChange={e=>{setPatient(e.target.value);setF(x=>({...x,treatment_id:'',visit_id:''}))}}><PatientOptions patients={cache.patients||[]}/></select></Field>}<Field label="Planned treatment"><select required value={f.treatment_id} onChange={e=>setF({...f,treatment_id:e.target.value})}><option value="">Select procedure</option>{treatments.map(t=><option value={t.id} key={t.id}>{t.description} · Tooth {t.tooth||'—'} · {t.status}</option>)}</select></Field><Field label="Session visit"><select required value={f.visit_id} onChange={e=>setF({...f,visit_id:e.target.value})}><option value="">Choose visit</option>{visits.map(v=><option value={v.id} key={v.id}>{v.visit_no}</option>)}</select></Field><Field label="Treatment performed by"><select required value={f.performed_by} onChange={e=>setF({...f,performed_by:e.target.value})}><DoctorOptions doctors={cache.doctors||[]}/></select></Field><Field label="Performed at"><input type="datetime-local" required value={f.performed_at} onChange={e=>setF({...f,performed_at:e.target.value})}/></Field><Field label="Treatment progress"><select value={f.progress} onChange={e=>setF({...f,progress:e.target.value})}><option value="in_progress">In progress</option><option value="completed">Completed</option></select></Field><Field label="Procedure notes"><textarea required rows="4" value={f.procedure_notes} onChange={e=>setF({...f,procedure_notes:e.target.value})}/></Field>{chosen?.status==='completed'&&<p className="helper">Completed procedures cannot accept another session.</p>}<button className="primary" disabled={busy||!chosen||chosen.status==='completed'}>Save treatment session</button></form></Card></Drawer><Card><Heading title="Session history"/>{sessions.map(s=><div className="entity-row" key={s.id}><span className="entity-emblem"><Stethoscope size={20}/></span><div><b>{s.treatment_name} · {s.progress.replace('_',' ')}</b><small>{s.performed_by_name} · {new Date(s.performed_at).toLocaleString('en-IN')}</small><small>{s.procedure_notes}</small></div></div>)}{!sessions.length&&<Empty text="No recorded treatment sessions."/>}</Card></>
}

function DoctorIdentityLinks({entities,isSuper,api,post,busy}){
 const [profiles,setProfiles]=useState({}),[left,setLeft]=useState(''),[right,setRight]=useState(''),[links,setLinks]=useState([]),[error,setError]=useState('');
 useEffect(()=>{if(!isSuper)return;let active=true;Promise.all([Promise.all(entities.map(async e=>({entity:e,doctors:await api(`/entities/${e.id}/doctors`)}))),api('/clinician-links')]).then(([list,existing])=>{if(active){setProfiles(Object.fromEntries(list.map(x=>[x.entity.id,x.doctors])));setLinks(existing)}}).catch(x=>{if(active)setError(x.message)});return()=>{active=false}},[entities,isSuper,api]);
 if(!isSuper)return <Card><Empty text="Super administrator access is required to link doctor profiles."/></Card>;
 const choices=entities.flatMap(e=>(profiles[e.id]||[]).map(d=>({id:e.id+':'+d.id,label:e.name+' — '+d.name,entity_id:e.id,doctor_id:d.id})));
 const selected=choices.filter(c=>c.id===left||c.id===right);
 return <div className="two-col"><Card><Heading title="Link a shared doctor's profiles"/><p className="helper">Use this only for the same individual doctor working at two separate entities. Linkage affects scheduling only. Patient identities, notes and financial records remain independent.</p>{error&&<p className="alert danger">{error}</p>}<div className="form-grid"><Field label="Doctor profile in first entity"><select value={left} onChange={e=>setLeft(e.target.value)}><option value="">Choose doctor</option>{choices.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></Field><Field label="Doctor profile in second entity"><select value={right} onChange={e=>setRight(e.target.value)}><option value="">Choose doctor</option>{choices.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></Field><button className="primary" disabled={busy||selected.length!==2||selected[0].entity_id===selected[1].entity_id} onClick={async()=>{const result=await post('/clinician-links',{profiles:selected.map(({entity_id,doctor_id})=>({entity_id,doctor_id}))});if(result){setLinks(await api('/clinician-links'));setLeft('');setRight('')}}}>Link profiles to prevent cross-entity double-booking</button></div></Card><Card><Heading title="Existing shared clinician links"/>{links.map(l=><div className="entity-row" key={l.entity_id+':'+l.doctor_id}><ShieldCheck size={18}/><div><b>{l.name} · {l.entity_name}</b><small>Shared clinician key: {l.clinician_key.slice(0,8)}…</small></div></div>)}{!links.length&&<Empty text="No doctor profiles linked yet."/>}</Card></div>
}
createRoot(document.getElementById('root')).render(<><App/><AppDialogs/></>);


function PartialInvoice({eid,estimate,post,busy}){
 const [selected,setSelected]=useState([]);
 const remaining=(estimate.items||[]).filter(x=>!x.invoice_id);
 useEffect(()=>setSelected([]),[estimate.id,estimate.invoiced_paise]);
 if(!remaining.length)return <p className="helper">All treatment lines have been invoiced.</p>;
 return <div className="partial-invoice"><b>Invoice selected procedures</b>{remaining.map(line=><label className="estimate-option" key={line.id}><input type="checkbox" checked={selected.includes(line.id)} onChange={ev=>setSelected(a=>ev.target.checked?[...a,line.id]:a.filter(x=>x!==line.id))}/><span>{line.description}</span><strong>{rupees(line.amount_paise)}</strong></label>)}<button className="primary" disabled={busy||!selected.length} onClick={async()=>{const done=await post(`/entities/${eid}/estimates/${estimate.id}/invoice-selected`,{item_ids:selected});if(done)setSelected([])}}>Invoice {selected.length} selected · {rupees(remaining.filter(x=>selected.includes(x.id)).reduce((a,x)=>a+x.amount_paise,0))}</button></div>
}
function StaffAccounts({eid,entities=[],api,post,busy}){
 const ROLE_LABELS={admin:'Admin',reception:'Reception',doctor:'Doctor',billing:'Billing',viewer:'Viewer'};
 const [createOpen,setCreateOpen]=useState(false);
 const [staff,setStaff]=useState([]),[form,setForm]=useState({username:'',password:'',role:'reception',entityId:String(eid)}),[err,setErr]=useState('');
 useEffect(()=>{setForm(f=>({...f,entityId:String(eid)}))},[eid]);
 const reload=useCallback(()=>api(`/entities/${eid}/staff-accounts`).then(setStaff).catch(e=>setErr(e.message)),[api,eid]);
 useEffect(()=>{reload()},[reload]);
 const changeRole=async(x,role)=>{if(role===x.role)return;const ok=await confirmAction(`Change ${x.username}'s role in this entity to ${ROLE_LABELS[role]}? All their current sessions will be revoked.`);if(!ok)return;const r=await post(`/entities/${eid}/staff-accounts/${x.id}/role`,{role},'PATCH');if(r)reload()};
 const removeAccess=async x=>{const ok=await confirmAction(`Remove ${x.username}'s access ONLY to this entity? Other entity memberships remain active, but their current sessions will be revoked.`,true);if(!ok)return;const r=await post(`/entities/${eid}/staff-accounts/${x.id}/membership`,{},'DELETE');if(r)reload()};
 const changeGlobalStatus=async x=>{const reactivate=!x.active;const ok=await confirmAction(reactivate?`Reactivate ${x.username} globally? This restores access across ALL entities where they have memberships.`:`Deactivate ${x.username} globally across ALL entities and revoke all sessions?`,!reactivate);if(!ok)return;const r=await post(`/entities/${eid}/staff-accounts/${x.id}/${reactivate?'reactivate':'deactivate'}`,{},'PATCH');if(r)reload()};
 const create=async e=>{e.preventDefault();const targetId=Number(form.entityId);if(!entities.some(x=>Number(x.id)===targetId)){setErr('Choose an entity you are authorized to manage.');return}const r=await post(`/entities/${targetId}/staff-accounts`,{username:form.username,password:form.password,role:form.role});if(r){setForm({username:'',password:'',role:'reception',entityId:String(eid)});if(targetId===Number(eid))reload()}};
 return <><div className="patient-action-bar"><NewAction onClick={()=>{setErr('');setForm(f=>({...f,entityId:String(eid)}));setCreateOpen(true)}}>Add Staff</NewAction></div>
 <Drawer repeatEntry open={createOpen} title="Add Staff Account" onClose={()=>setCreateOpen(false)}><Card><Heading title="Create Staff Login"/><p className="helper">Choose the entity, username, initial password and role. Each account receives access only to the selected entity.</p>
 <form className="form-grid staff-create-form" onSubmit={create}>
 <label className="staff-entity-selection">Entity<select required value={form.entityId} onChange={e=>setForm(f=>({...f,entityId:e.target.value}))}><option value="">Select Entity</option>{entities.map(ent=><option value={ent.id} key={ent.id}>{ent.name}</option>)}</select><small>Only entities you can administer may be selected.</small></label>
 <Field label="Username"><input required minLength={3} maxLength={60} autoComplete="off" value={form.username} onChange={e=>setForm(f=>({...f,username:sentenceCase(e.target.value)}))}/></Field>
 <Field label="Initial Password (12+ characters)"><input required type="password" minLength={12} autoComplete="new-password" value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))}/></Field>
 <Field label="Role"><select value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>{Object.entries(ROLE_LABELS).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></Field>
 <div className="rd-form-actions"><button className="primary" disabled={busy||!form.entityId}>Create Staff Account</button></div></form></Card></Drawer>
 <Card><Heading title="Staff with access to this entity"/><p className="helper">Role changes and access removal revoke existing sessions. Removing access to this entity is different from globally deactivating an account.</p>{err&&<div className="alert danger" role="alert">{err}</div>}
 {staff.map(x=><div key={x.id} className="entity-row staff-access-row"><span className="entity-emblem"><Users size={18}/></span><div><b>{x.full_name||displayLabel(x.username)}</b><small>{x.full_name&&x.username+' · '}{x.active?'Active':'Globally Deactivated'}</small></div>
 <div className="staff-access-actions">{x.active===1&&<><select aria-label={'Role for '+x.username} value={x.role} disabled={busy||x.id===1} onChange={e=>changeRole(x,e.target.value)}>{Object.entries(ROLE_LABELS).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><button type="button" className="outline" disabled={busy||x.id===1} onClick={()=>removeAccess(x)}>Remove Entity Access</button></>}
 <button type="button" className="outline" disabled={busy||x.id===1} onClick={()=>changeGlobalStatus(x)}>{x.active?'Deactivate Globally':'Reactivate Globally'}</button></div></div>)}{!staff.length&&<Empty text="No accessible staff accounts."/>}</Card></>
}
function Consents({cache,eid,post,api,busy,patientId}) {
 const [createOpen,setCreateOpen]=useState(false);
 const [f,setF]=useState({patient_id:String(patientId||''),visit_id:'',procedure_description:'',consent_version:'v1',consent_text:'',acknowledged_by:'',acknowledged_at:nowlocal()});
 const [records,setRecords]=useState([]),[err,setErr]=useState('');
 useEffect(()=>{if(!f.patient_id){setRecords([]);return}api(`/entities/${eid}/consents?patient_id=${f.patient_id}`).then(setRecords).catch(e=>setErr(e.message))},[api,eid,f.patient_id]);
 const visits=(cache.visits||[]).filter(x=>x.patient_id===Number(f.patient_id));
 const saveEntry=async(...args)=>{const result=await post(...args);if(result){setF({patient_id:String(patientId||''),visit_id:'',procedure_description:'',consent_version:'v1',consent_text:'',acknowledged_by:'',acknowledged_at:nowlocal()})}return result};
 return <><div className="patient-action-bar"><NewAction onClick={()=>setCreateOpen(true)}>New Consent</NewAction></div><Drawer repeatEntry open={createOpen} title="New Consent Acknowledgment" onClose={()=>setCreateOpen(false)}><Card><Heading title="Record patient consent acknowledgment"/><p className="helper">This development register stores the wording, version, patient/guardian name and timestamp. It is not a legally verified e-signature or proof of identity.</p><form className="form-grid" onSubmit={async e=>{e.preventDefault();let r=await saveEntry(`/entities/${eid}/consents`,{...f,patient_id:Number(f.patient_id),visit_id:Number(f.visit_id)||null,acknowledged_at:new Date(f.acknowledged_at).toISOString()});if(r&&patientId){try{setRecords(await api(`/entities/${eid}/consents?patient_id=${patientId}`))}catch(e){setErr(e.message)}}}}>{!patientId&&<Field label="Patient"><select required value={f.patient_id} onChange={e=>setF({...f,patient_id:e.target.value,visit_id:''})}><PatientOptions patients={cache.patients||[]}/></select></Field>}<Field label="Visit (optional)"><select value={f.visit_id} onChange={e=>setF({...f,visit_id:e.target.value})}><option value="">General consent / no visit</option>{visits.map(v=><option key={v.id} value={v.id}>{v.visit_no}</option>)}</select></Field><Field label="Procedure"><input required value={f.procedure_description} onChange={e=>setF({...f,procedure_description:e.target.value})}/></Field><Field label="Document version"><input required value={f.consent_version} onChange={e=>setF({...f,consent_version:e.target.value})}/></Field><Field label="Exact consent wording"><textarea required minLength={10} rows={5} value={f.consent_text} onChange={e=>setF({...f,consent_text:e.target.value})}/></Field><Field label="Acknowledged by (patient / guardian)"><input required value={f.acknowledged_by} onChange={e=>setF({...f,acknowledged_by:e.target.value})}/></Field><Field label="Acknowledgment date and time"><input required type="datetime-local" value={f.acknowledged_at} onChange={e=>setF({...f,acknowledged_at:e.target.value})}/></Field><button disabled={busy} className="primary">Save acknowledgment record</button></form></Card></Drawer><Card><Heading title="Consent history"/>{err&&<p className="helper">{err}</p>}{records.map(r=><div key={r.id} className="entity-row"><span className="entity-emblem"><ShieldCheck size={18}/></span><div><b>{r.procedure_description}</b><small>{r.consent_version} · {r.acknowledged_by} · {new Date(r.acknowledged_at).toLocaleString('en-IN')}</small><small>{r.consent_text}</small></div></div>)}{!records.length&&<Empty text="Select a patient to view consent history."/>}</Card></>
}

function SecureThumbnail({eid,pid,doc,token}){
 const [src,setSrc]=useState('');
 useEffect(()=>{if(!doc.mime_type?.startsWith('image/'))return;let live=true;let uri='';fetch(`${BASE}/api/entities/${eid}/patients/${pid}/documents/${doc.id}/preview`,{headers:{Authorization:'Bearer '+token}}).then(r=>{if(!r.ok)throw Error('Preview not available');return r.blob()}).then(blob=>{uri=URL.createObjectURL(blob);if(live)setSrc(uri);else URL.revokeObjectURL(uri)}).catch(()=>{});return()=>{live=false;if(uri)URL.revokeObjectURL(uri)}},[eid,pid,doc.id,doc.mime_type,token]);
 return doc.mime_type==='application/pdf'?<><FileText size={40}/><span>PDF</span></>:src?<img alt={doc.original_name+' thumbnail'} className="secure-thumb-image" src={src}/>:<><Eye size={40}/><span>IMAGE</span></>;
}

function Documents({eid,cache,token,patientId}){
 const pid=String(patientId||cache.patients?.[0]?.id||'');
 const [visitId,setVisitId]=useState(''),[category,setCategory]=useState('xray'),[file,setFile]=useState(null),[files,setFiles]=useState([]);
 const [showUpload,setShowUpload]=useState(false),[layout,setLayout]=useState('grid'),[categoryFilter,setCategoryFilter]=useState('all'),[query,setQuery]=useState('');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[working,setWorking]=useState(false),[viewDoc,setViewDoc]=useState(null),[blobUrl,setBlobUrl]=useState(''),[zoom,setZoom]=useState(100),[rotation,setRotation]=useState(0);
 const previewViewport=useRef(null), dragStart=useRef(null);
 const [pan,setPan]=useState({x:0,y:0});
 const adjustZoom=delta=>setZoom(z=>Math.min(400,Math.max(25,z+delta)));
 const resetView=()=>{setZoom(100);setPan({x:0,y:0});setRotation(0)};
 useEffect(()=>{const el=previewViewport.current;if(!el||!viewDoc||viewDoc.mime_type==='application/pdf')return;
  const handler=e=>{e.preventDefault();e.stopPropagation();setZoom(z=>Math.min(400,Math.max(25,z+(e.deltaY<0?20:-20))))};
  el.addEventListener('wheel',handler,{passive:false});return()=>el.removeEventListener('wheel',handler)
 },[viewDoc,blobUrl]);
 useEffect(()=>{if(!viewDoc)return;const key=e=>{if(e.key==='Escape')setViewDoc(null)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[viewDoc]);
 const onPanStart=e=>{if(e.button!==0||viewDoc?.mime_type==='application/pdf')return;
  dragStart.current={x:e.clientX,y:e.clientY,panX:pan.x,panY:pan.y};e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault()};
 const onPanMove=e=>{if(!dragStart.current)return;const d=dragStart.current;setPan({x:d.panX+e.clientX-d.x,y:d.panY+e.clientY-d.y})};
 const onPanEnd=e=>{dragStart.current=null;if(e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)};
 const visits=(cache.visits||[]).filter(v=>v.patient_id===Number(pid));
 const endpoint=`${BASE}/api/entities/${eid}/patients/${pid}/documents`,headers={Authorization:'Bearer '+token};
 const reload=useCallback(async()=>{if(!pid){setFiles([]);return}try{const r=await fetch(endpoint,{headers:{Authorization:'Bearer '+token}});const data=await r.json();if(!r.ok)throw Error(data.detail||'Cannot load documents');setFiles(data)}catch(e){setError(e.message)}},[endpoint,token,pid]);
 useEffect(()=>{setFiles([]);setShowUpload(false);setViewDoc(null);setFile(null);setError('');setMessage('')},[eid,pid]);
 useEffect(()=>{reload()},[reload]);
 useEffect(()=>{if(!viewDoc)return;let active=true,uri='';setBlobUrl('');setZoom(100);setRotation(0);setPan({x:0,y:0});fetch(`${endpoint}/${viewDoc.id}/preview`,{headers}).then(async r=>{if(!r.ok)throw Error('Document preview unavailable');const blob=await r.blob();const safeBlob=viewDoc.mime_type==='application/pdf' ? new Blob([blob],{type:'application/pdf'}) : blob;uri=URL.createObjectURL(safeBlob);if(active)setBlobUrl(uri);else URL.revokeObjectURL(uri)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false;if(uri)URL.revokeObjectURL(uri)}},[viewDoc,endpoint,token]);
 async function upload(e){e.preventDefault();if(!file||!pid||working)return;const input=e.currentTarget.querySelector('input[type=file]');setError('');setMessage('');setWorking(true);try{if(file.size>10*1024*1024)throw Error('Maximum file size is 10 MB');const data=new FormData();data.append('uploaded',file);data.append('category',category);if(visitId)data.append('visit_id',visitId);const r=await fetch(endpoint,{method:'POST',headers,body:data});const j=await r.json();if(!r.ok)throw Error(j.detail||'Upload failed');setFile(null);input.value='';setMessage('Document uploaded. Choose another file to continue.');await reload();input.focus()}catch(e){setError(e.message)}finally{setWorking(false)}}
 async function download(d){try{const r=await fetch(`${endpoint}/${d.id}/download`,{headers});if(!r.ok)throw Error('Download not permitted');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=d.original_name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(e.message)}}
 const filtered=files.filter(d=>(categoryFilter==='all'||d.category===categoryFilter)&&d.original_name.toLowerCase().includes(query.toLowerCase()));
 const groups=[['all','All'],['xray','Dental X-ray'],['clinical_photo','Photos'],['consent','Consents'],['report','Reports'],['other','Other']];
 return <><Card><Heading title="Patient Documents" action={<NewAction onClick={()=>setShowUpload(true)}>Upload Document</NewAction>}/>
 {error&&<p className="alert danger">{error}</p>}{message&&<p className="alert success">{message}</p>}
 <div className="documents-toolbar"><div className="tabs">{groups.map(([k,label])=><button key={k} type="button" className={categoryFilter===k?'active':''} onClick={()=>setCategoryFilter(k)}>{label}</button>)}</div><div className="documents-right"><input placeholder="Search documents" aria-label="Search documents" value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" className="outline" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><Grid3X3 size={17}/></button><button type="button" className="outline" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={17}/></button></div></div>
 <div className={layout==='grid'?'document-grid':'document-list'}>{filtered.map(d=><button className="document-item" key={d.id} type="button" onClick={()=>setViewDoc(d)}><div className="document-thumb"><SecureThumbnail eid={eid} pid={pid} doc={d} token={token}/></div><div className="document-info"><strong>{d.original_name}</strong><small>{d.category.replace('_',' ')} · {(d.size_bytes/1024).toFixed(1)} KB</small><small>{new Date(d.created_at).toLocaleString('en-IN')}</small></div></button>)}</div>
 {!filtered.length&&<Empty text="No documents found in this category."/>}
 </Card>
 <Drawer dismissOnBackdrop={false} title="Upload Clinical Document" open={showUpload} onClose={()=>{if(!working)setShowUpload(false)}}><p className="helper">Private JPG, PNG or PDF; maximum 10 MB. This file will be linked to the current patient.</p><form className="form-grid" onSubmit={upload}>{message&&<p className="alert success" role="status">{message}</p>}{error&&<p className="alert danger" role="alert">{error}</p>}<Field label="Related visit (optional)"><select value={visitId} onChange={e=>setVisitId(e.target.value)}><option value="">General patient document</option>{visits.map(v=><option value={v.id} key={v.id}>{v.visit_no}</option>)}</select></Field><Field label="Category"><select value={category} onChange={e=>setCategory(e.target.value)}>{groups.filter(([k])=>k!=='all').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field><Field label="Choose a file"><input type="file" required accept=".jpg,.jpeg,.png,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></Field><button className="primary" disabled={!file||working}>{working?'Uploading…':'Upload document'}</button></form></Drawer>
 {viewDoc&&<div className="preview-overlay" role="dialog" aria-modal="true" aria-label="Document preview" onKeyDown={e=>{if(e.key==='Escape')setViewDoc(null)}}>
   <div className="preview-shell">
    <div className="preview-header"><strong title={viewDoc.original_name}>{viewDoc.original_name}</strong><div className="preview-controls">
     <button type="button" className="outline" onClick={()=>adjustZoom(-25)} aria-label="Zoom out"><ZoomOut size={17}/></button>
     <span className="preview-zoom-label">{zoom}%</span>
     <button type="button" className="outline" onClick={()=>adjustZoom(25)} aria-label="Zoom in"><ZoomIn size={17}/></button>
     <button type="button" className="outline" onClick={resetView} aria-label="Reset zoom">100%</button>
     {viewDoc.mime_type!=='application/pdf'&&<button type="button" className="outline" onClick={()=>setRotation(r=>(r+90)%360)} aria-label="Rotate"><RotateCw size={17}/></button>}
     {viewDoc.mime_type==='application/pdf'&&blobUrl&&<button type="button" className="outline" onClick={()=>window.open(blobUrl,'_blank','noopener,noreferrer')} title="Open PDF in browser tab">Open PDF</button>}
     <button type="button" className="outline" onClick={()=>download(viewDoc)} aria-label="Download"><Download size={17}/></button>
     <button type="button" className="outline" onClick={()=>setViewDoc(null)} aria-label="Close"><X size={17}/></button>
    </div></div>
    <div className="preview-canvas" ref={previewViewport} onPointerDown={onPanStart} onPointerMove={onPanMove} onPointerUp={onPanEnd} onPointerCancel={onPanEnd}>
     {!blobUrl?<span>Loading preview…</span>:viewDoc.mime_type==='application/pdf'?
       <div className="pdf-preview-frame" style={{width:"100%",height:"100%"}}>
        <object type="application/pdf" data={`${blobUrl}#toolbar=1&navpanes=0&zoom=${zoom}`} className="pdf-preview" aria-label={'PDF document '+viewDoc.original_name}>
         <div className="pdf-fallback"><FileText size={48}/><p>This browser cannot display the PDF inline.</p><button className="outline" type="button" onClick={()=>download(viewDoc)}>Download PDF</button></div>
        </object>
       </div>:
       <div className="image-preview-stage"><img draggable="false" alt={viewDoc.original_name} src={blobUrl} style={{transform:`translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom/100}) rotate(${rotation}deg)`}}/></div>}
    </div>
    <div className="preview-hint">{viewDoc.mime_type==='application/pdf'?'Use zoom buttons and scroll between PDF pages. If preview is blank, click Open PDF.':'Mouse wheel: zoom · Click and drag: move image · Zoom controls: 25%–400%'}</div>
   </div>
  </div>}
 </>;
}

function ClinicalNotes({eid,cache,api,patientId,post,token}){
 const patientIdFixed=Number(patientId||cache.patients?.[0]?.id||0);
 const localDraftKey=(recordId)=>`rd-clinical-draft-v1:${eid}:${patientIdFixed}:${recordId||'new'}`;
 const cryptKey=async()=>{if(!token||!window.crypto?.subtle)return null;const savedSecret=sessionStorage.getItem('rd-recovery-secret-v1');const raw=savedSecret?Uint8Array.from(savedSecret.match(/../g).map(x=>parseInt(x,16))):await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt'])};
 const protectDraft=async value=>{const key=await cryptKey();if(!key)return null;const iv=crypto.getRandomValues(new Uint8Array(12));const encoded=new TextEncoder().encode(JSON.stringify(value));const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoded));return JSON.stringify({iv:Array.from(iv),data:Array.from(encrypted)})};
 const decodeDraft=async raw=>{const key=await cryptKey();if(!key)return null;const payload=JSON.parse(raw);const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(payload.iv)},key,new Uint8Array(payload.data));return JSON.parse(new TextDecoder().decode(bytes))};

 const visits=(cache.visits||[]).filter(v=>v.patient_id===patientIdFixed).sort((a,b)=>b.id-a.id);
 const activeVisit=visits[0]||null;
 const [visitEdit,setVisitEdit]=useState(null),[visitEditHistory,setVisitEditHistory]=useState(null),[visitVersions,setVisitVersions]=useState({}),[visitDraft,setVisitDraft]=useState(null),[visitError,setVisitError]=useState('');
 const [clinicalPhrases,setClinicalPhrases]=useState([]);
 useEffect(()=>{let live=true;api(`/entities/${eid}/v4/clinical-text-templates`).then(a=>{if(live)setClinicalPhrases(a)}).catch(()=>{if(live)setClinicalPhrases([])});return()=>{live=false}},[api,eid]);
 const [recovered,setRecovered]=useState(null),[localDraftStatus,setLocalDraftStatus]=useState('');
 const [notes,setNotes]=useState([]),[editorOpen,setEditorOpen]=useState(false),[noteId,setNoteId]=useState(null),[version,setVersion]=useState(0),[body,setBody]=useState(''),[doctorId,setDoctorId]=useState(''),[dirty,setDirty]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[history,setHistory]=useState(null);
 const inFlight=useRef(false),lastSaved=useRef({body:'',doctorId:''}),latestInput=useRef({body:'',doctorId:''});const [retryTick,setRetryTick]=useState(0);
 const reload=useCallback(()=>{if(!patientIdFixed){setNotes([]);return Promise.resolve()}return api(`/entities/${eid}/clinical-notes?patient_id=${patientIdFixed}`).then(setNotes).catch(e=>setError(e.message))},[api,eid,patientIdFixed]);
 useEffect(()=>{setEditorOpen(false);setBody('');setNoteId(null);setDirty(false);setHistory(null);setNotes([]);reload()},[eid,patientIdFixed,reload]);
 const attemptRecovery=async(recordId,serverBody='')=>{setRecovered(null);try{const raw=localStorage.getItem(localDraftKey(recordId));if(!raw)return;const recoveredDraft=await decodeDraft(raw);if(!recoveredDraft||Date.now()-recoveredDraft.at>24*60*60*1000){localStorage.removeItem(localDraftKey(recordId));return}if(recoveredDraft.body?.trim()&&recoveredDraft.body!==serverBody)setRecovered({...recoveredDraft,recordId});}catch(_){setLocalDraftStatus('Local draft unavailable on this device')}};
 useEffect(()=>{if(!editorOpen||!dirty||!body.trim()||!activeVisit||!token)return;let active=true;const timer=setTimeout(async()=>{try{const sealed=await protectDraft({body,doctorId,at:Date.now()});if(active&&sealed){localStorage.setItem(localDraftKey(noteId),sealed);setLocalDraftStatus('Encrypted recovery copy saved on device')}}catch(_){if(active)setLocalDraftStatus('Local recovery unavailable; server auto-save continues')}},750);return()=>{active=false;clearTimeout(timer)}},[editorOpen,body,doctorId,dirty,activeVisit?.id,noteId,token]);
 const openNew=()=>{latestInput.current={body:'',doctorId:''};setNoteId(null);setVersion(0);setBody('');setDoctorId('');setDirty(false);setStatus('');lastSaved.current={body:'',doctorId:''};setEditorOpen(true);void attemptRecovery(null,'')};
 const openExisting=n=>{latestInput.current={body:n.current_body||n.body,doctorId:String(n.doctor_id||'')};setNoteId(n.id);setVersion(n.version||0);setBody(n.current_body||n.body);setDoctorId(String(n.doctor_id||''));setDirty(false);setStatus('');lastSaved.current={body:n.current_body||n.body,doctorId:String(n.doctor_id||'')};setEditorOpen(true);void attemptRecovery(n.id,n.current_body||n.body)};
 async function saveNote(method='manual'){
  if(inFlight.current||!body.trim()||!activeVisit||!doctorId)return;
  if(!dirty&&noteId){setStatus('Saved');return}
  const savedBody=body,savedDoctor=doctorId;inFlight.current=true;setStatus('Saving…');setError('');
  try{
   const res=noteId?await api(`/entities/${eid}/clinical-notes/${noteId}/content`,{body:savedBody,doctor_id:Number(savedDoctor),expected_version:version,save_method:method},'PUT'):await api(`/entities/${eid}/clinical-notes/v24`,{patient_id:patientIdFixed,visit_id:activeVisit.id,doctor_id:Number(savedDoctor),body:savedBody,save_method:method},'POST');
   if(res.id)setNoteId(res.id);if(res.version!==undefined)setVersion(res.version);
   lastSaved.current={body:savedBody,doctorId:savedDoctor};const hasNewInput=latestInput.current.body!==savedBody||latestInput.current.doctorId!==savedDoctor;setDirty(hasNewInput);if(!hasNewInput){localStorage.removeItem(localDraftKey(noteId));setRecovered(null);setLocalDraftStatus('')}setStatus(hasNewInput?'Unsaved changes':'Saved at '+new Date().toLocaleTimeString('en-IN'));if(hasNewInput)setRetryTick(n=>n+1);await reload();
  }catch(e){setStatus('Save failed');setError(e.message)}finally{inFlight.current=false}
 }
 useEffect(()=>{if(!editorOpen||!dirty||!body.trim()||!activeVisit)return;const timeout=setTimeout(()=>{saveNote('auto')},2000);return()=>clearTimeout(timeout)},[body,doctorId,dirty,editorOpen,activeVisit?.id,retryTick]);
 const shortcutTail=body.match(/(?:^|\s)([A-Za-z0-9_]{2,30})$/)?.[1]?.toLowerCase()||'';
 const matchingPhrases=shortcutTail?clinicalPhrases.filter(x=>x.shortcut.startsWith(shortcutTail)).slice(0,5):[];
 const choosePhrase=phrase=>{const updated=body.slice(0,body.length-shortcutTail.length)+phrase.phrase+' ';latestInput.current={body:updated,doctorId};setBody(updated);setDirty(true);setStatus('Unsaved changes')};
 const close=async()=>{if(dirty&&!await confirmAction('This note has unsaved changes. Close anyway?'))return;setEditorOpen(false)};
 const editVisit=async v=>{setVisitError('');setVisitEditHistory(null);setVisitEdit(v);setVisitDraft({complaint:v.complaint||'',diagnosis:v.diagnosis||'',notes:v.notes||''});try{const history=await api(`/entities/${eid}/visits/${v.id}/clinical-history`);setVisitVersions(x=>({...x,[v.id]:history[0]?.version||0}))}catch(err){setVisitError(err.message)}};
 const saveVisit=async()=>{if(!visitEdit||!visitDraft)return;try{const result=await post(`/entities/${eid}/visits/${visitEdit.id}/clinical-content`,{...visitDraft,expected_version:visitVersions[visitEdit.id]||0},'PUT');if(result){setVisitEdit(null);setVisitDraft(null);setVisitError('')}}catch(err){setVisitError(err.message)}};
 return <><Card><Heading title="Visit clinical records"/>
 <p className="helper">Chief complaint, diagnosis, and clinical notes entered during New Visit are stored with the visit and displayed here. Doctor and administrator edits are versioned.</p>
 {visits.map(v=><div className="visit-summary" key={v.id}><div><div className="rd-visit-date"><CalendarDays size={16}/>{new Date(v.created_at).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true})}</div>{v.complaint?.trim()&&v.complaint.trim()!=='.'&&<p><b>Chief complaint:</b> {v.complaint}</p>}{v.diagnosis?.trim()&&v.diagnosis.trim()!=='.'&&<p><b>Diagnosis:</b> {v.diagnosis}</p>}{v.notes?.trim()&&v.notes.trim()!=='.'&&<p><b>Clinical notes:</b> {v.notes}</p>}</div><div className="history-actions"><button type="button" className="outline" onClick={()=>editVisit(v)}><Pencil size={15}/> Edit visit notes</button><button type="button" className="outline" onClick={async()=>{try{const h=await api(`/entities/${eid}/visits/${v.id}/clinical-history`);setVisitEditHistory(x=>x?.id===v.id?null:{id:v.id,entries:h})}catch(err){setVisitError(err.message)}}}><Clock3 size={15}/> History</button></div>{visitEditHistory?.id===v.id&&<div className="revision-list">{visitEditHistory.entries.length?visitEditHistory.entries.map(x=><div key={x.version}><strong>Version {x.version}</strong> · {x.edited_by_name} · {new Date(x.created_at).toLocaleString('en-IN')}<p>Complaint: {x.complaint}</p><p>Diagnosis: {x.diagnosis}</p><p>Notes: {x.notes}</p><small>Previously: {x.previous_complaint} / {x.previous_diagnosis} / {x.previous_notes}</small></div>):<p>No edits yet. Original visit fields are preserved.</p>}</div>}</div>)}
 {!visits.length&&<Empty text="No visits yet. Create a visit to record initial observations."/>}
 {visitError&&<p className="alert danger">{visitError}</p>}
 </Card><Drawer open={!!visitEdit} title="Edit Visit Clinical Details" onClose={()=>{setVisitEdit(null);setVisitDraft(null)}}>{visitDraft&&<div className="form-grid"><p className="helper">Changes are recorded in the visit revision history.</p>{[['complaint','Chief complaint'],['diagnosis','Diagnosis'],['notes','Clinical notes']].map(([k,label])=><Field key={k} label={label}><textarea rows="5" value={visitDraft[k]} onChange={e=>setVisitDraft(d=>({...d,[k]:e.target.value}))}/></Field>)}<button type="button" className="primary" onClick={saveVisit}>Save visit changes</button>{visitError&&<p className="alert danger">{visitError}</p>}</div>}</Drawer>
 <Card><Heading title="Clinical note history" action={<NewAction onClick={openNew}>New Note</NewAction>}/>{error&&<p className="alert danger">{error}</p>}{!activeVisit&&<p className="alert danger">Create a visit before adding clinical notes. The current visit will be linked automatically.</p>}
 {notes.map(n=><div className="clinical-history-row" key={n.id}><span className="entity-emblem"><FileText size={20}/></span><div className="clinical-history-body"><strong>Note #{n.id} · {n.doctor_name||n.author_name}</strong><small>Created: {new Date(n.created_at).toLocaleString('en-IN')}</small><small>Last edited by {n.edited_by_name||n.author_name} · {new Date(n.last_edited_at||n.created_at).toLocaleString('en-IN')}</small><p>{n.current_body||n.body}</p><div className="history-actions"><button type="button" className="outline" onClick={()=>openExisting(n)}><Pencil size={15}/> Edit note</button><button type="button" className="outline" onClick={()=>setHistory(history===n.id?null:n.id)}><Clock3 size={15}/> Revision history ({n.version||0})</button></div>{history===n.id&&<div className="revision-list">{(n.revisions||[]).slice().reverse().map(r=><div key={r.version}><strong>Version {r.version}</strong> · {r.editor_name} · {r.save_method} · {new Date(r.created_at).toLocaleString('en-IN')}<p>{r.body}</p>{r.version>1&&<small>Previous: {r.previous_body}</small>}</div>)}</div>}</div></div>)}
 {!notes.length&&<Empty text="No clinical notes for this patient."/>}</Card>
 <Drawer open={editorOpen} title={noteId?'Edit Clinical Note':'New Clinical Note'} onClose={close}><div className="form-grid"><p className="helper">Patient and latest visit are linked automatically. Every successful save creates an auditable revision.</p><Field label="Doctor"><select value={doctorId} onChange={e=>{latestInput.current={body,doctorId:e.target.value};setDoctorId(e.target.value);setDirty(true)}}><option value="">Select doctor</option>{(cache.doctors||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="Clinical observations"><textarea spellCheck={true} autoCapitalize="sentences" value={body} rows="12" onChange={e=>{latestInput.current={body:e.target.value,doctorId};setBody(e.target.value);setDirty(true);setStatus('Unsaved changes')}} placeholder="Clinical findings, examination, diagnosis and treatment advice"/></Field>{matchingPhrases.length>0&&<div className="rd-phrase-suggestions" role="listbox" aria-label="Clinical phrase suggestions">{matchingPhrases.map(x=><button type="button" role="option" aria-selected={false} key={x.id} onClick={()=>choosePhrase(x)}><strong>{x.shortcut}</strong><span>{x.phrase}</span></button>)}</div>}<div className="autosave-status"><Cloud size={16}/>{status||'Auto-save enabled · 2 seconds after typing stops'}</div>{recovered&&<div className="rd-draft-recovery" role="alert"><strong>Unsaved clinical draft recovered</strong><small>Encrypted local draft saved {new Date(recovered.at).toLocaleString('en-IN')}. Review it before restoring; a server note may have changed.</small><p>{recovered.body.slice(0,250)}{recovered.body.length>250?'…':''}</p><div className="rd-form-actions"><button type="button" className="outline" onClick={()=>{setRecovered(null);localStorage.removeItem(localDraftKey(recovered.recordId))}}>Discard Draft</button><button type="button" className="outline" onClick={()=>{latestInput.current={body:recovered.body,doctorId:recovered.doctorId||doctorId};setBody(recovered.body);setDoctorId(recovered.doctorId||doctorId);setDirty(true);setRecovered(null);setStatus('Recovered draft – unsaved')}}>Restore Draft</button></div></div>}{localDraftStatus&&<small className="helper">{localDraftStatus}</small>}{error&&<p className="alert danger">{error}</p>}<button type="button" className="primary" onClick={()=>saveNote('manual')} disabled={!body.trim()||!activeVisit||!doctorId}><Save size={17}/> Save Note</button>{noteId&&!dirty&&<button type="button" className="outline" onClick={()=>{if(!inFlight.current)openNew()}}>New Clinical Note</button>}</div></Drawer>
 </>;
}

function CreditNotes({eid,cache,api,post,busy}){
 const [invoice,setInvoice]=useState(''),[amount,setAmount]=useState(''),[reason,setReason]=useState(''),[notes,setNotes]=useState([]),[error,setError]=useState('');
 const reload=useCallback(()=>api(`/entities/${eid}/credit-notes`).then(setNotes).catch(e=>setError(e.message)),[api,eid]);
 useEffect(()=>{reload()},[reload]);
 return <div className="two-col"><Card><Heading title="Issue credit note"/><p className="helper">Administrator-only adjustment of an unpaid invoice balance. This does not refund collected money or change the original invoice.</p><form className="form-grid" onSubmit={async e=>{e.preventDefault();let result=await post(`/entities/${eid}/credit-notes`,{invoice_id:Number(invoice),amount,reason});if(result){setInvoice('');setAmount('');setReason('');reload()}}}><Field label="Invoice"><select required value={invoice} onChange={e=>{setInvoice(e.target.value);setAmount('')}}><option value="">Select unpaid invoice</option>{(cache.invoices||[]).filter(i=>i.balance_paise>0).map(i=><option key={i.id} value={i.id}>{i.invoice_no} · {i.patient_name} · Due {rupees(i.balance_paise)}</option>)}</select></Field><Field label="Credit amount (₹)"><input type="number" required min="0.01" step=".01" max={((cache.invoices||[]).find(i=>i.id===Number(invoice))?.balance_paise||0)/100||undefined} value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label="Reason (required)"><textarea required minLength={5} value={reason} onChange={e=>setReason(e.target.value)}/></Field><button className="primary" disabled={busy||!invoice}>Issue credit note</button></form></Card><Card><Heading title="Issued credit notes"/>{error&&<p className="helper">{error}</p>}<div className="table-wrap"><table><thead><tr><th>Credit</th><th>Invoice</th><th>Amount</th><th>Reason</th></tr></thead><tbody>{notes.map(n=><tr key={n.id}><td>{n.credit_no}</td><td>{n.invoice_no}</td><td>{rupees(n.amount_paise)}</td><td>{n.reason}</td></tr>)}</tbody></table>{!notes.length&&<Empty text="No credit notes issued."/>}</div></Card></div>
}

function FinanceSummary({api,eid}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let alive=true;api(`/entities/${eid}/finance-summary`).then(x=>{if(alive)setData(x)}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false}},[api,eid]);
 return <Card><Heading title="Entity financial reconciliation"/>{error&&<p role="alert">{error}</p>}
 {data&&<><div className="kpi-grid">{[['Invoiced',data.invoiced_paise],['Credit notes',data.credited_paise],['Outstanding',data.outstanding_paise],['Active receipts',data.active_receipts_paise],['Unallocated advances',data.unallocated_receipts_paise],['Refunds recorded',data.recorded_refunds_paise]].map(([k,v])=><div className="kpi-card" key={k}><small>{k}</small><h2>{rupees(v)}</h2></div>)}</div><p className="helper">{data.note}</p></>}
 </Card>
}
function RefundRegister({api,eid,post,busy,cache}){
 const [records,setRecords]=useState([]),[error,setError]=useState(''),[form,setForm]=useState({receipt_id:'',amount:'',method:'upi',reference:'',reason:''});
 const refresh=()=>api(`/entities/${eid}/refunds`).then(setRecords).catch(e=>setError(e.message));
 useEffect(()=>{refresh()},[api,eid]);
 return <div className="two-col"><Card><Heading title="Record a refund"/><p className="helper">Only previously reversed receipts qualify. Recording does not transfer money.</p><form className="form-grid" onSubmit={async e=>{e.preventDefault();const r=await post(`/entities/${eid}/refunds`,{...form,receipt_id:Number(form.receipt_id)});if(r){refresh();setForm({receipt_id:'',amount:'',method:'upi',reference:'',reason:''})}}}>
 <Field label="Reversed receipt"><select required value={form.receipt_id} onChange={e=>setForm({...form,receipt_id:e.target.value})}><option value="">Select receipt</option>{(cache.receipts||[]).filter(r=>r.reversed).map(r=><option value={r.id} key={r.id}>{r.receipt_no} · {rupees(r.amount_paise)}</option>)}</select></Field>
 <Field label="Refund amount (₹)"><input type="number" min="0.01" step="0.01" required value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></Field>
 <Field label="Method"><select value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>{['upi','cash','bank','card','other'].map(x=><option key={x}>{x}</option>)}</select></Field>
 <Field label="Refund transaction reference"><input required minLength={3} value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})}/></Field>
 <Field label="Reason"><textarea required minLength={5} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field>
 <button className="primary" disabled={busy}>Record refund</button></form></Card><Card><Heading title="Refund history"/>{error&&<p>{error}</p>}{records.map(r=><div className="entity-row" key={r.id}><b>{r.refund_no} · {rupees(r.amount_paise)}</b><small>{r.receipt_no} · {r.reference} · {r.reason}</small></div>)}{!records.length&&<Empty/>}</Card></div>
}

// v2.0 diagnostic screen. NEVER merges PostgreSQL pilot IDs with the SQLite app.
function PgPilot({api,eid}){
 const receiptAttempt=useRef({fingerprint:null,key:null});
 const [operation,setOperation]=useState('registration');
 const [form,setForm]=useState({name:'Synthetic Test Patient',phone:'',registration_id:'',patient_id:'',
   visit_id:'',planned_by:'',description:'Dental consultation',tooth_number:'16',
   treatment_id:'',amount:'500.00',invoice_id:'',payment_mode:'CASH'});
 const [result,setResult]=useState(null),[message,setMessage]=useState('');
 const set=(field,value)=>setForm(x=>({...x,[field]:value}));
 useEffect(()=>{receiptAttempt.current={fingerprint:null,key:null};setResult(null);setMessage('');setForm(x=>({...x,registration_id:'',patient_id:'',visit_id:'',treatment_id:'',invoice_id:''}))},[eid]);
 const go=async(e)=>{
  e.preventDefault();setMessage('');setResult(null);
  const n=k=>Number(form[k]);const url=`/entities/${eid}/pg-pilot`;
  try{
   let path='',body=null,method='POST';
   if(operation==='registration'){path='/registrations';body={name:form.name,phone:form.phone};}
   if(operation==='checkin'){path='/check-in';body={registration_id:n('registration_id')};}
   if(operation==='visit'){path='/visits';body={patient_id:n('patient_id'),chief_complaint:'Synthetic test visit'};}
   if(operation==='treatment'){path='/treatments';body={patient_id:n('patient_id'),visit_id:n('visit_id'),planned_by:n('planned_by'),description:form.description,tooth_number:n('tooth_number')};}
   if(operation==='invoice'){path='/invoices';body={patient_id:n('patient_id'),items:[{treatment_id:n('treatment_id'),amount:form.amount}]};}
   if(operation==='receipt'){
    path='/receipts';body={patient_id:n('patient_id'),amount:form.amount,payment_mode:form.payment_mode,allocations:[{invoice_id:n('invoice_id'),amount:form.amount}]};
    const fingerprint=JSON.stringify({eid,...body});
    if(receiptAttempt.current.fingerprint!==fingerprint){receiptAttempt.current={fingerprint,key:window.crypto.randomUUID()};}
    body.idempotency_key=receiptAttempt.current.key;
   }
   if(operation==='ledger'){path=`/patients/${n('patient_id')}/ledger`;method='GET';}
   const response=await api(url+path,body,method);
   setResult(response);
   if(response.temp_id)set('registration_id',String(response.id));
   if(response.patient)set('patient_id',String(response.patient.id));
   if(response.visit_number)set('visit_id',String(response.id));
   if(response.number && operation==='treatment')set('treatment_id',String(response.id));
   if(response.invoice_number)set('invoice_id',String(response.id));
  }catch(error){setMessage(error.message)}
 };
 const inputs={
  registration:[['name','Patient name'],['phone','Phone (synthetic only)']],
  checkin:[['registration_id','Pilot registration ID']],
  visit:[['patient_id','Pilot patient ID']],
  treatment:[['patient_id','Pilot patient ID'],['visit_id','Pilot visit ID'],['planned_by','Pilot doctor ID'],['description','Procedure'],['tooth_number','FDI tooth number']],
  invoice:[['patient_id','Pilot patient ID'],['treatment_id','Pilot treatment ID'],['amount','Amount (₹)']],
  receipt:[['patient_id','Pilot patient ID'],['invoice_id','Pilot invoice ID'],['amount','Amount (₹)'],['payment_mode','Payment mode']],
  ledger:[['patient_id','Pilot patient ID']]
 };
 return <div className="two-col"><Card><Heading title="PostgreSQL synthetic-data pilot"/>
  <p className="helper">Restricted administrator diagnostics, disabled by default. IDs on this screen belong only to the PostgreSQL pilot. They must never be used in the operational SQLite patient, calendar or billing screens.</p>
  <form className="form-grid" onSubmit={go}>
   <Field label="Pilot action"><select value={operation} onChange={e=>{setOperation(e.target.value);setMessage('');setResult(null)}}>
    {Object.keys(inputs).map(x=><option key={x} value={x}>{({registration:'Temporary registration',checkin:'First check-in / UHID',visit:'Create visit',treatment:'Create treatment',invoice:'Create invoice',receipt:'Post receipt',ledger:'View patient ledger'})[x]}</option>)}
   </select></Field>
   {inputs[operation].map(([field,label])=><Field key={field} label={label}><input required value={form[field]||''} onChange={e=>set(field,e.target.value)}/></Field>)}
   <button className="primary" type="submit">Run synthetic pilot action</button>
  </form></Card><Card><Heading title="Diagnostic result"/>
  {message&&<div role="alert" className="alert danger">{message}</div>}
  {result?<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12}}>{JSON.stringify(result,null,2)}</pre>:<Empty text="No diagnostic action run in this session."/>}
  <p className="helper">No live clinical data. PostgreSQL must be provisioned, isolated and independently validated before enabling these endpoints.</p>
  </Card></div>
}
