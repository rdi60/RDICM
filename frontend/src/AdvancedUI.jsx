import {sentenceCase,displayLabel} from './sentenceCase.js';
import React,{useState,useEffect,useCallback,useMemo,useRef,useId} from 'react';
import {RepeatEntryContent} from './RepeatEntry.jsx';
import {confirmAction,notifyAction} from './AppDialogs.jsx';
import {Plus,Search,Wallet,ReceiptText,FileText,ClipboardList,Save,ChevronRight,ChevronDown,CheckCircle2,Pencil,Layers,ShieldCheck,ArrowLeftRight} from 'lucide-react';

const money=p=>(Number(p||0)/100).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const emptyLine={procedure_id:'',description:'',tooth:'',planned_by:'',performed_by:'',unit:'procedure',quantity:1,unit_price:'0',adjust_kind:'none',adjust_mode:'rs',adjust_value:'0',billing_mode:'package'};
const val=x=>x===''||x==null?null:Number(x);
function messageError(e){return e?.message||'Could not complete request'}
function ACard({children}){return <div className="ab-card">{children}</div>}
function Button({children,...props}){return <button type="button" className="ab-button" {...props}>{children}</button>}
function useRemote(api,url,refresh=0){const [data,setData]=useState([]),[error,setError]=useState('');useEffect(()=>{let live=true;setError('');api(url).then(x=>{if(live)setData(x)}).catch(e=>{if(live)setError(messageError(e))});return()=>{live=false}},[api,url,refresh]);return [data,error]}
function PatientSelector({patients=[],patientId,onChange,entity}){
 const [query,setQuery]=useState('');
 if(patientId&&patients.some(p=>p.id===Number(patientId))){const p=patients.find(p=>p.id===Number(patientId));return <div className="ab-patient"><strong>{displayLabel(p.name)}</strong><span>{p.uhid} · {p.phone||'No phone'} · {entity?.name}</span></div>}
 const results=patients.filter(p=>[p.name,p.uhid,p.phone].some(x=>String(x||'').toLowerCase().includes(query.trim().toLowerCase())));
 return <div className="ab-patient-picker"><label>Search patient by MRN / UHID, name or phone</label><div className="ab-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search patient..."/></div><div className="ab-results">{results.slice(0,12).map(p=><button key={p.id} className="ab-result" onClick={()=>onChange(p.id)}><span><strong>{displayLabel(p.name)}</strong><small>{p.uhid} · {p.phone}</small></span><ChevronRight size={17}/></button>)}</div></div>
}
function PatientScope({cache,patientId,children,entity}){const [picked,setPicked]=useState(patientId||null);useEffect(()=>setPicked(patientId||null),[patientId]);if(!picked)return <ACard><h3>Select patient</h3><PatientSelector patients={cache.patients||[]} onChange={setPicked} entity={entity}/></ACard>;const current=(cache.patients||[]).find(p=>p.id===Number(picked));return <><div className="ab-patient"><strong>{current?.name||'Selected patient'}</strong><span>{current?.uhid||''} · {current?.phone||''} · {entity?.name||''}</span></div>{children(picked)}{!patientId&&<div className="ab-change"><button className="outline" onClick={()=>setPicked(null)}>Change patient</button></div>}</>}
function postLine(x){const extra=[x.tooth&&('Tooth/region: '+x.tooth),x.notes].filter(Boolean).join(' · ');return {...x,description:extra?x.description+' — '+extra:x.description,procedure_id:val(x.procedure_id),planned_by:val(x.planned_by),performed_by:val(x.performed_by),category_id:val(x.category_id),quantity:Number(x.quantity)}}
function LineEditor({value,onChange,categories=[],procedures=[],doctors=[],stage=false}){
 const update=(field,v)=>onChange({...value,[field]:v});
 const chooseProcedure=id=>{const selected=procedures.find(p=>p.id===Number(id));const tariff=procedures.find(p=>p.id===Number(id)&&p.category_id===Number(value.category_id));onChange({...value,procedure_id:id,procedure_search:'',description:selected?.name||'',unit_price:tariff?.unit_price_paise!=null?String(tariff.unit_price_paise/100):'0'})};
 const gross=Number(value.quantity||0)*Number(value.unit_price||0);const amount=value.adjust_mode==='pct'?gross*Number(value.adjust_value||0)/100:Number(value.adjust_value||0);const net=Math.max(0,gross+(value.adjust_kind==='premium'?amount:value.adjust_kind==='discount'?-amount:0));
 return <div className="ab-line-editor">
  <label>Procedure (searchable)<input list="rd-procedure-options" placeholder="Search procedure name / code" value={value.procedure_search??(procedures.find(p=>p.id===Number(value.procedure_id))?.name||'')} onChange={e=>{const match=procedures.find(p=>p.name.toLowerCase()===e.target.value.toLowerCase()&&p.active);if(match)chooseProcedure(String(match.id));else onChange({...value,procedure_search:e.target.value,procedure_id:''})}}/><datalist id="rd-procedure-options">{Array.from(new Map(procedures.filter(p=>p.active).map(p=>[p.id,p])).values()).map(p=><option key={p.id} value={displayLabel(p.name)}/>)}</datalist></label>
  <div className="ab-fields"><label>Procedure from master<select value={value.procedure_id||''} required onChange={e=>chooseProcedure(e.target.value)}><option value="">Choose procedure</option>{Array.from(new Map(procedures.filter(p=>p.active).map(p=>[p.id,p])).values()).map(p=><option key={p.id} value={p.id}>{displayLabel(p.name)}</option>)}</select></label><label>Additional description (optional)<input value={value.notes||''} onChange={e=>update('notes',e.target.value)} placeholder="Notes for this patient"/></label></div>
  <label>Tooth / region<input value={value.tooth||''} onChange={e=>update('tooth',e.target.value)} placeholder="16 / 26 / full mouth"/></label>
  <div className="ab-fields"><label>Planned by<select value={value.planned_by||''} onChange={e=>update('planned_by',e.target.value)}><option value="">Select doctor</option>{doctors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Performed by<select value={value.performed_by||''} onChange={e=>update('performed_by',e.target.value)}><option value="">Not yet performed</option>{doctors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div>
  <div className="ab-fields"><label>Quantity<input type="number" min="1" step="1" value={value.quantity} onChange={e=>update('quantity',e.target.value)}/></label><label>Price (₹)<input type="number" min="0" step=".01" value={value.unit_price} onChange={e=>update('unit_price',e.target.value)}/></label></div>
  <div className="ab-fields ab-fields-three"><label>Adjustment<select value={value.adjust_kind} onChange={e=>update('adjust_kind',e.target.value)}><option value="none">None</option><option value="discount">Discount −</option><option value="premium">Premium +</option></select></label><label>Calculation<select value={value.adjust_mode} onChange={e=>update('adjust_mode',e.target.value)}><option value="pct">Percentage %</option><option value="rs">Amount ₹</option></select></label><label>Adjustment value<input type="number" min="0" step=".01" disabled={value.adjust_kind==='none'} value={value.adjust_value} onChange={e=>update('adjust_value',e.target.value)}/></label></div>
  {stage&&<label className="ab-block-label">Billing structure<select value={value.billing_mode||'package'} onChange={e=>update('billing_mode',e.target.value)}><option value="package">Complete procedure package</option><option value="stage">Separately billable stages</option></select></label>}
  <div className="ab-line-total">Line total <strong>{net.toLocaleString('en-IN',{style:'currency',currency:'INR'})}</strong></div>
 </div>
}
function CompactLines({items,onChange,categories,procedures,doctors,categoryId}){
 const [expanded,setExpanded]=useState(0);
 const hasBlankFirstLine=items.length===1&&!items[0].procedure_id;
 useEffect(()=>{if(hasBlankFirstLine)setExpanded(0)},[hasBlankFirstLine]);
 const change=(i,row)=>onChange(items.map((x,j)=>j===i?row:x));
 const total=x=>{const gross=Number(x.quantity||0)*Number(x.unit_price||0),val=x.adjust_mode==='pct'?gross*Number(x.adjust_value||0)/100:Number(x.adjust_value||0);return Math.max(0,gross+(x.adjust_kind==='discount'?-val:x.adjust_kind==='premium'?val:0))};
 return <div className="ab-line-list">{items.map((x,i)=><div className="ab-compact-item" key={i}><button type="button" className="ab-compact-head" onClick={()=>setExpanded(expanded===i?-1:i)}><span><strong>{i+1}. {procedures.find(p=>p.id===Number(x.procedure_id))?.name||'Choose procedure'}</strong><small>Planned: {doctors.find(d=>d.id===Number(x.planned_by))?.name||'—'} · Performed: {doctors.find(d=>d.id===Number(x.performed_by))?.name||'Pending'} · Qty {x.quantity} · {x.adjust_kind==='none'?'No adjustment':`${x.adjust_kind} ${x.adjust_value}${x.adjust_mode==='pct'?'%':' ₹'}`}</small></span><strong>{total(x).toLocaleString('en-IN',{style:'currency',currency:'INR'})} {expanded===i?'⌃':'⌄'}</strong></button>{expanded===i&&<div className="ab-compact-detail"><LineEditor value={{...x,category_id:categoryId}} onChange={v=>change(i,v)} {...{categories,procedures,doctors}}/><div className="ab-actions"><button type="button" className="outline" onClick={()=>onChange(items.filter((_,j)=>j!==i))}>Remove</button><button type="button" className="outline" onClick={()=>setExpanded(-1)}>Done</button></div></div>}</div>)}<button type="button" className="outline" onClick={()=>{onChange([...items,{...emptyLine,category_id:categoryId}]);setExpanded(items.length)}}><Plus size={16}/> Add another procedure</button><div className="ab-line-total">Total <strong>{items.reduce((n,x)=>n+total(x),0).toLocaleString('en-IN',{style:'currency',currency:'INR'})}</strong></div></div>
}
function ActionDrawer({title,onClose,children,repeatEntry=false,formError}){useEffect(()=>{const handler=e=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[onClose]);return <div className="ab-backdrop" onMouseDown={e=>{if(!repeatEntry&&e.target===e.currentTarget)onClose()}}><aside className="ab-drawer" role="dialog" aria-modal="true" aria-label={title}><div className="ab-drawer-head"><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close">×</button></div>{repeatEntry?<RepeatEntryContent formError={formError}>{children}</RepeatEntryContent>:children}</aside></div>}

export function PricingAdmin({eid,api,post,isSuper}){
 const [tab,setTab]=useState('pricing');
 const [rev,setRev]=useState(0),[open,setOpen]=useState(''),[category,setCategory]=useState({name:''}),[editing,setEditing]=useState(null),[proc,setProc]=useState({name:'',treatment_category_id:'',prices:{}}),[error,setError]=useState('');
 const [cats]=useRemote(api,`/entities/${eid}/v2/pricing-categories`,rev),[all]=useRemote(api,`/entities/${eid}/v2/procedures`,rev),[specialties]=useRemote(api,`/entities/${eid}/v3/treatment-categories`,rev);
 const procedures=Array.from(new Map(all.map(p=>[p.id,p])).values());
 const run=async(path,data,method)=>{try{setError('');let r=await post(path,data,method);if(!r)throw Error('Save failed. Check the application error notification.');setRev(v=>v+1);
 if(open&&method==='POST'){
  if(open==='procedure')setProc({name:'',treatment_category_id:'',prices:{}});
  else setCategory({name:''});
 }else setOpen('');
 return r}catch(e){setError(messageError(e))}};
 const beginProcedure=p=>{setEditing(p||null);setProc(p?{name:p.name,treatment_category_id:p.treatment_category_id||'',prices:Object.fromEntries(cats.map(c=>[c.id,String((all.find(x=>x.id===p.id&&x.category_id===c.id)?.unit_price_paise||0)/100)]))}:{name:'',treatment_category_id:'',prices:{}});setOpen('procedure')};
 const beginCategory=c=>{setEditing(c||null);setCategory(c?{name:c.name,active:!!c.active}:{name:''});setOpen('category')};
 return <div className="ab-workspace"><div className="ab-toolbar"><div><h2>Procedure & Pricing Master</h2><p>Manage tariffs, procedures and treatment categories in separate tabs.</p></div></div>
 <div className="rd-tabs" role="tablist" aria-label="Procedure and pricing administration">{[['pricing','Pricing Categories'],['procedures','Procedures & Prices'],['specialties','Treatment Categories']].map(([id,label])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'active':''} onClick={()=>{setTab(id);setOpen('')}}>{label}</button>)}</div>
 {error&&<p role="alert" className="ab-error">{error}</p>}
 <ACard><div className="rd-section-top"><h3>{tab==='pricing'?'Pricing Categories':tab==='procedures'?'Procedures & Prices':'Treatment Categories'}</h3><div className="ab-actions">{tab==='procedures'&&<Button onClick={()=>{setEditing(null);setCategory({name:'',active:true});setOpen('specialty')}}><Plus size={15}/> Add Treatment Category</Button>}<Button onClick={()=>{setEditing(null);if(tab==='pricing')beginCategory(null);else if(tab==='procedures')beginProcedure(null);else{setCategory({name:''});setOpen('specialty')}}}><Plus size={15}/> Add New</Button></div></div>
 <div className="rd-rows">{tab==='pricing'?cats.map(c=><div key={c.id} className="rd-admin-row"><button type="button" className="rd-row-main" onClick={()=>beginCategory(c)}><span><strong>{displayLabel(c.name)} {c.is_default?'· Default':''}</strong><small>{c.active?'Active':'Inactive'}</small></span></button><details className="rd-row-actions"><summary aria-label={'Actions for '+c.name}>⋮</summary><div><button type="button" onClick={()=>beginCategory(c)}>Edit</button>{!c.is_default&&!!c.active&&<button type="button" onClick={()=>run(`/entities/${eid}/v3/pricing-categories/${c.id}/default`,{},'PUT')}>Set as default</button>}{!c.is_default&&<button type="button" onClick={()=>run(`/entities/${eid}/v3/pricing-categories/${c.id}`,{name:c.name,active:!c.active},'PUT')}>{c.active?'Deactivate':'Reactivate'}</button>}</div></details></div>):tab==='procedures'?procedures.map(p=><div key={p.id} className="rd-admin-row"><button type="button" className="rd-row-main" onClick={()=>beginProcedure(p)}><span><strong>{displayLabel(p.name)}</strong><small>{p.code} · {specialties.find(x=>x.id===p.treatment_category_id)?.name||'Uncategorized'} · {p.active?'Active':'Inactive'}</small></span><span className="rd-muted">{cats.filter(c=>c.is_default).map(c=>money(all.find(x=>x.id===p.id&&x.category_id===c.id)?.unit_price_paise)).join('')}</span></button><button type="button" className="rd-ellipsis" onClick={()=>beginProcedure(p)} aria-label={'Edit '+p.name}>⋮</button></div>):specialties.map(x=><div key={x.id} className="rd-admin-row"><button type="button" className="rd-row-main" onClick={()=>{setEditing(x);setCategory({name:x.name,active:!!x.active});setOpen('specialty')}}><span><strong>{displayLabel(x.name)}</strong><small>{x.active?'Active':'Inactive'} · {procedures.filter(p=>p.treatment_category_id===x.id).length} procedures</small></span></button><button type="button" className="rd-ellipsis" onClick={()=>{setEditing(x);setCategory({name:x.name,active:!!x.active});setOpen('specialty')}} aria-label={'Edit '+x.name}>⋮</button></div>)}
 {tab==='procedures'&&!procedures.length&&<p className="helper">No procedures yet. Select Add New to create one with all category prices.</p>}</div></ACard>
 {open&&<ActionDrawer repeatEntry={!editing} formError={error} title={open==='procedure'?(editing?'Edit procedure and prices':'Add procedure and prices'):open==='category'?(editing?'Edit pricing category':'Add pricing category'):'Treatment category'} onClose={()=>setOpen('')}><form className="ab-form" onSubmit={e=>{e.preventDefault();if(open==='procedure'){if(!proc.name.trim()){setError('Procedure name required');return}run(`/entities/${eid}/v3/procedures${editing?'/'+editing.id:''}`,{name:proc.name,treatment_category_id:proc.treatment_category_id?Number(proc.treatment_category_id):null,prices:Object.fromEntries(Object.entries(proc.prices).filter(([,v])=>v!==''))},editing?'PUT':'POST')}else if(open==='category'){run(editing?`/entities/${eid}/v3/pricing-categories/${editing.id}`:`/entities/${eid}/v2/pricing-categories`,editing?category:{name:category.name,code:'C'+Date.now().toString(36)},editing?'PUT':'POST')}else run(editing?`/entities/${eid}/v3/treatment-categories/${editing.id}`:`/entities/${eid}/v3/treatment-categories`,editing?category:{name:category.name},editing?'PUT':'POST')}}>
 {open==='procedure'?<><label>Procedure code<input disabled value={editing?.code||'Generated automatically'}/></label><label>Procedure name<input required value={proc.name} onChange={e=>setProc(x=>({...x,name:sentenceCase(e.target.value)}))}/></label><label>Treatment category (MIS reporting only)<select value={proc.treatment_category_id} onChange={e=>setProc(x=>({...x,treatment_category_id:e.target.value}))}><option value="">Uncategorized</option>{specialties.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><h3>Prices by category</h3>{cats.filter(x=>x.active).map(c=><label key={c.id}>{c.name}<input type="number" min="0" step=".01" placeholder="₹" value={proc.prices[c.id]??''} onChange={e=>setProc(x=>({...x,prices:{...x.prices,[c.id]:e.target.value}}))}/></label>)}{editing&&<button type="button" className="outline" onClick={()=>{run(`/entities/${eid}/v3/procedures/${editing.id}/active?active=${!editing.active}`,{},'PUT')}}>{editing.active?'Deactivate procedure':'Reactivate procedure'}</button>}</>:<label>{open==='specialty'?'Treatment category name':'Pricing category name'}<input required value={category.name} onChange={e=>setCategory(x=>({...x,name:sentenceCase(e.target.value)}))}/></label>}
 {open==='specialty'&&editing&&<label><input type="checkbox" checked={category.active} onChange={e=>setCategory(x=>({...x,active:e.target.checked}))}/> Category active</label>}
 <button className="primary"><Save size={16}/> Save</button></form></ActionDrawer>}</div>
}

export function TreatmentMIS({eid,api}){
 const [data,error]=useRemote(api,`/entities/${eid}/v3/reports/treatment-categories`);
 const [reschedules,rescheduleError]=useRemote(api,`/entities/${eid}/mis/appointment-reschedules`);
 const [doctorBlocks,doctorBlockError]=useRemote(api,`/entities/${eid}/doctor-time-off`);
 const [reportDoctors]=useRemote(api,`/entities/${eid}/doctors`);
 const [selected,setSelected]=useState(null),[rescheduleDoctor,setRescheduleDoctor]=useState('');
 const rescheduleDoctors=new Map(reportDoctors.map(doctor=>[doctor.id,doctor.name]));
 reschedules.forEach(record=>{
  rescheduleDoctors.set(record.old_doctor_id,record.old_doctor);
  rescheduleDoctors.set(record.new_doctor_id,record.new_doctor);
 });
 const matchingReschedules=reschedules.filter(record=>!rescheduleDoctor||[record.old_doctor_id,record.new_doctor_id].includes(Number(rescheduleDoctor)));
 return <div className="ab-workspace"><h2>Treatment Category MIS</h2><p className="helper">Category names are for reporting only; they do not appear on treatment plans, estimates or invoices.</p>{error&&<p className="ab-error">{error}</p>}<ACard><div className="ab-line-list">{data.map(c=><div key={c.id} className="ab-compact-item"><button className="ab-compact-head" onClick={()=>setSelected(selected===c.id?null:c.id)}><span><strong>{displayLabel(c.name)}</strong><small>Invoice lines: {c.invoiced_line_count} · Planned procedures: {c.planned_procedure_count}</small></span><strong>{money(c.invoiced_value_paise)} {selected===c.id?'⌃':'⌄'}</strong></button>{selected===c.id&&<div className="ab-compact-detail"><div>Planned treatment value: {money(c.planned_value_paise)}</div><div>Invoiced value: {money(c.invoiced_value_paise)}</div><p className="helper">Based on recorded treatment categories at transaction time. Historical records without a category assignment are not silently reclassified.</p></div>}</div>)}{!data.length&&<p className="helper">No treatment categories defined.</p>}</div></ACard><ACard><h3>Doctor Unavailability MIS</h3><p className="helper">Blocked doctor periods and reasons for the selected entity.</p>{doctorBlockError&&<p className="ab-error">{doctorBlockError}</p>}<div className="table-wrap"><table><thead><tr><th>Doctor</th><th>From</th><th>Until</th><th>Duration</th><th>Reason</th></tr></thead><tbody>{doctorBlocks.map(t=><tr key={t.id}><td>{reportDoctors.find(d=>d.id===t.doctor_id)?.name||'Doctor'}</td><td>{new Date(t.start_time).toLocaleString('en-IN')}</td><td>{new Date(t.end_time).toLocaleString('en-IN')}</td><td>{Math.round((new Date(t.end_time)-new Date(t.start_time))/3600000*10)/10} hours</td><td>{t.reason||'Not specified'}</td></tr>)}</tbody></table>{!doctorBlocks.length&&<p className="helper">No recorded doctor blocks.</p>}</div></ACard><ACard><h3>Appointment Rescheduling MIS</h3><p className="helper">Original and new dates, doctors and mandatory reasons are preserved for audit review.</p>{rescheduleError&&<p className="ab-error">{rescheduleError}</p>}
 <label className="field rd-mis-doctor-filter"><span>Doctor</span><select value={rescheduleDoctor} onChange={event=>setRescheduleDoctor(event.target.value)}><option value="">All doctors</option>{[...rescheduleDoctors].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><div className="table-wrap"><table><thead><tr><th>Patient / UHID</th><th>Original</th><th>Rescheduled To</th><th>Reason</th><th>Changed By</th></tr></thead><tbody>{matchingReschedules.map(r=><tr key={r.id}><td>{r.patient_name} · {r.uhid}</td><td>{r.old_doctor}<br/>{new Date(r.old_start_time).toLocaleString('en-IN')}</td><td>{r.new_doctor}<br/>{new Date(r.new_start_time).toLocaleString('en-IN')}</td><td>{r.reason}</td><td>{r.changed_by_username}<br/>{new Date(r.created_at).toLocaleString('en-IN')}</td></tr>)}</tbody></table>{!matchingReschedules.length&&<p className="helper">{rescheduleDoctor?'No recorded reschedules for this doctor.':'No recorded reschedules for this entity.'}</p>}</div></ACard></div>
}

function PatientFinanceCards({api,eid,pid,onShowInvoices,onShowAdvance,refresh}){
 const [summary,error]=useRemote(api,`/entities/${eid}/v2/patients/${pid}/finances`,refresh);
 if(error)return null;
 return <div className="ab-summary-cards"><button className="ab-summary peach" onClick={onShowInvoices}><ReceiptText size={22}/><span>Amount to Collect</span><strong>{money(summary.amount_to_collect_paise)}</strong><small>View outstanding invoices →</small></button><button className="ab-summary lilac" onClick={onShowAdvance}><Wallet size={22}/><span>Available Advance</span><strong>{money(summary.available_advance_paise)}</strong><small>View advance ledger →</small></button></div>
}
export {PatientFinanceCards};

export function PlanBuilder({eid,api,post,cache,patientId,entity}){return <PatientScope patientId={patientId} cache={cache} entity={entity}>{pid=><PlanEditor key={eid+'-'+pid} {...{eid,api,post,cache,pid}}/>}</PatientScope>}
function PlanEditor({eid,api,post,cache,pid}){
 const [revision,setRevision]=useState(0),[open,setOpen]=useState(''),[planId,setPlanId]=useState(null),[editLine,setEditLine]=useState(null),[line,setLine]=useState({...emptyLine}),[stage,setStage]=useState({name:'',sequence:1,amount:'0'}),[selected,setSelected]=useState([]),[expandedPlanLine,setExpandedPlanLine]=useState(null),[error,setError]=useState('');
 const [plans]=useRemote(api,`/entities/${eid}/v2/plans?patient_id=${pid}`,revision);
 const [plan]=useRemote(api,planId?`/entities/${eid}/v2/plans/${planId}`:`/entities/${eid}/v2/plans?patient_id=${pid}`,revision);
 const [categories]=useRemote(api,`/entities/${eid}/v2/pricing-categories`,revision),[procedures]=useRemote(api,`/entities/${eid}/v2/procedures`,revision);
 const active=planId&&plan?.plan?plan:null;
 const action=async(path,body,method)=>{try{setError('');const r=await post(path,body,method);if(r)setRevision(v=>v+1);return r}catch(e){setError(messageError(e))}};
 const create=async()=>{let r=await action(`/entities/${eid}/v2/plans`,{patient_id:pid});if(r)setPlanId(r.id)};
 const saveLine=async e=>{e.preventDefault();const body=postLine(line);const path=`/entities/${eid}/v2/plans/${planId}/lines`+(editLine?`/${editLine}`:'');const r=await action(path,body,editLine?'PUT':'POST');if(r){if(editLine)setOpen('');setEditLine(null);setLine({...emptyLine})}};
 const convert=async(to)=>{const body={patient_id:pid,plan_line_ids:selected.filter(x=>x.startsWith('l')).map(x=>Number(x.slice(1))),stage_ids:selected.filter(x=>x.startsWith('s')).map(x=>Number(x.slice(1)))};if(!body.plan_line_ids.length&&!body.stage_ids.length)return;const r=await action(`/entities/${eid}/v2/${to}`,body);if(r){setSelected([]);await notifyAction(`${to==='estimates'?'Estimate':'Draft invoice'} created: ${r.estimate_no||r.invoice_no}`)}};
 const toggle=id=>setSelected(x=>x.includes(id)?x.filter(y=>y!==id):[...x,id]);
 return <div className="ab-workspace"><div className="ab-toolbar"><div><h2>Stage-wise Treatment Plans</h2><p>Click an item to edit · Select multiple procedures for estimate/invoice</p></div><Button onClick={create}><Plus size={16}/> New Treatment Plan</Button></div>
 {error&&<p role="alert" className="ab-error">{error}</p>}
 <ACard><div className="ab-toolbar"><h3>Plans</h3>{active&&<Button onClick={()=>{setEditLine(null);setLine({...emptyLine});setOpen('line')}}><Plus size={16}/> Add Procedure</Button>}</div><div className="ab-tags">{plans.map(x=><button key={x.id} className={'ab-tab '+(x.id===planId?'active':'')} onClick={()=>{setPlanId(x.id);setSelected([])}}>Plan #{x.id} · {x.status}</button>)}</div>{!plans.length&&<p className="helper">No treatment plans found for this patient.</p>}</ACard>
 {active&&<><ACard><div className="ab-line-list">{active.lines.map(l=><div key={l.id} className="ab-compact-item"><div className="ab-row-click" style={{paddingLeft:12}}><label aria-label={'Select '+l.description}><input type="checkbox" checked={selected.includes('l'+l.id)} disabled={l.billing_mode==='stage'} onChange={()=>toggle('l'+l.id)}/></label><button type="button" className="ab-compact-head" onClick={()=>setExpandedPlanLine(expandedPlanLine===l.id?null:l.id)}><span><strong>{l.description}</strong><small>Planned: {cache.doctors?.find(d=>d.id===l.planned_by)?.name||'—'} · Performed: {cache.doctors?.find(d=>d.id===l.performed_by)?.name||'Pending'} · {l.billing_mode==='package'?'Package':'Stage-wise'} · Qty {l.quantity}</small></span><strong>{money(l.net_paise)} {expandedPlanLine===l.id?'⌃':'⌄'}</strong></button></div>{expandedPlanLine===l.id&&<div className="ab-compact-detail"><div>Tooth / region: {l.tooth||'—'}</div><div className="ab-actions"><button type="button" className="outline" onClick={()=>{setEditLine(l.id);setLine({...l,unit_price:String(l.unit_price_paise/100)});setOpen('line')}}><Pencil size={15}/> Edit procedure</button><button type="button" className="outline" onClick={()=>{setEditLine(l.id);setStage({name:'',sequence:(l.stages?.length||0)+1,amount:'0'});setOpen('stage')}}><Plus size={15}/> Add stage</button></div>{l.stages?.map(stage=><label className="ab-stage" key={stage.id}><input type="checkbox" disabled={l.billing_mode!=='stage'} checked={selected.includes('s'+stage.id)} onChange={()=>toggle('s'+stage.id)}/>{stage.name} · {money(stage.amount_paise)} · {stage.status}</label>)}</div>}</div>)}{!active.lines.length&&<p className="helper">Add procedures to this plan.</p>}</div></ACard><div className="ab-actions"><Button disabled={!selected.length} onClick={()=>convert('estimates')}><FileText size={17}/> Create Estimate ({selected.length})</Button><Button disabled={!selected.length} onClick={()=>convert('invoices')}><ReceiptText size={17}/> Create Invoice ({selected.length})</Button></div></>}
 {open&&<ActionDrawer repeatEntry={open==='stage'||!editLine} formError={error} title={open==='stage'?'Add Treatment Stage':editLine?'Edit Procedure':'Add Treatment Procedure'} onClose={()=>setOpen('')}>
 {open==='stage'?<form className="ab-form" onSubmit={async e=>{e.preventDefault();const saved=await action(`/entities/${eid}/v2/plans/${planId}/lines/${editLine}/stages`,stage);if(saved)setStage({name:'',sequence:stage.sequence+1,amount:'0'})}}><label>Stage name<input required value={stage.name} onChange={e=>setStage({...stage,name:sentenceCase(e.target.value)})}/></label><label>Sequence<input required type="number" min="1" value={stage.sequence} onChange={e=>setStage({...stage,sequence:Number(e.target.value)})}/></label><label>Separately chargeable amount (₹)<input type="number" min="0" step=".01" value={stage.amount} onChange={e=>setStage({...stage,amount:e.target.value})}/></label><p className="helper">Package-priced stages must have ₹0 additional charge.</p><button className="primary">Save Stage</button></form>:<form onSubmit={saveLine}><LineEditor {...{categories,procedures,doctors:cache.doctors||[],value:line,onChange:setLine}} stage/><button className="primary">Save Procedure</button></form>}
 </ActionDrawer>}</div>
}

export function EstimateBuilder({eid,api,post,cache,patientId,entity}){return <PatientScope patientId={patientId} cache={cache} entity={entity}>{pid=><EstimateEditor key={eid+'-'+pid} {...{eid,api,post,cache,pid}}/>}</PatientScope>}
function EstimateEditor({eid,api,post,cache,pid}){
 const [rev,setRev]=useState(0),[open,setOpen]=useState(false),[source,setSource]=useState('plan'),[selected,setSelected]=useState([]),[queued,setQueued]=useState([{...emptyLine}]),[line,setLine]=useState({...emptyLine}),[cat,setCat]=useState(''),[error,setError]=useState('');
 const [estimates]=useRemote(api,`/entities/${eid}/v2/estimates?patient_id=${pid}`,rev),[plans]=useRemote(api,`/entities/${eid}/v2/plans?patient_id=${pid}`,rev);
 const [cats]=useRemote(api,`/entities/${eid}/v2/pricing-categories`),[procs]=useRemote(api,`/entities/${eid}/v2/procedures`);
 useEffect(()=>{if(!cat&&cats.length)setCat(String((cats.find(x=>x.is_default&&x.active)||cats.find(x=>x.active))?.id||''))},[cats,cat]);
 const [selectedEstimate,setSelectedEstimate]=useState(null),[draftLine,setDraftLine]=useState(null),[draftForm,setDraftForm]=useState({...emptyLine});const [planId,setPlanId]=useState('');const [plan]=useRemote(api,planId?`/entities/${eid}/v2/plans/${planId}`:`/entities/${eid}/v2/plans?patient_id=${pid}`,rev);
 const create=async e=>{e.preventDefault();try{setError('');const body={patient_id:pid,category_id:val(cat),plan_line_ids:source==='plan'?selected.filter(s=>s.startsWith('l')).map(x=>Number(x.slice(1))):[],stage_ids:source==='plan'?selected.filter(s=>s.startsWith('s')).map(x=>Number(x.slice(1))):[],direct_lines:source==='direct'?queued.filter(x=>x.procedure_id).map(postLine):[]};if(source==='direct'&&!body.direct_lines.length)throw Error('Add at least one procedure');if(source==='plan'&&!body.plan_line_ids.length&&!body.stage_ids.length)throw Error('Select at least one treatment procedure or stage');const r=await post(`/entities/${eid}/v2/estimates`,body);if(!r){setError('Draft estimate could not be saved. Review the error notification and verify that each procedure has a configured price.');return}if(r){setRev(x=>x+1);setSelected([]);setQueued([{...emptyLine,category_id:cat}]);setLine({...emptyLine,category_id:cat})}}catch(e){setError(messageError(e))}};
 const approve=async id=>{const r=await post(`/entities/${eid}/v2/estimates/${id}/approve`,{});if(r)setRev(x=>x+1)};
 const invoiceFrom=async id=>{const detail=await api(`/entities/${eid}/v2/estimates/${id}`);const r=await post(`/entities/${eid}/v2/invoices`,{patient_id:pid,estimate_line_ids:detail.lines.map(x=>x.id)});if(r)await notifyAction('Created draft invoice '+r.invoice_no)};
 const toggle=x=>setSelected(p=>p.includes(x)?p.filter(y=>y!==x):[...p,x]);
 const refreshDetail=async id=>setSelectedEstimate(await api(`/entities/${eid}/v2/estimates/${id}`));
 const saveDraftLine=async e=>{e.preventDefault();const result=await post(`/entities/${eid}/v3/estimates/${selectedEstimate.estimate.id}/lines/${draftLine.id}`,postLine({...draftForm,category_id:selectedEstimate.estimate.category_id}),'PUT');if(result){setDraftLine(null);await refreshDetail(selectedEstimate.estimate.id);setRev(v=>v+1)}else setError('Could not save the estimate line; please check the error message above.')};
 return <div className="ab-workspace"><div className="ab-toolbar"><h2>Estimates</h2><Button onClick={()=>setOpen(true)}><Plus size={16}/> New Estimate</Button></div>{error&&<p role="alert" className="ab-error">{error}</p>}
 <ACard><div className="table-wrap"><table><thead><tr><th>Estimate</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>{estimates.map(x=><tr key={x.id} className="ab-clickable" onClick={async()=>setSelectedEstimate(await api(`/entities/${eid}/v2/estimates/${x.id}`))}><td>{x.estimate_no}</td><td>{x.status}</td><td>{new Date(x.created_at).toLocaleDateString('en-IN')}</td><td><div className="ab-actions">{x.status==='draft'&&<button className="outline" onClick={e=>{e.stopPropagation();approve(x.id)}}>Approve</button>}{x.status==='approved'&&<button className="outline" onClick={e=>{e.stopPropagation();invoiceFrom(x.id)}}>Convert to invoice</button>}</div></td></tr>)}</tbody></table></div>{!estimates.length&&<p className="helper">No estimates for this patient.</p>}</ACard>
 {selectedEstimate&&<ActionDrawer title={'Estimate '+selectedEstimate.estimate.estimate_no} onClose={()=>setSelectedEstimate(null)}><div className="ab-form"><p>Status: {selectedEstimate.estimate.status}</p>{selectedEstimate.lines.map(x=><div className="ab-compact-item" key={x.id}><div className="ab-compact-detail"><strong>{x.description}</strong><p>Qty {x.quantity} · Planned: {cache.doctors?.find(d=>d.id===x.planned_by)?.name||'—'} · Performed: {cache.doctors?.find(d=>d.id===x.performed_by)?.name||'Pending'} · {x.adjust_kind} {x.adjust_value} · {money(x.net_paise)}</p>{selectedEstimate.estimate.status==='draft'&&<button type="button" className="outline" onClick={()=>{setDraftLine(x);setDraftForm({...emptyLine,...x,category_id:selectedEstimate.estimate.category_id,unit_price:String(x.unit_price_paise/100)})}}>Edit procedure</button>}</div></div>)}<div className="ab-line-total">Total <strong>{money(selectedEstimate.lines.reduce((t,x)=>t+x.net_paise,0))}</strong></div></div></ActionDrawer>}
 {draftLine&&<ActionDrawer title="Edit Draft Estimate Line" onClose={()=>setDraftLine(null)}><form className="ab-form" onSubmit={saveDraftLine}><LineEditor value={draftForm} onChange={setDraftForm} categories={cats} procedures={procs} doctors={cache.doctors||[]}/><button className="primary">Save Changes</button></form></ActionDrawer>}
 {open&&<ActionDrawer repeatEntry formError={error} title="New Estimate" onClose={()=>setOpen(false)}><form onSubmit={create} className="ab-form"><label>Pricing category<select value={cat} onChange={e=>{setCat(e.target.value);setQueued(prev=>prev.map(x=>{const t=procs.find(p=>p.id===Number(x.procedure_id)&&p.category_id===Number(e.target.value));return {...x,category_id:e.target.value,unit_price:t?.unit_price_paise!=null?String(t.unit_price_paise/100):x.unit_price}}));setLine(current=>{const tariff=procs.find(x=>x.id===Number(current.procedure_id)&&x.category_id===Number(e.target.value));return {...current,category_id:e.target.value,unit_price:tariff?.unit_price_paise!=null?String(tariff.unit_price_paise/100):current.unit_price}})}}><option value="">Choose tariff</option>{cats.map(c=><option key={c.id} value={c.id}>{displayLabel(c.name)}</option>)}</select></label><label>Estimate source<select value={source} onChange={e=>setSource(e.target.value)}><option value="plan">From treatment plan</option><option value="direct">Add procedure directly</option></select></label>{source==='plan'?<><label>Treatment Plan<select value={planId} onChange={e=>{setPlanId(e.target.value);setSelected([])}}><option value="">Choose plan</option>{plans.map(p=><option key={p.id} value={p.id}>Plan #{p.id}</option>)}</select></label>{plan?.lines?.map(l=><div className="ab-plan-item" key={l.id}>{l.billing_mode==='package'?<label><input type="checkbox" checked={selected.includes('l'+l.id)} onChange={()=>toggle('l'+l.id)}/>{l.description} · {money(l.net_paise)}</label>:l.stages?.map(s=><label key={s.id} className="ab-stage"><input type="checkbox" checked={selected.includes('s'+s.id)} onChange={()=>toggle('s'+s.id)}/>{s.name} · {money(s.amount_paise)}</label>)}</div>)}</>:<><CompactLines items={queued} onChange={setQueued} categories={cats} procedures={procs} doctors={cache.doctors||[]} categoryId={cat}/></>}<button className="primary">Save Draft Estimate</button></form></ActionDrawer>}</div>
}

export function InvoiceBuilder({eid,api,post,cache,patientId,entity}){return <PatientScope patientId={patientId} cache={cache} entity={entity}>{pid=><InvoiceEditor key={eid+'-'+pid} {...{eid,api,post,cache,pid}}/>}</PatientScope>}
function InvoiceEditor({eid,api,post,cache,pid}){
 const [rev,setRev]=useState(0),[open,setOpen]=useState(false),[source,setSource]=useState('direct'),[cat,setCat]=useState(''),[planId,setPlanId]=useState(''),[estId,setEstId]=useState(''),[selected,setSelected]=useState([]),[queued,setQueued]=useState([{...emptyLine}]),[line,setLine]=useState({...emptyLine}),[editing,setEditing]=useState(null),[error,setError]=useState('');
 const [invoices]=useRemote(api,`/entities/${eid}/v2/invoices?patient_id=${pid}`,rev),[plans]=useRemote(api,`/entities/${eid}/v2/plans?patient_id=${pid}`,rev),[estimates]=useRemote(api,`/entities/${eid}/v2/estimates?patient_id=${pid}`,rev);
 const [cats]=useRemote(api,`/entities/${eid}/v2/pricing-categories`),[procs]=useRemote(api,`/entities/${eid}/v2/procedures`);
 const [plan]=useRemote(api,planId?`/entities/${eid}/v2/plans/${planId}`:`/entities/${eid}/v2/plans?patient_id=${pid}`,rev),[estimate]=useRemote(api,estId?`/entities/${eid}/v2/estimates/${estId}`:`/entities/${eid}/v2/estimates?patient_id=${pid}`,rev);
 useEffect(()=>{if(!cat&&cats.length)setCat(String((cats.find(x=>x.is_default&&x.active)||cats.find(x=>x.active))?.id||''))},[cats,cat]);
 const [details,setDetails]=useState(null),[report,setReport]=useState(null);
 const doctorName=id=>cache.doctors?.find(doctor=>doctor.id===id)?.name;
 const reload=()=>setRev(x=>x+1);
 const action=async(path,body,method)=>{try{setError('');let r=await post(path,body,method);if(r)reload();return r}catch(e){setError(messageError(e))}};
 const create=async e=>{e.preventDefault();const body={patient_id:pid,category_id:val(cat),direct_lines:source==='direct'?queued.filter(x=>x.procedure_id).map(postLine):[],plan_line_ids:source==='plan'?selected.filter(s=>s.startsWith('l')).map(s=>Number(s.slice(1))):[],stage_ids:source==='plan'?selected.filter(s=>s.startsWith('s')).map(s=>Number(s.slice(1))):[],estimate_line_ids:source==='estimate'?selected.map(Number):[]};if(source==='direct'&&!body.direct_lines.length){setError('Add at least one procedure');return}if(source==='plan'&&!body.plan_line_ids.length&&!body.stage_ids.length){setError('Select at least one treatment procedure or stage');return}if(source==='estimate'&&!body.estimate_line_ids.length){setError('Select at least one estimate line');return}const r=await action(`/entities/${eid}/v2/invoices`,body);if(r){setSelected([]);setQueued([{...emptyLine,category_id:cat}]);setLine({...emptyLine,category_id:cat});setDetails(await api(`/entities/${eid}/v2/invoices/${r.id}`))}};
 const toggle=x=>setSelected(p=>p.includes(x)?p.filter(y=>y!==x):[...p,x]);
 const show=async id=>{setDetails(await api(`/entities/${eid}/v2/invoices/${id}`));setReport(await api(`/entities/${eid}/v3/invoices/${id}/report`))};
 const issue=async id=>{if(!await confirmAction('Issue this invoice? Financial editing will be locked.'))return;const r=await action(`/entities/${eid}/v2/invoices/${id}/issue`,{});if(r)show(id)};
 const saveEdit=async e=>{e.preventDefault();const r=await action(`/entities/${eid}/v2/invoices/${details.invoice.id}/lines/${editing.id}`,postLine(line),'PUT');if(r){setEditing(null);show(details.invoice.id)}};
 return <div className="ab-workspace"><div className="ab-toolbar"><h2>Invoices & Billing</h2><Button onClick={()=>setOpen(true)}><Plus size={16}/> New Invoice</Button></div>{error&&<p role="alert" className="ab-error">{error}</p>}
 <ACard><div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Amount</th><th>Status</th><th>Details</th></tr></thead><tbody>{invoices.map(x=><tr key={x.id} className="ab-clickable" onClick={()=>show(x.id)}><td>{x.invoice_no}</td><td>{money(x.total_paise)}</td><td>{x.status}</td><td>View / Edit <ChevronRight size={15}/></td></tr>)}</tbody></table></div>{!invoices.length&&<p className="helper">Create an invoice from a plan, approved estimate or direct procedure.</p>}</ACard>
 {report&&<ActionDrawer title={'Invoice Report · '+report.invoice.invoice_no} onClose={()=>setReport(null)}><div className="ab-form ab-report"><strong>{report.entity.name}</strong><div>{report.patient.name} · {report.patient.uhid}</div><div>Invoice: {report.invoice.invoice_no} · {report.invoice.created_at?.slice(0,10)} · {report.status}</div><div className="ab-line-list">{report.lines.map(l=><div className="ab-compact-item ab-compact-detail" key={l.id}><strong>{l.description}</strong><small>Planned: {doctorName(l.planned_by)||'—'} · Performed: {doctorName(l.performed_by)||'Pending'} · Qty {l.quantity} · Price {money(l.unit_price_paise)} · {l.adjust_kind} {l.adjust_value}{l.adjust_mode==='pct'?'%':'₹'} · Line total {money(l.net_paise)}</small></div>)}</div><div className="ab-line-total">Invoice total <strong>{money(report.invoice.total_paise)}</strong></div><div className="ab-line-total">Amount to collect <strong>{money(report.balance_paise)}</strong></div><h3>Receipts & allocations</h3>{report.receipts.map(r=><div key={r.id}>{r.receipt_no} · {r.method} · {money(r.amount_paise)}</div>)}<h3>Adjustments</h3>{report.writeoffs.map(w=><div key={w.id}>Write-off {money(w.amount_paise)} · {w.reason}</div>)}{report.credits.map(c=><div key={c.id}>Credit note {money(c.amount_paise)}</div>)}<button type="button" className="outline" onClick={()=>window.print()}>Print report</button></div></ActionDrawer>}
 {details&&<ACard><div className="ab-toolbar"><h3>{details.invoice.invoice_no} · {details.meta?.status||'Legacy'}</h3><div className="ab-actions"><span className="ab-tag">Balance {money(details.balance_paise)}</span>{details.meta?.status==='draft'&&<Button onClick={()=>issue(details.invoice.id)}>Issue Invoice</Button>}</div></div><div className="ab-line-list">{details.lines.map(l=><button className="ab-result" key={l.id} disabled={details.meta?.status!=='draft'} onClick={()=>{setEditing(l);setLine({...l,unit_price:String(l.unit_price_paise/100)})}}><span><strong>{l.description} · {money(l.net_paise)}</strong><small>Planned: {doctorName(l.planned_by)||'—'} · Performed: {doctorName(l.performed_by)||'Pending'} · Qty {l.quantity} · {l.adjust_kind} {l.adjust_value}{l.adjust_mode==='pct'?'%':' ₹'}</small></span>{details.meta?.status==='draft'&&<Pencil size={17}/>}</button>)}</div></ACard>}
 {open&&<ActionDrawer repeatEntry formError={error} title="New Invoice" onClose={()=>setOpen(false)}><form onSubmit={create} className="ab-form"><label>Pricing category<select value={cat} onChange={e=>{setCat(e.target.value);setQueued(prev=>prev.map(x=>{const t=procs.find(p=>p.id===Number(x.procedure_id)&&p.category_id===Number(e.target.value));return {...x,category_id:e.target.value,unit_price:t?.unit_price_paise!=null?String(t.unit_price_paise/100):x.unit_price}}));setLine(current=>{const tariff=procs.find(x=>x.id===Number(current.procedure_id)&&x.category_id===Number(e.target.value));return {...current,category_id:e.target.value,unit_price:tariff?.unit_price_paise!=null?String(tariff.unit_price_paise/100):current.unit_price}})}}><option value="">Choose pricing</option>{cats.map(c=><option key={c.id} value={c.id}>{displayLabel(c.name)}</option>)}</select></label><label>Source<select value={source} onChange={e=>{setSource(e.target.value);setSelected([])}}><option value="direct">Direct procedure</option><option value="plan">From treatment plan</option><option value="estimate">From approved estimate</option></select></label>{source==='direct'?<><CompactLines items={queued} onChange={setQueued} categories={cats} procedures={procs} doctors={cache.doctors||[]} categoryId={cat}/></>:source==='plan'?<><label>Plan<select value={planId} onChange={e=>{setPlanId(e.target.value);setSelected([])}}><option value="">Select plan</option>{plans.map(p=><option key={p.id} value={p.id}>Plan #{p.id}</option>)}</select></label>{plan?.lines?.map(l=><div className="ab-plan-item" key={l.id}>{l.billing_mode==='package'?<label><input type="checkbox" checked={selected.includes('l'+l.id)} onChange={()=>toggle('l'+l.id)}/>{l.description} · {money(l.net_paise)}</label>:l.stages?.map(s=><label className="ab-stage" key={s.id}><input type="checkbox" checked={selected.includes('s'+s.id)} onChange={()=>toggle('s'+s.id)}/>{s.name} · {money(s.amount_paise)}</label>)}</div>)}</>:<><label>Approved Estimate<select value={estId} onChange={e=>{setEstId(e.target.value);setSelected([])}}><option value="">Choose estimate</option>{estimates.filter(x=>x.status==='approved').map(x=><option key={x.id} value={x.id}>{x.estimate_no}</option>)}</select></label>{estimate?.lines?.map(l=><label className="ab-stage" key={l.id}><input type="checkbox" checked={selected.includes(String(l.id))} onChange={()=>toggle(String(l.id))}/>{l.description} · {money(l.net_paise)}</label>)}</>}<button className="primary"><Save size={16}/> Create Draft Invoice</button></form></ActionDrawer>}
 {editing&&<ActionDrawer title="Edit Draft Invoice Line" onClose={()=>setEditing(null)}><form onSubmit={saveEdit}><LineEditor value={line} onChange={setLine} {...{categories:cats,procedures:procs,doctors:cache.doctors||[]}}/><button className="primary">Save Line</button></form></ActionDrawer>}</div>
}

export function AdvanceCenter({eid,api,post,cache,patientId,entity}){return <PatientScope patientId={patientId} cache={cache} entity={entity}>{pid=><AdvanceEditor key={eid+'-'+pid} {...{eid,api,post,cache,pid}}/>}</PatientScope>}
function AdvanceEditor({eid,api,post,cache,pid}){
 const [rev,setRev]=useState(0),[open,setOpen]=useState(''),[expandedTxn,setExpandedTxn]=useState(null),[f,setF]=useState({amount:'',method:'upi',reference:'',receipt_id:'',invoice_id:'',reason:'',dest_entity_id:'',dest_patient_id:''}),[error,setError]=useState('');
 const [data]=useRemote(api,`/entities/${eid}/v2/patients/${pid}/finances`,rev);
 const [invoices]=useRemote(api,`/entities/${eid}/v2/invoices?patient_id=${pid}`,rev);
 const action=async(e)=>{e.preventDefault();try{setError('');let path,body;if(open==='collect'){path=`/entities/${eid}/v2/advances`;body={patient_id:pid,amount:f.amount,method:f.method,reference:f.reference}}else if(open==='apply'){path=`/entities/${eid}/v2/advances/allocate`;body={receipt_id:Number(f.receipt_id),invoice_id:Number(f.invoice_id),amount:f.amount}}else if(open==='refund'){path=`/entities/${eid}/v2/advances/refund`;body={receipt_id:Number(f.receipt_id),amount:f.amount,reason:f.reason,method:f.method}}else if(open==='receipt'){path=`/entities/${eid}/receipts`;body={patient_id:pid,amount:f.amount,method:f.method,reference:f.reference,allocations:[{invoice_id:Number(f.invoice_id),amount:f.amount}]}}else{path=`/entities/${eid}/v2/writeoffs`;body={invoice_id:Number(f.invoice_id),amount:f.amount,reason:f.reason}}const r=await post(path,body);if(r){setRev(x=>x+1);setF({amount:'',method:'upi',reference:'',receipt_id:'',invoice_id:'',reason:'',dest_entity_id:'',dest_patient_id:''})}}catch(err){setError(messageError(err))}};
 return <div className="ab-workspace"><PatientFinanceCards {...{api,eid,pid,refresh:rev}} onShowInvoices={()=>setOpen('writeoff')} onShowAdvance={()=>setOpen('apply')}/><div className="ab-actions ab-actions-top"><Button onClick={()=>setOpen('receipt')}><ReceiptText size={17}/> Receive Payment</Button><Button onClick={()=>setOpen('collect')}><Plus size={17}/> Collect Advance</Button><Button onClick={()=>setOpen('apply')}><ArrowLeftRight size={17}/> Adjust Advance</Button><Button onClick={()=>setOpen('refund')}>Refund Unused Advance</Button><Button onClick={()=>setOpen('writeoff')}>Write-Off</Button></div>
 {error&&<p role="alert" className="ab-error">{error}</p>}
 <ACard><h3>Advance Ledger</h3><div className="ab-line-list">{(data.advance_ledger||[]).map(r=><div className="ab-compact-item" key={r.id}><button className="ab-compact-head" onClick={()=>setExpandedTxn(expandedTxn===r.id?null:r.id)}><span><strong>{r.receipt_no}</strong><small>Available advance</small></span><strong>{money(r.available_paise)} {expandedTxn===r.id?'⌃':'⌄'}</strong></button>{expandedTxn===r.id&&<div className="ab-compact-detail"><p>Receipt ID: {r.id} · Available: {money(r.available_paise)}</p><div className="ab-actions"><button className="outline" onClick={()=>{setF(v=>({...v,receipt_id:String(r.id)}));setOpen('apply')}}>Allocate</button><button className="outline" onClick={()=>{setF(v=>({...v,receipt_id:String(r.id)}));setOpen('refund')}}>Refund</button></div></div>}</div>)}{!data.advance_ledger?.length&&<p className="helper">No advances.</p>}</div></ACard>
 <ACard><h3>Outstanding invoices</h3><div className="ab-line-list">{(data.invoices||[]).filter(i=>i.balance_paise>0).map(i=><div className="ab-compact-item" key={i.id}><button type="button" className="ab-compact-head" onClick={()=>setExpandedTxn(expandedTxn==='i'+i.id?null:'i'+i.id)}><span><strong>{i.invoice_no}</strong><small>Outstanding invoice</small></span><strong>{money(i.balance_paise)}</strong></button>{expandedTxn==='i'+i.id&&<div className="ab-compact-detail"><button type="button" className="outline" onClick={()=>{setF(v=>({...v,invoice_id:String(i.id)}));setOpen('receipt')}}>Receive payment</button></div>}</div>)}</div></ACard>
 {open&&<ActionDrawer repeatEntry formError={error} title={open==='collect'?'Collect Advance':open==='apply'?'Allocate Advance':open==='refund'?'Refund Advance':open==='receipt'?'Receive Payment':'Invoice Write-Off'} onClose={()=>setOpen('')}><form className="ab-form" onSubmit={action}>
 {(open==='apply'||open==='refund')&&<label>Source advance receipt<select required value={f.receipt_id} onChange={e=>setF({...f,receipt_id:e.target.value})}><option value="">Choose advance</option>{(data.advance_ledger||[]).filter(x=>x.available_paise>0).map(x=><option key={x.id} value={x.id}>{x.receipt_no} · {money(x.available_paise)}</option>)}</select></label>}
 {(open==='apply'||open==='writeoff'||open==='receipt')&&<label>Invoice<select required value={f.invoice_id} onChange={e=>setF({...f,invoice_id:e.target.value})}><option value="">Select invoice</option>{(data.invoices||[]).filter(x=>x.balance_paise>0).map(x=><option key={x.id} value={x.id}>{x.invoice_no} · {money(x.balance_paise)}</option>)}</select></label>}
 <label>Amount (₹)<input type="number" min="0.01" step=".01" required value={f.amount} onChange={e=>setF({...f,amount:e.target.value})}/></label>
 {(open==='collect'||open==='refund'||open==='receipt')&&<label>Payment mode<select value={f.method} onChange={e=>setF({...f,method:e.target.value})}>{['upi','cash','card','bank','other'].map(x=><option key={x} value={x}>{x.toUpperCase()}</option>)}</select></label>}
 {(open==='collect'||open==='receipt')&&<label>Reference<input value={f.reference} onChange={e=>setF({...f,reference:e.target.value})}/></label>}
 {(open==='refund'||open==='writeoff')&&<label>Reason<textarea required minLength={5} value={f.reason} onChange={e=>setF({...f,reason:e.target.value})}/></label>}
 <button className="primary">Confirm {open}</button></form></ActionDrawer>}</div>
}

function MultiDropdown({label,items,selected,onToggle}){
 const [open,setOpen]=useState(false);
 const rootRef=useRef(null);
 const optionsId=useId();
 useEffect(()=>{
  if(!open)return;
  const dismissOutside=e=>{if(rootRef.current&&!rootRef.current.contains(e.target))setOpen(false)};
  const dismissEscape=e=>{if(e.key==='Escape')setOpen(false)};
  document.addEventListener('pointerdown',dismissOutside);
  document.addEventListener('keydown',dismissEscape);
  return()=>{document.removeEventListener('pointerdown',dismissOutside);document.removeEventListener('keydown',dismissEscape)};
 },[open]);
 return <div className="ab-multi" ref={rootRef}>
  <label>{label}</label>
  <button type="button" className="ab-multi-trigger" aria-expanded={open} aria-controls={optionsId} onClick={()=>setOpen(v=>!v)}>
   <span>{selected.length?`${selected.length} selected: ${items.filter(x=>selected.includes(x.value)).map(x=>x.label).join(', ')}`:'Select...'}</span>
   <ChevronDown className={open?'ab-multi-chevron is-open':'ab-multi-chevron'} size={16} aria-hidden="true"/>
  </button>
  {open&&<div className="ab-multi-options" id={optionsId}>
   {items.map(x=><label key={x.value}><input type="checkbox" checked={selected.includes(x.value)} onChange={()=>onToggle(x.value)}/>{x.label}</label>)}
  </div>}
 </div>
}
export function StaffMultiAccess({api,post,eid,isSuper}){
 const [staffTab,setStaffTab]=useState('accounts');
 const [refresh,setRefresh]=useState(0),[users]=useRemote(api,'/v2/superadmin/users',refresh),[entities]=useRemote(api,'/v2/superadmin/entities',refresh);
 const [selectedUser,setSelectedUser]=useState(''),[selectedEntities,setSelectedEntities]=useState([]),[roles,setRoles]=useState({}),[groups,setGroups]=useState({}),[entityGroups,setEntityGroups]=useState({}),[error,setError]=useState('');
 const [loadingAssignments,setLoadingAssignments]=useState(false);
 const [newStaff,setNewStaff]=useState({username:'',password:''}),[newGroup,setNewGroup]=useState({entity_id:'',name:''}),[groupPermission,setGroupPermission]=useState([]);
 useEffect(()=>{if(!isSuper||!selectedUser)return;let live=true;setLoadingAssignments(true);
 api(`/v2/superadmin/users/${selectedUser}/assignments`).then(a=>{if(!live)return;
 setSelectedEntities(Object.keys(a.entity_roles||{}).map(Number));
 setRoles(Object.fromEntries(Object.entries(a.entity_roles||{}).map(([k,v])=>[Number(k),v])));
 setGroups(Object.fromEntries(Object.entries(a.entity_groups||{}).map(([k,v])=>[Number(k),v])));
 }).catch(e=>{if(live)setError(messageError(e))}).finally(()=>{if(live)setLoadingAssignments(false)});
 return()=>{live=false}},[api,isSuper,selectedUser]);
 useEffect(()=>{if(!isSuper)return;let live=true;Promise.all(entities.map(e=>api(`/entities/${e.id}/v2/groups`).then(g=>[e.id,g]))).then(p=>{if(live)setEntityGroups(Object.fromEntries(p))}).catch(()=>{});return()=>{live=false}},[api,entities,isSuper,refresh]);
 const toggle=(items,fn,id)=>fn(items.includes(id)?items.filter(x=>x!==id):[...items,id]);
 const createStaff=async e=>{e.preventDefault();try{setError('');if(!selectedEntities.length||selectedEntities.some(id=>!(roles[id]||[]).length))throw Error('Select entities and roles before creating the user');const first=selectedEntities[0];const r=await post(`/entities/${first}/staff-accounts`,{username:newStaff.username,password:newStaff.password,role:roles[first][0]});if(!r)return;setSelectedUser(String(r.id));const assigned=await post(`/v2/superadmin/users/${r.id}/assignments`,{entity_roles:Object.fromEntries(selectedEntities.map(id=>[id,roles[id]||[]])),entity_groups:Object.fromEntries(selectedEntities.map(id=>[id,groups[id]||[]]))},'PUT');if(assigned){setNewStaff({username:'',password:''});setRefresh(x=>x+1)}}catch(e){setError(messageError(e))}};
 const createGroup=async e=>{e.preventDefault();const id=Number(newGroup.entity_id);const r=await post(`/entities/${id}/v2/groups`,{name:newGroup.name,permissions:groupPermission});if(r){setNewGroup({entity_id:'',name:''});setGroupPermission([]);setRefresh(x=>x+1)}};
 const save=async()=>{try{setError('');if(!selectedUser)throw Error('Select a user');const entity_roles=Object.fromEntries(selectedEntities.map(id=>[id,roles[id]||[]]));const entity_groups=Object.fromEntries(selectedEntities.map(id=>[id,groups[id]||[]]));if(selectedEntities.some(id=>!entity_roles[id].length))throw Error('Choose at least one role in every selected entity');const x=await post(`/v2/superadmin/users/${selectedUser}/assignments`,{entity_roles,entity_groups},'PUT');if(x)setRefresh(v=>v+1)}catch(e){setError(messageError(e))}};
 if(!isSuper)return <ACard>Super Admin privileges required for multi-entity assignments.</ACard>;
 return <div className="ab-workspace"><div className="ab-toolbar"><div><h2>Staff & Access Management</h2><p>Manage staff accounts, permission groups and access separately.</p></div></div>
 <div className="rd-tabs" role="tablist" aria-label="Staff administration">{[['accounts','Staff Accounts'],['groups','Permission Groups'],['access','Access Assignments']].map(([id,label])=><button type="button" key={id} role="tab" aria-selected={staffTab===id} className={staffTab===id?'active':''} onClick={()=>setStaffTab(id)}>{label}</button>)}</div>
 {error&&<p role="alert" className="ab-error">{error}</p>}
 {staffTab==='accounts'&&<ACard><div className="rd-section-top"><h3>Staff Accounts</h3><Button onClick={()=>setStaffTab('create')}><Plus size={15}/> Add Staff</Button></div><div className="rd-rows">{users.map(u=><button type="button" key={u.id} className="rd-admin-row rd-staff-entry" onClick={()=>{setSelectedUser(String(u.id));setSelectedEntities([]);setRoles({});setGroups({});setStaffTab('access')}}><span><strong>{displayLabel(u.username)}</strong><small>View or edit entity-wise access</small></span><ChevronRight size={17}/></button>)}</div></ACard>}
 {staffTab==='create'&&<ACard><div className="rd-section-top"><h3>Create Staff Account</h3><button className="outline rd-small-button" type="button" onClick={()=>setStaffTab('accounts')}>Cancel</button></div><form className="ab-form" onSubmit={createStaff}><div className="ab-fields"><label>Username<input required minLength={3} autoComplete="off" value={newStaff.username} onChange={e=>setNewStaff({...newStaff,username:sentenceCase(e.target.value)})}/></label><label>Initial password<input required minLength={12} type="password" autoComplete="new-password" value={newStaff.password} onChange={e=>setNewStaff({...newStaff,password:e.target.value})}/></label></div><MultiDropdown label="Entities" items={entities.map(x=>({value:x.id,label:x.name}))} selected={selectedEntities} onToggle={id=>toggle(selectedEntities,setSelectedEntities,id)}/>{selectedEntities.map(id=><div className="rd-entity-assignment" key={id}><h4>{entities.find(x=>x.id===id)?.name}</h4><div className="ab-fields"><MultiDropdown label="Roles" items={['admin','reception','doctor','billing','viewer'].map(x=>({value:x,label:x[0].toUpperCase()+x.slice(1)}))} selected={roles[id]||[]} onToggle={v=>setRoles(p=>({...p,[id]:(p[id]||[]).includes(v)?p[id].filter(x=>x!==v):[...(p[id]||[]),v]}))}/><MultiDropdown label="Groups" items={(entityGroups[id]||[]).map(g=>({value:g.id,label:g.name}))} selected={groups[id]||[]} onToggle={v=>setGroups(p=>({...p,[id]:(p[id]||[]).includes(v)?p[id].filter(x=>x!==v):[...(p[id]||[]),v]}))}/></div></div>)}<div className="rd-form-actions"><button className="primary" disabled={!selectedEntities.length}>Create Staff</button></div></form></ACard>}
 {staffTab==='groups'&&<ACard><div className="rd-section-top"><h3>Permission Groups</h3></div><form onSubmit={createGroup} className="ab-form"><div className="ab-fields"><label>Entity<select required value={newGroup.entity_id} onChange={e=>setNewGroup({...newGroup,entity_id:e.target.value})}><option value="">Select entity</option>{entities.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Group name<input required value={newGroup.name} onChange={e=>setNewGroup({...newGroup,name:sentenceCase(e.target.value)})}/></label></div><MultiDropdown label="Group permissions" items={['patients.read','patients.write','clinical.read','clinical.write','billing.read','billing.write','billing.adjust','staff.read','staff.manage','reports.read','documents.read','documents.write'].map(p=>({value:p,label:p.replace('.', ' · ').replaceAll('_',' ')}))} selected={groupPermission} onToggle={v=>toggle(groupPermission,setGroupPermission,v)}/><div className="rd-form-actions"><button className="primary">Add Group</button></div></form></ACard>}
 {staffTab==='access'&&<ACard><div className="rd-section-top"><h3>Access Assignments</h3></div><p className="helper">Changing permissions revokes existing sessions.</p>{loadingAssignments&&<p role="status" className="helper">Loading current access…</p>}<label className="ab-block-label">Staff user<select value={selectedUser} onChange={e=>{setSelectedUser(e.target.value);setSelectedEntities([]);setRoles({});setGroups({})}}><option value="">Choose user</option>{users.map(u=><option key={u.id} value={u.id}>{displayLabel(u.username)}</option>)}</select></label><MultiDropdown label="Entities" items={entities.map(x=>({value:x.id,label:x.name}))} selected={selectedEntities} onToggle={id=>toggle(selectedEntities,setSelectedEntities,id)}/>{selectedEntities.map(id=><div className="rd-entity-assignment" key={id}><h4>{entities.find(e=>e.id===id)?.name}</h4><div className="ab-fields"><MultiDropdown label="Roles" items={['admin','reception','doctor','billing','viewer'].map(x=>({value:x,label:x[0].toUpperCase()+x.slice(1)}))} selected={roles[id]||[]} onToggle={v=>setRoles(p=>({...p,[id]:(p[id]||[]).includes(v)?p[id].filter(x=>x!==v):[...(p[id]||[]),v]}))}/><MultiDropdown label="Groups" items={(entityGroups[id]||[]).map(g=>({value:g.id,label:g.name}))} selected={groups[id]||[]} onToggle={v=>setGroups(p=>({...p,[id]:(p[id]||[]).includes(v)?p[id].filter(x=>x!==v):[...(p[id]||[]),v]}))}/></div></div>)}<div className="rd-form-actions"><Button disabled={!selectedUser||!selectedEntities.length||loadingAssignments} onClick={save}><Save size={16}/> Save Access</Button></div></ACard>}
 </div>
}

export function ClinicalTemplatesAdmin({eid,api,post}){
 const [rev,setRev]=useState(0),[items]=useRemote(api,`/entities/${eid}/v4/clinical-text-templates`,rev);
 const [open,setOpen]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState({shortcut:'',phrase:'',active:true}),[error,setError]=useState('');
 const edit=x=>{setEditing(x||null);setForm(x?{shortcut:x.shortcut,phrase:x.phrase,active:!!x.active}:{shortcut:'',phrase:'',active:true});setError('');setOpen(true)};
 const save=async e=>{e.preventDefault();setError('');try{const result=await post(`/entities/${eid}/v4/clinical-text-templates${editing?'/'+editing.id:''}`,form,editing?'PUT':'POST');if(!result)throw Error('Save failed');setRev(v=>v+1);if(editing)setOpen(false);else setForm({shortcut:'',phrase:'',active:true})}catch(err){setError(messageError(err))}};
 return <div className="ab-workspace"><div className="rd-section-top"><div><h2>Clinical Text Templates</h2><p className="helper">Reusable approved phrases for doctors. Never include patient-identifying details.</p></div><Button onClick={()=>edit(null)}><Plus size={15}/> Add Phrase</Button></div>
 {error&&<p className="ab-error" role="alert">{error}</p>}<ACard><div className="rd-rows">{items.map(x=><button type="button" key={x.id} className="rd-admin-row rd-staff-entry" onClick={()=>edit(x)}><span><strong>{x.shortcut}</strong><small>{x.phrase}</small></span><Pencil size={16}/></button>)}{!items.length&&<p className="helper">Add your first shortcut to suggest it while doctors type.</p>}</div></ACard>
 {open&&<ActionDrawer repeatEntry={!editing} formError={error} title={editing?'Edit Clinical Phrase':'Add Clinical Phrase'} onClose={()=>setOpen(false)}><form className="ab-form" onSubmit={save}><label>Shortcut<input required minLength={2} maxLength={30} value={form.shortcut} onChange={e=>setForm(p=>({...p,shortcut:e.target.value}))} placeholder="adv1"/></label><label>Suggested text<textarea required rows={4} maxLength={500} value={form.phrase} onChange={e=>setForm(p=>({...p,phrase:e.target.value}))} placeholder="Advised review after one week"/></label><div className="rd-form-actions"><button className="primary" type="submit"><Save size={16}/> Save Phrase</button></div></form></ActionDrawer>}</div>
}

const bulkModules=[
 ['procedures','Procedures & Pricing','procedure','Use the pricing template for this entity. Add a missing treatment category here, or leave the category blank.'],
 ['categories','Pricing & Treatment Categories','category','Use Pricing or Treatment as the category type. Code and Default apply to pricing categories.'],
 ['staff_doctors','Staff & Doctor Directory','record','Use Doctor rows for directory records and Staff rows for login accounts. Staff passwords are generated and shown once after import.'],
 ['roles_groups','Roles & Groups','record','Create groups or add assignments to active staff in this entity. Separate multiple permissions or roles with semicolons.'],
 ['patients','Patient Master','patient','Leave UHID blank to generate one. Use YYYY-MM-DD or an Excel date for Date of Birth.'],
 ['opening_balances','Opening Balances & Advances','balance','Use an existing patient UHID and a unique reference. Confirming the import posts the displayed outstanding amounts and advances to this entity’s ledger.'],
 ['clinical_templates','Clinical Text Templates','template','Use a unique shortcut for each reusable phrase.']
];

export function BulkTemplateAdmin({eid,token,entity,isSuper}){
 const [kind,setKind]=useState('procedures'),[error,setError]=useState(''),[loading,setLoading]=useState('');
 const [file,setFile]=useState(null),[preview,setPreview]=useState(null),[imported,setImported]=useState(null);
 const [adding,setAdding]=useState(false),[category,setCategory]=useState(''),[categoryNotice,setCategoryNotice]=useState('');
 const fileInput=useRef(null);
 const base=import.meta.env.VITE_API_URL||'http://localhost:8000';
 const entityUrl=base+'/api/entities/'+eid;
 const bulkUrl=entityUrl+'/v4/bulk';
 const headers={Authorization:'Bearer '+token};
 const [,title,noun,help]=bulkModules.find(module=>module[0]===kind);
 const allowed=isSuper||!['roles_groups','opening_balances'].includes(kind);
 const chooseModule=id=>{
  if(id===kind)return;
  setKind(id);setFile(null);setPreview(null);setError('');setImported(null);
  setAdding(false);setCategory('');setCategoryNotice('');
 };
 const request=async(url,options)=>{
  const response=await fetch(url,options);
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'The request could not be completed.');
  return result;
 };
 const download=async format=>{
  setError('');setLoading(format);
  try{
   const response=await fetch(bulkUrl+'/template/'+kind+'?format='+format,{headers});
   if(!response.ok){const msg=await response.json().catch(()=>({}));throw Error(msg.detail||'Template download failed')}
   const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download='rajan_dental_'+kind+'_sample.'+format;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){setError(messageError(e))}finally{setLoading('')}
 };
 const sendFile=(action,previewToken)=>{
  const body=new FormData();
  body.append('file',file);
  if(previewToken)body.append('preview_token',previewToken);
  return request(bulkUrl+'/'+kind+'/'+action,{method:'POST',headers,body});
 };
 const upload=async action=>{
  if(!file||loading||!allowed||(action==='import'&&!preview?.preview_token))return;
  setError('');setImported(null);setLoading(action);setPreview(null);
  try{
   const result=await sendFile(action,preview?.preview_token);
   if(action==='preview')setPreview(result);
   else{
    setImported(result);setFile(null);
    if(fileInput.current)fileInput.current.value='';
   }
  }catch(e){setError(messageError(e))}finally{setLoading('')}
 };
 const addCategory=async event=>{
  event.preventDefault();
  const name=category.trim();
  if(loading||name.length<2)return;
  setError('');setCategoryNotice('');setLoading('category');
  try{
   await request(entityUrl+'/v3/treatment-categories',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({name})});
   setCategoryNotice(name+' added.');setAdding(false);setCategory('');
   if(file&&preview){setPreview(null);setPreview(await sendFile('preview'))}
  }catch(e){setError(messageError(e))}finally{setLoading('')}
 };
 const invalid=preview?preview.rows.length-preview.valid_count:0;
 const columns=preview&&(preview.columns||['Procedure','Treatment Category',...preview.price_columns]);
 const plural=count=>count===1?noun:noun==='category'?'categories':noun+'s';
 return <div className="ab-workspace">
  <div className="ab-toolbar"><div><h2>Bulk Import Templates</h2><p>Choose a module to download its Excel or CSV template.</p></div></div>
  <ACard>
   <div className="rd-tabs" role="tablist" aria-label="Bulk import modules">{bulkModules.map(([id,name])=><button type="button" key={id} role="tab" disabled={!!loading} aria-selected={kind===id} className={kind===id?'active':''} onClick={()=>chooseModule(id)}>{name}</button>)}</div>
   <p className="helper"><strong>{title}</strong> · {entity?.name}</p>
   <div className="rd-form-actions"><Button disabled={!!loading||!allowed} onClick={()=>download('xlsx')}><FileText size={15}/> {loading==='xlsx'?'Preparing…':'Download Excel (.xlsx)'}</Button><Button disabled={!!loading||!allowed} onClick={()=>download('csv')}><FileText size={15}/> {loading==='csv'?'Preparing…':'Download CSV (.csv)'}</Button></div>
  </ACard>
  <ACard>
   <div className="rd-section-top">
    <h3>Upload {title}</h3>
    {kind==='procedures'&&<Button disabled={!!loading} onClick={()=>setAdding(value=>!value)}><Plus size={15}/> Add Treatment Category</Button>}
   </div>
   <p className="helper">{help}</p>
   {!allowed&&<p role="status">Super Admin access is required to upload for this module.</p>}
   {error&&<p className="ab-error" role="alert">{error}</p>}
   {categoryNotice&&<p className="alert success" role="status">{categoryNotice}</p>}
   {adding&&<form className="ab-form rd-bulk-category-form" onSubmit={addCategory}>
    <label>Treatment category name<input autoFocus minLength={2} maxLength={100} value={category} onChange={event=>setCategory(event.target.value)} required/></label>
    <button type="submit" className="primary" disabled={!!loading||category.trim().length<2}>{loading==='category'?'Adding…':'Save Category'}</button>
   </form>}
   <form className="ab-form" onSubmit={event=>{event.preventDefault();upload('preview')}}>
    <label>Choose Excel or CSV file<input key={kind} ref={fileInput} type="file" required accept=".csv,.xlsx" disabled={!!loading||!allowed} onChange={event=>{
     setFile(event.target.files[0]||null);setPreview(null);setError('');setImported(null);
    }}/></label>
    <p className="helper">Maximum 2 MB and 1,000 data rows.</p>
    <div className="rd-form-actions"><button type="submit" className="primary" disabled={!file||!!loading||!allowed}>{loading==='preview'?'Validating…':'Preview Import'}</button></div>
   </form>
   {imported&&<p className="alert success" role="status">{imported.imported} {plural(imported.imported)} imported into {entity?.name}.</p>}
   {!!imported?.credentials?.length&&<div className="rd-bulk-preview">
    <h3>New staff sign-in details</h3>
    <p className="helper">Record these temporary passwords before leaving this tab. Ask each staff member to change their password at first sign-in.</p>
    <div className="table-wrap rd-bulk-preview-table" tabIndex={0} role="region" aria-label="New staff sign-in details">
     <table><thead><tr><th>Username</th><th>Temporary password</th></tr></thead><tbody>
      {imported.credentials.map(account=><tr key={account.username}><td>{account.username}</td><td><code>{account.password}</code></td></tr>)}
     </tbody></table>
    </div>
   </div>}
   {loading==='import'&&<p role="status">Importing…</p>}
   {preview&&<div className="rd-bulk-preview">
    <h3>Import Preview</h3>
    <p role="status">{preview.valid_count} ready to import{invalid?', '+invalid+' with errors':''}. {invalid?'Resolve the row errors, then preview again.':''}</p>
    {!!preview.missing_categories?.length&&<div className="rd-bulk-category-options">
     {preview.missing_categories.map(name=><button type="button" className="outline" disabled={!!loading} key={name} onClick={()=>{setCategory(name);setAdding(true)}}>Add {name}</button>)}
    </div>}
    <div className="table-wrap rd-bulk-preview-table" tabIndex={0} role="region" aria-label="Import preview rows">
     <table><thead><tr><th>Row</th>{columns.map((name,index)=><th key={index}>{name}</th>)}<th>Validation</th></tr></thead>
      <tbody>{preview.rows.map(row=>{
       const cells=row.values||[row.name,row.category,...row.prices.map(price=>price===null?'':money(price))];
       return <tr key={row.row}><td>{row.row}</td>{cells.map((value,index)=><td key={index}>{value||'—'}</td>)}<td className="rd-bulk-validation">{row.errors.length?row.errors.join(' '):'Ready'}</td></tr>;
      })}</tbody>
     </table>
    </div>
    <div className="rd-form-actions"><button type="button" className="primary" disabled={!preview.preview_token||!!loading} onClick={()=>upload('import')}>Import {preview.valid_count} {plural(preview.valid_count).replace(/^./,letter=>letter.toUpperCase())}</button></div>
   </div>}
  </ACard>
 </div>;
}

export function SuperAdvanceTransfers({api,post,isSuper}){
 const [entities]=useRemote(api,'/v2/superadmin/entities');
 const [source,setSource]=useState(''),[destination,setDestination]=useState(''),[sourcePatient,setSourcePatient]=useState(''),[destPatient,setDestPatient]=useState(''),[receiptId,setReceiptId]=useState(''),[amount,setAmount]=useState(''),[reason,setReason]=useState(''),[error,setError]=useState('');
 const [patientsFrom]=useRemote(api,source?`/entities/${source}/patients`:'/v2/superadmin/entities');
 const [patientsTo]=useRemote(api,destination?`/entities/${destination}/patients`:'/v2/superadmin/entities');
 const [ledger]=useRemote(api,source&&sourcePatient?`/entities/${source}/v2/patients/${sourcePatient}/finances`:'/v2/superadmin/entities');
 if(!isSuper)return <ACard>Only Super Admin can authorize inter-entity transfers.</ACard>;
 const submit=async e=>{e.preventDefault();if(source===destination){setError('Source and destination entities must differ');return}if(!await confirmAction('Confirm independently verified source and destination patient identities? This creates financial entries in both entities.'))return;try{setError('');const r=await post('/v2/superadmin/advance-transfer',{source_entity_id:Number(source),source_receipt_id:Number(receiptId),dest_entity_id:Number(destination),dest_patient_id:Number(destPatient),amount,reason});if(r){setAmount('');setReason('');setReceiptId('')}}catch(e){setError(messageError(e))}};
 return <div className="ab-workspace"><h2>Super Admin · Advance Transfer Between Entities</h2><ACard><p className="helper">Financial transfer only; patients, UHIDs and clinical records remain independent. Verify both patient identities before proceeding.</p>{error&&<p role="alert" className="ab-error">{error}</p>}<form className="ab-form" onSubmit={submit}>
 <div className="ab-fields"><label>Source entity<select required value={source} onChange={e=>{setSource(e.target.value);setSourcePatient('');setReceiptId('')}}><option value="">Select entity</option>{entities.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Destination entity<select required value={destination} onChange={e=>{setDestination(e.target.value);setDestPatient('')}}><option value="">Select different entity</option>{entities.filter(x=>String(x.id)!==source).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
 {source&&<PatientSelector patients={Array.isArray(patientsFrom)?patientsFrom:[]} patientId={sourcePatient} onChange={setSourcePatient} entity={entities.find(x=>String(x.id)===source)}/>}<label>Source advance receipt<select required value={receiptId} onChange={e=>setReceiptId(e.target.value)}><option value="">Select receipt</option>{(ledger.advance_ledger||[]).filter(x=>x.available_paise>0).map(r=><option key={r.id} value={r.id}>{r.receipt_no} · {money(r.available_paise)}</option>)}</select></label>
 {destination&&<PatientSelector patients={Array.isArray(patientsTo)?patientsTo:[]} patientId={destPatient} onChange={setDestPatient} entity={entities.find(x=>String(x.id)===destination)}/>}
 <label>Transfer amount (₹)<input type="number" step=".01" min="0.01" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Mandatory reason<textarea minLength={5} required value={reason} onChange={e=>setReason(e.target.value)} /></label><button className="primary" disabled={!sourcePatient||!destPatient||!receiptId}>Confirm Cross-Entity Transfer</button></form></ACard></div>
}
