import { isReachedStage, normalizeStatus, type Status } from "./constants";
import type { ApplicationInput } from "./db";

/** RFC 4180-style CSV parser. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const COLUMN_ALIASES: Record<keyof Omit<ApplicationInput, "cv_id" | "folder_id">, string[]> = {
  company: ["company", "employer", "organization"],
  position: ["position", "role", "title", "job title", "job"],
  job_url: ["link", "url", "job link", "job url", "posting", "posting url"],
  status: ["status", "stage", "state"],
  next_step: ["next step", "next steps", "next", "todo"],
  applied_on: ["applied on", "applied", "date applied", "applied date", "date"],
  term: ["term", "season", "cycle"],
  location: ["location", "city", "where"],
  notes: ["notes", "note", "comments"],
  reached: ["got as far as", "furthest stage", "stage reached", "reached", "rejected after"],
};

/** 2026-9-21 | 2026-09-21 | 9/21/2026 → YYYY-MM-DD, else null. */
export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

export type ImportResult = { rows: ApplicationInput[]; skipped: number; unknownStatuses: string[] };

/** Maps rows below the first header row with a "Company" column. */
export function csvToApplications(text: string): ImportResult {
  const table = parseCsv(text);
  const headerIdx = table.findIndex((r) => r.some((c) => COLUMN_ALIASES.company.includes(c.trim().toLowerCase())));
  if (headerIdx === -1) throw new Error('No header row with a "Company" column was found.');

  const header = table[headerIdx].map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(
    Object.entries(COLUMN_ALIASES).map(([key, aliases]) => [key, header.findIndex((h) => aliases.includes(h))]),
  ) as Record<keyof typeof COLUMN_ALIASES, number>;

  const rows: ApplicationInput[] = [];
  const unknown = new Set<string>();
  let skipped = 0;

  for (const r of table.slice(headerIdx + 1)) {
    const val = (key: keyof typeof COLUMN_ALIASES) => (col[key] >= 0 ? (r[col[key]] ?? "").trim() : "");
    const company = val("company");
    if (!company) {
      if (r.some((c) => c.trim())) skipped++;
      continue;
    }
    const rawStatus = val("status");
    let status: Status = normalizeStatus(rawStatus) ?? "Applied";
    if (rawStatus && !normalizeStatus(rawStatus)) unknown.add(rawStatus);
    const url = val("job_url");
    const appliedOn = normalizeDate(val("applied_on"));
    if (!rawStatus && !appliedOn) status = "Wishlist";

    rows.push({
      company,
      position: val("position"),
      job_url: /^https?:\/\//i.test(url) ? url : null,
      status,
      next_step: val("next_step") || null,
      applied_on: appliedOn,
      term: val("term") || null,
      location: val("location") || null,
      notes: val("notes") || null,
      cv_id: null,
      folder_id: null,
      reached: (() => {
        const r = normalizeStatus(val("reached"));
        return isReachedStage(r) ? r : null;
      })(),
    });
  }
  return { rows, skipped, unknownStatuses: [...unknown] };
}
