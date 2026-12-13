"use server";

// Each action checks the session itself (via db.ts): actions are public POST endpoints.

import { revalidatePath } from "next/cache";
import { currentUser, requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { cvVersionName, isReachedStage, isStatus, type Status } from "@/lib/constants";
import {
  deleteApplicationRow,
  deleteCvRow,
  deleteFolderRow,
  importApplications,
  insertApplication,
  insertFolder,
  moveApplicationsRow,
  renameFolderRow,
  setStatusRow,
  updateApplicationRow,
  type ApplicationInput,
} from "@/lib/db";
import { isRealFile, saveCv } from "@/lib/files";
import { csvToApplications, normalizeDate } from "@/lib/csv";
import { scrapePosting, type PostingInfo } from "@/lib/scrape";

export type FormState = { error?: string; message?: string } | undefined;

function text(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function folderId(fd: FormData): number | null {
  const v = text(fd, "folder_id");
  return v && /^\d+$/.test(v) ? Number(v) : null;
}

function folderName(fd: FormData): string {
  const name = text(fd, "name")?.replace(/\s+/g, " ");
  if (!name) throw new Error("Give the folder a name.");
  if (name.length > 60) throw new Error("Keep folder names under 60 characters.");
  return name;
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong.";
}

async function readApplication(fd: FormData): Promise<ApplicationInput> {
  const company = text(fd, "company");
  if (!company) throw new Error("Company is required.");

  const status = text(fd, "status") ?? "Applied";
  if (!isStatus(status)) throw new Error("Unknown status.");

  const url = text(fd, "job_url");
  if (url && !/^https?:\/\//i.test(url)) throw new Error("Job link must start with http:// or https://");

  const rawDate = text(fd, "applied_on");
  const appliedOn = rawDate ? normalizeDate(rawDate) : null;
  if (rawDate && !appliedOn) throw new Error("Applied-on date is not a valid date.");

  let cvId: number | null = null;
  const cvChoice = text(fd, "cv_choice") ?? "none";
  if (cvChoice === "upload") {
    const file = fd.get("cv_file");
    if (!isRealFile(file)) throw new Error("Choose a CV file to upload, or pick another CV option.");
    const label =
      text(fd, "cv_label") ??
      cvVersionName(company, appliedOn ?? new Date().toISOString().slice(0, 10), text(fd, "position") ?? "");
    cvId = await saveCv(file, label);
  } else if (/^\d+$/.test(cvChoice)) {
    cvId = Number(cvChoice);
  }

  return {
    company,
    position: text(fd, "position") ?? "",
    job_url: url,
    status,
    next_step: text(fd, "next_step"),
    applied_on: appliedOn ?? (!text(fd, "id") && status !== "Wishlist" ? new Date().toISOString().slice(0, 10) : null),
    term: text(fd, "term"),
    location: text(fd, "location"),
    notes: text(fd, "notes"),
    cv_id: cvId,
    reached: (() => {
      const r = text(fd, "reached");
      return isReachedStage(r) ? r : null;
    })(),
    folder_id: folderId(fd),
  };
}

export async function saveApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = text(fd, "id");
  try {
    const input = await readApplication(fd);
    if (id) await updateApplicationRow(Number(id), input);
    else await insertApplication(input);
  } catch (err) {
    return { error: errorMessage(err) };
  }
  revalidatePath("/", "layout");
  const folder = folderId(fd);
  redirect(id ? `/applications/${id}?saved=1` : folder ? `/?folder=${folder}` : "/");
}

export async function changeStatus(id: number, status: Status) {
  await requireUser();
  if (!isStatus(status)) throw new Error("Unknown status.");
  await setStatusRow(id, status);
  revalidatePath("/", "layout");
}

export async function deleteApplication(id: number) {
  await requireUser();
  await deleteApplicationRow(id);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function uploadCv(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const file = fd.get("cv_file");
  if (!isRealFile(file)) return { error: "Choose a file first." };
  try {
    await saveCv(file, text(fd, "cv_label") ?? "");
  } catch (err) {
    return { error: errorMessage(err) };
  }
  revalidatePath("/", "layout");
  return { message: `Uploaded ${file.name}.` };
}

export async function deleteCv(id: number) {
  await requireUser();
  await deleteCvRow(id);
  revalidatePath("/", "layout");
}

export async function importCsv(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  try {
    const file = fd.get("csv_file");
    if (!isRealFile(file)) return { error: "Choose a CSV file." };
    if (!/\.csv$/i.test(file.name)) return { error: "Only .csv files can be imported." };
    if (file.size > 5 * 1024 * 1024) return { error: "That CSV is over 5 MB." };

    const { rows, skipped, unknownStatuses } = csvToApplications(await file.text());
    if (rows.length === 0) return { error: "No rows with a company name were found." };
    const folder = folderId(fd);
    await importApplications(rows.map((r) => ({ ...r, folder_id: folder })));
    revalidatePath("/", "layout");

    const notes = [
      `Imported ${rows.length} application${rows.length === 1 ? "" : "s"}.`,
      skipped ? `Skipped ${skipped} row${skipped === 1 ? "" : "s"} without a company.` : "",
      unknownStatuses.length ? `Unrecognised statuses set to Applied: ${unknownStatuses.join(", ")}.` : "",
    ];
    return { message: notes.filter(Boolean).join(" ") };
  } catch (err) {
    return { error: errorMessage(err) };
  }
}

export async function createFolder(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  let id: number;
  try {
    id = await insertFolder(folderName(fd));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  revalidatePath("/", "layout");
  redirect(`/?folder=${id}`);
}

export async function renameFolder(id: number, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  try {
    await renameFolderRow(id, folderName(fd));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  revalidatePath("/", "layout");
  return { message: "Renamed." };
}

export async function deleteFolder(id: number) {
  await requireUser();
  await deleteFolderRow(id);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function moveToFolder(ids: number[], folder: number | null | { name: string }): Promise<FormState> {
  await requireUser();
  try {
    if (!Array.isArray(ids) || !ids.every(Number.isSafeInteger)) throw new Error("Nothing selected.");
    let target: number | null;
    if (folder !== null && typeof folder === "object") {
      const fd = new FormData();
      fd.set("name", folder.name);
      target = await insertFolder(folderName(fd));
    } else {
      if (folder !== null && !Number.isSafeInteger(folder)) throw new Error("Folder not found.");
      target = folder;
    }
    await moveApplicationsRow(ids, target);
  } catch (err) {
    return { error: errorMessage(err) };
  }
  revalidatePath("/", "layout");
  return { message: `Moved ${ids.length} application${ids.length === 1 ? "" : "s"}.` };
}

const lookups = new Map<string, number[]>();

export async function lookupPosting(url: string): Promise<PostingInfo> {
  try {
    const user = await currentUser();
    if (!user) return {};
    const now = Date.now();
    const recent = (lookups.get(user) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 20) return {};
    lookups.set(user, [...recent, now]);
    const parsed = new URL(String(url));
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return {};
    return await scrapePosting(parsed.href);
  } catch {
    return {};
  }
}
