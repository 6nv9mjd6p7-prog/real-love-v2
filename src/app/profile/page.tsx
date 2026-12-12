"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { audiences, choices, type Preference, type Audience } from "@/lib/communication";

type Thought = {body:string; visibility:Audience};
type Style = {choices:Preference[]; visibility:Audience};
type Section = "perspectives" | "communication";
type Summary = {name:string; age:number|null; city:string; bio:string; interests:string[]; topics:string[]};
type Saved = {profile:Summary; perspectives:Thought[]; communication:Style};
type Item = {id:number; label:string};
type Catalog = {interests:Item[]; topics:Item[]; locations:{id:number;locality:string;region:string|null;country_code:string}[]};
type Owner = {status:string; display_name:string; bio:string|null; date_of_birth:string; location_id:number; interest_ids:number[]; topic_ids:number[]};
const labels={private:"Private",connections_only:"Connections only",discover:"Discover"};
const modes=["My profile","Discover","Connections"] as const;
type Mode=typeof modes[number];

function summarize(owner:Owner, catalog:Catalog):Summary {
  const city=catalog.locations.find(c=>c.id===owner.location_id);
  const today=new Date().toISOString().slice(0,10);
  const birth=owner.date_of_birth;
  const age=birth?Number(today.slice(0,4))-Number(birth.slice(0,4))-Number(today.slice(5)<birth.slice(5)):null;
  return {
    name:owner.display_name,age,city:city?[city.locality,city.region,city.country_code].filter(Boolean).join(", "):"",
    bio:owner.bio??"",
    interests:catalog.interests.filter(i=>owner.interest_ids.includes(i.id)).map(i=>i.label),
    topics:catalog.topics.filter(t=>owner.topic_ids.includes(t.id)).map(t=>t.label)
  };
}

async function account<T>(path:string,signal:AbortSignal,data?:unknown):Promise<T>{
  const response=await fetch("/api/account/"+path,{
    credentials:"same-origin",cache:"no-store",signal,
    ...(data===undefined?{}:{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}),
  });
  if(response.status===401||response.status===403)throw Error("denied");
  if(!response.ok)throw Error("unavailable");
  return response.json();
}
function AudiencePicker({value,change}:{value:Audience;change:(value:Audience)=>void}){
  return <label>Who can see this?
    <select value={value} onChange={event=>change(event.target.value as Audience)}>
      {audiences.map(a=><option key={a} value={a}>{labels[a]}</option>)}
    </select>
  </label>;
}

