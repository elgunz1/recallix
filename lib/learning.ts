import { z } from "zod";

export const conceptSchema = z.object({
  term: z.string().trim().min(1).max(300),
  meaning: z.string().trim().min(1).max(3000),
  topic: z.string().trim().min(1).max(160),
  source: z.string().trim().min(1).max(180),
});
export type Concept = z.infer<typeof conceptSchema> & {id: string};
export const analysisSchema = z.object({
  title: z.string().min(1).max(180),
  language: z.string().min(1).max(35),
  summary: z.string().min(1).max(4000),
  concepts: z.array(conceptSchema).min(1).max(100),
});
export const kinds = [
  "multiple", "select", "boolean", "blank", "match", "written", "translation", "sentence",
  "ordering", "image", "listening", "speaking", "code", "calculation",
] as const;
export type Kind = (typeof kinds)[number];
export const difficulties = ["easy", "medium", "hard", "expert"] as const;
export type Difficulty = (typeof difficulties)[number];
export const questionSchema = z.object({
  conceptId: z.string().min(1).max(100),
  type: z.enum(kinds),
  prompt: z.string().trim().min(1).max(2400),
  options: z.array(z.string().trim().min(1).max(300)).max(12),
  answer: z.array(z.string().trim().min(1).max(2000)).min(1).max(12),
  alternatives: z.array(z.string().trim().min(1).max(400)).max(10),
  explanation: z.string().trim().min(1).max(2400),
  hint: z.string().max(500),
  difficulty: z.enum(difficulties),
  source: z.string().min(1).max(180),
  audio: z.string().max(500).optional(),
}).superRefine((question, ctx) => {
  const options = question.options.map(normalize);
  const answers = question.answer.map(normalize);
  const invalidChoices = options.length !== new Set(options).size || answers.length !== new Set(answers).size;
  const allInOptions = answers.every((answer) => options.includes(answer));
  const invalidSingle = (question.type === "multiple" || question.type === "image") && (options.length !== 4 || answers.length !== 1 || !allInOptions);
  const invalidSelect = question.type === "select" && (options.length < 3 || answers.length < 2 || answers.length >= options.length || !allInOptions);
  const invalidSort = ["match", "sentence", "ordering"].includes(question.type) && (options.length < 2 || answers.length !== options.length || !allInOptions);
  const invalidBoolean = question.type === "boolean" && (options.length !== 2 || answers.length !== 1 || !allInOptions);
  if (invalidChoices || invalidSingle || invalidSelect || invalidSort || invalidBoolean || (question.type === "listening" && !question.audio)) {
    ctx.addIssue({code: "custom", message: "Invalid question format"});
  }
});
// Never discard an entire AI-generated quiz because one question has the wrong shape.
export function collectQuizQuestions(
  payload: unknown,
  input: {concepts: Concept[]; types: Kind[]; count: number; hasImage: boolean; difficulty: Difficulty | "adaptive"},
  existing: z.infer<typeof questionSchema>[] = [],
) {
  const result: z.infer<typeof questionSchema>[] = [];
  const questions = (payload && typeof payload === "object" && "questions" in payload) ? payload.questions : null;
  if (!Array.isArray(questions)) return result;
  const sources = new Map(input.concepts.map(c => [c.id,c.source]));
  const seen = new Set(existing.map(q => normalize(q.prompt)));
  for (const item of questions) {
    if (result.length + existing.length >= input.count) break;
    if (!item || typeof item !== "object" || typeof item.conceptId !== "string" || !sources.has(item.conceptId)) continue;
    const parsed = questionSchema.safeParse({
      ...item,
      // These are metadata from the request, not model claims. The actual source is authoritative.
      source: sources.get(item.conceptId),
      difficulty: item.difficulty ?? (input.difficulty === "adaptive" ? "medium" : input.difficulty),
      hint: item.hint ?? "",
      alternatives: item.alternatives ?? [],
      options: item.options ?? [],
      answer: typeof item.answer === "string" ? [item.answer] : item.answer,
    });
    if (!parsed.success) continue;
    const q = parsed.data;
    const key = normalize(q.prompt);
    if (!key || seen.has(key) || !input.types.includes(q.type) || (q.type === "image" && !input.hasImage)) continue;
    seen.add(key);
    result.push(q);
  }
  return result;
}

