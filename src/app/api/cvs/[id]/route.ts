import { currentUser } from "@/lib/auth";
import { getCvFile } from "@/lib/db";

/** Serves a CV: PDFs inline, Word files as downloads. */
export async function GET(_req: Request, ctx: RouteContext<"/api/cvs/[id]">) {
  if (!(await currentUser())) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });

  const cv = await getCvFile(Number(id));
  if (!cv) return new Response("Not found", { status: 404 });

  const disposition = cv.mime === "application/pdf" ? "inline" : "attachment";
  return new Response(new Uint8Array(cv.data), {
    headers: {
      "Content-Type": cv.mime,
      "Content-Length": String(cv.data.length),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(cv.original_name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
