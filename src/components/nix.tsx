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
function Mascot({walking=false,thinking=false}:{walking?:boolean;thinking?:boolean}){
 return <svg className={styles.mascot} data-walking={walking} data-thinking={thinking} viewBox="0 0 100 106" aria-hidden="true">
 <ellipse className={styles.shadow} cx="50" cy="99" rx="26" ry="4" fill="#10091e" opacity=".55"/>
 <g className={styles.character}>
 <path d="M37 78v13q0 5-7 5h-5q-5-3 2-9l2-9" fill="#b09af4" stroke="#38265c" strokeWidth="2.5" className={styles.footLeft}/>
 <path d="M63 78v13q0 5 7 5h5q5-3-2-9l-2-9" fill="#b09af4" stroke="#38265c" strokeWidth="2.5" className={styles.footRight}/>
 <path d="M29 61q-14 3-13 18 2 6 8 2l9-13" fill="#9374db" stroke="#38265c" strokeWidth="2.5" className={styles.armLeft}/>
 <path d="M71 61q14 3 13 18-2 6-8 2l-9-13" fill="#9374db" stroke="#38265c" strokeWidth="2.5" className={styles.armRight}/>
 <rect x="28" y="51" width="44" height="35" rx="17" fill="#b8a0fa" stroke="#38265c" strokeWidth="3"/>
 <path d="m50 63 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff0ff"/>
 <path d="M47 13 43 5m10 8 7-7" stroke="#aa8cf5" strokeWidth="4" strokeLinecap="round"/>
 <circle cx="43" cy="5" r="3" fill="#e4d6ff"/><circle cx="60" cy="6" r="3" fill="#e4d6ff"/>
 <rect x="7" y="30" width="11" height="22" rx="5" fill="#9d7fe7" stroke="#38265c" strokeWidth="2.5"/>
 <rect x="82" y="30" width="11" height="22" rx="5" fill="#9d7fe7" stroke="#38265c" strokeWidth="2.5"/>
 <rect x="13" y="12" width="74" height="54" rx="23" fill="#cfbdfd" stroke="#38265c" strokeWidth="3"/>
 <path d="M26 22q10-8 25-6" fill="none" stroke="#f7efff" strokeWidth="3" strokeLinecap="round"/>
 <rect x="21" y="24" width="58" height="34" rx="14" fill="#211638"/>
 <g className={styles.eyes} fill="#e4d0ff"><ellipse cx="37" cy="39" rx="5" ry="8"/><ellipse cx="63" cy="39" rx="5" ry="8"/></g>
 <path d="M44 48q6 6 12 0" fill="none" stroke="#e4d0ff" strokeWidth="2.5" strokeLinecap="round"/>
 <ellipse cx="29" cy="47" rx="4" ry="2" fill="#c17be9" opacity=".65"/><ellipse cx="71" cy="47" rx="4" ry="2" fill="#c17be9" opacity=".65"/>
 </g></svg>;
}
export function Nix(){
 const path=usePathname();
 const authorized=privateRoutes.has(path.split("/")[1]);
 const [open,setOpen]=useState(false);
 const [position,setPosition]=useState<{x:number;y:number}|null>(null);
 const [walking,setWalking]=useState(false);
 const [bubble,setBubble]=useState("");
 const location=useRef<{x:number;y:number}|null>(null);
 const hovering=useRef(false);
 useEffect(()=>{
  if(open)return;
  let alive=true;let hop:ReturnType<typeof setTimeout>;let settle:ReturnType<typeof setTimeout>;let quiet:ReturnType<typeof setTimeout>;
  const reset=setTimeout(()=>{location.current=null;setPosition(null);setWalking(false);setBubble("")},0);
  const phrases=["Я рядом!","Нужна помощь?","Можешь спросить меня.","Как твои дела?","Есть новая идея?"];
  let count=0;
  function move(){
   if(!alive)return;
   if(document.hidden||hovering.current||document.activeElement===launch.current||window.matchMedia("(prefers-reduced-motion: reduce)").matches){hop=setTimeout(move,5000);return}
   const w=window.innerWidth,h=window.innerHeight;
   const targets=Array.from(document.querySelectorAll(".card, .sidebar, .app-header, main article, main section")).map(el=>el.getBoundingClientRect()).filter(r=>r.width>120&&r.height>45&&r.top>145&&r.top<h-100&&r.right>100&&r.left<w-75);
   const spots=targets.map(r=>({x:Math.max(8,Math.min(w-80,r.right-78)),y:Math.max(65,r.top-69)}));
   spots.push({x:w-88,y:Math.max(65,h-172)});
   const last=location.current;
   const choices=spots.filter(p=>!last||Math.hypot(p.x-last.x,p.y-last.y)>100);
   const next=choices[Math.floor(Math.random()*choices.length)]||spots[0];
   location.current=next;setWalking(true);setBubble("");setPosition(next);
   settle=setTimeout(()=>{setWalking(false);if(count++%3===0){setBubble(phrases[count%phrases.length]);quiet=setTimeout(()=>setBubble(""),4200)}},1250);
   hop=setTimeout(move,10000+Math.random()*6000);
  }
  function resize(){location.current=null;setPosition(null);setWalking(false)}
  window.addEventListener("resize",resize);
  hop=setTimeout(move,3500);
  return()=>{alive=false;clearTimeout(reset);clearTimeout(hop);clearTimeout(settle);clearTimeout(quiet);window.removeEventListener("resize",resize)};
 },[open,path]);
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
 return <div className={styles.root} onKeyDown={e=>{if(e.key==="Escape"&&open)close()}}>
  {open&&<section className={styles.panel} aria-label="Чат с Никсом">
   <header className={styles.header}><Mascot thinking={pending}/><div><strong>NIX</strong><small>Цифровой интеллект Nexus</small></div><button type="button" onClick={reset} disabled={pending} aria-label="Новый диалог"><Plus size={19}/></button><button type="button" onClick={close} aria-label="Закрыть чат"><X size={19}/></button></header>
   <div className={styles.dialog} aria-live="polite" aria-busy={pending}>
    {!messages.length&&<div className={styles.welcome}><Sparkles size={25}/><h2>Привет, я Никс.</h2><p>Помогу с учёбой, кодом и идеями. Что хочешь узнать?</p>{authorized&&<div className={styles.suggestions}>{["Объясни сложную тему","Помоги с кодом","Придумай идею проекта"].map(s=><button type="button" key={s} onClick={()=>{setDraft(s);field.current?.focus()}}>{s}</button>)}</div>}</div>}
    {messages.map(m=><div key={m.id} className={styles.turn}><div className={styles.question}>{m.question}</div>{m.answer&&<div className={styles.answer}><span>NIX</span><AiAnswer content={m.answer} sourceUrls={m.sources.map(s=>s.url)}/></div>}</div>)}
    {pending&&<p className={styles.status}>{status||"Никс думает…"}</p>}{error&&<p role="alert" className={styles.error}>{error}</p>}<div ref={bottom}/>
   </div>
   {authorized?<form className={styles.form} onSubmit={ask}>{!consent&&<label className={styles.consent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Разрешаю передачу вопроса и контекста диалога внешней AI-модели и поисковому сервису при поиске. История сохраняется в аккаунте.</label>}<div className={styles.composer}><textarea ref={field} aria-label="Вопрос Никсу" placeholder="Спроси Никса…" rows={2} maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)}/>{pending?<button type="button" aria-label="Остановить ответ" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<button type="submit" disabled={!consent||!draft.trim()} aria-label="Отправить вопрос"><ArrowUp size={20}/></button>}</div><div className={styles.footer}><Link href="/ai" onClick={close}>Полный чат и история</Link><span>ИИ может ошибаться</span></div></form>:<div className={styles.form}><p>Войди в Nexus, чтобы поговорить со мной.</p><Link href="/login" onClick={close}>Войти в аккаунт</Link></div>}
  </section>}
  <div className={styles.roamer} data-moving={walking&&!open} style={!open&&position?{left:position.x,top:position.y}:undefined} onPointerEnter={()=>{hovering.current=true}} onPointerLeave={()=>{hovering.current=false}}>
   {!open&&bubble&&<span className={styles.bubble}>{bubble}</span>}
   <button ref={launch} className={styles.launch} type="button" aria-label={open?"Закрыть чат Никса":"Спросить Никса"} aria-expanded={open} onClick={()=>open?close():setOpen(true)}><Mascot walking={walking&&!open} thinking={pending}/><span className={styles.name}>{open?"Закрыть":"NIX"}</span></button>
  </div>
 </div>;
}
