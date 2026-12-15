"use client";
import Link from "next/link";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, ArrowRight, BookOpen, ChartNoAxesColumnIncreasing, Check, ClipboardCheck, Clock3, Flame, FolderOpen, Layers3, Plus, Sparkles, Target, UploadCloud } from "lucide-react";
import { Bar,BarChart,CartesianGrid,Cell,Line,LineChart,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import type { Translate } from "../lib/client";
import { accuracy,day,mastery,type Attempt,type Material } from "../lib/learning";
import { db,type Profile } from "../lib/store";
import { Empty,kindLabels,PageTitle,Rich } from "./ui";
import { difficultyLabel } from "./quiz";
import { Button } from "./ui/button";

const localDate=(timestamp:number)=>new Date(timestamp).toLocaleDateString("en-CA");
const minutes=(seconds:number)=>Math.round(seconds/60);
function days(count:number,t:Translate) {
  const current=new Date();
  return Array.from({length:count},(_,index)=>{
    const date=new Date(current.getFullYear(),current.getMonth(),current.getDate()-count+1+index);
    return {date:localDate(+date),label:date.toLocaleDateString(t("en","az"),{weekday:"short"}),time:+date};
  });
}
function describeMastery(score:number,t:Translate){
  return score>=90?t("Mastered","Mənimsənilib"):score>=75?t("Strong","Güclü"):score>=50?t("Learning","Öyrənilir"):score>=25?t("Needs practice","Məşq lazımdır"):t("Not learned","Öyrənilməyib");
}

function Metrics({data}:{data:{name:string;value:string|number;icon:typeof BookOpen;color:string}[]}) {
  return <div className="metrics">{data.map(({name,value,icon:Icon,color})=><article className="panel metric" key={name}>
    <div className="panel-head"><span className={"tile-icon "+color}><Icon size={19}/></span></div><strong>{value}</strong><span>{name}</span>
  </article>)}</div>;
}

function ActivityChart({attempts,t,count=7}:{attempts:Attempt[];t:Translate;count?:number}) {
  const chart=days(count,t).map(({date,label})=>{
    const rows=attempts.filter((item)=>localDate(item.date)===date);
    return {label,count:rows.flatMap((item)=>item.answers).filter((a)=>!a.skipped).length,accuracy:accuracy(rows.flatMap((item)=>item.answers))};
  });
  return <div className="chart" role="img" aria-label={t("Study activity chart","Öyrənmə aktivliyi qrafiki")}>
    <ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{left:-14,right:10,top:12,bottom:0}}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/>
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:11}} interval={count>14?3:0}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:11}}/><Tooltip cursor={{fill:"var(--soft)"}} contentStyle={{background:"var(--surface)",border:"1px solid var(--border)",borderRadius:12}}/>
      <Bar dataKey="count" name={t("Answers","Cavablar")} fill="var(--accent)" radius={[6,6,1,1]} maxBarSize={29}/></BarChart></ResponsiveContainer>
  </div>;
}

function Recent({attempts,t}:{attempts:Attempt[];t:Translate}) {
  return attempts.length?<div className="rows">{attempts.slice(-5).reverse().map((item)=><div className="row" key={item.id}><b>{item.mode==="exam"?t("Exam","İmtahan"):t("Practice","Məşq")}</b><span>{new Date(item.date).toLocaleDateString(t("en","az"))}</span><span className="hint-pill">{accuracy(item.answers)}%</span></div>)}</div>:<Empty icon={Activity} title={t("No completed sessions","Tamamlanmış sessiya yoxdur")} text={t("Your results will appear after your first test.","Nəticələr ilk testdən sonra görünəcək.")}/>;
}

