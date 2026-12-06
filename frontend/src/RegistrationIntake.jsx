import React, {useEffect, useId, useRef, useState} from 'react';
import {X} from 'lucide-react';
import {sentenceCase} from './sentenceCase.js';
import './registration-intake.css';

const groups = [
  ['respiratory', 'Respiratory', ['Asthma', 'TB']],
  ['blood', 'Blood disorders', ['Anaemia', 'Transfusions', 'Bleeding issues']],
  ['endocrine', 'Endocrine', ['Diabetes', 'Thyroid']],
  ['allergies', 'Allergies', ['Medicines', 'Metals']],
  ['tobacco', 'Tobacco / smoking use'],
  ['neurological', 'Neurological / psychiatric', ['Stroke', 'Epilepsy', 'Mental health']],
  ['kidney', 'Kidney disease'],
  ['digestive', 'Digestive / liver', ['Jaundice', 'Hepatitis', 'Acid reflux']],
  ['heart', 'Heart conditions', ['Blood pressure (BP)', 'Heart attack', 'Angioplasty',
    'Rheumatic heart disease', 'CABG', 'Artificial heart valve', 'Congenital heart disease', 'Pacemaker']],
  ['other', 'Other medical history'],
];
const referrals = ['News print', 'AI (ChatGPT, Gemini, etc.)', 'Rajan Dental website', 'Social media',
  'Google', 'Building signage', 'Camp', 'Reference / Other'];
const steps = ['Patient details', 'Dental history', 'Referral information', 'Medical history', 'Consent & office use'];
const stepLabels = ['Patient', 'Dental', 'Referral', 'Medical', 'Consent'];
const emptySelection = {enabled: false, options: [], otherEnabled: false, other: ''};
const emptyIntake = {conditions: {}};

function indiaToday() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
}

function patientAge(dob, today) {
  if (!dob || dob > today) return '';
  return Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - Number(today.slice(5) < dob.slice(5));
}

function medicalConditionsPayload(intake) {
  const conditions = intake.medical_history === true
    ? Object.fromEntries(Object.entries(intake.conditions).filter(([, selection]) => selection.enabled)
      .map(([key, selection]) => [key, {options: selection.options, other: selection.otherEnabled || key === 'other' ? selection.other : ''}]))
    : {};
  return conditions;
}

export function registrationPayload(profile, acknowledged) {
  const {intake = emptyIntake, ...patient} = profile;
  return {...patient, dob:patient.dob || null, duplicate_acknowledged:acknowledged, intake:{
    ...intake, conditions:medicalConditionsPayload(intake), doctor_id:Number(intake.doctor_id) || null, consent_date:intake.consent_date || null
  }};
}

export function restoreRegistrationIntake(saved) {
  return {...saved, conditions:Object.fromEntries(Object.entries(saved.conditions||{}).map(([key, selection])=>[
    key,{enabled:true,options:selection.options||[],otherEnabled:!!selection.other,other:selection.other||''}
  ]))};
}

function Field({label, wide, children}) {
  return <label className={'rd-intake-field'+(wide?' is-wide':'')}><span>{label}</span>{children}</label>;
}

function Choices({label, options, value = [], onChange}) {
  return <fieldset className="rd-intake-fieldset"><legend>{label}</legend><div className="rd-intake-choice-list">
    {options.map(option => <label className="rd-intake-choice" key={option}>
      <input type="checkbox" checked={value.includes(option)}
        onChange={event=>onChange(event.target.checked ? [...value,option] : value.filter(item=>item!==option))}/>
      {option}
    </label>)}
  </div></fieldset>;
}

function YesNo({label, value, onChange}) {
  const id=useId();
  return <fieldset className="rd-intake-fieldset"><legend>{label}</legend><div className="rd-intake-choice-list">
    {[true,false].map(choice => <label className="rd-intake-choice" key={String(choice)}>
      <input type="radio" name={id} checked={value===choice} onChange={()=>onChange(choice)}/>
      {choice?'Yes':'No'}
    </label>)}
  </div></fieldset>;
}

