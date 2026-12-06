import React,{useEffect,useRef,useState} from 'react';
import {GripVertical} from 'lucide-react';

const slotMinutes=15;
const slotHeight=26;
const minuteMs=60_000;
const dayMinutes=24*60;
const clock=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'});
const isClosed=status=>['cancelled','completed','no_show'].includes(status);

function position(from,to,rangeStart,lane=0,laneCount=1){
 return {
  top:(from-rangeStart)*slotHeight/slotMinutes,
  height:(to-from)*slotHeight/slotMinutes,
  left:'calc('+lane/laneCount*100+'% + 4px)',
  width:'calc('+100/laneCount+'% - 8px)'
 };
}

function placeAppointments(events){
 const placed=[];
 let cluster=[],lanes=[],clusterEnd=-1;
 const finish=()=>cluster.forEach(event=>placed.push({...event,laneCount:lanes.length}));
 for(const event of events){
  if(event.from>=clusterEnd){
   finish();
   cluster=[];lanes=[];clusterEnd=-1;
  }
  let lane=lanes.findIndex(end=>end<=event.from);
  if(lane===-1)lane=lanes.length;
  lanes[lane]=event.to;
  clusterEnd=Math.max(clusterEnd,event.to);
  cluster.push({...event,lane});
 }
 finish();
 return placed;
}

