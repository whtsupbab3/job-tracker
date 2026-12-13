
export const SESSION_COOKIE = "jt_session";
// 400 days is the browser maximum; proxy.ts renews it while in use.
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

export function authConfigured(): boolean {
  return Boolean(process.env.SESSION_SECRET);
}

async function key(): Promise<CryptoKey | null> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null; // fail closed: no secret, no valid sessions
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export type Session = { username: string; issuedAt: number };

// "user.issued.expires.sig"; older "user.expires.sig" tokens count as issued at 0.
function parse(token: string) {
  const parts = token.split(".");
  if (parts.length === 4) {
    const [username, issued, expires, sig] = parts;
    if (!/^\d+$/.test(issued) || !/^\d+$/.test(expires)) return null;
    return { username, issuedAt: Number(issued), expires: Number(expires), sig, data: `jt3.${username}.${issued}.${expires}` };
  }
  if (parts.length === 3) {
    const [username, expires, sig] = parts;
    if (!/^\d+$/.test(expires)) return null;
    return { username, issuedAt: 0, expires: Number(expires), sig, data: `jt2.${username}.${expires}` };
  }
  return null;
}

/** Renewals keep the original login time, so a password change still ends them. */
export async function createSessionToken(username: string, issuedAt = Date.now()): Promise<string> {
  const k = await key();
  if (!k) throw new Error("SESSION_SECRET is not set");
  const expires = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`jt3.${username}.${issuedAt}.${expires}`));
  return `${username}.${issuedAt}.${expires}.${toBase64Url(sig)}`;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

export function shouldRenew(token: string): boolean {
  const t = parse(token);
  return !!t && t.expires - Date.now() < SESSION_MAX_AGE_SECONDS * 1000 - RENEW_AFTER_MS;
}

export async function verifySessionToken(token: string | undefined): Promise<Session | null> {
  const t = token ? parse(token) : null;
  if (!t || !t.username || !t.sig || t.expires < Date.now()) return null;
  const k = await key();
  const sig = fromBase64Url(t.sig);
  if (!k || !sig) return null;
  const valid = await crypto.subtle.verify("HMAC", k, sig, new TextEncoder().encode(t.data));
  return valid ? { username: t.username, issuedAt: t.issuedAt } : null;
}