export function Dashboard({t,materials,attempts,profile,upload}:{t:Translate;materials:Material[];attempts:Attempt[];profile?:Profile;upload:()=>void}){
  const reviews=useLiveQuery(()=>db.reviews.orderBy("date").toArray(),[],[]);
  const cards=useLiveQuery(()=>db.cards.toArray(),[],[]);
  const sessionDates=new Set(attempts.map((item)=>localDate(item.date)));
  let streak=0;
  const date=new Date();
  if(!sessionDates.has(localDate(+date)))date.setDate(date.getDate()-1);
  while(sessionDates.has(localDate(+date))){streak++;date.setDate(date.getDate()-1);}
  const all=attempts.flatMap((item)=>item.answers);
  const answered=all.filter((item)=>!item.skipped);
  const elapsed=attempts.reduce((total,item)=>total+item.seconds,0);
  const today=attempts.filter((item)=>localDate(item.date)===localDate(Date.now())).reduce((total,item)=>total+item.seconds,0);
  const goal=Number(localStorage.getItem("recallix:goal"))||20;
  const masteryRows=materials.flatMap((item)=>item.concepts.map((concept)=>({concept,material:item.id,score:mastery(all,concept.id)})));
  const weak=masteryRows.filter((item)=>item.score<50&&answered.some((a)=>a.question.conceptId===item.concept.id));
  const latest=new Map(reviews.map((review)=>[review.conceptId,review]));
  const due=cards.filter((card)=>(latest.get(card.conceptId)?.due??0)<=Date.now());
  const level=Math.floor(answered.reduce((total,item)=>total+(item.score===1?10:2),0)/100)+1;
  const recommendation=materials.find((material)=>material.id===weak[0]?.material)??materials[0];
  const first=profile?.name.trim();
  return <>
    <PageTitle title={first?t("Welcome back, ","Xoş gəldin, ")+first+"!":t("Your study dashboard","Öyrənmə panelin")} caption={t("Pick up where you left off or start something new.","Qaldığın yerdən davam et və ya yeni mövzuya başla.")} actions={<Button onClick={upload}><Plus size={18}/>{t("Add material","Material əlavə et")}</Button>}/>
    <div className="dashboard-hero"><div><span className="hero-icon"><Sparkles size={18}/></span><h2>{t("What are you learning today?","Bu gün nə öyrənirsən?")}</h2><p>{t("Bring your notes, a PDF, or an image. Build a study session tailored to what you want to remember.","Qeydlərini, PDF və ya şəkli əlavə et. Yadda saxlamaq istədiyin mövzular üzrə məşq hazırla.")}</p>
      <div className="actions"><Button variant="white" onClick={upload}><UploadCloud size={17}/>{t("Upload material","Material yüklə")}</Button><Link className="btn translucent" href="/demo">{t("Explore demo","Demoya bax")}<ArrowRight size={17}/></Link></div>
    </div><div className="hero-orbit"><div className="orbit-ring"/><div className="orbit-card back"/><div className="orbit-card front"><BookOpen size={34}/><i/><i/></div><span className="orbit-star"><Sparkles size={22}/></span></div></div>
    <Metrics data={[
      {name:t("Study materials","Öyrənmə materialları"),value:materials.length,icon:FolderOpen,color:"violet"},
      {name:t("Completed tests","Tamamlanmış testlər"),value:attempts.length,icon:ClipboardCheck,color:"blue"},
      {name:t("Average accuracy","Orta dəqiqlik"),value:answered.length?accuracy(all)+"%":"—",icon:Target,color:"green"},
      {name:t("Study streak","Ardıcıl məşq günləri"),value:streak+" "+t("days","gün"),icon:Flame,color:"orange"},
    ]}/>
    <div className="dashboard-grid"><article className="panel"><div className="panel-head"><div><h2>{t("Weekly activity","Həftəlik aktivlik")}</h2><p className="muted">{t("Questions answered each day","Hər gün cavablandırılan suallar")}</p></div><Link className="text-btn" href="/progress">{t("View progress","İrəliləyişə bax")}<ArrowRight size={16}/></Link></div><ActivityChart t={t} attempts={attempts}/></article>
      <article className="panel stack"><div className="panel-head"><h2>{t("Daily goal","Gündəlik hədəf")}</h2><span className="tile-icon"><Clock3 size={19}/></span></div>
        <div className="goal"><strong>{minutes(today)}</strong><span>/ {goal} {t("min","dəq")}</span></div><div className="progress-track"><i style={{width:Math.min(100,today/(goal*60)*100)+"%"}}/></div>
        <p className="muted">{t("Total study time","Ümumi öyrənmə müddəti")} · {minutes(elapsed)} {t("min","dəq")}</p>
        <p className="muted">{t("Questions answered","Cavablandırılan suallar")} · {answered.length}</p>
        <div className="hint-pill fit"><Check size={15}/>{t("Level","Səviyyə")} {level} · {answered.reduce((total,item)=>total+(item.score===1?10:2),0)} XP</div>
      </article>
    </div>
    <div className="dashboard-grid"><article className="panel"><div className="panel-head"><h2>{t("Recent results","Son nəticələr")}</h2><Activity size={18}/></div><Recent attempts={attempts} t={t}/></article>
      <article className="panel stack"><div className="panel-head"><h2>{t("Upcoming reviews","Gözləyən təkrarlar")}</h2><Layers3 size={18}/></div><p>{due.length} {t("cards ready for review","kart təkrara hazırdır")}</p><p className="muted">{masteryRows.filter((item)=>item.score>=90).length} {t("mastered","mənimsənilmiş")} · {weak.length} {t("weak concepts","zəif anlayış")}</p>
        <Link href="/flashcards" className="btn secondary fit">{t("Review flashcards","Kartları təkrarla")}</Link></article></div>
    {recommendation&&<div className="panel stack"><h2>{t("Continue learning","Öyrənməyə davam et")}</h2><p>{recommendation.title}</p><div className="actions">
      <Link className="btn primary" href={"/practice?material="+recommendation.id+(weak.length?"&weak=1":"")}>{weak.length?t("Daily challenge: practice mistakes","Gündəlik tapşırıq: səhvlərlə məşq et"):t("Start practice","Məşqə başla")}</Link><Link className="btn secondary" href="/exam">{t("Start exam","İmtahana başla")}</Link><Link className="btn secondary" href="/tutor">{t("Ask AI tutor","AI müəllimdən soruş")}</Link></div></div>}
  </>;
}