export default function AppointmentDayTimeline({doctors,doctor,chooseDoctor,items,appointments,timeoff,schedules,
 dayStart,busy,onReschedule,onOpenPatient,renderAppointment}){
 const board=useRef(null),gesture=useRef(null),suppressedClick=useRef(null);
 const [drag,setDrag]=useState(null),[feedback,setFeedback]=useState('');
 const start=dayStart.getTime();
 const at=minute=>new Date(start+minute*minuteMs);
 const minute=instant=>(new Date(instant).getTime()-start)/minuteMs;
 const isSelected=doctor!=='all';
 const columns=doctors.filter(item=>!isSelected||String(item.id)===doctor);
 const ranges=items.filter(item=>item.kind==='appointment').map(item=>[minute(item.at),minute(item.a.end_time)]);
 for(const item of columns){
  for(const window of schedules[item.id]?.windows||[])ranges.push([window.start_minute,window.end_minute]);
 }
 const rangeStart=Math.max(0,Math.floor(Math.min(8*60,...ranges.map(range=>range[0]))/60)*60);
 const rangeEnd=Math.min(dayMinutes,Math.ceil(Math.max(18*60,...ranges.map(range=>range[1]))/60)*60);

 useEffect(()=>{
  setFeedback('');setDrag(null);gesture.current=null;suppressedClick.current=null;
  if(!board.current)return;
  const first=appointments.find(item=>(doctor==='all'||String(item.doctor_id)===doctor)&&
   Date.parse(item.start_time)>=start&&Date.parse(item.start_time)<start+dayMinutes*minuteMs);
  const earliest=first?Math.min(...appointments.filter(item=>(doctor==='all'||String(item.doctor_id)===doctor)&&
   Date.parse(item.start_time)>=start&&Date.parse(item.start_time)<start+dayMinutes*minuteMs)
   .map(item=>(Date.parse(item.start_time)-start)/minuteMs)):rangeStart;
  board.current.scrollTop=Math.max(0,(earliest-rangeStart-60)*slotHeight/slotMinutes);
 },[start,doctor]); // Keep the reader's scroll position when status or search filters change.

 function unavailable(appointment,time){
  const from=at(time).getTime(),to=from+Date.parse(appointment.end_time)-Date.parse(appointment.start_time);
  if(time<0||to>=start+dayMinutes*minuteMs)return 'Choose a time within the same day.';
  const overlaps=(left,right)=>Date.parse(left)<to&&Date.parse(right)>from;
  if(timeoff.some(block=>block.doctor_id===appointment.doctor_id&&overlaps(block.start_time,block.end_time))){
   return 'That time overlaps doctor time off.';
  }
  const schedule=schedules[appointment.doctor_id];
  if((!schedule?.allowMultiple||appointment.resource_id)&&appointments.some(other=>
   other.id!==appointment.id&&!['cancelled','no_show'].includes(other.status)&&
   ((!schedule?.allowMultiple&&other.doctor_id===appointment.doctor_id)||
    (appointment.resource_id&&other.resource_id===appointment.resource_id))&&overlaps(other.start_time,other.end_time))){
   return 'That time overlaps another booking for the doctor or selected resource.';
  }
  const endMinute=(to-start)/minuteMs;
  if(schedule?.enforced&&!schedule.windows.some(window=>time>=window.start_minute&&endMinute<=window.end_minute)){
   return 'Choose a time within the doctor’s opening hours.';
  }
  return '';
 }

 function begin(event,appointment,canMove){
  if(event.button!==0||gesture.current)return;
  suppressedClick.current=null;
  if(!canMove||busy)return;
  const lane=event.currentTarget.closest('.rd-day-lane');
  const original=minute(appointment.start_time);
  const y=event.clientY;
  const offset=y-lane.getBoundingClientRect().top-(original-rangeStart)*slotHeight/slotMinutes;
  gesture.current={appointment,pointer:event.pointerId,lane,original,x:event.clientX,y,offset,moved:false};
  event.currentTarget.setPointerCapture(event.pointerId);
 }
 function move(event){
  const current=gesture.current;
  if(!current||current.pointer!==event.pointerId)return;
  if(!current.moved&&Math.hypot(event.clientX-current.x,event.clientY-current.y)<5)return;
  current.moved=true;
  const bounds=current.lane.getBoundingClientRect();
  const visible=board.current.getBoundingClientRect();
  const inside=event.clientX>=bounds.left&&event.clientX<=bounds.right&&event.clientY>=Math.max(bounds.top,visible.top+42)&&event.clientY<=Math.min(bounds.bottom,visible.bottom);
  const time=rangeStart+Math.round((event.clientY-bounds.top-current.offset)/slotHeight)*slotMinutes;
  current.next=inside&&time>=rangeStart&&time<rangeEnd?time:null;
  current.warning=current.next===null?'':unavailable(current.appointment,time);
  setDrag({appointment:current.appointment,time:current.next,warning:current.warning});
 }
 function finish(event,cancelled=false){
  const current=gesture.current;
  if(!current||current.pointer!==event.pointerId)return;
  gesture.current=null;setDrag(null);
  if(!current.moved)return;
  suppressedClick.current=current.appointment.id;
  if(cancelled||current.next==null||current.next===current.original)return;
  if(current.warning){setFeedback(current.warning);return}
  setFeedback('');
  onReschedule(current.appointment,at(current.next));
 }

 function appointmentGesture(appointment,canMove,onClick){
  return {
   onPointerDown:event=>begin(event,appointment,canMove),
   onPointerMove:move,
   onPointerUp:finish,
   onPointerCancel:event=>finish(event,true),
   onLostPointerCapture:event=>finish(event,true),
   onClick:event=>{
    if(event.detail&&suppressedClick.current===appointment.id){
     suppressedClick.current=null;
     return;
    }
    onClick();
   },
  };
 }

 if(!columns.length)return <p className="empty">No doctors to display. Select All Doctors or add a doctor.</p>;
 return <>
  <p className="helper rd-day-hint">{isSelected?'Click an appointment card to open the patient profile. Press and drag the card to move it in 15-minute steps.':'Select a doctor’s name to open their timeline and move appointments.'}</p>
  {feedback&&<p className="alert danger" role="alert">{feedback}</p>}
  <section ref={board} className="rd-day-board" aria-label="Appointment timeline">
   <div className="rd-day-grid" style={{'--rd-day-columns':columns.length,'--rd-day-height':(rangeEnd-rangeStart)*slotHeight/slotMinutes+'px'}}>
    <div className="rd-day-header rd-day-corner">Time (IST)</div>
    {columns.map(item=><div className="rd-day-header" key={item.id}>
     {isSelected?<strong>{item.name}</strong>:<button type="button" className="rd-day-doctor" onClick={()=>chooseDoctor(String(item.id))}>{item.name}</button>}
    </div>)}
    <div className="rd-day-axis" aria-hidden="true">{Array.from({length:(rangeEnd-rangeStart)/60},(_,index)=><span key={index} style={{top:index*slotHeight*4+3}}>{clock.format(at(rangeStart+index*60))}</span>)}</div>
    {columns.map(column=>{
     const events=items.filter(item=>(item.a?.doctor_id||item.block?.doctor_id)===column.id)
      .map(item=>({...item,from:Math.max(rangeStart,minute(item.at)),
       to:Math.min(rangeEnd,minute(item.a?.end_time||item.end))}))
      .filter(item=>item.to>item.from);
     const blocks=events.filter(item=>item.kind==='block');
     const booked=placeAppointments(events.filter(item=>item.kind==='appointment'));
     return <div className="rd-day-lane" aria-label={column.name+' timeline'} key={column.id}>
      {blocks.map(item=><div className="rd-day-event rd-day-block" style={position(item.from,item.to,rangeStart)} key={item.id} title={item.block.reason||'Doctor time off'}>
       <strong>Doctor time off</strong><small>{clock.format(item.at)} – {clock.format(item.end)}</small>
      </div>)}
      {booked.map(item=>{
       const appointment=item.a;
       const canMove=isSelected&&!isClosed(appointment.status)&&minute(item.at)>=0;
       return <article className={'rd-day-event'+(drag?.appointment.id===appointment.id?' rd-day-dragging':'')+(item.to-item.from<=15?' rd-day-short':'')}
        key={item.id} style={position(item.from,item.to,rangeStart,item.lane,item.laneCount)}>
        <button type="button" className={'rd-day-open'+(canMove&&!busy?' rd-day-movable':'')}
         aria-label={(appointment.patient_id?'Open patient dashboard for ':'Review temporary patient ')+appointment.patient_name}
         {...appointmentGesture(appointment,canMove,()=>onOpenPatient(appointment))}/>
        {renderAppointment(item)}
        {canMove&&<button type="button" className="rd-day-grip" disabled={busy}
         aria-label={'Move '+appointment.patient_name}
         {...appointmentGesture(appointment,true,()=>{
          setFeedback('');onReschedule(appointment);
         })}><GripVertical size={15} aria-hidden="true"/></button>}
       </article>;
      })}
      {drag?.appointment.doctor_id===column.id&&drag.time!==null&&
       <div className={'rd-day-ghost'+(drag.warning?' invalid':'')} aria-hidden="true"
        style={position(drag.time,Math.min(rangeEnd,drag.time+(Date.parse(drag.appointment.end_time)-Date.parse(drag.appointment.start_time))/minuteMs),rangeStart)}>
        {drag.warning?'Unavailable · ':'Move to '}{clock.format(at(drag.time))}
       </div>}
     </div>;
    })}
   </div>
  </section>
 </>;
}
