"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { audiences, choices, type Audience, type Preference } from "@/lib/communication";

const steps = ["identity","interests","perspectives","communication"] as const;
const titles = ["About you","What are you into?","Share a perspective","How I prefer to communicate"];
const audienceLabels = {private:"Private",connections_only:"Connections only",discover:"Discover"};
type Entry = {body:string;visibility:Audience};
type Style = {choices:Preference[];visibility:Audience};
type Item = {id:number;label:string};
type City = {id:number;locality:string;region:string|null;country_code:string};
type Catalog = {locations:City[];interests:Item[];topics:Item[]};
type Progress = {status:string;current_step:typeof steps[number];can_activate:boolean};
type Draft = {display_name:string|null;date_of_birth:string|null;location_id:number|null;interest_ids:number[];topic_ids:number[]};

async function api<T>(path:string,method="GET",data?:unknown,signal?:AbortSignal):Promise<T>{
  const response=await fetch("/api/account/"+path,{
    signal,method,cache:"no-store",credentials:"same-origin",
    ...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}),
  });
  if(!response.ok){
    if(response.status===401) throw Error("Your session expired. Sign in again to continue.");
    if(response.status===403) throw Error("This account cannot complete that step. Check your email verification and account status.");
    if(response.status===400) throw Error("Check your selections and eligibility, then try again.");
    throw Error("Profile service unavailable. Please try again.");
  }
  return response.json();
}
function audience(value:Audience,change:(a:Audience)=>void){
  return <label>Who can see this?
    <select value={value} onChange={e=>change(e.target.value as Audience)}>
      {audiences.map(a=><option key={a} value={a}>{audienceLabels[a]}</option>)}
    </select>
  </label>;
}
function toggle<T>(items:T[],value:T){
  return items.includes(value)?items.filter(t=>t!==value):[...items,value];
}
function multi(label:string,options:Item[],ids:number[],change:(a:number[])=>void){
  return <fieldset><legend>{label} · {ids.length} selected</legend><div className="options">
    {options.map(x=><label key={x.id}><input type="checkbox" checked={ids.includes(x.id)}
      onChange={()=>change(toggle(ids,x.id))}/>{x.label}</label>)}
  </div></fieldset>;
}
function adult(date:string){
  const dob=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(dob.getTime())) return false;
  dob.setUTCFullYear(dob.getUTCFullYear()+18);
  return dob.getTime()<=Date.now();
}

