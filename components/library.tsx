"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDownToLine, BookOpen, FileText, FileUp, FolderPlus, Grid2X2, List, Plus, Search, Star, Trash2, X } from "lucide-react";
import { ai,explain,type OutputLanguage,type Translate } from "../lib/client";
import { extract,extensions,splitText,uploadAccept } from "../lib/extract";
import { id,mastery,type Attempt,type Concept,type Material } from "../lib/learning";
import { db,download,duplicateMaterial,removeMaterial,saveMaterials } from "../lib/store";
import { Empty,PageTitle,Rich,languagePrompt } from "./ui";
import { demoMaterial } from "../lib/demo";

type Draft={material:Material;file?:File};
export function Upload({t,onClose,onSaved}:{t:Translate;onClose:()=>void;onSaved:()=>void}) {
  const [files,setFiles]=useState<File[]>([]);
  const [text,setText]=useState("");
  const [title,setTitle]=useState("");
  const [category,setCategory]=useState("");
  const [folder,setFolder]=useState("");
  const [language,setLanguage]=useState<OutputLanguage>("source");
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [stage,setStage]=useState("");
  const [error,setError]=useState("");
  const [over,setOver]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const controller=useRef<AbortController|null>(null);
  const folders=useLiveQuery(()=>db.folders.toArray(),[],[]);
  useEffect(()=>{dialog.current?.showModal();return()=>controller.current?.abort();},[]);

  function addFiles(incoming:File[]) {
    const next=[...files,...incoming];
    if (next.length>5) {setError(t("Add up to five files at a time.","Bir dəfəyə ən çox beş fayl əlavə et."));return;}
    setFiles(next);
    setError("");
  }

  async function analyze(manual:boolean) {
    setError("");
    if (!text.trim() && !files.length) {setError(t("Add a file or paste text.","Fayl əlavə et və ya mətn yaz."));return;}
    if (!manual && !consent) {setError(t("Confirm sending the selected material to Gemini.","Seçilmiş materialın Gemini-yə göndərilməsini təsdiqlə."));return;}
    setBusy(true);
    const request=new AbortController();
    controller.current=request;
    try {
      const entries:(File|undefined)[]=[...files,...(text.trim()?[undefined]:[])];
      const next:Draft[]=[];
      for (const [index,file] of entries.entries()) {
        request.signal.throwIfAborted();
        setStage(t("Extracting content","Məzmun çıxarılır")+" · "+(index+1)+"/"+entries.length);
        const source=file?await extract(file):{text,format:"text",media:undefined};
        const name=(title.trim() && (entries.length===1 || !file) ? title.trim() : file?.name.replace(/\.[^.]+$/u,"")) || t("Untitled material","Adsız material");
        const chunks=splitText(source.text.trim());
        if (chunks.length>10) throw new Error(t("Split this material into smaller files (up to 270,000 characters per material).","Materialı daha kiçik fayllara böl (material başına ən çox 270 000 simvol)."));
        let concepts:Concept[]=[];
        let summary="";
        let materialLanguage=language==="source"?"und":language;
        if (!manual) {
          const sources=chunks.length?chunks:[""];
          const seen=new Set<string>();
          for (const [part,segment] of sources.entries()) {
            setStage(t("Analyzing part","Hissə analiz edilir")+" "+(part+1)+"/"+sources.length);
            const result=await ai("analyze",{title:name,text:segment,language,media:source.media},t,request.signal);
            summary += (summary?"\n\n":"")+result.summary;
            if (part===0) materialLanguage=result.language;
            for (const concept of result.concepts) {
              const key=(concept.term+"\n"+concept.meaning).toLowerCase();
              if (!seen.has(key)) {seen.add(key);concepts.push({...concept,id:id()});}
            }
          }
        } else {
          concepts=source.text.split(/\r?\n/u).flatMap((line)=>{
            const match=line.match(/^(.+?)\s*(?:=|\t|\||\s[—–-]\s)\s*(.+)$/u);
            return match?[{id:id(),term:match[1].trim(),meaning:match[2].trim(),topic:category||t("General","Ümumi"),source:name}]:[];
          }).slice(0,500);
        }
        next.push({file,material:{id:id(),title:name,content:source.text,format:source.format,summary,language:materialLanguage,
          concepts,category:category.trim(),folder,favorite:false,createdAt:Date.now()}});
      }
      setStage("");setDrafts(next);
    } catch (problem) {
      if (!request.signal.aborted) setError(explain(problem,t));
    } finally {setBusy(false);controller.current=null;}
  }

  async function commit() {
    if (drafts.some(({material})=>!material.title.trim() || material.concepts.some((concept)=>!concept.term.trim()||!concept.meaning.trim()))) {
      setError(t("Complete both sides of every concept and give each material a name.","Hər anlayışın hər iki tərəfini doldur və materiallara ad ver."));return;
    }
    setBusy(true);
    try {await saveMaterials(drafts);onSaved();}
    catch(problem){setError(explain(problem,t));setBusy(false);}
  }

  return <dialog ref={dialog} className="dialog" onCancel={(event)=>{event.preventDefault();onClose();}}>
    <header><div><h2>{drafts.length?t("Review material","Materialı yoxla"):t("Add study material","Öyrənmə materialı əlavə et")}</h2><p>{drafts.length?t("Edit the extracted facts before saving.","Saxlamazdan əvvəl çıxarılmış məlumatı redaktə et."):t("Upload documents, images, or paste your notes.","Sənəd və şəkillər yüklə və ya qeydlərini əlavə et.")}</p></div><button className="icon-btn" aria-label={t("Close","Bağla")} onClick={onClose}><X size={21}/></button></header>
    <div className="dialog-body">
      {!drafts.length?<><input type="file" ref={input} accept={uploadAccept} multiple hidden onChange={(event)=>{addFiles(Array.from(event.target.files??[]));event.target.value="";}}/>
      <button className={"drop "+(over?"dragging":"")} onClick={()=>input.current?.click()} disabled={busy} onDragOver={(event)=>{event.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)} onDrop={(event)=>{event.preventDefault();setOver(false);if(!busy)addFiles(Array.from(event.dataTransfer.files));}}>
        <span className="tile-icon"><FileUp size={22}/></span><b>{t("Drop files here or browse","Faylları bura çək və ya seç")}</b><small>{extensions.filter((value)=>!["markdown","jpeg"].includes(value)).join(" · ").toUpperCase()}</small><small>{t("12 MB per file · 4 MB for AI images and scanned PDFs","Fayl başına 12 MB · AI şəkilləri və skan PDF üçün 4 MB")}</small>
      </button>
      {files.map((file,index)=><div className="file-row" key={file.name+index}><FileText size={17}/><span>{file.name}</span><button disabled={busy} className="icon-btn" aria-label={t("Remove file","Faylı çıxar")} onClick={()=>setFiles(files.filter((_,i)=>i!==index))}><X size={16}/></button></div>)}
      <label>{t("Or paste text","Və ya mətn əlavə et")}<textarea rows={4} value={text} onChange={(event)=>setText(event.target.value)} placeholder={t("For manual practice, one term = meaning per line","Lokal məşq üçün hər sətirdə termin = məna yaz")}/></label>
      <div className="form-grid"><label>{t("Material name","Materialın adı")}<input maxLength={180} value={title} onChange={(event)=>setTitle(event.target.value)}/></label>
        <label>{t("Category","Kateqoriya")}<input value={category} maxLength={100} onChange={(event)=>setCategory(event.target.value)}/></label>
        <label>{t("Folder","Qovluq")}<select value={folder} onChange={(event)=>setFolder(event.target.value)}><option value="">{t("No folder","Qovluqsuz")}</option>{folders.map((item)=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>{t("Analysis language","Analiz dili")}<select value={language} onChange={(event)=>setLanguage(event.target.value as OutputLanguage)}>{languagePrompt(t)}</select></label></div>
      <label className="check"><input type="checkbox" checked={consent} onChange={(event)=>setConsent(event.target.checked)}/>{t("Allow sending this material to Google Gemini for analysis.","Bu materialın analiz üçün Google Gemini-yə göndərilməsinə razıyam.")}</label>
      </>:drafts.map(({material},index)=>{
        const edit=(patch:Partial<Material>)=>setDrafts(drafts.map((draft,i)=>i===index?{...draft,material:{...material,...patch}}:draft));
        return <div className="preview-edit" key={material.id}><label>{t("Name","Ad")}<input value={material.title} onChange={(event)=>edit({title:event.target.value})}/></label>
        <label>{t("Summary","Xülasə")}<textarea value={material.summary} onChange={(event)=>edit({summary:event.target.value})}/></label>
        <p className="muted">{material.concepts.length} {t("concepts","anlayış")}</p>
        <div className="concept-editor">{material.concepts.map((concept)=><div key={concept.id}>
          <input aria-label={t("Term","Termin")} value={concept.term} onChange={(event)=>edit({concepts:material.concepts.map((item)=>item.id===concept.id?{...item,term:event.target.value}:item)})}/>
          <textarea aria-label={t("Meaning","Məna")} rows={1} value={concept.meaning} onChange={(event)=>edit({concepts:material.concepts.map((item)=>item.id===concept.id?{...item,meaning:event.target.value}:item)})}/>
          <button className="icon-btn" aria-label={t("Delete concept","Anlayışı sil")} onClick={()=>edit({concepts:material.concepts.filter((item)=>item.id!==concept.id)})}><Trash2 size={16}/></button>
        </div>)}</div>
        <button className="btn secondary" onClick={()=>edit({concepts:[...material.concepts,{id:id(),term:"",meaning:"",topic:material.category||t("General","Ümumi"),source:material.title}]})}><Plus size={16}/>{t("Add concept","Anlayış əlavə et")}</button>
        </div>;
      })}
      {error&&<p className="error" role="alert">{error}</p>}{busy&&stage&&<p role="status">{stage}</p>}
    </div>
    <footer>{drafts.length?<><button className="btn secondary" onClick={()=>setDrafts([])}>{t("Back","Geri")}</button><button className="btn primary" onClick={commit} disabled={busy}>{t("Save material","Materialı saxla")}</button></>:<>
      <button className="btn secondary" onClick={()=>busy?controller.current?.abort():analyze(true)}>{busy?t("Cancel","Dayandır"):t("Add manually","Əl ilə əlavə et")}</button>
      <button className="btn primary" onClick={()=>analyze(false)} disabled={busy}>{t("Analyze with Gemini","Gemini ilə analiz et")}</button>
    </>}</footer>
  </dialog>;
}

export function Library({t,materials,attempts,upload,notice}:{t:Translate;materials:Material[];attempts:Attempt[];upload:()=>void;notice:(message:string)=>void}) {
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("all");
  const [sort,setSort]=useState("new");
  const [list,setList]=useState(false);
  const [selected,setSelected]=useState("");
  const [tab,setTab]=useState("concepts");
  const [edit,setEdit]=useState<Material|null>(null);
  const [group,setGroup]=useState<"folders"|"collections"|null>(null);
  const [groupName,setGroupName]=useState("");
  const [members,setMembers]=useState<string[]>([]);
  const folders=useLiveQuery(()=>db.folders.toArray(),[],[]);
  const collections=useLiveQuery(()=>db.collections.toArray(),[],[]);
  const opened=materials.find((item)=>item.id===selected);
  const answers=attempts.flatMap((item)=>item.answers);
  const quizzes=useLiveQuery(async()=>opened?db.quizzes.filter((item)=>item.questions.some((q)=>q.materialId===opened.id)).toArray():[],[opened?.id],[]);
  const original=useLiveQuery(async()=>opened?db.originals.get(opened.id):undefined,[opened?.id]);
  const resulting=materials.filter((item)=>{
    const haveQuery=(item.title+" "+item.category+" "+item.format).toLowerCase().includes(query.trim().toLowerCase());
    return haveQuery && (filter==="all" || (filter==="stars"&&item.favorite) || item.folder===filter || collections.find((g)=>g.id===filter)?.materials.includes(item.id));
  }).sort((a,b)=>sort==="name"?a.title.localeCompare(b.title):sort==="old"?a.createdAt-b.createdAt:b.createdAt-a.createdAt);
  const safe=async (action:()=>Promise<unknown>)=>{try{await action();}catch(problem){notice(explain(problem,t));}};
  const addDemo=()=>safe(async()=>{const sample=demoMaterial(t);await db.materials.put(sample);setSelected(sample.id);});
  function masteryPercent(material:Material) {
    return Math.round(material.concepts.reduce((sum,concept)=>sum+mastery(answers,concept.id),0)/Math.max(1,material.concepts.length));
  }
  if(opened) return <>
    <PageTitle title={opened.title} caption={[opened.format.toUpperCase(),opened.category,opened.language].filter(Boolean).join(" · ")} actions={<>
      <button className="btn secondary" onClick={()=>{setSelected("");setEdit(null);}}>{t("Back to library","Kitabxanaya qayıt")}</button>
      <Link className="btn primary" href={"/practice?material="+opened.id}>{t("Start practice","Məşqə başla")}</Link></>}/>
    <div className="panel">
      <div className="actions"><button className="btn secondary" onClick={()=>setEdit({...opened})}>{t("Edit material","Materialı redaktə et")}</button>
        <button className="btn secondary" onClick={()=>safe(()=>duplicateMaterial(opened,opened.title+t(" (copy)"," (surət)")))}>{t("Duplicate","Surətini yarat")}</button>
        <button className="btn secondary" onClick={()=>safe(()=>db.materials.update(opened.id,{favorite:!opened.favorite}))}><Star size={16} fill={opened.favorite?"currentColor":"none"}/>{t("Favorite","Sevimli")}</button>
        <button className="btn danger" onClick={()=>{if(confirm(t("Delete this material and its study records?","Bu materialı və əlaqəli öyrənmə qeydlərini silmək istəyirsən?")))safe(async()=>{await removeMaterial(opened.id);setSelected("");});}}><Trash2 size={16}/>{t("Delete","Sil")}</button></div>
      {edit&&<form className="stack inline-edit" onSubmit={(event)=>{event.preventDefault();safe(async()=>{await db.materials.put(edit);setEdit(null);});}}>
        <div className="form-grid"><label>{t("Name","Ad")}<input required value={edit.title} onChange={(e)=>setEdit({...edit,title:e.target.value})}/></label>
          <label>{t("Category","Kateqoriya")}<input value={edit.category} onChange={(e)=>setEdit({...edit,category:e.target.value})}/></label>
          <label>{t("Folder","Qovluq")}<select value={edit.folder} onChange={(e)=>setEdit({...edit,folder:e.target.value})}><option value="">{t("No folder","Qovluqsuz")}</option>{folders.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
        <label>{t("Summary","Xülasə")}<textarea value={edit.summary} onChange={(e)=>setEdit({...edit,summary:e.target.value})}/></label>
        <div className="concept-editor">{edit.concepts.map((concept)=><div key={concept.id}><input aria-label={t("Term","Termin")} required value={concept.term} onChange={(e)=>setEdit({...edit,concepts:edit.concepts.map((c)=>c.id===concept.id?{...c,term:e.target.value}:c)})}/>
          <textarea aria-label={t("Meaning","Məna")} required value={concept.meaning} onChange={(e)=>setEdit({...edit,concepts:edit.concepts.map((c)=>c.id===concept.id?{...c,meaning:e.target.value}:c)})}/>
          <button className="icon-btn" aria-label={t("Delete concept","Anlayışı sil")} type="button" onClick={()=>setEdit({...edit,concepts:edit.concepts.filter((c)=>c.id!==concept.id)})}><Trash2 size={17}/></button></div>)}</div>
        <div className="actions"><button type="button" className="btn secondary" onClick={()=>setEdit({...edit,concepts:[...edit.concepts,{id:id(),term:"",meaning:"",topic:edit.category||t("General","Ümumi"),source:edit.title}]})}><Plus size={16}/>{t("Add concept","Anlayış əlavə et")}</button><button className="btn primary">{t("Save","Saxla")}</button><button className="btn secondary" type="button" onClick={()=>setEdit(null)}>{t("Cancel","Ləğv et")}</button></div>
      </form>}
      <div className="tabs">{[["concepts",t("Concepts","Anlayışlar")],["source",t("Source","Mənbə")],["history",t("Test history","Test tarixçəsi")]].map(([key,label])=><button className={tab===key?"active":""} onClick={()=>setTab(key)} key={key}>{label}</button>)}</div>
      {tab==="concepts"?<>
        {opened.summary&&<p className="muted">{opened.summary}</p>}<div className="progress-line"><span>{t("Mastery","Mənimsəmə")}</span><b>{masteryPercent(opened)}%</b></div><div className="progress-track"><i style={{width:masteryPercent(opened)+"%"}}/></div>
        <div className="rows">{opened.concepts.map((concept)=><div className="row" key={concept.id}><b>{concept.term}</b><span><Rich text={concept.meaning}/></span><small>{concept.topic}</small></div>)}</div></>:tab==="source"?<>
        {original&&<button className="btn secondary" onClick={()=>download(original.blob,original.name)}><ArrowDownToLine size={17}/>{t("Original file","Orijinal fayl")}</button>}
        <Rich text={opened.content||t("This material has no extracted source text.","Bu material üçün çıxarılmış mənbə mətni yoxdur.")}/></>:
        <><p>{quizzes.length} {t("generated tests","hazırlanmış test")}</p><div className="rows">{attempts.filter((record)=>record.answers.some((answer)=>answer.question.materialId===opened.id)).map((record)=><div className="row" key={record.id}><b>{record.mode==="exam"?t("Exam","İmtahan"):t("Practice","Məşq")}</b><span>{new Date(record.date).toLocaleString()}</span><span>{record.answers.filter((a)=>a.question.materialId===opened.id&&a.score===1).length} / {record.answers.filter((a)=>a.question.materialId===opened.id).length}</span></div>)}</div></>}
    </div></>;
  return <>
    <PageTitle title={t("My library","Kitabxanam")} caption={t("Organize your sources and turn them into study sessions.","Mənbələrini təşkil et və onlarla məşq et.")} actions={<button className="btn primary" onClick={upload}><Plus size={18}/>{t("Add material","Material əlavə et")}</button>}/>
    <div className="panel library-tools">
      <div className="actions grow"><label className="search"><Search size={17}/><input aria-label={t("Search materials","Material axtar")} value={query} onChange={(event)=>setQuery(event.target.value)} placeholder={t("Search materials…","Material axtar…")}/></label>
        <select aria-label={t("Filter materials","Materialları filtrlə")} value={filter} onChange={(event)=>setFilter(event.target.value)}><option value="all">{t("All materials","Bütün materiallar")}</option><option value="stars">{t("Favorites","Sevimlilər")}</option>{folders.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}{collections.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <select aria-label={t("Sort","Sırala")} value={sort} onChange={(event)=>setSort(event.target.value)}><option value="new">{t("Newest","Ən yeni")}</option><option value="old">{t("Oldest","Ən köhnə")}</option><option value="name">{t("Name","Ad")}</option></select>
        <button className="icon-btn" aria-label={list?t("Grid","Tor"):t("List","Siyahı")} onClick={()=>setList(!list)}>{list?<Grid2X2 size={18}/>:<List size={18}/>}</button>
      </div>
      <div className="actions"><button className="btn secondary" onClick={()=>{setGroup("folders");setGroupName("");}}><FolderPlus size={17}/>{t("Folder","Qovluq")}</button><button className="btn secondary" onClick={()=>{setGroup("collections");setGroupName("");setMembers([]);}}><Plus size={17}/>{t("Collection","Kolleksiya")}</button></div>
    </div>
    {group&&<form className="panel stack" onSubmit={(event)=>{event.preventDefault();safe(async()=>{await db[group].add({id:id(),name:groupName.trim(),materials:group==="collections"?members:[]});setGroup(null);});}}>
      <label>{group==="folders"?t("Folder name","Qovluğun adı"):t("Collection name","Kolleksiyanın adı")}<input required value={groupName} onChange={(event)=>setGroupName(event.target.value)}/></label>
      {group==="collections"&&materials.map((material)=><label className="check" key={material.id}><input type="checkbox" checked={members.includes(material.id)} onChange={()=>setMembers(members.includes(material.id)?members.filter((item)=>item!==material.id):[...members,material.id])}/>{material.title}</label>)}
      <div className="actions"><button className="btn primary" disabled={!groupName.trim()}>{t("Create","Yarat")}</button><button type="button" className="btn secondary" onClick={()=>setGroup(null)}>{t("Cancel","Ləğv et")}</button></div>
    </form>}
    {!resulting.length?<div className="panel"><Empty title={materials.length?t("No matching materials","Uyğun material tapılmadı"):t("Your library is empty","Kitabxanan boşdur")} text={materials.length?t("Try another search or filter.","Başqa axtarış və ya filtr sınayın."):t("Add your first material or open a sample vocabulary deck.","İlk materialını əlavə et və ya nümunə söz siyahısını aç.")} action={!materials.length&&<div className="actions"><button className="btn primary" onClick={upload}>{t("Add material","Material əlavə et")}</button><button className="btn secondary" onClick={addDemo}>{t("Open sample","Nümunəni aç")}</button></div>}/></div>:
      <div className={list?"material-list":"material-grid"}>{resulting.map((material)=><article className="panel material" key={material.id}>
        <div className="panel-head"><span className="tile-icon"><BookOpen size={20}/></span><button className="icon-btn" aria-label={t("Favorite","Sevimli")} onClick={()=>safe(()=>db.materials.update(material.id,{favorite:!material.favorite}))}><Star size={18} fill={material.favorite?"currentColor":"none"}/></button></div>
        <div><button className="text-btn material-name" onClick={()=>{setSelected(material.id);setTab("concepts");}}>{material.title}</button><p className="muted">{material.format.toUpperCase()} · {material.concepts.length} {t("concepts","anlayış")} · {new Date(material.createdAt).toLocaleDateString()}</p></div>
        <div className="progress-line"><span>{t("Mastery","Mənimsəmə")}</span><b>{masteryPercent(material)}%</b></div><div className="progress-track"><i style={{width:masteryPercent(material)+"%"}}/></div>
        <Link className="btn secondary" href={"/practice?material="+material.id}>{t("Continue learning","Öyrənməyə davam et")}</Link>
      </article>)}</div>}
  </>;
}
