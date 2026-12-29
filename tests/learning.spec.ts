import { expect,test } from "@playwright/test";
import { localGrade,mastery,schedule,type Answer,type Question } from "../lib/learning";

const reference:Question={id:"q",materialId:"m",conceptId:"c",type:"translation",prompt:"Translate книга",options:[],
  answer:["book"],alternatives:["a book"],explanation:"книга = book",hint:"A written work",difficulty:"easy",source:"Sample"};

test("deterministic grading accepts normalized answers and partial matching",()=>{
  expect(localGrade(reference,["  A BOOK! "])).toBe(1);
  expect(localGrade({...reference,type:"match",answer:["a","b","c"]},["a","c","b"])).toBeCloseTo(1/3);
  expect(localGrade({...reference,type:"select",answer:["a","b"]},["a","a"])).toBe(0.5);
  expect(localGrade({...reference,type:"calculation",answer:["1.5"]},["1,50"])).toBe(1);
});

test("mastery requires repeated evidence and reviews are rescheduled",()=>{
  const answer:Answer={question:reference,value:["book"],score:1,seconds:8,hinted:false,skipped:false};
  expect(mastery([answer],"c")).toBeLessThan(90);
  expect(mastery([{...answer,hinted:true}],"c")).toBeLessThan(mastery([answer],"c"));
  const first=schedule("m","c","good",undefined,10000);
  const easy=schedule("m","c","easy",first,20000);
  const again=schedule("m","c","again",easy,20000);
  expect(easy.interval).toBeGreaterThan(first.interval);
  expect(again.due).toBeLessThan(easy.due);
});

test("AI quiz keeps valid questions from partial output and rejects invalid formats",async()=>{
  const {collectQuizQuestions}=await import("../lib/learning");
  const candidate={conceptId:"c",type:"multiple",prompt:"What is the meaning?",options:["book","car","house","tree"],answer:["book"],explanation:"The source says book.",difficulty:"easy",source:"Hallucinated source"};
  const input={concepts:[{id:"c",term:"книга",meaning:"book",source:"Actual source",topic:"Vocabulary"}],types:["multiple"] as const,count:3,hasImage:false,difficulty:"easy" as const};
  const settings={...input,types:[...input.types]};
  const first=collectQuizQuestions({questions:[candidate,{...candidate,prompt:"Bad options",options:["book","car"]},{...candidate,prompt:"Wrong ID",conceptId:"other"},{...candidate,prompt:"What is the meaning?"}]},settings);
  expect(first).toHaveLength(1);
  expect(first[0].source).toBe("Actual source");
  const next=collectQuizQuestions({questions:[{...candidate,prompt:"What is the meaning?"},{...candidate,prompt:"Choose the translation",answer:"book"},{...candidate,prompt:"Identify the word"}]},settings,first);
  expect(next).toHaveLength(2);
  expect(next[0].answer).toEqual(["book"]);
  expect(collectQuizQuestions({questions:[{...candidate,prompt:"Wrong type",type:"boolean",options:["True","False"],answer:["True"]}]},settings)).toEqual([]);
});
