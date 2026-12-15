"use client";
import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Bot, Download, Layers3, Plus, RotateCcw, Send, Shuffle, Sparkles, Star, Trash2, Volume2 } from "lucide-react";
import { ai,explain,type Translate } from "../lib/client";
import { id,schedule,shuffle,type Card,type Material,type Message,type Rating } from "../lib/learning";
import { db,download,exportBackup,importBackup,preferences,type Profile } from "../lib/store";
import { Empty,PageTitle,Rich,Theme,usePreferences } from "./ui";
import { speak } from "./quiz";

const ratingLabels:Record<Rating,[string,string]>={
  again:["Again","Yenidən"],hard:["Hard","Çətin"],good:["Good","Yaxşı"],easy:["Easy","Asan"],
};
const defaultProfile:Profile={id:"local",name:"",goal:"",interests:"",style:""};

export function Flashcards({t,materials,notice}:{t:Translate;materials:Material[];notice:(message:string)=>void}) {
  const cards=useLiveQuery(()=>db.cards.toArray(),[],[]);
  const reviews=useLiveQuery(()=>db.reviews.orderBy("date").toArray(),[],[]);
  const [selection,setSelection]=useState("");
  const [flipped,setFlipped]=useState(false);
  const [position,setPosition]=useState(0);
  const [filter,setFilter]=useState("all");
  const [order,setOrder]=useState<string[]>([]);
  const [edit,setEdit]=useState<Card|null>(null);
  const material=materials.find((item)=>item.id===selection)??materials[0];
  const active=cards.filter((card)=>card.materialId===material?.id);
  const latest=new Map(reviews.map((review)=>[review.conceptId,review]));
  const filtered=active.filter((card)=>filter==="star"?card.favorite:filter==="due"?(latest.get(card.conceptId)?.due??0)<=Date.now():true);
  const sorted=[...filtered].sort((a,b)=>(order.indexOf(a.id)<0?order.length:order.indexOf(a.id))-(order.indexOf(b.id)<0?order.length:order.indexOf(b.id)));
  const current=sorted[position%Math.max(1,sorted.length)];
  const jump=(next:number)=>{setFlipped(false);setPosition(next);};
  const safe=async(fn:()=>Promise<unknown>)=>{try{await fn();}catch(problem){notice(explain(problem,t));}};
  return <>
    <PageTitle title={t("Flashcards","Yaddaş kartları")} caption={t("Recall first, reveal the answer, then rate how well you knew it.","Əvvəl cavabı xatırla, sonra kartı çevir və biliyini qiymətləndir.")}/>
    {!material?<div className="panel"><Empty icon={Layers3} title={t("No decks yet","Hələ kart dəsti yoxdur")} text={t("Add material to build a deck from its concepts.","Anlayışlardan kart dəsti yaratmaq üçün material əlavə et.")} action={<Link className="btn primary" href="/library">{t("Open library","Kitabxananı aç")}</Link>}/></div>:<>
      <div className="panel library-tools"><div className="actions"><select aria-label={t("Study deck","Kart dəsti")} value={material.id} onChange={(event)=>{setSelection(event.target.value);jump(0);setOrder([]);setEdit(null);}}>{materials.map((item)=><option value={item.id} key={item.id}>{item.title}</option>)}</select>
      <select value={filter} aria-label={t("Filter cards","Kartları filtrlə")} onChange={(event)=>{setFilter(event.target.value);jump(0);}}><option value="all">{t("All cards","Bütün kartlar")}</option><option value="due">{t("Due for review","Təkrar vaxtı çatanlar")}</option><option value="star">{t("Favorites","Sevimlilər")}</option></select></div>
      <div className="actions"><button className="btn secondary" onClick={()=>safe(async()=>{
        const existing=new Set(active.map((item)=>item.conceptId));
        const newCards=material.concepts.filter((item)=>!existing.has(item.id)).map((item)=>({id:item.id,materialId:material.id,conceptId:item.id,front:item.term,back:item.meaning,favorite:false}));
        await db.cards.bulkPut(newCards);
        notice(newCards.length?t("Cards added from material concepts.","Materialın anlayışlarından kartlar əlavə edildi."):t("All material concepts already have cards.","Materialdakı bütün anlayışların artıq kartı var."));
      })}><Sparkles size={16}/>{t("Create from material","Materialdan yarat")}</button>
      <button className="btn secondary" onClick={()=>{const cardId=id();setEdit({id:cardId,materialId:material.id,conceptId:cardId,front:"",back:"",favorite:false});}}><Plus size={16}/>{t("New card","Yeni kart")}</button></div></div>
      {edit&&<form className="panel stack" onSubmit={(event)=>{event.preventDefault();safe(async()=>{await db.cards.put(edit);setEdit(null);});}}><label>{t("Front","Ön tərəf")}<textarea required value={edit.front} onChange={(event)=>setEdit({...edit,front:event.target.value})}/></label><label>{t("Back","Arxa tərəf")}<textarea required value={edit.back} onChange={(event)=>setEdit({...edit,back:event.target.value})}/></label>
      <div className="actions"><button className="btn primary">{t("Save card","Kartı saxla")}</button><button className="btn secondary" type="button" onClick={()=>setEdit(null)}>{t("Cancel","Ləğv et")}</button></div></form>}
      {current?<div className="panel card-study">
        <div className="panel-head"><span className="muted">{position%sorted.length+1} / {sorted.length} {t("cards","kart")}</span><div className="actions">
          <button className="icon-btn" aria-label={t("Shuffle","Qarışdır")} onClick={()=>{setOrder(shuffle(filtered.map((item)=>item.id)));jump(0);}}><Shuffle size={18}/></button>
          <button className="icon-btn" aria-label={t("Favorite","Sevimli")} onClick={()=>safe(()=>db.cards.update(current.id,{favorite:!current.favorite}))}><Star size={18} fill={current.favorite?"currentColor":"none"}/></button>
          <button className="icon-btn" aria-label={t("Pronounce","Səsləndir")} onClick={()=>{try{speak(flipped?current.back:current.front,material.language,t);}catch(problem){notice(explain(problem,t));}}}><Volume2 size={18}/></button>
          <button className="icon-btn" aria-label={t("Delete card","Kartı sil")} onClick={()=>{if(confirm(t("Delete this card?","Bu kartı silmək istəyirsən?")))safe(async()=>{await db.cards.delete(current.id);jump(0);});}}><Trash2 size={18}/></button>
        </div></div>
        <button className={"flash-face "+(flipped?"flipped":"")} onClick={()=>setFlipped(!flipped)}><small>{flipped?t("Answer","Cavab"):t("Recall the answer","Cavabı xatırla")}</small><Rich text={flipped?current.back:current.front}/><span><RotateCcw size={15}/>{t("Flip card","Kartı çevir")}</span></button>
        <div className="card-actions"><div className="actions">{(Object.keys(ratingLabels) as Rating[]).map((rating)=><button className={"btn "+(rating==="good"?"primary":"secondary")} key={rating} disabled={!flipped} onClick={()=>{jump(filter==="due"?position:position+1);void safe(()=>db.reviews.add(schedule(material.id,current.conceptId,rating,latest.get(current.conceptId))));}}>{t(...ratingLabels[rating])}</button>)}</div>
        <div className="actions"><button className="text-btn" onClick={()=>setEdit(current)}>{t("Edit card","Kartı redaktə et")}</button><button className="text-btn" onClick={()=>jump(position+1)}>{t("Next card","Növbəti kart")}</button></div></div>
      </div>:<div className="panel"><Empty icon={Layers3} title={t("No cards in this view","Bu görünüşdə kart yoxdur")} text={t("Change the filter or create cards for this material.","Filtri dəyiş və ya bu material üçün kart yarat.")}/></div>}
    </>}
  </>;
}

