import type { z } from "zod";
import type { analysisSchema, questionSchema } from "./learning";

export type Language = "az"|"en";
export type Translate = (en:string,az:string) => string;
export type OutputLanguage = Language|"ru"|"source";
export type Analysis = z.infer<typeof analysisSchema>;

const reasons:Record<string,[string,string]> = {
  AI_UNCONFIGURED:["Gemini is not configured. The demo and manual study tools are available.","Gemini konfiqurasiya edilməyib. Demo və əl ilə hazırlanan məşqlər əlçatandır."],
  AI_CONFIG:["Check the Gemini model and server credential.","Gemini modelini və serverdəki API açarını yoxlayın."],
  AI_OUTPUT:["Gemini could not produce a valid result. Try a shorter input or another question format.","Gemini uyğun nəticə yarada bilmədi. Daha qısa mətn və ya başqa sual formatı sınayın."],
  AI_TIMEOUT:["The AI request timed out. Try again with less material.","AI sorğusunun vaxtı bitdi. Daha az materialla yenidən sınayın."],
  RATE_LIMIT:["Request limit reached. Try again in a minute.","Sorğu limiti dolub. Bir dəqiqə sonra yenidən sınayın."],
  INVALID_REQUEST:["Check the material and settings before trying again.","Yenidən sınamazdan əvvəl materialı və seçimləri yoxlayın."],
  UNSUPPORTED_MEDIA:["The file content does not match its format.","Faylın məzmunu onun formatına uyğun gəlmir."],
  TOO_LARGE:["This file is too large for AI analysis.","Fayl AI analizi üçün çox böyükdür."],
};

type Results = {
  analyze:Analysis;
  quiz:{questions:z.infer<typeof questionSchema>[]};
  grade:{score:number;feedback:string;certain:boolean};
  tutor:{answer:string;sources:string[]};
};

export class AIRequestError extends Error {
  constructor(message:string, readonly code:string, readonly status:number) {super(message);}
}

export async function ai<K extends keyof Results>(action:K, payload:object, t:Translate, signal?:AbortSignal):Promise<Results[K]> {
  const response = await fetch("/api/ai",{
    method:"POST",headers:{"Content-Type":"application/json"},
    signal,body:JSON.stringify({action,...payload}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const pair = reasons[data.error] ?? (response.status===429 ? reasons.RATE_LIMIT : ["Could not reach Gemini. Try again.","Gemini-yə qoşulmaq mümkün olmadı. Yenidən sınayın."]);
    throw new AIRequestError(t(...pair),typeof data.error === "string" ? data.error : "",response.status);
  }
  return data as Results[K];
}

export function explain(error:unknown,t:Translate) {
  return error instanceof Error && error.message ? error.message : t("Something went wrong. Try again.","Xəta baş verdi. Yenidən sınayın.");
}
