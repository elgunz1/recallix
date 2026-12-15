"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Bot, ChartNoAxesColumnIncreasing, ChevronLeft, ChevronRight, ClipboardCheck, House, Layers3, Menu, Settings2, Sparkles, Target, X } from "lucide-react";
import { useEffect,useRef,useState } from "react";
import type { Section } from "../app/[[...section]]/page";
import { demoId,demoMaterial } from "../lib/demo";
import { db } from "../lib/store";
import { explain,type Translate } from "../lib/client";
import { Brand, Empty, PageTitle, Theme, usePreferences } from "./ui";
import { Dashboard,Progress } from "./dashboard";
import { Library,Upload } from "./library";
import { QuizPage } from "./quiz";
import { Flashcards,ProfileFields,Settings,Tutor } from "./study";

const nav=[["dashboard","Dashboard","İdarə paneli",House],["library","My library","Kitabxanam",BookOpen],["practice","Practice","Məşq",Target],["exam","Exam","İmtahan",ClipboardCheck],["flashcards","Flashcards","Yaddaş kartları",Layers3],["tutor","AI tutor","AI müəllim",Bot],["progress","My progress","İrəliləyişim",ChartNoAxesColumnIncreasing],["settings","Settings","Parametrlər",Settings2]] as const;

function Onboarding({t,onClose,notice}:{t:Translate;onClose:()=>void;notice:(value:string)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [profile,setProfile]=useState({id:"local",name:"",goal:"",interests:"",style:""});
  const [goal,setGoal]=useState(20);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog className="dialog" ref={dialog} onCancel={(event)=>{event.preventDefault();onClose();}}>
    <form onSubmit={async(event)=>{event.preventDefault();try{await db.profiles.put(profile);localStorage.setItem("recallix:goal",String(goal));onClose();}catch(problem){notice(explain(problem,t));}}}>
      <header><div><h2>{t("Make Recallix yours","Recallix-i fərdiləşdir")}</h2><p>{t("Pick your preferences to personalize your study space.","Öyrənmə məkanını fərdiləşdirmək üçün seçimlərini qeyd et.")}</p></div><button type="button" className="icon-btn" aria-label={t("Close","Bağla")} onClick={onClose}><X size={20}/></button></header>
      <div className="dialog-body"><ProfileFields t={t} profile={profile} setProfile={setProfile}/><label>{t("Daily goal in minutes","Gündəlik hədəf (dəqiqə)")}<input required type="number" min={1} max={240} value={goal||""} onChange={(e)=>setGoal(Number(e.target.value))}/></label></div>
      <footer><button type="button" className="btn secondary" onClick={onClose}>{t("Skip","Keç")}</button><button className="btn primary">{t("Save profile","Profili saxla")}</button></footer>
    </form>
  </dialog>;
}

export function Workspace({section}:{section:Section}) {
  const prefs=usePreferences();
  const {ready,t,dark,changeTheme,language,changeLanguage}=prefs;
  const router=useRouter();
  const [collapsed,setCollapsed]=useState(false);
  const [mobile,setMobile]=useState(false);
  const [upload,setUpload]=useState(false);
  const [onboarding,setOnboarding]=useState(false);
  const [toast,setToast]=useState("");
  const [query,setQuery]=useState<URLSearchParams|null>(null);
  const materials=useLiveQuery(()=>db.materials.orderBy("createdAt").reverse().toArray());
  const attempts=useLiveQuery(()=>db.attempts.orderBy("date").toArray());
  const profile=useLiveQuery(()=>db.profiles.get("local"));
  const timeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  const notice=(message:string)=>{if(timeout.current)clearTimeout(timeout.current);setToast(message);timeout.current=setTimeout(()=>setToast(""),5200);};
  useEffect(()=>{setQuery(new URLSearchParams(window.location.search));setMobile(false);if(section!=="dashboard")setOnboarding(false);},[section]);
  useEffect(()=>{if(ready&&section==="dashboard"&&!localStorage.getItem("recallix:onboarded"))setOnboarding(true);},[ready,section]);
  useEffect(()=>()=>{
    if(timeout.current)clearTimeout(timeout.current);
  },[]);
  const closeOnboarding=()=>{localStorage.setItem("recallix:onboarded","yes");setOnboarding(false);};
  async function launchDemo(){
    try{if(!await db.materials.get(demoId))await db.materials.add(demoMaterial(t));router.push("/practice?material="+demoId);}
    catch(problem){notice(explain(problem,t));}
  }
  let content:React.ReactNode;
  if(!ready||!materials||!attempts||!query){
    content=<div className="stack" aria-label={t("Loading study space","Öyrənmə məkanı yüklənir")} role="status"><div className="skeleton short"/><div className="skeleton tall"/><div className="skeleton"/></div>;
  }else{
    switch(section){
      case "dashboard":content=<Dashboard t={t} materials={materials} attempts={attempts} profile={profile} upload={()=>setUpload(true)}/>;break;
      case "library":content=<Library t={t} materials={materials} attempts={attempts} upload={()=>setUpload(true)} notice={notice}/>;break;
      case "practice":
      case "exam":content=<QuizPage key={section+query.toString()} t={t} materials={materials} attempts={attempts} mode={section}
        initial={query.get("material")??undefined} initialWeak={query.has("weak")}/>;break;
      case "flashcards":content=<Flashcards t={t} materials={materials} notice={notice}/>;break;
      case "tutor":content=<Tutor key={query.toString()} t={t} materials={materials} initial={query.get("material")??undefined} seed={query.get("question")??undefined}/>;break;
      case "progress":content=<Progress t={t} materials={materials} attempts={attempts}/>;break;
      case "settings":content=<Settings key={profile?.id??"new"} prefs={prefs} data={profile} notice={notice}/>;break;
      case "demo":content=<><PageTitle title={t("Explore the demo","Demoya bax")} caption={t("Try Recallix with sample study material.","Recallix-i nümunə materialla sına.")}/><div className="panel"><Empty icon={Sparkles} title={t("Russian essentials","Rus dilinin əsas sözləri")} text={t("Practice 20 everyday words using translation, matching, and multiple choice. Demo practice works locally.","Tərcümə, uyğunlaşdırma və tək seçimlə gündəlik 20 sözü yoxla. Demo məşqi lokal işləyir.")} action={<button className="btn primary" onClick={launchDemo}>{t("Start demo","Demoya başla")}<ChevronRight size={17}/></button>}/></div></>;break;
    }
  }
  const current=nav.find(([key])=>key===section);
  return <div className={"workspace "+(collapsed?"collapsed":"")+(mobile?" menu-open":"")}>
    <a className="sr-only" href="#workspace-main">{t("Skip to content","Məzmuna keç")}</a>
    {mobile&&<button className="mobile-backdrop" aria-label={t("Close menu","Menyunu bağla")} onClick={()=>setMobile(false)}/>}
    <aside className="sidebar"><div className="side-brand"><Brand/><button onClick={()=>setCollapsed(!collapsed)} className="icon-btn collapse" aria-label={t("Toggle sidebar","Yan menyunu dəyiş")}>{collapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button></div>
      <nav aria-label={t("Study navigation","Öyrənmə naviqasiyası")}>{nav.slice(0,-1).map(([href,en,az,Icon])=><Link key={href} href={"/"+href} aria-current={section===href?"page":undefined} title={t(en,az)} onClick={()=>setMobile(false)}><Icon size={19}/><span>{t(en,az)}</span></Link>)}</nav>
      <div className="side-bottom"><Link href="/settings" aria-current={section==="settings"?"page":undefined} title={t("Settings","Parametrlər")} onClick={()=>setMobile(false)}><Settings2 size={19}/><span>{t("Settings","Parametrlər")}</span></Link><div className="local-account"><span className="avatar">{profile?.name.trim().charAt(0).toUpperCase()||"R"}</span><span>{profile?.name||t("Local profile","Lokal profil")}</span></div></div>
    </aside>
    <div className="workspace-body"><header className="workspace-top"><div className="breadcrumbs"><button className="icon-btn mobile-toggle" aria-expanded={mobile} aria-label={t("Open menu","Menyunu aç")} onClick={()=>setMobile(!mobile)}><Menu size={21}/></button>
      <span>{t("Workspace","Öyrənmə məkanı")}</span><ChevronRight size={14}/><strong>{current?t(current[1],current[2]):t("Demo","Demo")}</strong></div>
      <div className="actions"><button onClick={()=>changeLanguage(language==="en"?"az":"en")} className="icon-btn language" aria-label={t("Change language","Dili dəyiş")}>{language.toUpperCase()}</button><Theme dark={dark} t={t} onClick={changeTheme}/></div>
    </header><main className="workspace-main" id="workspace-main">{content}</main></div>
    {upload&&<Upload t={t} onClose={()=>setUpload(false)} onSaved={()=>{setUpload(false);notice(t("Material saved.","Material saxlanıldı."));if(section!=="library")router.push("/library");}}/>}
    {onboarding&&!upload&&<Onboarding t={t} onClose={closeOnboarding} notice={notice}/>}
    {toast&&<div role="status" className="toast"><span>{toast}</span><button className="icon-btn" aria-label={t("Close message","Mesajı bağla")} onClick={()=>setToast("")}><X size={17}/></button></div>}
  </div>;
}
