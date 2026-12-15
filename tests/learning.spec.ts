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
