import Dexie, {type Table} from "dexie";
import { z } from "zod";
import { conceptSchema, questionSchema, id, type Attempt, type Material, type Review, type Quiz, type Card, type Message } from "./learning";

type Original = {id: string; name: string; blob: Blob};
export type Group = {id: string; name: string; materials: string[]};
export type Profile = {id: string; name: string; goal: string; interests: string; style: string};

class RecallixDB extends Dexie {
  materials!: Table<Material, string>;
  originals!: Table<Original, string>;
  attempts!: Table<Attempt, string>;
  reviews!: Table<Review, string>;
  quizzes!: Table<Quiz, string>;
  cards!: Table<Card, string>;
  messages!: Table<Message, string>;
  folders!: Table<Group, string>;
  collections!: Table<Group, string>;
  profiles!: Table<Profile, string>;

  constructor() {
    super("recallix");
    this.version(1).stores({
      materials: "id, createdAt, folder, category", originals: "id", attempts: "id, date",
      reviews: "id, materialId, conceptId, due, date", quizzes: "id, date",
      cards: "id, materialId, conceptId", messages: "id, materialId, date",
      folders: "id, &name", collections: "id, &name", profiles: "id",
    });
  }
}

export const db = new RecallixDB();
export const preferences = ["lang", "theme", "onboarded", "goal", "testSize"] as const;
const recordId = z.string().min(1).max(160);
const storedQuestion = z.object({id: recordId, materialId: recordId}).and(questionSchema);
const group = z.object({id: recordId, name: z.string().min(1), materials: z.array(recordId)});
const backupSchema = z.object({
  version: z.literal(1),
  settings: z.partialRecord(z.enum(preferences), z.string().max(240)).optional().catch(undefined),
  materials: z.array(z.object({
    id: recordId, title: z.string(), language: z.string(), summary: z.string(), format: z.string(),
    concepts: z.array(conceptSchema.extend({id: recordId})), category: z.string(), folder: z.string(),
    favorite: z.boolean(), createdAt: z.number(), content: z.string(), demo: z.boolean().optional(),
  })),
  originals: z.array(z.object({id: recordId, name: z.string(), type: z.string()})),
  attempts: z.array(z.object({
    id: recordId, date: z.number(), seconds: z.number().nonnegative(), mode: z.enum(["practice", "exam"]),
    answers: z.array(z.object({question: storedQuestion, value: z.array(z.string()), score: z.number().min(0).max(1),
      seconds: z.number().nonnegative(), hinted: z.boolean(), skipped: z.boolean(), feedback: z.string().optional(), date: z.number().optional()})),
  })),
  quizzes: z.array(z.object({id: recordId, date: z.number(), questions: z.array(storedQuestion)})),
  cards: z.array(z.object({id: recordId, materialId: recordId, conceptId: recordId, front: z.string(), back: z.string(), favorite: z.boolean()})),
  reviews: z.array(z.object({id: recordId, materialId: recordId, conceptId: recordId, due: z.number(), interval: z.number().nonnegative(), date: z.number(), rating: z.enum(["again", "hard", "good", "easy"])})),
  messages: z.array(z.object({id: recordId, materialId: recordId, date: z.number(), role: z.enum(["user", "assistant"]), text: z.string()})),
  folders: z.array(group),
  collections: z.array(group),
  profiles: z.array(z.object({id: recordId, name: z.string(), goal: z.string(), interests: z.string(), style: z.string()})),
});

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportBackup() {
  const {default: JSZip} = await import("jszip");
  const zip = new JSZip();
  const data = await db.transaction("r", db.tables, async () => ({
    version: 1,
    settings: Object.fromEntries(preferences.flatMap((key) => {
      const value = localStorage.getItem("recallix:" + key);
      return value === null ? [] : [[key, value]];
    })),
    ...Object.fromEntries(await Promise.all(db.tables.map(async (table) => [table.name, await table.toArray()]))),
  }));
  const originals = (data as unknown as {originals: Original[]}).originals;
  for (const original of originals) {
    zip.file("files/" + encodeURIComponent(original.id), await original.blob.arrayBuffer());
  }
  const manifest = {...data, originals: originals.map(({id, name, blob}) => ({id, name, type: blob.type}))};
  zip.file("recallix.json", JSON.stringify(manifest));
  download(await zip.generateAsync({type:"blob", compression:"DEFLATE"}), "Recallix-backup.zip");
}