export default function Onboarding(){
  const [catalog,setCatalog]=useState<Catalog>();
  const [draft,setDraft]=useState<Draft>();
  const [step,setStep]=useState(0);
  const [active,setActive]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [filter,setFilter]=useState("");
  const [entries,setEntries]=useState<Entry[]>([]);
  const [style,setStyle]=useState<Style>({choices:[],visibility:"private"});
  const heading=useRef<HTMLHeadingElement>(null);
  const lock=useRef(false);

  useEffect(()=>{
    const request=new AbortController();
    const read=<T,>(url:string)=>api<T>(url,"GET",undefined,request.signal);
    async function load(){
      const progress=await read<Progress>("progress");
      if(progress.status==="active"){setActive(true);return;}
      if(progress.status!=="onboarding") throw Error("Profile setup is unavailable.");
      const [cat,profile,prefs,thoughts]=await Promise.all([
        read<Catalog>("catalog"),read<Draft>("onboarding"),read<Style>("communication"),read<Entry[]>("perspectives")
      ]);
      if(request.signal.aborted)return;
      setCatalog(cat);
      setDraft({...profile,interest_ids:profile.interest_ids.filter(id=>cat.interests.some(i=>i.id===id)),
        topic_ids:profile.topic_ids.filter(id=>cat.topics.some(i=>i.id===id))});
      setEntries(thoughts.map(({body,visibility})=>({body,visibility})));
      setStyle(prefs);
      setStep(Math.max(0,steps.indexOf(progress.current_step)));
    }
    void load().catch(e=>{if(!request.signal.aborted)setMessage(e.message||"Could not open your profile.");});
    return ()=>request.abort();
  },[]);
  useEffect(()=>{heading.current?.focus();},[step,active]);

  async function move(action:"back"|"save"|"skip"){
    if(!draft||!catalog||lock.current)return;
    lock.current=true;setBusy(true);setMessage("");
    try{
      if(action==="save"){
        if(step===0){
          if(!draft.display_name?.trim())throw Error("Enter a display name.");
          if(!draft.date_of_birth||!adult(draft.date_of_birth))throw Error("You must be 18 or older.");
          if(!catalog.locations.some(c=>c.id===draft.location_id))throw Error("Choose a listed city.");
          await api("onboarding","PATCH",{display_name:draft.display_name.trim(),date_of_birth:draft.date_of_birth,location_id:draft.location_id});
        } else if(step===1){
          if(draft.interest_ids.length<3||draft.topic_ids.length<1)throw Error("Choose at least three interests and one topic.");
          await api("onboarding","PATCH",{interest_ids:draft.interest_ids,topic_ids:draft.topic_ids});
        } else if(step===2){
          const items=entries.map(e=>({...e,body:e.body.trim()})).filter(e=>e.body);
          await api("perspectives","PUT",{items});
        } else {
          await api("communication","PUT",style);
        }
      }
      if(action==="skip"){
        if(step===2)setEntries(await api<Entry[]>("perspectives").then(items=>items.map(({body,visibility})=>({body,visibility}))));
        else setStyle(await api<Style>("communication"));
      }
      if(step===3&&action!=="back"){
        const progress=await api<Progress>("progress");
        if(progress.status!=="active"){
          if(!progress.can_activate)throw Error("Check your basics, registration region, interests and topics before finishing.");
          const result=await api<{status:string}>("activate","POST");
          if(result.status!=="active")throw Error("Activation is still pending. Try again.");
        }
        setActive(true);
      } else {
        const next=step+(action==="back"?-1:1);
        await api("progress","PATCH",{step:steps[next]});
        setStep(next);
      }
    }catch(e){setMessage(e instanceof Error?e.message:"Please try again.");}
    finally{lock.current=false;setBusy(false);}
  }
  function edit(index:number,change:Partial<Entry>){
    const updated=entries.slice();
    updated[index]={body:entries[index]?.body||"",visibility:entries[index]?.visibility||"private",...change};
    setEntries(updated);
  }
  const cityLabel=(c:City)=>[c.locality,c.region,c.country_code].filter(Boolean).join(", ");
  return <main id="main-content" className="page-shell">
    <section className="intro setup" aria-busy={busy}>
      <div className="setup-bar"><strong>Real Love</strong><Link href="/account">Account</Link></div>
      {active?<><h1 tabIndex={-1} ref={heading}>Your profile is ready.</h1><p>Your account is active. Discovery is not open yet.</p><Link href="/profile">View my profile</Link></>:
      !catalog||!draft?(!message&&<p role="status">Opening your saved profile…</p>):
      <>
        <p className="eyebrow">Step {step+1} of 4 · {step<2?"Required":"Optional"}</p>
        <progress aria-label="Profile setup" value={step+1} max={4}/>
        <h1 ref={heading} tabIndex={-1}>{titles[step]}</h1>
        <form onSubmit={event=>{event.preventDefault();void move("save");}}>
          <fieldset disabled={busy} className="step-content">
          {step===0&&<>
            <label>Display name<input required maxLength={80} autoComplete="nickname" value={draft.display_name??""} onChange={e=>setDraft({...draft,display_name:e.target.value})}/></label>
            <label>Private date of birth<input type="date" required autoComplete="bday" value={draft.date_of_birth??""} onChange={e=>setDraft({...draft,date_of_birth:e.target.value})}/></label>
            <p>Only your age is shown on your profile. You must be 18 or older.</p>
            {catalog.locations.length===0?<p role="status">Registration is not open in any region yet. Check back later.</p>:<>
              <label>Find a city or region<input type="search" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
              <label>General location<select required value={draft.location_id??""} onChange={e=>setDraft({...draft,location_id:Number(e.target.value)||null})}>
                <option value="">Select your city</option>
                {catalog.locations.filter(c=>c.id===draft.location_id||cityLabel(c).toLowerCase().includes(filter.toLowerCase().trim()))
                  .map(c=><option key={c.id} value={c.id}>{cityLabel(c)}</option>)}
              </select></label>
            </>}
          </>}
          {step===1&&<>
            <p>Choose at least three interests and one topic you would enjoy discussing.</p>
            {multi("Interests",catalog.interests,draft.interest_ids,interest_ids=>setDraft({...draft,interest_ids}))}
            {multi("Topics",catalog.topics,draft.topic_ids,topic_ids=>setDraft({...draft,topic_ids}))}
          </>}
          {step===2&&<>
            <p>What do you see differently? Write up to three thoughts. Leave an entry blank to remove it when saving.</p>
            {Array.from({length:Math.min(3,Math.max(1,entries.length))},(_,i)=><div key={i} className="thought">
              <label>Perspective {i+1}<textarea maxLength={300} value={entries[i]?.body??""} onChange={e=>edit(i,{body:e.target.value})}/></label>
              <small>{entries[i]?.body.length??0} / 300</small>
              {audience(entries[i]?.visibility??"private",visibility=>edit(i,{visibility}))}
            </div>)}
            {entries.length>0&&entries.length<3&&<button type="button" onClick={()=>edit(entries.length,{})}>Add a perspective</button>}
          </>}
          {step===3&&<>
            <p>Optional. Choose any that help others understand you.</p>
            <div className="options preferences">{choices.map(text=><label key={text}>
              <input type="checkbox" checked={style.choices.includes(text)} onChange={()=>setStyle({...style,choices:toggle(style.choices,text)})}/>{text}
            </label>)}</div>
            {audience(style.visibility,visibility=>setStyle({...style,visibility}))}
          </>}
          <div className="controls">
            {step>0&&<button type="button" onClick={()=>void move("back")}>Back</button>}
            {step>=2&&<button type="button" onClick={()=>void move("skip")}>Skip for now</button>}
            <button type="submit" disabled={step===0&&!catalog.locations.length}>{busy?"Saving…":step===3?"Save and finish":"Save and continue"}</button>
          </div>
          </fieldset>
        </form>
      </>}
      {message&&<div role="alert"><p>{message}</p><Link href="/login">Sign in</Link> · <button type="button" onClick={()=>window.location.reload()}>Reload saved profile</button></div>}
    </section>
  </main>;
}
