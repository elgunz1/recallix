export const extensions = ["pdf","docx","pptx","xlsx","csv","txt","md","markdown","jpg","jpeg","png","webp"];
export const fileLimit = 12 * 1024 * 1024;
export type Media = {mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"; data: string};
export const uploadAccept = extensions.map((extension) => "." + extension).join(",");

export function encodeMedia(file: Blob, mime: Media["mime"]): Promise<Media> {
  if (file.size > 4 * 1024 * 1024) throw new Error("Images and scanned PDFs must be 4 MB or smaller.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.onload = () => resolve({mime, data: String(reader.result).split(",")[1]});
    reader.readAsDataURL(file);
  });
}

export function splitText(value: string, length = 27_000) {
  const points = Array.from(value);
  const chunks: string[] = [];
  let start = 0;
  while (start < points.length) {
    let end = Math.min(start + length, points.length);
    if (end < points.length) {
      let split = end;
      while (split > start + length * 0.75 && !/\s/u.test(points[split - 1])) split--;
      if (/\s/u.test(points[split - 1])) end = split;
    }
    chunks.push(points.slice(start, end).join(""));
    start = end;
  }
  return chunks;
}

export async function extract(file: File): Promise<{text: string; format: string; media?: Media}> {
  const format = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!extensions.includes(format) || !file.size || file.size > fileLimit) throw new Error("Unsupported file or file exceeds 12 MB.");
  if (["jpeg","jpg","png","webp"].includes(format)) {
    const mime = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
    return {text:"", format, media:await encodeMedia(file,mime)};
  }
  if (["txt","md","markdown","csv"].includes(format)) return {text: await file.text(), format};
  const bytes = await file.arrayBuffer();
  if (format === "docx") {
    const {extractRawText} = await import("mammoth");
    return {text:(await extractRawText({arrayBuffer:bytes})).value, format};
  }
  if (format === "xlsx") {
    const {default: readWorkbook} = await import("read-excel-file/browser");
    const sheets = await readWorkbook(file);
    const lines = sheets.flatMap(({sheet,data}) => [
      "## " + sheet,
      ...data.map((row) => row.map((cell) => cell instanceof Date ? cell.toISOString() : String(cell ?? "")).join(" | ")),
    ]);
    return {text: lines.join("\n"), format};
  }
  if (format === "pptx") {
    const {default: JSZip} = await import("jszip");
    const zip = await JSZip.loadAsync(bytes);
    const slides = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/u.test(name)).sort((a,b) => a.localeCompare(b, undefined, {numeric:true}));
    const text = await Promise.all(slides.map(async (name, index) => {
      const xml = new DOMParser().parseFromString(await zip.files[name].async("string"),"text/xml");
      const paragraphs = Array.from(xml.getElementsByTagNameNS("http://schemas.openxmlformats.org/drawingml/2006/main", "p"));
      return "## Slide " + (index + 1) + "\n" + paragraphs.map((p) => Array.from(p.getElementsByTagNameNS("http://schemas.openxmlformats.org/drawingml/2006/main", "t")).map((node) => node.textContent).join("")).join("\n");
    }));
    return {text:text.join("\n\n"),format};
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({data:new Uint8Array(bytes)});
  try {
    const document = await task.promise;
    if (document.numPages > 200) throw new Error("PDFs are limited to 200 pages.");
    const pages: string[] = [];
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      const text = content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
      if (text) pages.push("## Page " + index + "\n" + text);
      page.cleanup();
    }
    return pages.length ? {text:pages.join("\n\n"),format}
      : {text:"",format,media:await encodeMedia(file,"application/pdf")};
  } finally { await task.destroy(); }
}