export function Tutor({t,materials,initial,seed}:{t:Translate;materials:Material[];initial?:string;seed?:string}){
  const [selected,setSelected]=useState(initial??"");
  const [message,setMessage]=useState(seed??"");
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const controller=useRef<AbortController|null>(null);
  const material=materials.find((item)=>item.id===selected)??materials[0];
  const history=useLiveQuery(async()=>material?(await db.messages.where("materialId").equals(material.id).toArray()).sort((a,b)=>a.date-b.date):[],[material?.id],[]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const quick=[
    [t("Explain simply","Sadə izah et"),t("Explain the main ideas in plain language.","Əsas anlayışları sadə dillə izah et.")],
    [t("Give an example","Nümunə ver"),t("Give an example for an important concept.","Vacib anlayışlardan biri üçün nümunə ver.")],
    [t("Summarize","Xülasə et"),t("Summarize this material.","Bu materialı xülasə et.")],
    [t("Test my knowledge","Biliyimi yoxla"),t("Ask one question based on this material and wait for my answer.","Material əsasında bir sual ver və cavabımı gözlə.")],
    [t("Make it harder","Daha çətin et"),t("Ask a challenging question based on this material.","Bu materialdan çətin sual hazırla.")],
    [t("Teach step by step","Addım-addım öyrət"),t("Teach the main ideas step by step.","Əsas anlayışları addım-addım öyrət.")],
    [t("Exam preparation","İmtahana hazırlıq"),t("Create a short review plan with a mock exam using this material. Separate suggested questions from known facts.","Bu material əsasında sınaq imtahanı və qısa təkrar planı hazırla. Təklif olunan sualları məlum faktlardan ayır.")],
  ];
  async function send(event:React.FormEvent){
    event.preventDefault();setError("");
    if(!material||!message.trim()||busy)return;
    if(!material.concepts.length){setError(t("Add concepts to the selected material first.","Əvvəlcə seçilmiş materiala anlayış əlavə et."));return;}
    if(!consent){setError(t("Confirm sending the selected context to Gemini.","Seçilmiş kontekstin Gemini-yə göndərilməsini təsdiqlə."));return;}
    setBusy(true);
    const request=new AbortController();
    controller.current=request;
    try{
      const question=message.trim();
      const terms=question.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((term)=>term.length>3);
      const ranked=[...material.concepts].sort((a,b)=>{
        const weight=(item:typeof a)=>terms.filter((term)=>(item.term+" "+item.topic+" "+item.meaning).toLowerCase().includes(term)).length;
        return weight(b)-weight(a);
      });
      const response=await ai("tutor",{concepts:ranked.slice(0,25),question,language:document.documentElement.lang,
        history:history.slice(-8).map(({role,text})=>({role,text:text.slice(0,3500)}))},t,request.signal);
      const sources=response.sources.filter((source)=>ranked.some((item)=>item.source===source));
      const now=Date.now();
      const rows:Message[]=[{id:id(),role:"user",materialId:material.id,text:question,date:now},
        {id:id(),role:"assistant",materialId:material.id,text:response.answer+(sources.length?"\n\n"+t("Sources","Mənbələr")+" · "+[...new Set(sources)].join(" · "):""),date:now+1}];
      await db.messages.bulkAdd(rows);setMessage("");
    }catch(problem){if(!request.signal.aborted)setError(explain(problem,t));}
    finally{controller.current=null;setBusy(false);}
  }
  return <>
    <PageTitle title={t("AI tutor","AI müəllim")} caption={t("Work through your materials with explanations, examples, and follow-up questions.","Materiallarını izah, nümunə və əlavə suallarla öyrən.")}/>
    {!material?<div className="panel"><Empty icon={Bot} title={t("Choose a source first","Əvvəlcə mənbə seç")} text={t("Add a material for the tutor to use as context.","AI müəllimin istinad etməsi üçün material əlavə et.")} action={<Link className="btn primary" href="/library">{t("Open library","Kitabxananı aç")}</Link>}/></div>:
    <div className="panel stack tutor"><label>{t("Source material","Mənbə materialı")}<select disabled={busy} value={material.id} onChange={(event)=>setSelected(event.target.value)}>{materials.map((item)=><option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
      {!history.length?<Empty icon={Bot} title={t("Ask about this material","Bu material haqqında soruş")} text={t("Try a prompt or write your own question below.","Nümunə sorğu seç və ya öz sualını yaz.")}/>:<div className="chat-history" aria-live="polite">{history.map((item)=><div className={"chat-message "+item.role} key={item.id}><b>{item.role==="assistant"?t("Recallix tutor","Recallix müəllim"):t("You","Sən")}</b><Rich text={item.text}/></div>)}</div>}
      <div className="actions">{quick.map(([label,prompt])=><button type="button" className="btn secondary" disabled={busy} key={label} onClick={()=>setMessage(prompt)}>{label}</button>)}</div>
      <form className="stack" onSubmit={send}><label>{t("Your question","Sualın")}<textarea required maxLength={1800} value={message} onChange={(event)=>setMessage(event.target.value)} disabled={busy}/></label>
        <label className="check"><input type="checkbox" checked={consent} onChange={(event)=>setConsent(event.target.checked)}/>{t("Send this question and relevant material to Google Gemini.","Sualı və əlaqəli materialı Google Gemini-yə göndər.")}</label>
        {error&&<p className="error" role="alert">{error}</p>}<div className="actions"><button className="btn primary" disabled={busy||!message.trim()}><Send size={17}/>{busy?t("Thinking…","Cavab hazırlanır…"):t("Send","Göndər")}</button>{busy&&<button className="btn secondary" type="button" onClick={()=>controller.current?.abort()}>{t("Cancel","Dayandır")}</button>}</div>
      </form></div>}
  </>;
}

export function ProfileFields({t,profile,setProfile}:{t:Translate;profile:Profile;setProfile:(value:Profile)=>void}) {
  return <div className="form-grid"><label>{t("Name","Ad")}<input maxLength={80} value={profile.name} onChange={(e)=>setProfile({...profile,name:e.target.value})}/></label>
  <label>{t("Learning goal","Öyrənmə məqsədi")}<input maxLength={180} value={profile.goal} onChange={(e)=>setProfile({...profile,goal:e.target.value})}/></label>
  <label>{t("Interests","Maraq sahələri")}<input maxLength={180} value={profile.interests} onChange={(e)=>setProfile({...profile,interests:e.target.value})}/></label>
  <label>{t("Preferred study method","Üstünlük verdiyin üsul")}<select value={profile.style} onChange={(e)=>setProfile({...profile,style:e.target.value})}><option value="">{t("Choose a method","Üsul seç")}</option><option value="quiz">{t("Quizzes","Testlər")}</option><option value="cards">{t("Flashcards","Yaddaş kartları")}</option><option value="exam">{t("Timed exams","Vaxtlı imtahanlar")}</option></select></label></div>;
}

export function Settings({prefs,data,notice}:{prefs:ReturnType<typeof usePreferences>;data?:Profile;notice:(message:string)=>void}) {
  const {t,dark,changeTheme,language,changeLanguage}=prefs;
  const [profile,setProfile]=useState(data??defaultProfile);
  const [goal,setGoal]=useState(()=>Number(localStorage.getItem("recallix:goal"))||20);
  const [testSize,setTestSize]=useState(()=>Number(localStorage.getItem("recallix:testSize"))||10);
  const [replace,setReplace]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [usage,setUsage]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{void navigator.storage?.estimate?.().then(({usage})=>setUsage(usage??null)).catch(()=>{});},[]);
  async function task(action:()=>Promise<unknown>,message:string){setBusy(true);try{await action();notice(message);}catch(problem){notice(explain(problem,t));}finally{setBusy(false);}}
  function downloadJSON(name:string,data:unknown){download(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),name);}
  return <>
    <PageTitle title={t("Settings","Parametrlər")} caption={t("Set your preferences and manage the data on this device.","Seçimlərini tənzimlə və bu cihazdakı məlumatları idarə et.")}/>
    <form className="panel stack" onSubmit={(event)=>{event.preventDefault();task(async()=>{await db.profiles.put(profile);localStorage.setItem("recallix:goal",String(goal));localStorage.setItem("recallix:testSize",String(testSize));},t("Settings saved.","Parametrlər saxlanıldı."));}}>
      <h2>{t("Local profile","Lokal profil")}</h2><ProfileFields t={t} profile={profile} setProfile={setProfile}/>
      <div className="form-grid"><label>{t("Interface language","İnterfeys dili")}<select value={language} onChange={(e)=>changeLanguage(e.target.value==="az"?"az":"en")}><option value="en">English</option><option value="az">Azərbaycan dili</option></select></label>
        <label>{t("Daily study goal (minutes)","Gündəlik öyrənmə hədəfi (dəqiqə)")}<input type="number" min={1} max={240} required value={goal||""} onChange={(e)=>setGoal(Number(e.target.value))}/></label>
        <label>{t("Default test length","Standart test uzunluğu")}<input type="number" min={1} max={100} required value={testSize||""} onChange={(e)=>setTestSize(Number(e.target.value))}/></label>
        <div className="actions">{t("Appearance","Görünüş")}<Theme t={t} dark={dark} onClick={changeTheme}/></div></div>
      <button className="btn primary fit" disabled={busy}>{t("Save settings","Parametrləri saxla")}</button>
    </form>
    <section className="panel stack"><h2>{t("Local data & privacy","Lokal məlumat və məxfilik")}</h2>
      <p>{t("Your materials, original files, results and conversations are stored in this browser. There is no automatic sync between devices. Clearing browser storage can remove these records.","Materiallar, orijinal fayllar, nəticələr və söhbətlər bu brauzerdə saxlanılır. Cihazlar avtomatik sinxronlaşmır. Brauzer məlumatları silindikdə qeydlər itə bilər.")}</p>
      <p>{t("Gemini processes the content and context you choose to send when using AI features. Speech recognition may be provided by your browser vendor.","AI funksiyalarından istifadə edərkən göndərməyi seçdiyin məzmunu və konteksti Gemini emal edir. Səs tanıma xidmətini brauzer təminatçısı göstərə bilər.")}</p>
      {usage!==null&&<p className="muted">{t("Estimated site storage","Saytın təxmini yaddaş istifadəsi")} · {(usage/1024/1024).toFixed(2)} MB</p>}
    </section>
    <section className="panel stack"><h2>{t("Backup & restore","Ehtiyat nüsxə və bərpa")}</h2>
      <div className="actions"><button className="btn primary" disabled={busy} onClick={()=>task(exportBackup,t("Backup downloaded.","Ehtiyat nüsxə endirildi."))}><Download size={17}/>{t("Export all data","Bütün məlumatları ixrac et")}</button>
      <button className="btn secondary" disabled={busy} onClick={()=>task(async()=>downloadJSON("Recallix-results.json",await db.attempts.toArray()),t("Results downloaded.","Nəticələr endirildi."))}>{t("Export results","Nəticələri ixrac et")}</button>
      <button className="btn secondary" disabled={busy} onClick={()=>task(async()=>downloadJSON("Recallix-flashcards.json",await db.cards.toArray()),t("Flashcards downloaded.","Kartlar endirildi."))}>{t("Export flashcards","Kartları ixrac et")}</button>
      <button className="btn secondary" disabled={busy} onClick={()=>task(async()=>{
        const attempts=await db.attempts.toArray();const answers=attempts.flatMap((item)=>item.answers).filter((item)=>!item.skipped);
        downloadJSON("Recallix-statistics.json",{sessions:attempts.length,answered:answers.length,seconds:attempts.reduce((total,item)=>total+item.seconds,0),correct:answers.filter((item)=>item.score===1).length});
      },t("Statistics downloaded.","Statistika endirildi."))}>{t("Export statistics","Statistikanı ixrac et")}</button></div>
      <div className="form-grid"><label>{t("Recallix backup ZIP","Recallix ehtiyat nüsxəsi (ZIP)")}<input type="file" accept=".zip" onChange={(event)=>setFile(event.target.files?.[0]??null)}/></label>
        <label>{t("Import mode","İdxal rejimi")}<select value={replace?"replace":"merge"} onChange={(e)=>setReplace(e.target.value==="replace")}><option value="merge">{t("Merge with existing data","Mövcud məlumatla birləşdir")}</option><option value="replace">{t("Replace local data","Lokal məlumatı əvəz et")}</option></select></label></div>
      <div className="actions"><button className="btn secondary" disabled={!file||busy} onClick={()=>{if(file&&(!replace||confirm(t("Replace all local Recallix records?","Bütün lokal Recallix qeydlərini əvəz etmək istəyirsən?"))))task(async()=>{await importBackup(file,replace);if(replace)window.location.reload();},t("Backup imported.","Ehtiyat nüsxə idxal olundu."));}}>{t("Import backup","Ehtiyat nüsxəni idxal et")}</button>
      <button className="btn danger" disabled={busy} onClick={()=>{if(confirm(t("Permanently clear all Recallix data on this device?","Bu cihazdakı bütün Recallix məlumatları həmişəlik silinsin?")))task(async()=>{await db.transaction("rw",db.tables,async()=>{for(const table of db.tables)await table.clear();});for(const key of preferences)localStorage.removeItem("recallix:"+key);window.location.reload();},t("Data cleared.","Məlumatlar silindi."));}}>{t("Clear local data","Lokal məlumatı sil")}</button></div>
    </section>
  </>;
}
