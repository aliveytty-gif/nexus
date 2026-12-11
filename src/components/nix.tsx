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
export function Nix(){
 const path=usePathname();
 const authorized=privateRoutes.has(path.split("/")[1]);
 const [open,setOpen]=useState(false);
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
   <header className={styles.header}><span className={styles.orb} data-thinking={pending} aria-hidden="true"/><div><strong>NIX</strong><small>Цифровой интеллект Nexus</small></div><button type="button" onClick={reset} disabled={pending} aria-label="Новый диалог"><Plus size={19}/></button><button type="button" onClick={close} aria-label="Закрыть чат"><X size={19}/></button></header>
   <div className={styles.dialog} aria-live="polite" aria-busy={pending}>
    {!messages.length&&<div className={styles.welcome}><Sparkles size={25}/><h2>Привет, я Никс.</h2><p>Помогу с учёбой, кодом и идеями. Что хочешь узнать?</p>{authorized&&<div className={styles.suggestions}>{["Объясни сложную тему","Помоги с кодом","Придумай идею проекта"].map(s=><button type="button" key={s} onClick={()=>{setDraft(s);field.current?.focus()}}>{s}</button>)}</div>}</div>}
    {messages.map(m=><div key={m.id} className={styles.turn}><div className={styles.question}>{m.question}</div>{m.answer&&<div className={styles.answer}><span>NIX</span><AiAnswer content={m.answer} sourceUrls={m.sources.map(s=>s.url)}/></div>}</div>)}
    {pending&&<p className={styles.status}>{status||"Никс думает…"}</p>}{error&&<p role="alert" className={styles.error}>{error}</p>}<div ref={bottom}/>
   </div>
   {authorized?<form className={styles.form} onSubmit={ask}>{!consent&&<label className={styles.consent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Разрешаю передачу вопроса и контекста диалога внешней AI-модели и поисковому сервису при поиске. История сохраняется в аккаунте.</label>}<div className={styles.composer}><textarea ref={field} aria-label="Вопрос Никсу" placeholder="Спроси Никса…" rows={2} maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)}/>{pending?<button type="button" aria-label="Остановить ответ" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<button type="submit" disabled={!consent||!draft.trim()} aria-label="Отправить вопрос"><ArrowUp size={20}/></button>}</div><div className={styles.footer}><Link href="/ai" onClick={close}>Полный чат и история</Link><span>ИИ может ошибаться</span></div></form>:<div className={styles.form}><p>Войди в Nexus, чтобы поговорить со мной.</p><Link href="/login" onClick={close}>Войти в аккаунт</Link></div>}
  </section>}
  <button ref={launch} className={styles.launch} type="button" aria-label={open?"Закрыть чат Никса":"Спросить Никса"} aria-expanded={open} onClick={()=>open?close():setOpen(true)}><span className={styles.orb} data-thinking={pending} aria-hidden="true"/><span>{open?"Закрыть":"NIX"}<small>{open?"":"Спросить ИИ"}</small></span></button>
 </div>;
}
