"use client";
import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, ArrowRight, Check, Clock3, Flag, Lightbulb, Mic, Sparkles, Target, Volume2 } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { ai,AIRequestError,explain,type OutputLanguage,type Translate } from "../lib/client";
import { isVocabulary,localQuestions } from "../lib/demo";
import { accuracy,difficulties,id,kinds,localGrade,mastery,normalize,shuffle,type Answer,type Attempt,type Difficulty,type Kind,type Material,type Question } from "../lib/learning";
import { db } from "../lib/store";
import { Empty,kindLabels,languagePrompt,PageTitle,Rich } from "./ui";

const Editor=dynamic(()=>import("@monaco-editor/react").then(async (module)=>{
  const monaco=await import("monaco-editor");
  module.loader.config({monaco});
  return module.default;
}),{ssr:false});

export const difficultyLabel:Record<Difficulty|"adaptive",[string,string]>={
  easy:["Easy","Asan"],medium:["Medium","Orta"],hard:["Hard","Çətin"],expert:["Expert","Ekspert"],adaptive:["Adaptive","Adaptiv"],
};
type Rules={timing:"off"|"total"|"each";minutes:number;hints:boolean;explanations:boolean;skip:boolean;retry:boolean;progress:boolean};
type Run={questions:Question[];rules:Rules;notice?:string};
type Scope="all"|"topics"|"weak"|"mistakes"|"new"|"unmastered";
const manualTypes:Kind[]=["multiple","boolean","blank","match","written","translation","listening","speaking"];
const flexible:Kind[]=["written","translation","code","speaking","blank","calculation"];

function suitable(material:Material) {
  const text=(material.title+" "+material.category+" "+material.concepts.map((c)=>c.topic).join(" ")).toLowerCase();
  const options:Kind[]=["multiple","select","boolean","blank","match","written","ordering"];
  if (material.concepts.some(isVocabulary) || /language|dil|vocab|\benglish\b|rus|слова/u.test(text)) options.push("translation","sentence","listening","speaking");
  if (/coding|python|java|program|proqram|sql|algorit/u.test(text)) options.push("code");
  if (/math|riyaz|hesab|physics|fizika|equation|formula/u.test(text)) options.push("calculation");
  if (/png|jpe?g|webp/u.test(material.format)) options.push("image");
  return options;
}