function MedicalCategory({group, value = emptySelection, onChange}) {
  const [key,label,options]=group;
  const id=useId();
  const complex=options||key==='other';
  const count=value.options.length+Number(value.otherEnabled);
  return <div className="rd-intake-category">
    <label className="rd-intake-choice rd-intake-category-label">
      <input type="checkbox" checked={value.enabled} aria-controls={complex?id:undefined}
        onChange={event=>onChange({...value,enabled:event.target.checked})}/>
      {label}
      {options&&value.enabled&&count>0&&<span className="rd-intake-count" aria-hidden="true">{count} selected</span>}
    </label>
    {complex&&<div id={id} className="rd-intake-options" hidden={!value.enabled}>
      {options?.map(option => <label className="rd-intake-choice" key={option}>
        <input type="checkbox" checked={value.options.includes(option)} onChange={event=>onChange({
          ...value, options:event.target.checked ? [...value.options,option] : value.options.filter(item=>item!==option)
        })}/>
        {option}
      </label>)}
      {options&&<label className="rd-intake-choice">
        <input type="checkbox" checked={value.otherEnabled} onChange={event=>onChange({...value,otherEnabled:event.target.checked})}/>Other
      </label>}
      {(key==='other'||value.otherEnabled)&&<Field wide label={key==='other'?'Describe any other conditions':'Specify other '+label.toLowerCase()}>
        <textarea maxLength={500} required={value.enabled} value={value.other} onChange={event=>onChange({...value,other:event.target.value})}/>
      </Field>}
    </div>}
  </div>;
}

function MedicalHistoryFields({value,onChange}) {
  return <>
    <YesNo label="Any medical history to report?" value={value.medical_history}
      onChange={medical_history=>onChange({...value,medical_history})}/>
    <fieldset className="rd-intake-fieldset" disabled={value.medical_history===false} hidden={value.medical_history===false}>
      <legend>Medical history checklist</legend>
      <div className="rd-intake-category-list">{groups.map(group=><MedicalCategory key={group[0]} group={group}
        value={value.conditions[group[0]]} onChange={selection=>onChange({...value,medical_history:true,
          conditions:{...value.conditions,[group[0]]:selection}})}/>)}</div>
    </fieldset>
    <Field label="Current medications, if applicable">
      <textarea maxLength={2000} value={value.medications??''} onChange={event=>onChange({...value,medications:event.target.value})}/>
    </Field>
  </>;
}

