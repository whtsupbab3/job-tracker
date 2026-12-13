import crypto from "node:crypto";

export const GOOGLE_COOKIE = "jt_google";

export function googleConfigured(): boolean {
  if (process.env.NODE_ENV === "production" && !process.env.APP_URL) return false;
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** APP_URL is required in production: the Host header is never trusted. */
export function googleRedirectUri(): string {
  const base = process.env.APP_URL ?? (process.env.NODE_ENV !== "production" ? "http://localhost:3000" : null);
  if (!base) throw new Error("Set the APP_URL environment variable (e.g. https://your-app.up.railway.app).");
  return new URL("/auth/google/callback", base).toString();
}

const random = () => crypto.randomBytes(32).toString("base64url");

/** What we remember between leaving for Google and coming back. */
export type GoogleState = { state: string; verifier: string; nonce: string; next: string };

export function startGoogleSignIn(next: string): { url: string; cookie: GoogleState } {
  const cookie = { state: random(), verifier: random(), nonce: random(), next };
  const challenge = crypto.createHash("sha256").update(cookie.verifier).digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email",
    state: cookie.state,
    nonce: cookie.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie };
}

/**
 * Trades the code for an ID token. It comes straight from Google over TLS, so (per OpenID Connect)
 * checking its claims is enough; the signature doesn't need verifying.
 */
export async function finishGoogleSignIn(code: string, saved: GoogleState): Promise<{ sub: string; email: string }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  const claims = JSON.parse(Buffer.from(id_token?.split(".")[1] ?? "", "base64url").toString("utf8")) as {
    iss?: string;
    aud?: string;
    exp?: number;
    nonce?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean | string;
  };
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") throw new Error("Bad issuer");
  if (claims.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("Bad audience");
  if (!claims.exp || claims.exp * 1000 < Date.now()) throw new Error("Expired token");
  if (claims.nonce !== saved.nonce) throw new Error("Bad nonce");
  if (!claims.sub || !claims.email) throw new Error("No account id or email");
  if (claims.email_verified !== true && claims.email_verified !== "true") throw new EmailNotVerified();
  return { sub: claims.sub, email: claims.email.toLowerCase() };
}

export class EmailNotVerified extends Error {}