export function speak(text:string,language:string,t:Translate) {
  if (!("speechSynthesis" in window)) throw new Error(t("Audio is unavailable in this browser.","Bu brauzerdə səsləndirmə əlçatan deyil."));
  const utterance=new SpeechSynthesisUtterance(text);
  const match=language.match(/^[a-z]{2}(?:-[A-Za-z]{2})?$/u)?.[0];
  utterance.lang=/[а-яё]/iu.test(text)?"ru-RU":match&&match!=="und"?match:document.documentElement.lang;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

export function QuizPage({t,materials,attempts,mode,initial,initialWeak=false}:{t:Translate;materials:Material[];attempts:Attempt[];mode:"practice"|"exam";initial?:string;initialWeak?:boolean}) {
  const initialIds=initial&&materials.some((item)=>item.id===initial)?[initial]:materials.length===1?[materials[0].id]:[];
  const [selected,setSelected]=useState(initialIds);
  const [collection,setCollection]=useState("");
  const [count,setCount]=useState(()=>Number(localStorage.getItem("recallix:testSize"))||10);
  const [difficulty,setDifficulty]=useState<Difficulty|"adaptive">("adaptive");
  const [language,setLanguage]=useState<OutputLanguage>("source");
  const [types,setTypes]=useState<Kind[]>([]);
  const [style,setStyle]=useState("smart");
  const [engine,setEngine]=useState("auto");
  const [consent,setConsent]=useState(false);
  const [scope,setScope]=useState<Scope>(initialWeak?"mistakes":"all");
  const [topics,setTopics]=useState<string[]>([]);
  const [shuffleQuestions,setShuffleQuestions]=useState(true);
  const [shuffleAnswers,setShuffleAnswers]=useState(true);
  const [rules,setRules]=useState<Rules>({timing:mode==="exam"?"total":"off",minutes:mode==="exam"?15:2,hints:true,explanations:true,skip:true,retry:true,progress:true});
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [run,setRun]=useState<Run|null>(null);
  const [sessionId,setSessionId]=useState("");
  const [result,setResult]=useState<Attempt|null>(null);
  const request=useRef<AbortController|null>(null);
  const collections=useLiveQuery(()=>db.collections.toArray(),[],[]);
  useEffect(()=>()=>request.current?.abort(),[]);
  const chosen=materials.filter((item)=>selected.includes(item.id)&&item.concepts.length);
  const candidates=chosen.flatMap((material)=>material.concepts.map((concept)=>({material,concept})));
  const answers=attempts.flatMap((item)=>item.answers);
  const wrongIds=new Set(answers.filter((item)=>!item.skipped&&item.score<1).map((item)=>item.question.conceptId));
  const testedIds=new Set(answers.filter((item)=>!item.skipped).map((item)=>item.question.conceptId));
  const focus=candidates.filter(({concept})=>scope==="all"||(scope==="topics"&&topics.includes(concept.topic))||(scope==="weak"&&mastery(answers,concept.id)<50)||(scope==="mistakes"&&wrongIds.has(concept.id))||(scope==="new"&&!testedIds.has(concept.id))||(scope==="unmastered"&&mastery(answers,concept.id)<90));
  const topicOptions=[...new Set(candidates.map((item)=>item.concept.topic))];
  const local=engine==="manual"||chosen.every((item)=>item.demo);
  const available=local?manualTypes.filter((type)=>type==="written"||type==="blank"||(["multiple","boolean","match"].includes(type)&&chosen.some((m)=>new Set(m.concepts.map((c)=>normalize(c.meaning))).size>=4))||(["translation","listening","speaking"].includes(type)&&chosen.some((m)=>m.concepts.some(isVocabulary)))):
    kinds.filter((type)=>chosen.some((item)=>suitable(item).includes(type)));
  const enabled=types.filter((type)=>available.includes(type));

  async function start() {
    if (!focus.length) {setError(t("Select materials and a scope with study concepts.","Material və öyrənmə anlayışları olan mövzu seç."));return;}
    if(!Number.isInteger(count)||count<1||count>100) {setError(t("Choose between 1 and 100 questions.","1–100 arası sual sayı seç."));return;}
    if((style==="single"&&enabled.length!==1)||(style==="custom"&&!enabled.length)) {setError(t("Choose question types for this test.","Bu test üçün sual növlərini seç."));return;}
    if(!local&&!consent) {setError(t("Confirm sending the selected concepts to Gemini.","Seçilmiş anlayışların Gemini-yə göndərilməsini təsdiqlə."));return;}
    setError("");setBusy(t("Preparing questions…","Suallar hazırlanır…"));
    const controller=new AbortController();
    request.current=controller;
    try {
      const perConcept=(conceptId:string)=>mastery(answers,conceptId);
      const adaptive=difficulty==="adaptive";
      const focusOrdered=adaptive?[...focus].sort((a,b)=>perConcept(a.concept.id)-perConcept(b.concept.id)):shuffle(focus);
      const score=focusOrdered.slice(0,20).reduce((total,item)=>total+perConcept(item.concept.id),0)/Math.min(20,focusOrdered.length);
      const level=adaptive?score>=80?"expert":score>=65?"hard":score>=35?"medium":"easy":difficulty;
      const requested=style==="single"||style==="custom"?enabled:available.filter((kind)=>!["image","speaking","listening","code","calculation"].includes(kind));
      let questions:Question[]=[];
      if(local){
        const selectedModes=style==="smart"||style==="mixed"?requested.filter((kind)=>kind!=="blank"):requested;
        const studyMaterials=chosen.filter((item)=>focusOrdered.some((entry)=>entry.material.id===item.id));
        for(const [index,item] of studyMaterials.entries()) {
          const subset=focusOrdered.filter((value)=>value.material.id===item.id).map((value)=>value.concept);
          const quantity=Math.floor(count/studyMaterials.length)+Number(index<count%studyMaterials.length);
          questions.push(...localQuestions(item,subset,quantity,selectedModes,level,t));
        }
      } else {
        const previous=answers.slice(-20).map((item)=>item.question.prompt.slice(0,500));
        const seen=new Set<string>();
        // Smaller requests are more reliable than asking Gemini for ten mixed-format questions at once.
        // Advance by the number of valid, unique questions actually received, not the requested batch size.
        let noProgress=0;
        let attempt=0;
        let lastError:unknown;
        while(questions.length<count && noProgress<3 && attempt<Math.ceil(count/4)+6){
          controller.signal.throwIfAborted();
          const remaining=count-questions.length;
          const batchCount=Math.min(noProgress ? 2 : 4,remaining);
          setBusy(t("Generating questions","Suallar yaradılır")+" "+(questions.length+1)+"–"+Math.min(count,questions.length+batchCount));
          const limit=Math.min(16,focusOrdered.length);
          const start=(attempt*4)%focusOrdered.length;
          const batch=Array.from({length:limit},(_,index)=>focusOrdered[(start+index)%focusOrdered.length]);
          const byConcept=new Map(batch.map((item)=>[item.concept.id,item.material.id]));
          const before=questions.length;
          attempt++;
          try {
            const response=await ai("quiz",{concepts:batch.map((item)=>item.concept),count:batchCount,language,
              types:requested,difficulty:level,preferred:batch.slice(0,Math.max(4,batchCount)).map((item)=>item.concept.id),
              previous:[...previous,...questions.map((q)=>q.prompt.slice(0,500))].slice(-20),
              hasImage:chosen.some((item)=>/png|jpe?g|webp/u.test(item.format))},t,controller.signal);
            for(const question of response.questions){
              const key=normalize(question.prompt);
              const materialId=byConcept.get(question.conceptId);
              if(seen.has(key)||!materialId)continue;
              seen.add(key);
              questions.push({...question,id:id(),materialId});
              if(questions.length===count)break;
            }
          } catch(problem) {
            if(controller.signal.aborted)throw problem;
            lastError=problem;
            // Retry malformed model output with a smaller batch; do not hide real configuration or rate-limit failures.
            if(!(problem instanceof AIRequestError)||problem.code!=="AI_OUTPUT"){
              if(!questions.length)throw problem;
              break;
            }
          }
          noProgress=questions.length===before?noProgress+1:0;
        }
        if(!questions.length&&lastError)throw lastError;
      }
      if (!questions.length) throw new Error(t("No questions match these settings.","Bu seçimlərə uyğun sual yaranmadı."));
      if(shuffleQuestions)questions=shuffle(questions);
      if(shuffleAnswers)questions=questions.map((q)=>({...q,options:shuffle(q.options)}));
      const quizId=id();
      await db.quizzes.add({id:quizId,date:Date.now(),questions});
      setSessionId(quizId);setRun({questions,rules,notice:questions.length<count?t(
        "Created "+questions.length+" of "+count+" requested questions. Only valid, distinct questions are included.",
        "İstədiyin "+count+" sualdan "+questions.length+" sual hazırlandı. Yalnız uyğun və fərqli suallar daxil edildi."
      ):undefined});setResult(null);
    }catch(problem){if(!controller.signal.aborted)setError(explain(problem,t));}
    finally{request.current=null;setBusy("");}
  }

  if(result&&run)return <Results result={result} attempts={attempts} t={t} retry={run.rules.retry?()=>{setResult(null);setSessionId(id());}:undefined} settings={()=>{setResult(null);setRun(null);}} weak={()=>{setScope("mistakes");setResult(null);setRun(null);}}/>;
  if(run)return <Session key={sessionId} mode={mode} run={run} materials={materials} t={t} language={language} semantic={!local&&consent} finish={setResult} leave={()=>setRun(null)}/>;

  return <>
    <PageTitle title={mode==="exam"?t("Exam","İmtahan"):t("Practice","Məşq")} caption={mode==="exam"?t("Test yourself under timed conditions.","Biliyini vaxt məhdudiyyəti ilə yoxla."):t("Set up a study session using your chosen material.","Seçdiyin material əsasında məşq hazırla.")}/>
    <div className="quiz-layout"><div className="panel stack">
      <h2>{t("Build a test","Test hazırla")}</h2>
      {!materials.length?<Empty icon={Target} title={t("Add a material to begin","Başlamaq üçün material əlavə et")} text={t("Your questions are based on sources in My Library.","Suallar kitabxanandakı mənbələr əsasında hazırlanır.")} action={<Link className="btn primary" href="/library">{t("Open library","Kitabxananı aç")}</Link>}/>:<>
      <fieldset><legend>{t("Study material","Öyrənmə materialı")}</legend>
        {collections.length>0&&<label>{t("Collection","Kolleksiya")}<select value={collection} onChange={(e)=>{setCollection(e.target.value);setSelected(collections.find((g)=>g.id===e.target.value)?.materials??[]);}}><option value="">{t("Choose individual materials","Materialları ayrıca seç")}</option>{collections.map((g)=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
        <div className="checkbox-grid">{materials.map((material)=><label className="check" key={material.id}><input type="checkbox" disabled={!material.concepts.length} checked={selected.includes(material.id)} onChange={()=>{setCollection("");setSelected(selected.includes(material.id)?selected.filter((item)=>item!==material.id):[...selected,material.id]);}}/>{material.title}</label>)}</div>
      </fieldset>
      <div className="form-grid">
        <label>{t("Question count","Sual sayı")}<input type="number" min={1} max={100} list="counts" value={count||""} onChange={(e)=>setCount(Number(e.target.value))}/><datalist id="counts">{[5,10,20,30,50,100].map((size)=><option key={size} value={size}/>)}</datalist></label>
        <label>{t("Difficulty","Çətinlik")}<select value={difficulty} onChange={(e)=>setDifficulty(e.target.value as Difficulty|"adaptive")}>{Object.entries(difficultyLabel).map(([key,label])=><option value={key} key={key}>{t(...label)}</option>)}</select></label>
        <label>{t("Test format","Test formatı")}<select value={style} onChange={(e)=>{setStyle(e.target.value);setTypes([]);}}><option value="smart">{t("Smart mode","Ağıllı rejim")}</option><option value="mixed">{t("Mixed test","Qarışıq test")}</option><option value="single">{t("Single question type","Bir sual növü")}</option><option value="custom">{t("Multiple question types","Bir neçə sual növü")}</option></select></label>
        <label>{t("Scope","Əhatə dairəsi")}<select value={scope} onChange={(e)=>setScope(e.target.value as Scope)}><option value="all">{t("All topics","Bütün mövzular")}</option><option value="topics">{t("Selected topics","Seçilmiş mövzular")}</option><option value="weak">{t("Weak topics","Zəif mövzular")}</option><option value="unmastered">{t("Unmastered concepts","Mənimsənilməmiş anlayışlar")}</option><option value="mistakes">{t("Previously incorrect","Əvvəlki səhvlər")}</option><option value="new">{t("New concepts only","Yalnız yeni anlayışlar")}</option></select></label>
        <label>{t("Question language","Sual dili")}<select value={language} onChange={(e)=>setLanguage(e.target.value as OutputLanguage)}>{languagePrompt(t)}</select></label>
        <label>{t("Generation","Hazırlama üsulu")}<select value={engine} onChange={(e)=>setEngine(e.target.value)}><option value="auto">{t("Gemini / sample deck","Gemini / nümunə dəsti")}</option><option value="manual">{t("Local concept practice","Anlayışlarla lokal məşq")}</option></select></label>
      </div>
      {(style==="single"||style==="custom")&&<fieldset><legend>{t("Question types","Sual növləri")}</legend><div className="checkbox-grid">{available.map((kind)=><label className="check" key={kind}><input type={style==="single"?"radio":"checkbox"} name={style==="single"?"question-type":undefined} checked={enabled.includes(kind)} onChange={()=>setTypes(style==="single"?[kind]:enabled.includes(kind)?enabled.filter((value)=>value!==kind):[...enabled,kind])}/>{t(...kindLabels[kind])}</label>)}</div></fieldset>}
      {scope==="topics"&&<fieldset><legend>{t("Topics","Mövzular")}</legend>{topicOptions.map((topic)=><label className="check" key={topic}><input type="checkbox" checked={topics.includes(topic)} onChange={()=>setTopics(topics.includes(topic)?topics.filter((value)=>value!==topic):[...topics,topic])}/>{topic}</label>)}</fieldset>}
      <details><summary>{t("Session options","Sessiya seçimləri")}</summary><div className="form-grid">
        <label>{t("Time limit","Vaxt limiti")}<select value={rules.timing} onChange={(e)=>setRules({...rules,timing:e.target.value as Rules["timing"]})}><option value="off">{t("Unlimited","Limitsiz")}</option><option value="total">{t("Total time","Ümumi vaxt")}</option><option value="each">{t("Per question","Hər sual üçün")}</option></select></label>
        {rules.timing!=="off"&&<label>{t("Minutes","Dəqiqə")}<input type="number" min={0.1} max={180} step={0.1} value={rules.minutes} onChange={(e)=>setRules({...rules,minutes:Math.min(180,Math.max(0.1,Number(e.target.value)))})}/></label>}
        {[["shuffleQuestions",t("Shuffle questions","Sualları qarışdır"),shuffleQuestions,setShuffleQuestions],["shuffleAnswers",t("Shuffle answers","Cavabları qarışdır"),shuffleAnswers,setShuffleAnswers]] .map(([key,label,checked,set])=><label className="check" key={String(key)}><input type="checkbox" checked={Boolean(checked)} onChange={(e)=>(set as (value:boolean)=>void)(e.target.checked)}/>{String(label)}</label>)}
        {(["hints","explanations","skip","retry","progress"] as const).filter((key)=>mode==="practice"||key!=="hints").map((key)=>{
          const labels:Record<typeof key,[string,string]>={hints:["Hints","İpucları"],explanations:["Explanations","İzahlar"],skip:["Allow skipping","Keçməyə icazə ver"],retry:["Allow retry","Yenidən cəhd"],progress:["Show progress","İrəliləyişi göstər"]};
          return <label className="check" key={key}><input type="checkbox" checked={rules[key]} onChange={(e)=>setRules({...rules,[key]:e.target.checked})}/>{t(...labels[key])}</label>;
        })}
      </div></details>
      {!local&&<label className="check"><input type="checkbox" checked={consent} onChange={(e)=>setConsent(e.target.checked)}/>{t("Send selected concepts and written answers to Gemini.","Seçilmiş anlayışları və yazılı cavabları Gemini-yə göndər.")}</label>}
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn primary" disabled={!!busy} onClick={start}><Sparkles size={17}/>{busy||t("Start test","Testə başla")}</button>{busy&&<button className="btn secondary" onClick={()=>request.current?.abort()}>{t("Cancel","Dayandır")}</button>}</div>
      </>}
    </div><aside className="panel quiz-side"><span className="tile-icon">{mode==="exam"?<Clock3 size={22}/>:<Target size={22}/>}</span><h3>{mode==="exam"?t("Exam conditions","İmtahan şərtləri"):t("Practice with feedback","İzahla məşq")}</h3><p>{mode==="exam"?t("Review questions as you go. Scores and explanations appear after submission.","İmtahan ərzində suallara yenidən baxa bilərsən. Nəticələr və izahlar təhvil verdikdən sonra açılır."):t("Get feedback after each answer and choose weaker topics for focused practice.","Hər cavabdan sonra izah al və zəif mövzuları seçərək məşq et.")}</p><b>{focus.length} {t("available concepts","uyğun anlayış")}</b></aside></div>
  </>;
}

type Recognition = {
  lang:string;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
  onerror:(()=>void)|null; onend:(()=>void)|null; start:()=>void; abort:()=>void;
};

function Session({mode,run,materials,t,language,semantic,finish,leave}:{mode:"practice"|"exam";run:Run;materials:Material[];t:Translate;language:OutputLanguage;semantic:boolean;finish:(result:Attempt)=>void;leave:()=>void}) {
  const {questions,rules}=run;
  const [index,setIndex]=useState(0);
  const [values,setValues]=useState<Record<string,string[]>>({});
  const [marked,setMarked]=useState<string[]>([]);
  const [hints,setHints]=useState<string[]>([]);
  const [answers,setAnswers]=useState<Record<string,Answer>>({});
  const [start]=useState(Date.now);
  const [arrived,setArrived]=useState(start);
  const [clock,setClock]=useState(start);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [listening,setListening]=useState(false);
  const [elapsedByQuestion,setElapsedByQuestion]=useState<Record<string,number>>({});
  const recognition=useRef<Recognition|null>(null);
  const saving=useRef(false);
  const question=questions[index];
  const material=materials.find((item)=>item.id===question.materialId);
  const original=useLiveQuery(async()=>question.type==="image"?db.originals.get(question.materialId):undefined,[question.materialId,question.type]);
  const [image,setImage]=useState("");
  const value=values[question.id]??[];
  const feedback=answers[question.id];
  const isExam=mode==="exam";
  const total=Math.ceil((rules.minutes*60_000-(clock-start))/1000);
  const each=Math.ceil((rules.minutes*60_000-(clock-arrived))/1000);
  const remaining=rules.timing==="total"?total:each;

  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(timer);},[]);
  useEffect(()=>()=>recognition.current?.abort(),[]);
  useEffect(()=>{
    if(!original){setImage("");return;}
    const url=URL.createObjectURL(original.blob);setImage(url);return()=>URL.revokeObjectURL(url);
  },[original]);

  function setValue(next:string[]) {setValues((old)=>({...old,[question.id]:next}));}
  function toggleMarked() {setMarked(marked.includes(question.id)?marked.filter((item)=>item!==question.id):[...marked,question.id]);}
  function move(next:number) {
    if(next<0||next>=questions.length)return;
    const now=Date.now();
    setElapsedByQuestion((old)=>({...old,[question.id]:(old[question.id]??0)+Math.max(1,Math.round((now-arrived)/1000))}));
    setArrived(now);setClock(now);setIndex(next);setError("");
    recognition.current?.abort();
    if("speechSynthesis" in window)speechSynthesis.cancel();
  }

  function dictate() {
    const speech=window as Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const RecognitionAPI=speech.SpeechRecognition??speech.webkitSpeechRecognition;
    if(!RecognitionAPI){setError(t("Speech recognition is unavailable. You can type an answer.","Səs tanıma əlçatan deyil. Cavabı yaza bilərsən."));return;}
    try{
      const active=new RecognitionAPI();recognition.current=active;
      const spoken=question.answer[0]??"";
      active.lang=/[а-яё]/iu.test(spoken)?"ru-RU":language==="az"?"az-AZ":language==="ru"?"ru-RU":"en-US";
      active.onresult=(event)=>setValue([Array.from(event.results).map((item)=>item[0].transcript).join(" ")]);
      active.onerror=()=>{setListening(false);setError(t("Microphone unavailable or speech was not recognized.","Mikrofon əlçatan olmadı və ya səs tanınmadı."));};
      active.onend=()=>{setListening(false);};
      active.start();setListening(true);
    }catch{setError(t("Unable to start microphone capture.","Mikrofonu işə salmaq mümkün olmadı."));}
  }

  async function grade(item:Question,entry:string[],seconds:number):Promise<Answer>{
    const skipped=!entry.some((value)=>value.trim());
    const hinted=hints.includes(item.id);
    let score=skipped?0:localGrade(item,entry);
    let feedbackText:string|undefined;
    if(!skipped&&semantic&&score===0&&flexible.includes(item.type)&&entry[0].length<=1600) {
      try{
        const evaluated=await ai("grade",{question:item,value:entry[0],language},t);
        if(evaluated.certain){score=evaluated.score;feedbackText=evaluated.feedback;}
        else feedbackText=t("Gemini was uncertain. Compare your answer with the reference.","Gemini cavabdan əmin olmadı. Cavabını nümunə ilə müqayisə et.");
      }catch{feedbackText=t("AI grading was unavailable. The score uses the reference answers.","AI qiymətləndirməsi əlçatan olmadı. Bal istinad cavablarına əsaslanır.");}
    }
    return {question:item,value:entry,seconds,score,hinted,skipped,feedback:feedbackText,date:Date.now()};
  }

  async function submit(nextAnswers=answers) {
    if(saving.current)return;
    saving.current=true;setBusy(true);setError("");
    try{
      const now=Date.now();
      const records:Answer[]=[];
      for(let startIndex=0;startIndex<questions.length;startIndex+=5){
        const batch=await Promise.all(questions.slice(startIndex,startIndex+5).map((item)=>{
          const seconds=(elapsedByQuestion[item.id]??0)+(item.id===question.id?Math.max(0,Math.round((now-arrived)/1000)):0);
          return nextAnswers[item.id]??grade(item,values[item.id]??[],seconds);
        }));
        records.push(...batch);
      }
      const attempt:Attempt={id:id(),mode,date:now,seconds:Math.max(1,Math.round((now-start)/1000)),answers:records};
      await db.attempts.add(attempt);
      finish(attempt);
    }catch(problem){setError(explain(problem,t));}
    finally{setBusy(false);saving.current=false;}
  }

  async function check(skip=false) {
    if(busy)return;
    setBusy(true);setError("");
    try{
      const answer=await grade(question,skip?[]:value,(elapsedByQuestion[question.id]??0)+Math.max(1,Math.round((Date.now()-arrived)/1000)));
      const next={...answers,[question.id]:answer};
      setAnswers(next);
      if(skip&&index<questions.length-1)move(index+1);
    }finally{setBusy(false);}
  }

  useEffect(()=>{
    if(busy||rules.timing==="off"||remaining>0)return;
    if(rules.timing==="total"){void submit();return;}
    if(index===questions.length-1){void submit();return;}
    if(isExam||feedback){move(index+1);return;}
    void check(true);
    // The countdown is the trigger; handlers use the current render's answers.
  },[remaining,busy]);

  const ordered=["match","ordering","sentence"].includes(question.type);
  const choices=question.options.length>0&&!ordered;
  const hasInput=value.some((item)=>item.trim())&&(!ordered||value.length===question.options.length);
  return <>
    {run.notice&&<p role="status" className="panel">{run.notice}</p>}
    <PageTitle title={isExam?t("Exam session","İmtahan sessiyası"):t("Practice session","Məşq sessiyası")}
      caption={t("Question","Sual")+" "+(index+1)+" / "+questions.length}
      actions={<><button className="btn secondary" onClick={()=>{if(confirm(t("Leave this session without saving?","Sessiyanı saxlamadan çıxmaq istəyirsən?")))leave();}}>{t("Leave","Çıx")}</button>
      {isExam&&<button className="btn primary" disabled={busy} onClick={()=>{if(confirm(t("Submit this exam now?","İmtahanı indi təhvil verirsən?")))void submit();}}>{t("Submit exam","İmtahanı təhvil ver")}</button>}</>}/>
    <div className="quiz-layout"><article className="panel stack question-panel">
      <div className="panel-head"><span className="hint-pill">{t(...kindLabels[question.type])}</span><div className="actions">
        {rules.timing!=="off"&&<span className="hint-pill"><Clock3 size={15}/>{Math.floor(Math.max(0,remaining)/60)}:{String(Math.max(0,remaining)%60).padStart(2,"0")}</span>}
        <button className={"icon-btn "+(marked.includes(question.id)?"is-active":"")} aria-pressed={marked.includes(question.id)} aria-label={t("Flag question","Sualı işarələ")} onClick={toggleMarked}><Flag size={18}/></button>
      </div></div>
      {rules.progress&&<div className="progress-track"><i style={{width:(index+1)/questions.length*100+"%"}}/></div>}
      <h2><Rich text={question.prompt}/></h2>
      {image&&question.type==="image"&&<img className="question-image" src={image} alt={t("Study material supplied for this question","Bu sualın öyrənmə materialı")}/>}
      {question.type==="listening"&&<button className="btn secondary fit" onClick={()=>{try{speak(question.audio??"",material?.language??"",t);}catch(problem){setError(explain(problem,t));}}}><Volume2 size={18}/>{t("Play audio","Səsləndir")}</button>}
      {choices?<div className="stack">{question.options.map((option,i)=><button key={option} className={"answer-option "+(value.includes(option)?"chosen":"")+(feedback&&question.answer.includes(option)?" correct":"")} disabled={!!feedback||busy} aria-pressed={value.includes(option)} onClick={()=>setValue(question.type==="select"?(value.includes(option)?value.filter((item)=>item!==option):[...value,option]):[option])}><b>{String.fromCharCode(65+i)}</b><Rich text={option}/></button>)}</div>:
      ordered?<div className="stack"><div className="actions">{question.options.filter((option)=>!value.includes(option)).map((option)=><button key={option} className="btn secondary" disabled={!!feedback||busy} onClick={()=>setValue([...value,option])}>{option}</button>)}</div><div className="sequence">{value.map((option,index)=><button className="btn secondary" key={option} disabled={!!feedback||busy} onClick={()=>setValue(value.filter((item)=>item!==option))}>{index+1}. {option}</button>)}</div></div>:
      <label>{t("Your answer","Cavabın")}{question.type==="code"?<div className="code-editor"><Editor height="195px" language="plaintext" value={value[0]??""} options={{minimap:{enabled:false},readOnly:!!feedback||busy,ariaLabel:t("Code answer","Kod cavabı")}} onChange={(entry)=>setValue([entry??""])}/></div>:<textarea value={value[0]??""} onChange={(event)=>setValue([event.target.value])} disabled={!!feedback||busy} rows={3}/>}</label>}
      {question.type==="speaking"&&<><button className="btn secondary fit" disabled={!!feedback||busy||listening} onClick={dictate}><Mic size={17}/>{listening?t("Listening…","Dinlənilir…"):t("Dictate answer","Cavabı səslə yaz")}</button><small className="muted">{t("The transcript is graded for content. Your browser may use an online speech service.","Transkript məzmuna görə qiymətləndirilir. Brauzer onlayn səs xidmətindən istifadə edə bilər.")}</small></>}
      {!isExam&&rules.hints&&!feedback&&question.hint&&<button className="text-btn fit" onClick={()=>setHints((old)=>old.includes(question.id)?old:[...old,question.id])}><Lightbulb size={17}/>{t("Show hint","İpucunu göstər")}</button>}
      {!isExam&&hints.includes(question.id)&&<div className="inline-note"><Rich text={question.hint}/></div>}
      {feedback&&!isExam&&<div className={"feedback "+(feedback.score===1?"positive":"")} role="status"><b>{feedback.skipped?t("Skipped","Keçildi"):feedback.score===1?t("Correct","Düzgün"):feedback.score>0?t("Partially correct","Qismən düzgün"):t("Incorrect","Səhv")}</b>
        <Rich text={question.answer.join(" · ")}/>{rules.explanations&&<Rich text={feedback.feedback??question.explanation}/>}
        <Link href={"/tutor?material="+question.materialId+"&question="+encodeURIComponent(t("Explain this question and the answer: ","Bu sualı və cavabı izah et: ")+question.prompt)}>{t("Ask AI Tutor","AI müəllimdən soruş")}</Link></div>}
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="session-footer">
        {(isExam||feedback)&&index>0&&<button className="btn secondary" onClick={()=>move(index-1)} disabled={busy}><ArrowLeft size={16}/>{t("Previous","Əvvəlki")}</button>}
        {!isExam&&!feedback&&rules.skip&&<button className="btn secondary" disabled={busy} onClick={()=>check(true)}>{t("Skip","Keç")}</button>}
        {!isExam&&!feedback?<button className="btn primary" disabled={!hasInput||busy} onClick={()=>check()}><Check size={16}/>{busy?t("Checking…","Yoxlanılır…"):t("Check answer","Cavabı yoxla")}</button>:
          <button className="btn primary" disabled={busy||(!rules.skip&&!hasInput&&!feedback)} onClick={()=>index<questions.length-1?move(index+1):isExam?confirm(t("Submit this exam now?","İmtahanı indi təhvil verirsən?"))&&void submit():void submit()}>{busy?t("Scoring…","Hesablanır…"):index<questions.length-1?t("Next question","Növbəti sual"):t("Finish test","Testi bitir")}<ArrowRight size={16}/></button>}
      </div>
    </article><aside className="panel quiz-side"><h3>{t("Question navigator","Sual naviqasiyası")}</h3><div className="navigator">{questions.map((item,i)=><button key={item.id} aria-label={t("Question ","Sual ")+(i+1)} aria-current={i===index?"step":undefined} className={(i===index?"current ":"")+((answers[item.id]||values[item.id]?.some(Boolean))?"answered ":"")+(marked.includes(item.id)?"flagged":"")} disabled={busy||(!isExam&&i>index&&!answers[item.id])} onClick={()=>move(i)}>{i+1}</button>)}</div></aside></div>
  </>;
}

function Results({t,result,attempts,retry,settings,weak}:{t:Translate;result:Attempt;attempts:Attempt[];retry?:()=>void;settings:()=>void;weak:()=>void}) {
  const [review,setReview]=useState(false);
  const correct=result.answers.filter((item)=>item.score===1&&!item.skipped).length;
  const skipped=result.answers.filter((item)=>item.skipped).length;
  const total=result.answers.length;
  const final=Math.round(result.answers.reduce((sum,item)=>sum+item.score,0)/Math.max(1,total)*100);
  const subject=result.answers[0]?.question.materialId;
  const previous=[...attempts].reverse().find((item)=>item.id!==result.id&&item.answers.some((answer)=>answer.question.materialId===subject));
  const types=[...new Set(result.answers.map((item)=>item.question.type))];
  return <><PageTitle title={t("Test results","Test nəticələri")} caption={t("Review your answers and choose what to study next.","Cavablarına bax və növbəti məşqini seç.")}/>
    <div className="panel result-hero"><div><span className="tile-icon"><Target size={26}/></span><h2>{final}%</h2><p>{t("Final score","Yekun bal")}</p></div><div className="result-meta">
      <div><b>{accuracy(result.answers)}%</b>{t("Accuracy","Dəqiqlik")}</div><div><b>{correct}/{total}</b>{t("Fully correct","Tam düzgün")}</div>
      <div><b>{total-correct-skipped}</b>{t("Incorrect or partial","Səhv və ya qismən düzgün")}</div><div><b>{skipped}</b>{t("Skipped","Keçilmiş")}</div>
      <div><b>{result.seconds}s</b>{t("Study time","Məşq müddəti")}</div><div><b>{Math.round(result.answers.reduce((sum,a)=>sum+a.seconds,0)/Math.max(1,total))}s</b>{t("Average response time","Orta cavab müddəti")}</div>
      {previous&&<div><b>{accuracy(previous.answers)}%</b>{t("Previous accuracy","Əvvəlki dəqiqlik")}</div>}
    </div></div>
    <div className="panel stack"><h3>{t("By question type","Sual növünə görə")}</h3>{types.map((type)=>{const value=accuracy(result.answers.filter((item)=>item.question.type===type));return <div key={type}><div className="progress-line"><span>{t(...kindLabels[type])}</span><b>{value}%</b></div><div className="progress-track"><i style={{width:value+"%"}}/></div></div>;})}</div>
    <div className="actions">
      <button className="btn primary" onClick={()=>setReview(!review)}>{t("Review answers","Cavablara bax")}</button>
      {retry&&<button className="btn secondary" onClick={retry}>{t("Retry test","Testi təkrarla")}</button>}
      <button className="btn secondary" onClick={weak}>{t("Practice mistakes","Səhvlərlə məşq et")}</button>
      <button className="btn secondary" onClick={settings}>{t("New test","Yeni test")}</button>
      {subject&&<Link className="btn secondary" href={"/tutor?material="+subject}>{t("Ask AI Tutor","AI müəllimdən soruş")}</Link>}
      <Link className="btn secondary" href="/dashboard">{t("Dashboard","İdarə paneli")}</Link>
    </div>
    {review&&<div className="stack">{result.answers.map((answer)=><article className="panel" key={answer.question.id}><b><Rich text={answer.question.prompt}/></b><p>{t("Your answer","Cavabın")} · {answer.value.join(" · ")||"—"}</p><p>{t("Reference answer","İstinad cavabı")} · {answer.question.answer.join(" · ")}</p><Rich text={answer.feedback??answer.question.explanation}/><small className="muted">{answer.question.source}</small></article>)}</div>}
  </>;
}
