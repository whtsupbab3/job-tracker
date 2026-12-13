import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

export type PostingInfo = { company?: string; position?: string; term?: string; location?: string };

const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;
const UA = "Mozilla/5.0 (compatible; JobTracker/1.0; link preview)";

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0)) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  const hex = v6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const [hi, lo] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
    return privateV4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  if (v6.startsWith("64:ff9b:") || v6.startsWith("::ffff:0:")) return true;
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

// Resolves and refuses private addresses at connect time, so redirects and DNS rebinding can't reach internal hosts.
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    if (!addresses.length || addresses.some((a) => isPrivate(a.address))) {
      return callback(new Error("Blocked address"), "", 4);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function get(url: URL, redirectsLeft = 3): Promise<{ body: string; url: URL; type: string }> {
  return new Promise((resolve, reject) => {
    if (url.protocol !== "https:" && url.protocol !== "http:") return reject(new Error("Unsupported link"));
    if (url.port && url.port !== "80" && url.port !== "443") return reject(new Error("Unsupported port"));
    if (url.username || url.password) return reject(new Error("Unsupported link"));
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && isPrivate(host)) return reject(new Error("Blocked address"));

    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        headers: { "User-Agent": UA, Accept: "text/html,application/json;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip, deflate, br" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error("Too many redirects"));
          return get(new URL(res.headers.location, url), redirectsLeft - 1).then(resolve, reject);
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${status}`));
        }
        const encoding = String(res.headers["content-encoding"] ?? "");
        const stream =
          encoding === "gzip" ? res.pipe(zlib.createGunzip()) :
          encoding === "deflate" ? res.pipe(zlib.createInflate()) :
          encoding === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new Error("Page too large"));
          } else chunks.push(chunk);
        });
        stream.on("end", () => resolve({ body: Buffer.concat(chunks).toString("utf8"), url, type: String(res.headers["content-type"] ?? "") }));
        stream.on("error", reject);
      },
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end();
  });
}

async function getJson(url: string): Promise<unknown> {
  const { body } = await get(new URL(url));
  return JSON.parse(body);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—" };

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

const clean = (s: unknown): string | undefined => {
  if (typeof s !== "string") return undefined;
  const v = decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return v && v.length <= 200 ? v : undefined;
};

function meta(html: string, key: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (name?.toLowerCase() === key) return clean(tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1]);
  }
  return undefined;
}

type JobLd = { title?: unknown; hiringOrganization?: unknown; description?: unknown; jobLocation?: unknown; jobLocationType?: unknown };

const field = (o: unknown, key: string): unknown => (o && typeof o === "object" ? (o as Record<string, unknown>)[key] : undefined);

function ldLocation(ld: JobLd): string | undefined {
  const place = Array.isArray(ld.jobLocation) ? ld.jobLocation[0] : ld.jobLocation;
  const address = field(place, "address");
  if (typeof address === "string") return clean(address);
  const country = field(address, "addressCountry");
  const parts = [field(address, "addressLocality"), field(address, "addressRegion"), typeof country === "string" ? country : field(country, "name")]
    .map(clean)
    .filter((p, i, all): p is string => !!p && all.indexOf(p) === i);
  if (parts.length) return parts.join(", ");
  const remote = Array.isArray(ld.jobLocationType) ? ld.jobLocationType.includes("TELECOMMUTE") : ld.jobLocationType === "TELECOMMUTE";
  return remote ? "Remote" : clean(field(place, "name"));
}

function findJobPosting(node: unknown): JobLd | undefined {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findJobPosting(item);
      if (hit) return hit;
    }
    return undefined;
  }
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) return obj as JobLd;
  return findJobPosting(obj["@graph"]);
}

function jsonLd(html: string): JobLd | undefined {
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const hit = findJobPosting(JSON.parse(m[1].trim()));
      if (hit) return hit;
    } catch {}
  }
  return undefined;
}

const SEASONS: Record<string, string> = { summer: "Summer", fall: "Fall", autumn: "Fall", winter: "Winter", spring: "Spring" };

const TERM_RE = /\b(?:(summer|fall|autumn|winter|spring)\s*[-–,]?\s*(?:20(\d{2})|'(\d{2}))|20(\d{2})\s*[-–]?\s*(summer|fall|autumn|winter|spring))\b/gi;
const GRADUATION = /(graduat|degree|class of|complet|enrolled|finish)[^.;\n]{0,60}$/i;

/** "Summer 2027"-style term; in body text, skips dates that are about graduating. */
export function findTerm(text: string | undefined, strict = false): string | undefined {
  if (!text) return undefined;
  for (const m of text.matchAll(TERM_RE)) {
    if (strict && GRADUATION.test(text.slice(Math.max(0, m.index - 80), m.index))) continue;
    const season = SEASONS[(m[1] ?? m[5]).toLowerCase()];
    return `${season} 20${m[2] ?? m[3] ?? m[4]}`;
  }
  return undefined;
}

const titleCase = (slug: string) =>
  slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Applicant-tracking systems: which one, the company slug and the job id. */
function ats(url: URL): { kind: string; slug: string; id?: string } | undefined {
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const slug = url.searchParams.get("for") ?? parts[0];
    const id = url.searchParams.get("gh_jid") ?? parts[parts.indexOf("jobs") + 1];
    return slug ? { kind: "greenhouse", slug, id: parts.includes("jobs") || url.searchParams.get("gh_jid") ? id : undefined } : undefined;
  }
  if (host === "jobs.lever.co" && parts[0]) return { kind: "lever", slug: parts[0], id: parts[1] };
  if (host === "jobs.ashbyhq.com" && parts[0]) return { kind: "ashby", slug: parts[0], id: parts[1] };
  const wd = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/);
  if (wd) return { kind: "workday", slug: wd[1] };
  if (host === "jobs.smartrecruiters.com" && parts[0]) return { kind: "smartrecruiters", slug: parts[0] };
  if (host === "apply.workable.com" && parts[0]) return { kind: "workable", slug: parts[0] };
  const sub = host.match(/^([a-z0-9-]+)\.(bamboohr\.com|recruitee\.com|breezy\.hr|teamtailor\.com|pinpointhq\.com)$/);
  if (sub) return { kind: sub[2], slug: sub[1] };
  return undefined;
}

/** "Position at Company", "Company - Position", "Position | Company Careers"… */
function splitTitle(title: string, hints: string[]): { company?: string; position?: string } {
  const gh = title.match(/^Job Application for (.+) at (.+)$/i);
  if (gh) return { position: gh[1].trim(), company: gh[2].trim() };
  const at = title.match(/^(.+?)\s+(?:at|@)\s+([^|–—-]+?)(?:\s*[|–—-].*)?$/i);
  if (at) return { position: at[1].trim(), company: at[2].trim() };

  const parts = title.split(/\s+[|–—-]\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return {};
  const strip = (p: string) => p.replace(/\s*(careers?|jobs?|job board|hiring)\s*$/i, "").trim();
  const hinted = parts.findIndex((p) => hints.some((h) => h && (norm(strip(p)) === norm(h) || norm(strip(p)).includes(norm(h)))));
  if (hinted >= 0) {
    const rest = parts.filter((_, i) => i !== hinted);
    return { company: strip(parts[hinted]), position: rest.find((p) => !/careers?|jobs?$/i.test(p)) };
  }
  return {};
}

export async function scrapePosting(raw: string): Promise<PostingInfo> {
  const url = new URL(raw);
  const known = ats(url);
  const info: PostingInfo = {};
  let description: string | undefined;

  try {
    if (known?.kind === "greenhouse" && known.id) {
      const job = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(known.slug)}/jobs/${encodeURIComponent(known.id)}`)) as {
        title?: string;
        company_name?: string;
        location?: { name?: string };
      };
      info.position = clean(job.title);
      info.company = clean(job.company_name);
      info.location = clean(job.location?.name);
    } else if (known?.kind === "lever" && known.id) {
      const job = (await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(known.slug)}/${encodeURIComponent(known.id)}`)) as {
        text?: string;
        descriptionPlain?: string;
        categories?: { location?: string };
      };
      info.position = clean(job.text);
      info.location = clean(job.categories?.location);
      description = job.descriptionPlain?.slice(0, 20000);
    } else if (known?.kind === "ashby" && known.id) {
      const board = (await getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(known.slug)}`)) as {
        jobs?: { id?: string; title?: string; descriptionPlain?: string; location?: string }[];
      };
      const job = board.jobs?.find((j) => j.id === known.id);
      info.position = clean(job?.title);
      info.location = clean(job?.location);
      description = job?.descriptionPlain?.slice(0, 20000);
    }
  } catch {}

  if (!info.position || !info.company || !info.location) {
    try {
      const page = await get(url);
      if (/html/i.test(page.type)) {
        const html = page.body;
        const ld = jsonLd(html);
        if (ld) {
          info.position ??= clean(ld.title);
          const org = ld.hiringOrganization;
          info.company ??= clean(typeof org === "string" ? org : (org as { name?: unknown } | undefined)?.name);
          info.location ??= ldLocation(ld);
          description ??= typeof ld.description === "string" ? ld.description.slice(0, 20000) : undefined;
        }
        const siteName = meta(html, "og:site_name");
        const titles = [meta(html, "og:title"), meta(html, "twitter:title"), clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])];
        for (const title of titles) {
          if (!title || (info.position && info.company)) continue;
          const hints = [info.company, siteName, known?.slug, url.hostname.split(".").slice(-2)[0]].filter(Boolean) as string[];
          const split = splitTitle(title, hints);
          info.position ??= split.position;
          info.company ??= split.company;
        }
        if (!info.company && siteName && !/linkedin|indeed|glassdoor|greenhouse|lever|workday|ashby/i.test(siteName)) {
          info.company = siteName.replace(/\s*(careers?|jobs?)\s*$/i, "").trim() || undefined;
        }
        description ??= meta(html, "og:description") ?? meta(html, "description");
      }
    } catch {}
  }

  if (!info.company && known) info.company = titleCase(known.slug);

  info.term = findTerm(info.position) ?? findTerm(description && decode(description.replace(/<[^>]*>/g, " ")), true);
  return info;
}