export function Progress({t,attempts,materials}:{t:Translate;attempts:Attempt[];materials:Material[]}){
  const [range,setRange]=useState("all");
  const [materialId,setMaterial]=useState("all");
  const [subject,setSubject]=useState("all");
  const [mistakes,setMistakes]=useState(false);
  const since=range==="all"?0:range==="today"?new Date().setHours(0,0,0,0):Date.now()-Number(range)*day;
  const selected=attempts.filter((item)=>item.date>=since).map((item)=>{
    const answers=item.answers.filter((a)=>(materialId==="all"||a.question.materialId===materialId)&&(subject==="all"||materials.find((m)=>m.id===a.question.materialId)?.category===subject));
    return {...item,answers,seconds:materialId==="all"&&subject==="all"?item.seconds:answers.reduce((total,a)=>total+a.seconds,0)};
  }).filter((item)=>item.answers.length);
  const answers=selected.flatMap((item)=>item.answers).filter((item)=>!item.skipped);
  const right=answers.filter((item)=>item.score===1).length;
  const partial=answers.filter((item)=>item.score>0&&item.score<1).length;
  const conceptRows=materials.filter((m)=>(materialId==="all"||m.id===materialId)&&(subject==="all"||m.category===subject))
    .flatMap((item)=>item.concepts.map((concept)=>({concept,material:item.id,score:mastery(answers,concept.id)})));
  const types=[...new Set(answers.map((item)=>item.question.type))];
  const levels=[...new Set(answers.map((item)=>item.question.difficulty))];
  const breakdown=[
    {name:t("Correct","Düzgün"),value:right,color:"#10b981"},
    {name:t("Partial","Qismən"),value:partial,color:"#f59e0b"},
    {name:t("Incorrect","Səhv"),value:answers.length-right-partial,color:"#ef4444"},
  ];
  const activity=days(28,t).map((date)=>({...date,count:selected.filter((item)=>localDate(item.date)===date.date).reduce((total,item)=>total+item.answers.length,0)}));
  return <>
    <PageTitle title={t("My progress","İrəliləyişim")} caption={t("Track what is sticking and revisit the concepts that need practice.","Yadda qalan anlayışları izlə və çətin mövzuları yenidən məşq et.")}/>
    <div className="panel library-tools"><div className="actions">
      <select value={range} aria-label={t("Date range","Tarix aralığı")} onChange={(e)=>setRange(e.target.value)}><option value="all">{t("All time","Bütün dövr")}</option><option value="today">{t("Today","Bu gün")}</option><option value="7">{t("Last 7 days","Son 7 gün")}</option><option value="30">{t("Last 30 days","Son 30 gün")}</option></select>
      <select value={materialId} aria-label={t("Material","Material")} onChange={(e)=>setMaterial(e.target.value)}><option value="all">{t("All materials","Bütün materiallar")}</option>{materials.map((item)=><option key={item.id} value={item.id}>{item.title}</option>)}</select>
      <select value={subject} aria-label={t("Subject","Fənn")} onChange={(e)=>setSubject(e.target.value)}><option value="all">{t("All subjects","Bütün fənlər")}</option>{[...new Set(materials.map((item)=>item.category).filter(Boolean))].map((item)=><option key={item}>{item}</option>)}</select></div></div>
    <Metrics data={[
      {name:t("Answered questions","Cavablandırılan suallar"),value:answers.length,icon:Check,color:"blue"},
      {name:t("Accuracy","Dəqiqlik"),value:answers.length?accuracy(answers)+"%":"—",icon:Target,color:"green"},
      {name:t("Study time","Öyrənmə müddəti"),value:minutes(selected.reduce((total,item)=>total+item.seconds,0))+" "+t("min","dəq"),icon:Clock3,color:"violet"},
      {name:t("Mastered concepts","Mənimsənilmiş anlayışlar"),value:conceptRows.filter((item)=>item.score>=90).length,icon:BookOpen,color:"orange"},
    ]}/>
    <div className="dashboard-grid"><article className="panel"><h2>{t("Study activity","Öyrənmə aktivliyi")}</h2><ActivityChart t={t} attempts={selected} count={range==="30"?30:7}/><div className="heatmap" role="img" aria-label={t("Study activity over 28 days","28 günlük öyrənmə aktivliyi")}>{activity.map((entry)=><span key={entry.date} title={entry.date+" · "+entry.count} style={{opacity:entry.count?Math.min(1,0.3+entry.count/12):0.1}}/>)}</div></article>
    <article className="panel"><h2>{t("Answer breakdown","Cavab bölgüsü")}</h2>{answers.length?<><div className="chart small"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={breakdown} dataKey="value" innerRadius="50%" outerRadius="78%" stroke="none">{breakdown.map((item)=><Cell key={item.name} fill={item.color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="actions">{breakdown.map((item)=><span key={item.name} className="chart-key"><i style={{background:item.color}}/>{item.name} {item.value}</span>)}</div></>:<Empty icon={ChartNoAxesColumnIncreasing} title={t("No answers yet","Hələ cavab yoxdur")} text={t("Complete a test to see your answer breakdown.","Cavab bölgüsünü görmək üçün testi tamamla.")}/>}</article></div>
    <div className="dashboard-grid"><article className="panel"><h2>{t("Accuracy over time","Zaman üzrə dəqiqlik")}</h2><div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={selected.slice(-30).map((entry,index)=>({index:index+1,value:accuracy(entry.answers)}))}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="index"/><YAxis domain={[0,100]}/><Tooltip/><Line dataKey="value" name={t("Accuracy (%)","Dəqiqlik (%)")} stroke="var(--accent)" strokeWidth={3}/></LineChart></ResponsiveContainer></div></article>
    <article className="panel stack"><h2>{t("Session statistics","Sessiya statistikası")}</h2><p>{t("Completed sessions","Tamamlanmış sessiyalar")} · {selected.length}</p><p>{t("Average response time","Orta cavab vaxtı")} · {answers.length?Math.round(answers.reduce((total,item)=>total+item.seconds,0)/answers.length):0}s</p>
      {types.map((type)=><div className="progress-line" key={type}><span>{t(...kindLabels[type])}</span><b>{accuracy(answers.filter((item)=>item.question.type===type))}%</b></div>)}
      {levels.map((level)=><div className="progress-line" key={level}><span>{t(...difficultyLabel[level])}</span><b>{accuracy(answers.filter((item)=>item.question.difficulty===level))}%</b></div>)}</article></div>
    <article className="panel"><div className="panel-head"><h2>{mistakes?t("Mistake review","Səhvlərin təkrarı"):t("Knowledge map","Bilik xəritəsi")}</h2><button className="btn secondary" onClick={()=>setMistakes(!mistakes)}>{mistakes?t("Show mastery","Mənimsəməni göstər"):t("Review mistakes","Səhvlərə bax")}</button></div>
      {mistakes?<div className="rows">{answers.filter((item)=>item.score<1).slice(-30).reverse().map((item,index)=><div className="row mistake" key={item.question.id+index}><div><b><Rich text={item.question.prompt}/></b><span>{t("Your answer","Cavabın")} · {item.value.join(", ")}</span><span>{t("Reference answer","İstinad cavabı")} · {item.question.answer.join(", ")}</span><small>{item.feedback??item.question.explanation}</small></div><Link className="btn secondary" href={"/practice?material="+item.question.materialId+"&weak=1"}>{t("Practice","Məşq et")}</Link></div>)}</div>:
      <div className="rows">{conceptRows.slice(0,100).map(({concept,score})=><div className="row" key={concept.id}><b>{concept.term}</b><span>{concept.topic}</span><small>{describeMastery(score,t)}</small><div className="progress-track"><i style={{width:score+"%"}}/></div><b>{score}%</b></div>)}</div>}
    </article><article className="panel"><h2>{t("Recent sessions","Son sessiyalar")}</h2><Recent attempts={selected} t={t}/></article>
  </>;
}
