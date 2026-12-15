"use client";
import Link from "next/link";
import { ArrowDown, ArrowRight, BookOpen, Brain, ChartNoAxesColumnIncreasing, ChevronRight, FileUp, Layers3, Play, Shield, Sparkles, Target } from "lucide-react";
import { Brand, Theme, logoPreview, usePreferences } from "./ui";

export function Landing() {
  const {t,language,dark,changeLanguage,changeTheme}=usePreferences();
  const steps=[
    [FileUp,t("Add your material","Materialını əlavə et"),t("Drop in a document, image, spreadsheet, or your own notes.","Sənədi, şəkli, cədvəli və ya qeydlərini əlavə et.")],
    [Sparkles,t("Review the concepts","Anlayışları nəzərdən keçir"),t("Check what Gemini found and edit anything before you study.","Gemini-nin çıxardığı anlayışları yoxla və məşqdən əvvəl redaktə et.")],
    [Target,t("Recall what you know","Bildiklərini xatırla"),t("Use quizzes, flashcards, and timed exams to check your knowledge.","Test, yaddaş kartı və vaxtlı imtahanlarla biliyini yoxla.")],
    [ChartNoAxesColumnIncreasing,t("Practice the hard parts","Çətin mövzuları təkrarla"),t("Find weak concepts and revisit them on a schedule.","Çətin anlayışları müəyyən et və plan üzrə təkrarla.")],
  ] as const;
  return <div className="landing">
    <header className="site-header"><div className="site-shell topbar">
      <Brand/><nav aria-label={t("Site navigation","Sayt naviqasiyası")}><a href="#features">{t("Features","İmkanlar")}</a><a href="#how">{t("How it works","Necə işləyir")}</a><a href="#about">{t("About","Haqqında")}</a></nav>
      <div className="actions"><button className="icon-btn language" onClick={()=>changeLanguage(language==="en"?"az":"en")} aria-label={t("Change language","Dili dəyiş")}>{language.toUpperCase()}</button><Theme dark={dark} onClick={changeTheme} t={t}/><Link className="btn primary top-cta" href="/dashboard">{t("Get started","Başla")}<ChevronRight size={16}/></Link></div>
    </div></header>
    <main id="main">
      <section className="hero site-shell"><div className="hero-copy">
        <div className="hint-pill"><Sparkles size={14}/>{t("Your AI study workspace","AI öyrənmə məkanın")}</div>
        <h1>{t("Learn smarter.","Daha ağıllı öyrən.")}<br/><em>{t("Remember longer.","Daha uzun yadda saxla.")}</em></h1>
        <p>{t("Turn any learning material into personalized quizzes, flashcards, and adaptive learning experiences with AI.","Öyrənmə materiallarını AI ilə fərdi testlərə, yaddaş kartlarına və səviyyənə uyğun məşqlərə çevir.")}</p>
        <div className="actions"><Link className="btn primary large" href="/dashboard">{t("Start learning","Öyrənməyə başla")}<ArrowRight size={18}/></Link><Link className="btn secondary large" href="/demo"><Play size={16}/>{t("Explore demo","Demoya bax")}</Link></div>
        <a className="skip-link" href="#how"><ArrowDown size={16}/>{t("See how it works","Necə işlədiyinə bax")}</a>
      </div>{logoPreview(t)}</section>
      <section className="format-band"><div className="site-shell format-inner"><span><FileUp size={18}/>{t("Formats you can study from","Dəstəklənən fayllar")}</span><div>{["PDF","DOCX","PPTX","XLSX","CSV","TXT","MD","JPG","PNG","WEBP"].map((item)=><b key={item}>{item}</b>)}</div></div></section>
      <section className="site-shell landing-section" id="how"><h2>{t("From your notes to active recall","Qeydlərdən aktiv xatırlamaya")}</h2><div className="step-grid">{steps.map(([Icon,title,description])=><article className="info-card" key={title}><span className="tile-icon"><Icon size={22}/></span><h3>{title}</h3><p>{description}</p></article>)}</div></section>
      <section className="site-shell landing-section feature-section" id="features"><h2>{t("A study mode for every goal","Hər məqsədə uyğun məşq rejimi")}</h2>
        <div className="feature-grid">
          <article className="info-card"><span className="tile-icon"><Target size={24}/></span><h3>{t("Practice & exams","Məşq və imtahan")}</h3><p>{t("Learn with immediate feedback or simulate a timed exam.","Ani geribildirimlə öyrən və ya vaxtlı imtahanı sına.")}</p><Link href="/practice">{t("Open practice","Məşqə keç")}<ChevronRight size={16}/></Link></article>
          <article className="info-card"><span className="tile-icon"><Layers3 size={24}/></span><h3>{t("Flashcards & reviews","Yaddaş kartları və təkrar")}</h3><p>{t("Rate how well you remember a concept to schedule your next review.","Anlayışı nə qədər yaxşı xatırladığını qiymətləndir və növbəti təkrarı planlaşdır.")}</p><Link href="/flashcards">{t("Open flashcards","Kartlara keç")}<ChevronRight size={16}/></Link></article>
          <article className="info-card"><span className="tile-icon"><Brain size={24}/></span><h3>{t("AI tutor","AI müəllim")}</h3><p>{t("Ask questions about your materials and get explanations with source references.","Materialların haqqında sual ver, mənbəsi göstərilən izahlar al.")}</p><Link href="/tutor">{t("Open tutor","AI müəllimə keç")}<ChevronRight size={16}/></Link></article>
        </div>
      </section>
      <section className="site-shell landing-section about" id="about"><div><span className="tile-icon"><Shield size={22}/></span><h2>{t("A study space you can take with you","Öyrənmə məlumatlarını özünlə apar")}</h2><p>{t("Your library and progress live in this browser. Export a ZIP backup to move them to a different device.","Kitabxanan və nəticələrin bu brauzerdə saxlanılır. Başqa cihaza keçirmək üçün ZIP ehtiyat nüsxəsini endir.")}</p></div><div className="faq">
        <details><summary>{t("Do I need an account?","Hesab açmalıyam?")}</summary><p>{t("Open the dashboard and start studying. Manual practice and sample material work locally.","İdarəetmə səhifəsini açıb məşqə başla. Nümunə material və lokal məşqlər brauzerdə işləyir.")}</p></details>
        <details><summary>{t("What does Gemini receive?","Gemini hansı məlumatı alır?")}</summary><p>{t("When you choose an AI feature, the selected material, relevant context, or an answer are sent to Google Gemini for processing.","AI funksiyası seçildikdə material, əlaqəli kontekst və ya cavab emal üçün Google Gemini-yə göndərilir.")}</p></details>
        <details><summary>{t("Can I try it with a sample?","Nümunə ilə sınaqdan keçirə bilərəm?")}</summary><p>{t("Yes. The demo includes 20 everyday Russian words and practice based on that deck.","Bəli. Demoda gündəlik rus dilindən 20 söz və həmin sözlərə əsaslanan məşqlər var.")}</p></details>
      </div></section>
      <section className="site-shell final-landing"><BookOpen size={25}/><h2>{t("Ready to study your way?","Öz üsulunla öyrənməyə hazırsan?")}</h2><Link className="btn white" href="/dashboard">{t("Start learning","Öyrənməyə başla")}<ArrowRight size={17}/></Link></section>
    </main>
    <footer className="site-shell site-footer"><Brand/><span>Learn. Recall. Master.</span><Link href="/settings">{t("Privacy & settings","Məxfilik və parametrlər")}</Link></footer>
  </div>;
}