function clean(items:Thought[]){
  return items.map(({body,visibility})=>({body,visibility}));
}
export default function Profile(){
  const [saved,setSaved]=useState<Saved>();
  const [mode,setMode]=useState<Mode>("My profile");
  const [section,setSection]=useState<Section>();
  const [status,setStatus]=useState<"loading"|"ready"|"setup"|"denied"|"error">("loading");
  const [entries,setEntries]=useState<Thought[]>([]);
  const [style,setStyle]=useState<Style>({choices:[],visibility:"private"});
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState(false);
  const [notice,setNotice]=useState("");
  const title=useRef<HTMLHeadingElement>(null);
  const request=useRef<AbortController|null>(null);

  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    async function load(){
      const progress=await account<{status:string}>("progress",signal);
      if(progress.status==="onboarding"){setStatus("setup");return;}
      if(progress.status!=="active")throw Error("denied");
      const [owner,catalog,perspectives,communication]=await Promise.all([
        account<Owner>("onboarding",signal),account<Catalog>("catalog",signal),
        account<Thought[]>("perspectives",signal),account<Style>("communication",signal)
      ]);
      if(signal.aborted)return;
      if(owner.status!=="active")throw Error("denied");
      setSaved({profile:summarize(owner,catalog),perspectives:clean(perspectives),communication});
      setStatus("ready");
    }
    void load().catch(e=>{if(!signal.aborted)setStatus(e.message==="denied"?"denied":"error");});
    return ()=>{controller.abort();request.current?.abort();};
  },[]);
  useEffect(()=>{title.current?.focus();},[section,status]);

  function edit(next?:Section){
    if(!saved||request.current)return;
    setNotice("");setFailure(false);
    setEntries(saved.perspectives.length?saved.perspectives:[{body:"",visibility:"private"}]);
    setStyle(saved.communication);
    setSection(next);
  }
  function update(index:number,patch:Partial<Thought>){
    setEntries(items=>items.map((item,i)=>i===index?{...item,...patch}:item));
  }
  async function save(){
    if(!saved||!section||request.current)return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);setFailure(false);
    try{
      if(section==="perspectives"){
        const items=entries.map(e=>({...e,body:e.body.trim()})).filter(e=>e.body);
        const result=await account<Thought[]>(section,controller.signal,{items});
        setSaved({...saved,perspectives:clean(result)});
      }else{
        const result=await account<Style>(section,controller.signal,style);
        setSaved({...saved,communication:result});
      }
      setNotice("Changes saved.");setSection(undefined);
    }catch(e){
      if(e instanceof Error&&e.message==="denied"){
        setSaved(undefined);setEntries([]);setStyle({choices:[],visibility:"private"});setStatus("denied");
      }else if(!controller.signal.aborted)setFailure(true);
    }finally{setBusy(false);request.current=null;}
  }
  const own=mode==="My profile";
  const visible=(a:Audience)=>own||a==="discover"||(mode==="Connections"&&a==="connections_only");
  const shown=saved?.perspectives.filter(p=>visible(p.visibility))??[];
  const prefs=saved&&visible(saved.communication.visibility)?saved.communication.choices:[];
  const p=saved?.profile;

  return <main id="main-content" className="page-shell">
    <section className="intro setup profile-owner">
      <div className="setup-bar"><strong>Real Love</strong><Link href="/account">Account</Link></div>
      <h1 ref={title} tabIndex={-1}>{section==="perspectives"?"My perspectives":section==="communication"?"How I prefer to communicate":"My profile"}</h1>
      {status==="loading"&&<p role="status">Opening your profile…</p>}
      {status==="setup"&&<p><Link href="/onboarding">Finish setting up your profile</Link></p>}
      {status==="denied"&&<p role="alert">Profile access unavailable. <Link href="/login">Sign in again</Link></p>}
      {status==="error"&&<p role="alert">Could not load your profile. <button onClick={()=>location.reload()}>Try again</button></p>}
      {status==="ready"&&saved&&p&&(!section?<div>
        <div className="controls" role="group" aria-label="Preview as">
          {modes.map(view=><button type="button" aria-pressed={view===mode} key={view} onClick={()=>{setMode(view);setNotice("");}}>{view}</button>)}
        </div>
        <p className="form-help">{own?"Review your information and choose who can see your answers.":"Audience preview only. Your profile is not shared with anyone here."}</p>
        <p role="status">{notice}</p>
        <div className="profile-block">
          <h2>{p.name}{p.age!==null?", "+p.age:""}</h2>
          {p.city&&<p>{p.city}</p>}{p.bio&&<p>{p.bio}</p>}
          <ul className="interest-tags">{p.interests.map((label,i)=><li key={i}>{label}</li>)}</ul>
          <h3>Things I like to talk about</h3><p>{p.topics.join(" · ")}</p>
        </div>
        {(own||shown.length>0)&&<section className="profile-block">
          <h2>Perspectives</h2>
          {shown.map((t,i)=><div key={i}><p>{t.body}</p>{own&&<small>{labels[t.visibility]}</small>}</div>)}
          {own&&<button type="button" onClick={()=>edit("perspectives")}>{shown.length?"Edit perspectives":"Add a perspective"}</button>}
        </section>}
        {(own||prefs.length>0)&&<section className="profile-block">
          <h2>How I prefer to communicate</h2>
          {prefs.map(text=><p key={text}>{text}</p>)}
          {own&&prefs.length>0&&<small>{labels[saved.communication.visibility]}</small>}
          {own&&<button type="button" onClick={()=>edit("communication")}>Edit communication preferences</button>}
        </section>}
      </div>:<form onSubmit={e=>{e.preventDefault();void save();}}>
        <fieldset className="step-content" disabled={busy}>
          {section==="perspectives"?<>
            <p>Share up to three thoughts. Clear a thought and save to remove it.</p>
            {entries.map((entry,i)=><div key={i} className="thought">
              <label>Perspective {i+1}<textarea maxLength={300} value={entry.body} onChange={e=>update(i,{body:e.target.value})}/></label>
              <small>{entry.body.length} / 300</small>
              <AudiencePicker value={entry.visibility} change={visibility=>update(i,{visibility})}/>
            </div>)}
            {entries.length<3&&<button type="button" onClick={()=>setEntries([...entries,{body:"",visibility:"private"}])}>Add another perspective</button>}
          </>:<>
            <p>Optional. Choose any that help others understand you.</p>
            <div className="options preferences">{choices.map(text=><label key={text}>
              <input type="checkbox" checked={style.choices.includes(text)} onChange={e=>setStyle({...style,choices:e.target.checked?[...style.choices,text]:style.choices.filter(t=>t!==text)})}/>{text}
            </label>)}</div>
            <AudiencePicker value={style.visibility} change={visibility=>setStyle({...style,visibility})}/>
          </>}
          {failure&&<p role="alert">Could not confirm your changes. Check your connection and try saving again.</p>}
          <div className="controls"><button type="button" onClick={()=>edit()}>Cancel</button><button type="submit">{busy?"Saving…":"Save changes"}</button></div>
        </fieldset>
      </form>)}
    </section>
  </main>;
}
