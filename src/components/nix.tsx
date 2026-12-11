"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {ArrowUp, X, Plus, Square, Sparkles} from "lucide-react";
import {consumeAgentStream} from "@/features/ai/agent/stream";
import {AiAnswer} from "@/features/ai/answer";
import {type Source} from "@/features/ai/agent/contracts";
import styles from "./nix.module.css";

type Message={id:string;question:string;answer:string;sources:Source[]};
const privateRoutes=new Set(["feed","messages","profile","ai","music","dating","map","communities","people","posts"]);
function Mascot({thinking=false}:{thinking?:boolean}){
 return <svg className={styles.mascot} data-thinking={thinking} viewBox="0 0 100 106" aria-hidden="true">
 <ellipse cx="50" cy="99" rx="26" ry="3" fill="#9875ff" opacity=".22"/>
 <g className={styles.character}>
 <path d="M37 78v12l-9 5h16l4-16m15-1v12l9 5H56l-4-16" fill="#242a3b" stroke="#7975a5" strokeWidth="1.5"/>
 <path d="M28 58 17 64l-4 14 7 5 8-12m44-13 11 6 4 14-7 5-8-12" fill="#33394c" stroke="#7773a0" strokeWidth="1.5"/>
 <path d="M31 53h38l5 12-9 19H35l-9-19z" fill="#25293a" stroke="#7773a0" strokeWidth="1.5"/>
 <path d="m50 60 8 8-8 8-8-8z" fill="#9d7bff"/><path d="M35 79h30" stroke="#9876ff" strokeWidth="1.5"/>
 <path d="M12 32 6 35v15l8 3m74-21 6 3v15l-8 3" fill="#34384e" stroke="#827ba9" strokeWidth="2"/>
 <path d="M26 12h48l13 13v25L75 63H25L13 50V25z" fill="#252a3b" stroke="#8f8ab4" strokeWidth="1.6"/>
 <path d="M27 15h46l9 9H18z" fill="#555b70"/><path d="M24 25h52l5 7v15l-8 8H27l-8-8V32z" fill="#080b15" stroke="#514568" strokeWidth="1.3"/>
 <path d="M34 29h32" stroke="#716497" strokeWidth="1" opacity=".5"/>
 <g className={styles.eyes} fill="#bba0ff"><path d="M28 36h17l-3 8H30z"/><path d="M55 36h17l-2 8H58z"/></g>
 <path d="M44 49h12" stroke="#9e7aff" strokeWidth="2" strokeLinecap="round"/>
 <path d="M22 56h9m38 0h9M10 38v8m80-8v8" stroke="#9d7bff" strokeWidth="2"/>
 <path d="M36 17h28" stroke="#e0d9fa" strokeWidth="1" opacity=".7"/>
 </g></svg>;
}
export function Nix(){
 const path=usePathname();
 const authorized=privateRoutes.has(path.split("/")[1]);
 const [open,setOpen]=useState(false);
 const [position,setPosition]=useState<{x:number;y:number}|null>(null);
 const [phase,setPhase]=useState<"idle"|"out"|"in">("idle");
 const [bubble,setBubble]=useState("");
 const [stationary,setStationary]=useState(false);
 const [hidden,setHidden]=useState(false);
 const location=useRef<{x:number;y:number}|null>(null);
 const hovering=useRef(false);
 useEffect(()=>{
  if(open||hidden)return;
  let alive=true;let hop:ReturnType<typeof setTimeout>;let settle:ReturnType<typeof setTimeout>;let arrival:ReturnType<typeof setTimeout>;let quiet:ReturnType<typeof setTimeout>;
  const phrases=["Я рядом.","Нужна помощь?","Спроси меня о чём угодно."];
  let count=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function obstacles(){
   return Array.from(document.querySelectorAll("a,button,input,textarea,select,label,summary,[role=button],[role=link],[tabindex],[contenteditable=true],iframe,video,audio,[role=dialog],.app-header,.sidebar")).filter(el=>!el.closest("[data-nix-root]")).map(el=>el.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
  }
  function safe(p:{x:number;y:number},rects:DOMRect[]){
   return p.x>=12&&p.y>=100&&p.x+84<=window.innerWidth-12&&p.y+94<=window.innerHeight-20&&!rects.some(r=>p.x-10<r.right&&p.x+94>r.left&&p.y-10<r.bottom&&p.y+104>r.top);
  }
  function choose(){
   const w=window.innerWidth,h=window.innerHeight,rects=obstacles();
   const targets=Array.from(document.querySelectorAll(".card,main article,main section")).map(el=>el.getBoundingClientRect()).filter(r=>r.width>150&&r.height>55);
   const spots=targets.flatMap(r=>[{x:r.right+12,y:r.top},{x:r.left-92,y:r.top},{x:r.right-90,y:r.top-100}]);
   for(let y=110;y<h-110;y+=105){spots.push({x:w-100,y},{x:14,y})}
   const valid=spots.filter(p=>safe(p,rects));
   const last=location.current;
   const distant=valid.filter(p=>!last||Math.hypot(p.x-last.x,p.y-last.y)>120);
   const pool=distant.length?distant:valid;
   return pool[Math.floor(Math.random()*pool.length)]||null;
  }
  function place(p:{x:number;y:number}|null){location.current=p;setPosition(p)}
  function move(){
   if(!alive)return;
   if(stationary||document.hidden||hovering.current||document.activeElement===launch.current||reduced.matches){hop=setTimeout(move,5000);return}
   const next=choose();
   const from=location.current;
   const rects=obstacles();
   if(next&&from&&count++%3!==0&&Array.from({length:25},(_,i)=>({x:from.x+(next.x-from.x)*i/24,y:from.y+(next.y-from.y)*i/24})).every(p=>safe(p,rects))){
    setBubble("");setPhase("idle");place(next);
   }else if(next){
    setBubble("");setPhase("out");
    arrival=setTimeout(()=>{if(!alive)return;place(safe(next,obstacles())?next:choose());setPhase("in");settle=setTimeout(()=>{setPhase("idle");if(count%3===0&&location.current&&safe({x:location.current.x,y:location.current.y-48},obstacles())){setBubble(phrases[count%phrases.length]);quiet=setTimeout(()=>setBubble(""),3500)}},480)},420);
   }
   hop=setTimeout(move,12000+Math.random()*8000);
  }
  function validate(){
   const actual=launch.current?.getBoundingClientRect();
   if(location.current&&(!safe(location.current,obstacles())||(actual&&!safe({x:actual.left,y:actual.top},obstacles())))){clearTimeout(arrival);clearTimeout(settle);place(choose());setPhase("idle");setBubble("")}
   else if(!location.current){place(choose())}
  }
  const initial=setTimeout(()=>{place(choose());setPhase("idle");setBubble("")},0);
  window.addEventListener("resize",validate);window.addEventListener("scroll",validate,{passive:true,capture:true});
  const watch=setInterval(validate,100);
  hop=setTimeout(move,8000);
  return()=>{alive=false;clearTimeout(initial);clearTimeout(hop);clearTimeout(settle);clearTimeout(arrival);clearTimeout(quiet);clearInterval(watch);window.removeEventListener("resize",validate);window.removeEventListener("scroll",validate,true)};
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
  {!hidden&&<div className={styles.roamer} data-phase={open?"idle":phase} data-docked={!open&&!position} style={!open&&position?{left:position.x,top:position.y}:undefined} onPointerEnter={()=>{hovering.current=true}} onPointerLeave={()=>{hovering.current=false}}>
   {!open&&phase!=="idle"&&<span className={styles.rift} aria-hidden="true"/>}
   {!open&&bubble&&<span className={styles.bubble}>{bubble}</span>}
   <button ref={launch} className={styles.launch} type="button" aria-label={open?"Закрыть чат Никса":"Спросить Никса"} aria-expanded={open} onClick={()=>open?close():setOpen(true)}><Mascot thinking={pending}/><span className={styles.name}>{open?"Закрыть":"NIX"}</span></button>
  </div>}
 </div>;
}
