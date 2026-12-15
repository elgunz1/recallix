"use client";
import Link from "next/link";
import { ArrowRight, AudioLines, BookOpen, ChevronDown, CircleCheck, Clock3, Files, GraduationCap, Layers3, Moon, Sparkles, Sun, Target } from "lucide-react";
import { useEffect, useState } from "react";
import type { Language, Translate } from "../lib/client";
import type { Kind } from "../lib/learning";
import katex from "katex";

export function usePreferences() {
  const [language,setLanguage] = useState<Language>("en");
  const [dark,setDark] = useState(false);
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    setLanguage(localStorage.getItem("recallix:lang")==="az"?"az":"en");
    setDark(localStorage.getItem("recallix:theme")==="dark");
    setReady(true);
  },[]);
  useEffect(()=>{
    if (!ready) return;
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  },[language,dark,ready]);
  const changeLanguage=(next:Language)=>{localStorage.setItem("recallix:lang",next);setLanguage(next);};
  const changeTheme=()=>{localStorage.setItem("recallix:theme",dark?"light":"dark");setDark(!dark);};
  const t:Translate=(en,az)=>language==="az"?az:en;
  return {language,dark,ready,t,changeLanguage,changeTheme};
}

export function Brand() {
  return <Link className="brand" href="/" aria-label="Recallix"><img width="36" height="36" src="/mark.svg" alt=""/><strong>Recallix<span>.</span></strong></Link>;
}
export function Theme({dark,onClick,t}:{dark:boolean;onClick:()=>void;t:Translate}) {
  return <button className="icon-btn" type="button" onClick={onClick} title={t("Theme","Mövzu")} aria-label={t("Toggle theme","Rəng mövzusunu dəyiş")}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button>;
}
export function Empty({title,text,action,icon:Icon=BookOpen}:{title:string;text:string;action?:React.ReactNode;icon?:typeof BookOpen}) {
  return <div className="empty"><span className="tile-icon"><Icon size={23}/></span><h3>{title}</h3><p>{text}</p>{action}</div>;
}
export function PageTitle({title,caption,actions}:{title:string;caption:string;actions?:React.ReactNode}) {
  return <header className="page-title"><div><h1>{title}</h1><p>{caption}</p></div>{actions && <div className="actions">{actions}</div>}</header>;
}
export function Rich({text}:{text:string}) {
  return <div className="rich">{text.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/gu).map((part,index)=>{
    if (part.startsWith("$") && part.endsWith("$") && part.length>2) {
      const display=part.startsWith("$$");
      const value=part.slice(display?2:1,display?-2:-1);
      return <span key={index} dangerouslySetInnerHTML={{__html:katex.renderToString(value,{displayMode:display,throwOnError:false,trust:false,maxExpand:100,maxSize:10})}}/>;
    }
    return <span key={index}>{part}</span>;
  })}</div>;
}
export function languagePrompt(t:Translate) {
  return <><option value="source">{t("Material language","Materialın dili")}</option><option value="en">English</option><option value="az">Azərbaycan dili</option><option value="ru">Русский</option></>;
}
export const kindLabels:Record<Kind,[string,string]> = {
 multiple:["Multiple choice","Tək seçim"],select:["Multiple select","Çoxlu seçim"],boolean:["True / False","Doğru / Yanlış"],
 blank:["Fill in the blank","Boşluğu doldur"],match:["Matching","Uyğunlaşdırma"],written:["Written answer","Yazılı cavab"],
 translation:["Translation","Tərcümə"],sentence:["Sentence building","Cümlə qurma"],ordering:["Ordering","Sıralama"],
 image:["Image question","Şəkilli sual"],listening:["Listening","Dinləmə"],speaking:["Speaking","Danışıq"],
 code:["Coding","Kodlaşdırma"],calculation:["Calculation","Hesablama"],
};
export function logoPreview(t:Translate) {
  return <div className="product-frame">
    <div className="product-top"><div className="traffic"><i/><i/><i/></div><span>recallix / {t("practice","məşq")}</span><span/></div>
    <div className="product-inner">
      <div className="product-aside"><img src="/mark.svg" width="26" height="26" alt=""/><BookOpen/><Target className="selected-icon"/><Layers3/><GraduationCap/></div>
      <div className="product-main"><div className="preview-meta"><span><Sparkles size={13}/>{t("Active recall","Aktiv xatırlama")}</span><span><Clock3 size={12}/> 02:41</span></div>
        <div className="progress-track"><i style={{width:"50%"}}/></div>
        <div className="question-preview"><small>{t("QUESTION 03 OF 06","SUAL 03 / 06")}</small><h2>{t("What does «спасибо» mean?","«спасибо» nə deməkdir?")}</h2>
          <div className="preview-option"><b>A</b>{t("Good morning","Sabahın xeyir")}</div>
          <div className="preview-option correct"><b>B</b>{t("Thank you","Təşəkkür edirəm")}<CircleCheck size={17}/></div>
          <div className="preview-option"><b>C</b>{t("See you later","Hələlik")}</div>
        </div>
        <div className="preview-bottom"><span><AudioLines size={15}/>{t("Russian essentials","Rus dilinin əsas sözləri")}</span><span>{t("Next","Növbəti")} <ArrowRight size={14}/></span></div>
      </div>
    </div>
    <div className="preview-chip"><span><Files size={17}/></span><div><b>{t("Your materials","Materialların")}</b><small>PDF · DOCX · PNG</small></div><ChevronDown size={14}/></div>
  </div>;
}
