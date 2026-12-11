// Session tokens (Web Crypto only, so proxy.ts can use it).
// Format: "<username>.<expiresMs>.<HMAC>", signed with SESSION_SECRET.

export const SESSION_COOKIE = "jt_session";
// 400 days is the browser maximum; proxy.ts renews it while in use.
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000; // re-issue at most once a day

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

const payload = (username: string, expires: number) => new TextEncoder().encode(`jt2.${username}.${expires}`);

export async function createSessionToken(username: string): Promise<string> {
  const k = await key();
  if (!k) throw new Error("SESSION_SECRET is not set");
  const expires = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const sig = await crypto.subtle.sign("HMAC", k, payload(username, expires));
  return `${username}.${expires}.${toBase64Url(sig)}`;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

/** Token is over a day old. */
export function shouldRenew(token: string): boolean {
  const expires = Number(token.split(".")[1]);
  return expires - Date.now() < SESSION_MAX_AGE_SECONDS * 1000 - RENEW_AFTER_MS;
}

/** Username, or null if missing, forged or expired. */
export async function verifySessionToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [username, expiresText, sigText, extra] = token.split(".");
  if (extra !== undefined || !username || !/^\d+$/.test(expiresText ?? "") || !sigText) return null;
  const expires = Number(expiresText);
  if (expires < Date.now()) return null;
  const k = await key();
  const sig = fromBase64Url(sigText);
  if (!k || !sig) return null;
  const valid = await crypto.subtle.verify("HMAC", k, sig, payload(username, expires)); // constant-time
  return valid ? username : null;
}
