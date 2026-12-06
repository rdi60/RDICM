import React,{createContext,useContext,useEffect,useRef,useState} from 'react';

export const EntryStatusContext=createContext({busy:false,notice:'',error:''});

export function RepeatEntryContent({children,formError,feedbackKey}){
 const {busy,notice,error}=useContext(EntryStatusContext);
 const root=useRef(null),submitted=useRef(false),writing=useRef(false),submittedKey=useRef();
 const [feedback,setFeedback]=useState(null);

 useEffect(()=>{
  if(busy){
   writing.current=submitted.current;
   return;
  }
  if(!writing.current)return;
  writing.current=false;
  submitted.current=false;
  if(error){setFeedback({text:error,failed:true,key:submittedKey.current});return}
  if(!notice)return;
  setFeedback({text:notice,failed:false});
  const frame=requestAnimationFrame(()=>{
   const fields=root.current?.querySelectorAll('form input:not([type=hidden]),form textarea,form select')||[];
   const visible=[...fields].filter(field=>!field.matches(':disabled,[readonly]')&&field.getClientRects().length);
   const next=visible.find(field=>field.hasAttribute('data-repeat-focus'))||visible[0];
   next?.focus();
  });
  return()=>cancelAnimationFrame(frame);
 },[busy,notice,error]);

 return <div ref={root} className="rd-repeat-entry" onSubmitCapture={event=>{
  if(busy){event.preventDefault();event.stopPropagation();return}
  submitted.current=true;
  submittedKey.current=feedbackKey;
  setFeedback(null);
 }}>
  {formError?<p className="alert danger" role="alert">{formError}</p>:
   feedback&&(!feedback.failed||feedback.key===feedbackKey)&&<p className={'alert '+(feedback.failed?'danger':'success')} role={feedback.failed?'alert':'status'}>{feedback.text}</p>}
  {children}
 </div>;
}
