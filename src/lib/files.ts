import path from "node:path";
import { CV_MAX_BYTES } from "./constants";
import { insertCv } from "./db";

const ALLOWED: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function isRealFile(v: FormDataEntryValue | null): v is File {
  return typeof v === "object" && v !== null && v.size > 0;
}

/** Validates and stores a CV; returns its id. Throws user-facing errors. */
export async function saveCv(file: File, label: string): Promise<number> {
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED[ext]) throw new Error("CV must be a PDF, DOC or DOCX file.");
  if (file.size > CV_MAX_BYTES) throw new Error("CV must be 10 MB or smaller.");

  return insertCv({
    label: label.trim() || path.basename(file.name, ext),
    original_name: file.name,
    mime: ALLOWED[ext],
    size: file.size,
    data: Buffer.from(await file.arrayBuffer()),
  });
}
