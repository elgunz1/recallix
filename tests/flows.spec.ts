import {expect,test,type Page} from "@playwright/test";

test.beforeEach(async({page})=>{
  page.on("dialog",(dialog)=>{void dialog.accept();});
});
async function button(page:Page,name:string){await page.getByRole("button",{name,exact:true}).click();}

test("sample quiz persists and feeds flashcard scheduling",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",(error)=>errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading",{level:1})).toContainText("Learn smarter.");
  await page.getByRole("link",{name:"Explore demo"}).click();
  await button(page,"Start demo");
  await expect(page.getByLabel("Question count")).toBeVisible();
  await page.getByLabel("Question count").fill("1");
  await page.getByLabel("Test format").selectOption("single");
  await page.getByRole("radio",{name:"Written answer"}).check();
  await button(page,"Start test");
  await page.getByLabel("Your answer").fill("incorrect example");
  await button(page,"Check answer");
  await expect(page.getByText("Incorrect",{exact:true})).toBeVisible();
  await button(page,"Finish test");
  await expect(page.getByRole("heading",{name:"Test results"})).toBeVisible();
  await page.goto("/progress");
  await expect(page.getByRole("heading",{name:"My progress"})).toBeVisible();
  await button(page,"Review mistakes");
  await expect(page.getByText("incorrect example")).toBeVisible();
  await page.goto("/flashcards");
  await button(page,"Create from material");
  await page.getByRole("button",{name:/Recall the answer/}).click();
  await button(page,"Good");
  await page.getByLabel("Filter cards").selectOption("due");
  await expect(page.getByText("1 / 19 cards")).toBeVisible();
  expect(errors).toEqual([]);
});

test("local upload, exam, backup and restore",async({page})=>{
  await page.goto("/library");
  await page.locator("header.page-title").getByRole("button",{name:"Add material"}).click();
  await page.locator('input[type="file"]').setInputFiles({name:"Study words.txt",mimeType:"text/plain",buffer:Buffer.from("книга = kitab\nдом = ev\nвода = su\nгород = şəhər")});
  await button(page,"Add manually");
  await expect(page.getByRole("heading",{name:"Review material"})).toBeVisible();
  await expect(page.getByLabel("Term").first()).toHaveValue("книга");
  await button(page,"Save material");
  await expect(page.getByRole("button",{name:"Study words"})).toBeVisible();
  await page.goto("/exam");
  await page.getByLabel("Question count").fill("1");
  await page.getByLabel("Generation").selectOption("manual");
  await page.getByLabel("Test format").selectOption("single");
  await page.getByRole("radio",{name:"Written answer"}).check();
  await button(page,"Start test");
  await expect(page.getByRole("heading",{name:"Exam session"})).toBeVisible();
  await page.getByLabel("Your answer").fill("sample response");
  await expect(page.getByRole("button",{name:"Check answer"})).toHaveCount(0);
  await button(page,"Submit exam");
  await expect(page.getByRole("heading",{name:"Test results"})).toBeVisible();
  await page.goto("/settings");
  const downloadPromise=page.waitForEvent("download");
  await button(page,"Export all data");
  const file=await downloadPromise;
  expect(file.suggestedFilename()).toBe("Recallix-backup.zip");
  const path=await file.path();
  await button(page,"Clear local data");
  await expect(page.getByRole("heading",{name:"Settings",exact:true})).toBeVisible();
  await page.getByLabel("Recallix backup ZIP").setInputFiles(path);
  await button(page,"Import backup");
  await expect(page.getByText("Backup imported.")).toBeVisible();
  await page.goto("/library");
  await button(page,"Study words");
  await button(page,"Source");
  await expect(page.getByText("книга = kitab",{exact:false})).toBeVisible();
  await expect(page.getByRole("button",{name:"Original file"})).toBeVisible();
});

test("mobile navigation, Azerbaijani and dark mode",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/dashboard");
  await button(page,"Skip");
  await button(page,"Change language");
  await expect(page.getByRole("heading",{name:"Öyrənmə panelin"})).toBeVisible();
  await button(page,"Rəng mövzusunu dəyiş");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await button(page,"Menyunu aç");
  await page.getByRole("link",{name:"Kitabxanam",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Kitabxanam"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Gemini route validates inputs and surfaces missing configuration",async({request})=>{
  const invalid=await request.post("/api/ai",{data:{action:"analyze",title:"Demo",text:"sample",language:"xyz"}});
  expect(invalid.status()).toBe(400);
  const response=await request.post("/api/ai",{data:{action:"analyze",title:"Demo",text:"книга = book",language:"en"}});
  if(!process.env.GEMINI_API_KEY){
    expect(response.status()).toBe(503);
    expect(await response.json()).toEqual({error:"AI_UNCONFIGURED"});
  }
  expect((await request.get("/admin")).status()).toBe(404);
});

test("AI quiz retries invalid and short batches without losing questions",async({page})=>{
  await page.goto("/library");
  await page.locator("header.page-title").getByRole("button",{name:"Add material"}).click();
  await page.locator('input[type="file"]').setInputFiles({name:"Test words.txt",mimeType:"text/plain",buffer:Buffer.from("книга = kitab\nдом = ev\nвода = su\nгород = şəhər")});
  await button(page,"Add manually");
  await button(page,"Save material");
  let calls=0;
  const prompts:string[]=[];
  await page.route("**/api/ai",async route=>{
    const body=route.request().postDataJSON();
    if(body.action!=="quiz"){await route.fallback();return;}
    calls++;
    if(calls===1){await route.fulfill({status:422,json:{error:"AI_OUTPUT"}});return;}
    expect(body.count).toBeLessThanOrEqual(4);
    const q=body.concepts[0];
    const prompt="Question "+calls;
    prompts.push(prompt);
    await route.fulfill({status:200,json:{questions:[{conceptId:q.id,type:"multiple",prompt,options:[q.meaning,"a","b","c"],answer:[q.meaning],alternatives:[],hint:"",difficulty:"easy",source:q.source,explanation:q.meaning}]}});
  });
  await page.goto("/practice");
  await page.getByLabel("Question count").fill("3");
  await page.getByLabel("Test format").selectOption("single");
  await page.getByRole("radio",{name:"Multiple choice"}).check();
  await page.getByLabel("Send selected concepts and written answers to Gemini.").check();
  await button(page,"Start test");
  await expect(page.getByRole("heading",{name:"Practice session"})).toBeVisible();
  expect(calls).toBe(4);
  expect(prompts).toHaveLength(3);
});