function SignaturePad({label, value, onChange, readOnly=false}) {
  const canvas=useRef(null), draft=useRef(null), id=useId();
  function draw(strokes) {
    const element=canvas.current;
    if(!element)return;
    const context=element.getContext('2d');
    context.clearRect(0,0,element.width,element.height);
    context.fillStyle=context.strokeStyle='#503326';
    context.lineWidth=2;
    context.lineCap='round';
    for(const points of strokes){
      const coords=points.map(([x,y])=>[x*element.width/1000,y*element.height/1000]);
      context.beginPath();
      context.moveTo(...coords[0]);
      for(const point of coords.slice(1))context.lineTo(...point);
      if(coords.length===1){
        context.arc(...coords[0],1,0,Math.PI*2);
        context.fill();
      } else context.stroke();
    }
  }
  useEffect(()=>{draw(value||[])},[value]);
  function point(event) {
    const rect=event.currentTarget.getBoundingClientRect();
    return [(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height]
      .map(n=>Math.min(1000,Math.max(0,Math.round(n*1000))));
  }
  function finish() {
    if(!draft.current)return;
    onChange([...(value||[]),draft.current]);
    draft.current=null;
  }
  return <div className="rd-intake-signature">
    <strong id={id}>{label}</strong>
    <canvas ref={canvas} width={700} height={130} aria-labelledby={id}
      onPointerDown={event=>{
        if(readOnly||draft.current||(value?.length||0)>=40)return;
        event.currentTarget.setPointerCapture(event.pointerId);
        draft.current=[point(event)];
        draw([...(value||[]),draft.current]);
      }}
      onPointerMove={event=>{
        if(!draft.current||!event.currentTarget.hasPointerCapture(event.pointerId)||draft.current.length>=400)return;
        draft.current.push(point(event));
        draw([...(value||[]),draft.current]);
      }}
      onPointerUp={finish} onLostPointerCapture={finish}/>
    {!readOnly&&<button type="button" className="outline" disabled={!value?.length} onClick={()=>onChange(null)}>Clear {label.toLowerCase()}</button>}
  </div>;
}

export function RegistrationIntakeFields({value,onChange,doctors,username,children,consentReadOnly=false}) {
  const [step,setStep]=useState(0);
  const root=useRef(null), pendingInvalid=useRef(false);
  const intake=value.intake||emptyIntake;
  const today=indiaToday();
  const setPatient=(key,fieldValue)=>onChange({...value,[key]:fieldValue});
  const setIntake=(key,fieldValue)=>onChange({...value,intake:{...intake,[key]:fieldValue}});
  const intakeValue=key=>intake[key]??'';
  const text=(key,props={})=><input value={intakeValue(key)} maxLength={120}
    onChange={event=>setIntake(key,event.target.value)} {...props}/>;
  const note=(key,maxLength=500)=><textarea maxLength={maxLength} value={intakeValue(key)}
    onChange={event=>setIntake(key,event.target.value)}/>;
  const age=patientAge(value.dob,today);
  const openStep=index=>{
    setStep(index);
    requestAnimationFrame(()=>root.current?.querySelector('[data-intake-step]:not([hidden]) h3')?.focus());
  };
  function next() {
    const invalid=root.current.querySelector('[data-intake-step]:not([hidden]) :is(input,select,textarea):invalid');
    if(invalid){invalid.reportValidity();return}
    openStep(step+1);
  }
  function showInvalid(event) {
    const section=event.target.closest('[data-intake-step]');
    if(!section?.hidden)return;
    event.preventDefault();
    if(pendingInvalid.current)return;
    pendingInvalid.current=true;
    setStep(Number(section.dataset.intakeStep));
    const field=event.target;
    requestAnimationFrame(()=>{
      pendingInvalid.current=false;
      field.reportValidity();
    });
  }
  return <div className="rd-intake-form" ref={root} onInvalidCapture={showInvalid}>
    <div className="rd-intake-ref">RDI-FMT-20 · Rev 1.0 · 01 Jan 2026</div>
    <nav className="rd-intake-steps" aria-label="Registration sections">
      {steps.map((name,index)=><button type="button" key={name} aria-label={name}
        aria-current={step===index?'step':undefined} onClick={()=>openStep(index)}>{stepLabels[index]}</button>)}
    </nav>
    <section data-intake-step={0} hidden={step!==0}>
      <h3 tabIndex={-1}>Patient details</h3>
      <div className="rd-intake-grid">
        <Field label="UHID"><span className="rd-intake-readonly">Assigned at check-in</span></Field>
        <Field label="Doctor"><select value={intakeValue('doctor_id')} onChange={event=>setIntake('doctor_id',event.target.value)}>
          <option value="">Select a doctor</option>{intake.doctor_id&&!doctors.some(doctor=>doctor.id===Number(intake.doctor_id))&&<option value={intake.doctor_id}>Previously selected doctor</option>}{doctors.map(doctor=><option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
        </select></Field>
        <Field label="Title"><select value={intakeValue('title')} onChange={event=>setIntake('title',event.target.value)}>
          <option value="">Select</option>{['Dr','Mr','Mrs','Miss','Master','Baby'].map(title=><option key={title}>{title}</option>)}
        </select></Field>
        <Field label="Full name *"><input data-repeat-focus required maxLength={120} autoComplete="name" value={value.name}
          onChange={event=>setPatient('name',sentenceCase(event.target.value))}/></Field>
        <Field label="Date of birth *"><input type="date" required max={today} value={value.dob} onChange={event=>setPatient('dob',event.target.value)}/></Field>
        <Field label="Age"><span className="rd-intake-readonly">{age===''?'Calculated from DOB':age+' years'}</span></Field>
        <Field label="Gender *"><select required value={intakeValue('gender')} onChange={event=>setIntake('gender',event.target.value)}>
          <option value="">Select</option><option>Male</option><option>Female</option>
        </select></Field>
        <Field label="Nationality">{text('nationality')}</Field>
        <Field wide label="Address *"><textarea required maxLength={500} autoComplete="street-address" value={intakeValue('address')}
          onChange={event=>setIntake('address',event.target.value)}/></Field>
        <Field label="Area *">{text('area',{required:true})}</Field>
        <Field label="City">{text('city',{autoComplete:'address-level2'})}</Field>
        <Field label="PIN code">{text('pin_code',{inputMode:'numeric',autoComplete:'postal-code',maxLength:15})}</Field>
        <Field label="Contact number *"><input required type="tel" maxLength={25} autoComplete="tel" value={value.phone}
          onChange={event=>setPatient('phone',event.target.value)}/></Field>
        <Field wide label="Email"><input type="email" maxLength={254} autoComplete="email" value={value.email}
          onChange={event=>setPatient('email',event.target.value)}/></Field>
        <Field label="Emergency contact name *">{text('emergency_name',{required:true})}</Field>
        <Field label="Emergency contact number *">{text('emergency_phone',{required:true,type:'tel',maxLength:25})}</Field>
      </div>
    </section>
    <section data-intake-step={1} hidden={step!==1}>
      <h3 tabIndex={-1}>Dental history</h3>
      <Field label="Chief dental complaint">{note('dental_complaint')}</Field>
      <YesNo label="Do you have dental fear or phobia?" value={intake.dental_fear} onChange={answer=>setIntake('dental_fear',answer)}/>
      <Field label="Patient remarks"><textarea value={value.notes} maxLength={5000} onChange={event=>setPatient('notes',event.target.value)}/></Field>
    </section>
    <section data-intake-step={2} hidden={step!==2}>
      <h3 tabIndex={-1}>Referral information</h3>
      <Choices label="How did you hear about us?" options={referrals} value={intake.referrals} onChange={items=>setIntake('referrals',items)}/>
      <Field label="Reference / Other details">{text('referral_details',{maxLength:500})}</Field>
      <Choices label="Corporate referral" options={['SHAR','TVS','WABCO']} value={intake.corporate_referrals}
        onChange={items=>setIntake('corporate_referrals',items)}/>
    </section>
    <section data-intake-step={3} hidden={step!==3}>
      <h3 tabIndex={-1}>Medical history</h3>
      <p className="helper">Select conditions the patient has been diagnosed with or is currently being treated for.</p>
      <MedicalHistoryFields value={intake} onChange={intake=>onChange({...value,intake})}/>
    </section>
    <section data-intake-step={4} hidden={step!==4}>
      <h3 tabIndex={-1}>General consent</h3>
      <p>To the best of my knowledge, the questions have been accurately answered.</p>
      {consentReadOnly&&<p className="helper">Original consent and signatures are read-only.</p>}
      <Field label="Consent date"><input type="date" max={today} readOnly={consentReadOnly} required={!!(intake.patient_signature||intake.staff_signature)}
        value={intakeValue('consent_date')} onChange={event=>setIntake('consent_date',event.target.value)}/></Field>
      <SignaturePad label="Patient signature" readOnly={consentReadOnly} value={intake.patient_signature} onChange={data=>setIntake('patient_signature',data)}/>
      <h4>Office use only</h4>
      <Field label="RDI executive name"><span className="rd-intake-readonly">{username||'Signed-in staff account'}</span></Field>
      <SignaturePad label="RDI executive signature" readOnly={consentReadOnly} value={intake.staff_signature} onChange={data=>setIntake('staff_signature',data)}/>
    </section>
    {step===4&&children}
    <div className="rd-intake-nav">
      {step>0&&<button type="button" className="outline" onClick={()=>openStep(step-1)}>Back</button>}
      <span className="helper">Section {step+1} of {steps.length}</span>
      {step<4&&<button type="button" className="primary" onClick={next}>Continue</button>}
    </div>
  </div>;
}

function conditionDetails(selection) {
  const values=[...selection.options];
  if(selection.other)values.push(selection.other);
  if(!values.length)values.push('Reported');
  return values;
}

function mergeMedicalHistory(records) {
  const latest=[...records].sort((a,b)=>b.recorded_at.localeCompare(a.recorded_at));
  const conditions=Object.fromEntries(groups.flatMap(([key])=>{
    const selections=latest.map(record=>record.conditions[key]).filter(Boolean);
    if(!selections.length)return [];
    return [[key,{
      options:[...new Set(selections.flatMap(selection=>selection.options))],
      other:[...new Set(selections.map(selection=>selection.other).filter(Boolean))].join(' · ')
    }]];
  }));
  return restoreRegistrationIntake({
    medical_history:Object.keys(conditions).length?true:latest.find(record=>record.medical_history!==null)?.medical_history??null,
    medications:latest[0]?.medications??'',
    conditions
  });
}

function MedicalHistoryRecord({record}) {
  return <div className="rd-intake-history-record">
    <p className="helper">{record.version?'Profile updated':'Registration recorded'} {new Date(record.recorded_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</p>
    {record.medical_history===false&&<p>Patient reported no medical history.</p>}
    {record.medical_history===null&&<p>Medical history was not answered.</p>}
    {record.medical_history===true&&!Object.keys(record.conditions).length&&<p>No specific conditions were selected.</p>}
    <dl className="rd-intake-history-grid">
      {groups.filter(([key])=>record.conditions[key]).map(([key,label])=><div key={key}>
        <dt>{label}</dt><dd>{conditionDetails(record.conditions[key]).join(' · ')}</dd>
      </div>)}
      {record.medications&&<div><dt>Current medications</dt><dd>{record.medications}</dd></div>}
    </dl>
  </div>;
}

export function PatientMedicalHistory({api,eid,patientId}) {
  const [records,setRecords]=useState(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const [draft,setDraft]=useState(null),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
  const [saved,setSaved]=useState(false),[conflict,setConflict]=useState(false);
  const dialog=useRef(null),titleId=useId();
  const path=`/entities/${eid}/patients/${patientId}/medical-history`;
  useEffect(()=>{
    let active=true;
    api(path).then(result=>{if(active){setRecords(result);setError('')}})
      .catch(problem=>{if(active)setError(problem.status===403?'Medical history is restricted to authorised staff.':problem.message)});
    return()=>{active=false};
  },[api,path,reload]);
  const current=(records||[]).filter(record=>!record.superseded);
  const previous=(records||[]).filter(record=>record.superseded);
  const allergies=[...new Set(current.flatMap(record=>record.conditions.allergies
    ? conditionDetails(record.conditions.allergies) : []))];

  function open() {
    setSaved(false);
    setSaveError('');
    setConflict(false);
    setDraft(mergeMedicalHistory(current));
    dialog.current.showModal();
  }

  function close() {
    dialog.current.close();
    setDraft(null);
    if(conflict){setRecords(null);setReload(value=>value+1)}
  }

  async function save(event) {
    event.preventDefault();
    if(saving||conflict)return;
    const conditions=medicalConditionsPayload(draft);
    if(conditions.other&&!conditions.other.other.trim()){
      setSaveError('Enter details for Other medical history.');
      return;
    }
    if(Object.values(conditions).some(selection=>selection.other.trim().length>500)){
      setSaveError('Shorten each Other entry to 500 characters or fewer before saving.');
      return;
    }
    setSaving(true);
    setSaveError('');
    const registrations=records.filter(record=>record.registration_id);
    try {
      const result=await api(path,{
        expected_version:current.find(record=>record.version)?.version??0,
        registration_ids:registrations.map(record=>record.registration_id),
        medical_history:draft.medical_history??null,
        conditions,
        medications:draft.medications
      },'PUT');
      setRecords([result,...registrations.map(record=>({...record,superseded:true}))]);
      setSaved(true);
      close();
    }catch(problem){
      setSaveError(problem.message);
      setConflict(problem.status===409);
    }finally{
      setSaving(false);
    }
  }

  return <section className="card rd-patient-history" aria-label="Medical history">
    <div className="rd-history-heading">
      <h3>Medical History</h3>
      {records&&!error&&<button type="button" className="outline" onClick={open}>Edit Medical History</button>}
    </div>
    {!!allergies.length&&<div className="rd-intake-allergy"><strong>Allergy alert</strong><p>{allergies.join(' · ')}</p></div>}
    {saved&&<p className="alert ok" role="status">Medical history saved.</p>}
    {error?<p role="status" className="helper">{error}</p>:!records?<p role="status" className="helper">Loading medical history…</p>:
      !records.length&&<p className="helper">No medical history recorded.</p>}
    {current.map(record=><MedicalHistoryRecord key={record.registration_id??'profile'} record={record}/>)}
    {!!previous.length&&<details className="legacy-details">
      <summary>Registration medical history</summary>
      {previous.map(record=><MedicalHistoryRecord key={record.registration_id} record={record}/>)}
    </details>}
    <dialog className="rd-history-dialog" ref={dialog} aria-labelledby={titleId} onCancel={event=>{
      event.preventDefault();
      if(!saving)close();
    }}>
      <div className="drawer-heading rd-history-dialog-header">
        <h2 id={titleId}>Edit Medical History</h2>
        <button type="button" className="icon-btn" aria-label="Close form" disabled={saving} onClick={close}><X size={22}/></button>
      </div>
      {draft&&<form className="rd-intake-form" onSubmit={save}>
        <fieldset className="rd-intake-fieldset rd-history-fields" disabled={saving}>
          <MedicalHistoryFields value={draft} onChange={setDraft}/>
        </fieldset>
        <div className="rd-history-footer">
          {saveError&&<p className="alert danger" role="alert">{saveError}</p>}
          <div className="rd-form-actions">
            <button type="button" className="outline" disabled={saving} onClick={close}>Cancel</button>
            <button type="submit" className="primary" disabled={saving||conflict}>{saving?'Saving…':'Save Medical History'}</button>
          </div>
        </div>
      </form>}
    </dialog>
  </section>;
}
