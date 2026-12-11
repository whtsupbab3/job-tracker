"use server";

// Each action checks the session itself (via db.ts): actions are public POST endpoints.

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { cvVersionName, isReachedStage, isStatus, type Status } from "@/lib/constants";
import {
  deleteApplicationRow,
  deleteCvRow,
  importApplications,
  insertApplication,
  setStatusRow,
  updateApplicationRow,
  type ApplicationInput,
} from "@/lib/db";
import { isRealFile, saveCv } from "@/lib/files";
import { csvToApplications, normalizeDate } from "@/lib/csv";

export type FormState = { error?: string; message?: string } | undefined;

function text(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  return typeof v === "string" && v.trim() ? v.trim() : null;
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

  // CV: keep/choose an existing one, upload a new one, or none.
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
    // A new application defaults to today; an edit keeps a blank date blank.
    applied_on: appliedOn ?? (!text(fd, "id") && status !== "Wishlist" ? new Date().toISOString().slice(0, 10) : null),
    term: text(fd, "term"),
    location: text(fd, "location"),
    notes: text(fd, "notes"),
    cv_id: cvId,
    reached: (() => {
      const r = text(fd, "reached");
      return isReachedStage(r) ? r : null;
    })(),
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
  redirect(id ? `/applications/${id}?saved=1` : "/");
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
    await importApplications(rows);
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
