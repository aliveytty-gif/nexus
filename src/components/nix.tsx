"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {ArrowUp, X, Plus, Square, Sparkles} from "lucide-react";
import {consumeAgentStream} from "@/features/ai/agent/stream";
import {AiAnswer} from "@/features/ai/answer";
import {type Source} from "@/features/ai/agent/contracts";
import styles from "./nix.module.css";
import {NixModel as Mascot} from "./nix-model";

type Message={id:string;question:string;answer:string;sources:Source[]};
const privateRoutes=new Set(["feed","messages","profile","ai","music","dating","map","communities","people","posts"]);
export function Nix(){
 const path=usePathname();
 const authorized=privateRoutes.has(path.split("/")[1]);
 const [open,setOpen]=useState(false);
 const [position,setPosition]=useState<{x:number;y:number}|null>(null);
 const [stationary,setStationary]=useState(false);
 const [hidden,setHidden]=useState(false);
 const location=useRef<{x:number;y:number}|null>(null);
 const hovering=useRef(false);
 useEffect(()=>{
  if(open||hidden)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  type Point={x:number;y:number};
  let frame=0,last=0,scan=0,wait=0;
  let current:Point|null=null,target:Point|null=null;
  let rects:DOMRect[]=[];
  const size=84;
  function obstacles(){
   const selector="a,button,input,textarea,select,label,summary,[role=button],[role=link],[tabindex],[contenteditable=true],iframe,video,audio,[role=dialog],.app-header,.sidebar,.card,article,main section,nav,p,h1,h2,h3,img,canvas,[data-nix-avoid]";
   return Array.from(document.querySelectorAll(selector)).filter(el=>!el.closest("[data-nix-root]")).map(el=>el.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0&&r.bottom>0&&r.top<window.innerHeight);
  }
  function safe(p:Point){
   return p.x>=8&&p.y>=12&&p.x+size<=window.innerWidth-8&&p.y+94<=window.innerHeight-12&&!rects.some(r=>p.x-8<r.right&&p.x+size+8>r.left&&p.y-8<r.bottom&&p.y+102>r.top);
  }
  function clearPath(a:Point,b:Point){
   const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/8));
   return Array.from({length:steps+1},(_,i)=>({x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps})).every(safe);
  }
  function choose(from:Point|null){
   const spots:Point[]=[];
   for(const el of document.querySelectorAll(".card,main article,main section")){
    const r=el.getBoundingClientRect();
    spots.push({x:r.left-98,y:r.top},{x:r.right+14,y:r.top},{x:r.left,y:r.top-110},{x:r.right-84,y:r.bottom+14});
   }
   for(let y=16;y<window.innerHeight-100;y+=42)for(let x=10;x<window.innerWidth-84;x+=42)spots.push({x,y});
   const valid=spots.filter(p=>safe(p)&&(!from||Math.hypot(p.x-from.x,p.y-from.y)>35&&clearPath(from,p)));
   const nearby=from?valid.filter(p=>Math.hypot(p.x-from.x,p.y-from.y)<240):valid;
   const pool=nearby.length?nearby:valid;
   return pool[Math.floor(Math.random()*pool.length)]||null;
  }
  function place(p:Point|null){current=p;location.current=p;setPosition(p)}
  function tick(now:number){
   const dt=Math.min(50,now-(last||now));last=now;
   if(!document.hidden){
    if(now-scan>180||!scan){rects=obstacles();scan=now;if(current&&!safe(current)){target=null;place(null)}if(target&&current&&!clearPath(current,target))target=null;}
    if(!current){place(choose(null));wait=now+500;}
    if(current&&!stationary&&!reduced.matches&&!hovering.current&&document.activeElement!==launch.current&&now>=wait){
     if(!target)target=choose(current);
     if(target){const distance=Math.hypot(target.x-current.x,target.y-current.y);const step=Math.min(distance,dt*.035);
      const next=distance<.5?target:{x:current.x+(target.x-current.x)*step/distance,y:current.y+(target.y-current.y)*step/distance};
      if(safe(next)){place(next);if(distance<.5){target=null;wait=now+250}}else{target=null;place(null)}
     }else wait=now+800;
    }
   }
   frame=requestAnimationFrame(tick);
  }
  function invalidate(){scan=0;rects=obstacles();if(current&&!safe(current)){target=null;place(null)}}
  window.addEventListener("resize",invalidate);window.addEventListener("scroll",invalidate,{passive:true,capture:true});
  frame=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener("resize",invalidate);window.removeEventListener("scroll",invalidate,true)};
 },[open,path,stationary,hidden]);
 const [draft,setDraft]=useState("");
 const [consent,setConsent]=useState(false);
 const [messages,setMessages]=useState<Message[]>([]);
 const [pending,setPending]=useState(false);
 const [status,setStatus]=useState("");
 const [error,setError]=useState("");
 const thread=useRef<string|null>(null);
 const controller=useRef<AbortController|null>(null);
 const bottom=useRef<HTMLDivElement>(null);
 const field=useRef<HTMLTextAreaElement>(null);
 const launch=useRef<HTMLButtonElement>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{if(open)field.current?.focus()},[open]);
 useEffect(()=>{if(open)bottom.current?.scrollIntoView({block:"nearest"})},[messages,open]);
 function close(){setOpen(false);launch.current?.focus()}
 function reset(){if(pending)return;thread.current=null;setMessages([]);setError("");setDraft("");field.current?.focus()}
 async function ask(event:FormEvent){
  event.preventDefault();
  const question=draft.trim();
  if(!authorized||!consent||!question||controller.current)return;
  const abort=new AbortController();controller.current=abort;
  const timer=setTimeout(()=>abort.abort(),85000);
  const id=crypto.randomUUID();const threadId=thread.current||crypto.randomUUID();thread.current=threadId;
  setPending(true);setError("");setStatus("Подключаюсь…");setDraft("");
  setMessages(items=>[...items,{id,question,answer:"",sources:[]}]);
  const patch=(update:(m:Message)=>Message)=>setMessages(items=>items.map(m=>m.id===id?update(m):m));
  try{
   const response=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({threadId,turnId:id,runId:crypto.randomUUID(),question,mode:"auto",consent:true,nexusContext:false}),signal:abort.signal});
   await consumeAgentStream(response,event=>{
    if(event.type==="status")setStatus(event.text);
    else if(event.type==="delta")patch(m=>({...m,answer:m.answer+event.text}));
    else if(event.type==="reset")patch(m=>({...m,answer:"",sources:[]}));
    else if(event.type==="source")patch(m=>({...m,sources:[...m.sources.filter(s=>s.id!==event.source.id),event.source]}));
    else if(event.type==="done")patch(m=>({...m,answer:event.answer,sources:event.sources}));
    else if(event.type==="error")setError(event.message);
   });
  }catch(e){setError(abort.signal.aborted?"Ответ остановлен.":"Не удалось получить ответ: "+(e instanceof Error?e.message:"ошибка соединения"))}
  finally{clearTimeout(timer);controller.current=null;setPending(false);setStatus("")}
 }
 return <div className={styles.root} data-nix-root onKeyDown={e=>{if(e.key==="Escape"&&open)close()}}>
  {open&&<section className={styles.panel} aria-label="Чат с Никсом">
   <header className={styles.header}><Mascot thinking={pending}/><div><strong>NIX</strong><small>Цифровой интеллект Nexus</small><label><input type="checkbox" checked={stationary} onChange={e=>setStationary(e.target.checked)}/> Без перелётов</label><button type="button" onClick={()=>{setHidden(true);close()}}>Скрыть до обновления</button></div><button type="button" onClick={reset} disabled={pending} aria-label="Новый диалог"><Plus size={19}/></button><button type="button" onClick={close} aria-label="Закрыть чат"><X size={19}/></button></header>
   <div className={styles.dialog} aria-live="polite" aria-busy={pending}>
    {!messages.length&&<div className={styles.welcome}><Sparkles size={25}/><h2>Привет, я Никс.</h2><p>Помогу с учёбой, кодом и идеями. Что хочешь узнать?</p>{authorized&&<div className={styles.suggestions}>{["Объясни сложную тему","Помоги с кодом","Придумай идею проекта"].map(s=><button type="button" key={s} onClick={()=>{setDraft(s);field.current?.focus()}}>{s}</button>)}</div>}</div>}
    {messages.map(m=><div key={m.id} className={styles.turn}><div className={styles.question}>{m.question}</div>{m.answer&&<div className={styles.answer}><span>NIX</span><AiAnswer content={m.answer} sourceUrls={m.sources.map(s=>s.url)}/></div>}</div>)}
    {pending&&<p className={styles.status}>{status||"Никс думает…"}</p>}{error&&<p role="alert" className={styles.error}>{error}</p>}<div ref={bottom}/>
   </div>
   {authorized?<form className={styles.form} onSubmit={ask}>{!consent&&<label className={styles.consent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Разрешаю передачу вопроса и контекста диалога внешней AI-модели и поисковому сервису при поиске. История сохраняется в аккаунте.</label>}<div className={styles.composer}><textarea ref={field} aria-label="Вопрос Никсу" placeholder="Спроси Никса…" rows={2} maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)}/>{pending?<button type="button" aria-label="Остановить ответ" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<button type="submit" disabled={!consent||!draft.trim()} aria-label="Отправить вопрос"><ArrowUp size={20}/></button>}</div><div className={styles.footer}><Link href="/ai" onClick={close}>Полный чат и история</Link><span>ИИ может ошибаться</span></div></form>:<div className={styles.form}><p>Войди в Nexus, чтобы поговорить со мной.</p><Link href="/login" onClick={close}>Войти в аккаунт</Link></div>}
  </section>}
  {!hidden&&<div className={styles.roamer} data-phase="idle" data-docked={!open&&!position} style={!open&&position?{left:position.x,top:position.y}:undefined} onPointerEnter={()=>{hovering.current=true}} onPointerLeave={()=>{hovering.current=false}}>
   <button ref={launch} className={styles.launch} type="button" aria-label={open?"Закрыть чат Никса":"Спросить Никса"} aria-expanded={open} onClick={()=>open?close():setOpen(true)}><Mascot thinking={pending}/><span className={styles.name}>{open?"Закрыть":"NIX"}</span></button>
  </div>}
 </div>;
}