export async function importBackup(file: File, replace: boolean) {
  if (file.size > 100 * 1024 * 1024) throw new Error("Backup exceeds 100 MB.");
  const {default: JSZip} = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const manifest = zip.file("recallix.json");
  if (!manifest) throw new Error("Recallix backup manifest missing.");
  const data = backupSchema.parse(JSON.parse(await manifest.async("string")));
  const originals = await Promise.all(data.originals.map(async (original) => {
    const entry = zip.file("files/" + encodeURIComponent(original.id));
    if (!entry) throw new Error("A source file is missing from the archive.");
    return {id: original.id, name: original.name, blob: new Blob([await entry.async("arraybuffer")], {type: original.type})};
  }));
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      const rows = table.name === "originals" ? originals : data[table.name as keyof typeof data];
      if (!Array.isArray(rows)) throw new Error("Invalid backup table.");
      if (replace) {
        await table.clear();
        await table.bulkPut(rows);
        continue;
      }
      const existing = new Set(await table.toCollection().primaryKeys());
      const names = table.name === "folders" || table.name === "collections" ?
        new Set((await table.toArray()).map((row) => row.name)) : new Set<string>();
      for (const row of rows) {
        if (existing.has(row.id) || ("name" in row && names.has(row.name))) continue;
        await table.add(row);
        existing.add(row.id);
        if ((table.name === "folders" || table.name === "collections") && "name" in row) names.add(row.name);
      }
    }
  });
  if (replace && data.settings) {
    for (const key of preferences) {
      const value = data.settings[key];
      if (value === undefined) localStorage.removeItem("recallix:" + key);
      else localStorage.setItem("recallix:" + key, value);
    }
  }
}

export async function saveMaterials(entries: {material: Material; file?: File}[]) {
  await db.transaction("rw", db.materials, db.originals, async () => {
    for (const {material, file} of entries) {
      await db.materials.add(material);
      if (file) await db.originals.add({id: material.id, name: file.name, blob: file});
    }
  });
}

export async function duplicateMaterial(material: Material, title: string) {
  await db.transaction("rw", db.materials, db.originals, async () => {
    const newId = id();
    await db.materials.add({...material, id: newId, title, createdAt: Date.now(), concepts: material.concepts.map((item) => ({...item,id:id()}))});
    const original = await db.originals.get(material.id);
    if (original) await db.originals.add({...original, id:newId});
  });
}

export async function removeMaterial(materialId: string) {
  await db.transaction("rw", db.tables, async () => {
    await db.materials.delete(materialId);
    await db.originals.delete(materialId);
    await db.cards.where("materialId").equals(materialId).delete();
    await db.reviews.where("materialId").equals(materialId).delete();
    await db.messages.where("materialId").equals(materialId).delete();
    await db.collections.toCollection().modify((group) => {
      group.materials = group.materials.filter((item) => item !== materialId);
    });
    await db.quizzes.toCollection().filter((quiz) => quiz.questions.some((q) => q.materialId === materialId)).delete();
    for (const attempt of await db.attempts.toArray()) {
      const answers = attempt.answers.filter((a) => a.question.materialId !== materialId);
      if (!answers.length) await db.attempts.delete(attempt.id);
      else if (answers.length !== attempt.answers.length) {
        await db.attempts.update(attempt.id, {answers, seconds: answers.reduce((total, a) => total + a.seconds, 0)});
      }
    }
  });
}
