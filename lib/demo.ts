import {id,normalize,shuffle,type Concept,type Kind,type Material,type Question,type Difficulty} from "./learning";
import type {Translate} from "./client";

export const demoId="recallix-russian-starter";
const vocabulary = [
  ["привет","salam","hello"],["спасибо","təşəkkür edirəm","thank you"],["пожалуйста","zəhmət olmasa","please"],
  ["книга","kitab","book"],["вода","su","water"],["дом","ev","house"],["город","şəhər","city"],
  ["время","vaxt","time"],["друг","dost","friend"],["утро","səhər","morning"],["вечер","axşam","evening"],
  ["школа","məktəb","school"],["окно","pəncərə","window"],["улица","küçə","street"],["семья","ailə","family"],
  ["учиться","öyrənmək","to study"],["читать","oxumaq","to read"],["писать","yazmaq","to write"],
  ["говорить","danışmaq","to speak"],["слушать","qulaq asmaq","to listen"],
];

export function demoMaterial(t:Translate):Material {
  return {id:demoId,title:t("Russian essentials","Rus dilinin əsas sözləri"), language:"ru",
    summary:t("A sample deck of 20 everyday Russian words with their meanings.","Gündəlik rus dilindən 20 söz və onların mənalarından ibarət nümunə material."),
    concepts:vocabulary.map(([term,az,en],index)=>({id:"demo-"+index,term,meaning:t(en,az),
      source:t("Recallix sample deck","Recallix nümunə materialı"),topic:t("Everyday vocabulary","Gündəlik sözlər")})),
    format:"demo",category:t("Languages","Dillər"),folder:"",favorite:false,createdAt:Date.now(),content:"",demo:true};
}

export function isVocabulary(concept:Concept) {
  return concept.term.split(/\s+/u).length <= 4 && concept.meaning.split(/\s+/u).length <= 7;
}

export function localQuestions(material:Material, available:Concept[], count:number, selected:Kind[], difficulty:Difficulty,t:Translate) {
  const questions:Question[] = [];
  const picked = [...available];
  for (let index=0; index<count && picked.length; index++) {
    const concept = picked[index%picked.length];
    const type = selected[(index+Math.floor(index/picked.length))%selected.length] ?? "written";
    const reverse = type==="translation" && (index%2===1 || difficulty==="hard" || difficulty==="expert");
    const answer = reverse ? concept.term : concept.meaning;
    const term = reverse ? concept.meaning : concept.term;
    const distractors = shuffle([...new Map(material.concepts.filter((c)=>normalize(c.meaning)!==normalize(concept.meaning)).map((c)=>[normalize(c.meaning),c])).values()]);
    const base = {id:id(),materialId:material.id,conceptId:concept.id,difficulty,source:concept.source,
      alternatives:[],options:[],answer:[answer],hint:t("Think of the paired term on the card.","Kartdakı uyğun sözü xatırla."),
      explanation:concept.term + " → " + concept.meaning};
    if (type==="multiple" && distractors.length>=3) {
      questions.push({...base,type,prompt:t("What does “"+term+"” mean?","“"+term+"” nə deməkdir?"),
        options:shuffle([answer,...distractors.slice(0,3).map((item)=>item.meaning)])});
    } else if (type==="boolean" && distractors.length) {
      const correct = index%2===0;
      const options = [t("True","Doğru"),t("False","Yanlış")];
      questions.push({...base,type,prompt:concept.term+" → "+(correct?concept.meaning:distractors[0].meaning),
        options,answer:[options[correct?0:1]]});
    } else if (type==="match" && distractors.length>=2) {
      const rows=[concept,...distractors.slice(0,2)];
      const values=rows.map((item)=>item.meaning);
      questions.push({...base,type,prompt:t("Match the meanings in this order","Mənaları bu sıraya uyğun seç")+"\n"+rows.map((item,i)=>(i+1)+". "+item.term).join("\n"),options:shuffle(values),answer:values});
    } else if (type==="listening") {
      questions.push({...base,type,prompt:t("Listen and enter the meaning.","Dinlə və mənasını yaz."),audio:term});
    } else {
      const writtenType=type==="translation"||type==="blank"||type==="speaking"?type:"written";
      questions.push({...base,type:writtenType,prompt:writtenType==="translation"?t("Translate “"+term+"”.","“"+term+"” ifadəsini tərcümə et."):t("Recall the answer for “"+term+"”.","“"+term+"” üçün cavabı yaz.")});
    }
  }
  return questions;
}