export type Question = z.infer<typeof questionSchema> & {id: string; materialId: string};
export type Material = {
  id: string; title: string; language: string; summary: string; concepts: Concept[]; format: string;
  category: string; folder: string; favorite: boolean; createdAt: number; content: string; demo?: boolean;
};
export type Answer = {
  question: Question; value: string[]; score: number; seconds: number; hinted: boolean;
  skipped: boolean; feedback?: string; date?: number;
};
export type Attempt = {id: string; mode: "practice" | "exam"; date: number; seconds: number; answers: Answer[]};
export type Rating = "again" | "hard" | "good" | "easy";
export type Review = {id: string; materialId: string; conceptId: string; due: number; interval: number; date: number; rating: Rating};
export type Card = {id: string; materialId: string; conceptId: string; front: string; back: string; favorite: boolean};
export type Quiz = {id: string; date: number; questions: Question[]};
export type Message = {id: string; materialId: string; role: "user" | "assistant"; text: string; date: number};

export const day = 86_400_000;
export function id() { return globalThis.crypto.randomUUID(); }

export function normalize(text: string) {
  return text.normalize("NFKC").toLocaleLowerCase("und").trim().replace(/[.!?。]+$/gu, "").trim().replace(/\s+/gu, " ");
}

export function localGrade(question: Question, values: string[]) {
  const actual = values.map(normalize);
  const expected = question.answer.map(normalize);
  if (["match", "sentence", "ordering"].includes(question.type)) {
    return expected.filter((item, index) => item === actual[index]).length / expected.length;
  }
  if (question.type === "select") {
    const unique = [...new Set(actual)];
    return Math.max(0, unique.reduce((value, item) => value + (expected.includes(item) ? 1 : -1), 0)) / expected.length;
  }
  if (question.type === "calculation") {
    const numeric = (value: string) => /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/u.test(value) ? Number(value.replace(",", ".")) : NaN;
    if (actual.length === 1 && expected.length === 1 && numeric(actual[0]) === numeric(expected[0])) return 1;
  }
  return actual.length === 1 && [...expected, ...question.alternatives.map(normalize)].includes(actual[0]) ? 1 : 0;
}

export function accuracy(answers: Answer[]) {
  const completed = answers.filter((answer) => !answer.skipped);
  return completed.length ? Math.round(completed.reduce((sum, answer) => sum + answer.score, 0) * 100 / completed.length) : 0;
}

export function mastery(answers: Answer[], conceptId: string, now = Date.now()) {
  const relevant = answers.filter((a) => !a.skipped && a.question.conceptId === conceptId).slice(-12);
  if (!relevant.length) return 0;
  const correct = relevant.filter((a) => a.score === 1 && !a.hinted);
  const diversity = new Set(correct.map((a) => a.question.type)).size;
  const proficiency = relevant.reduce((sum, a) => {
    const weight = 0.82 + difficulties.indexOf(a.question.difficulty) * 0.06;
    const recall = a.hinted ? 0.6 : 1;
    const pacing = a.seconds < 1 ? 0.9 : 1;
    return sum + a.score * weight * recall * pacing;
  }, 0) / relevant.length;
  const evidence = Math.min(1, (correct.length + diversity * 0.5) / 5);
  const lastSeen = relevant.at(-1)?.date;
  const daysSince = lastSeen === undefined ? 0 : Math.max(0, (now - lastSeen) / day);
  const freshness = Math.max(0.72, 1 - Math.max(0, daysSince - 7) * 0.004);
  return Math.min(diversity < 2 ? 89 : 100, Math.round((proficiency * 70 + evidence * 30) * freshness));
}

export function schedule(materialId: string, conceptId: string, rating: Rating, previous?: Review, date = Date.now()): Review {
  const last = previous?.interval ?? 0;
  const interval = rating === "again" ? 10 / 1440
    : rating === "hard" ? Math.max(1, last * 1.2)
      : rating === "good" ? Math.max(2, last * 2) : Math.max(4, last * 3);
  return {id: id(), materialId, conceptId, due: date + Math.min(365, interval) * day, interval, rating, date};
}

export function shuffle<T>(items: readonly T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
