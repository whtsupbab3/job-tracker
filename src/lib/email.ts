type Email = { to: string; subject: string; text: string; html: string };

/** Absolute link for emails. APP_URL is required in production (never trust the Host header). */
export function appUrl(path: string): string {
  const base = process.env.APP_URL ?? (process.env.NODE_ENV !== "production" ? "http://localhost:3000" : null);
  if (!base) throw new Error("Email links need the APP_URL environment variable (e.g. https://your-app.up.railway.app).");
  return new URL(path, base).toString();
}

/** Sends via Resend; without RESEND_API_KEY it prints the email to the server log in development (or with EMAIL_LOG=1). */
export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    if (process.env.NODE_ENV === "production" && process.env.EMAIL_LOG !== "1") {
      throw new Error("Email isn't set up on this server yet (RESEND_API_KEY and EMAIL_FROM).");
    }
    console.log(`\n[email] To: ${email.to}\n[email] Subject: ${email.subject}\n${email.text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: email.to, subject: email.subject, text: email.text, html: email.html }),
  });
  if (!res.ok) {
    console.error("[email] Resend error", res.status, await res.text().catch(() => ""));
    throw new Error("Couldn't send the email. Try again in a minute.");
  }
}

function layout(heading: string, body: string, button: string, link: string, footer: string) {
  const text = `${heading}\n\n${body}\n\n${link}\n\n${footer}`;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#191919">
<p style="font-size:15px;font-weight:600;margin:0 0 24px">Job Tracker</p>
<h1 style="font-size:28px;font-weight:300;letter-spacing:-0.02em;margin:0 0 12px">${esc(heading)}</h1>
<p style="font-size:15px;line-height:1.5;color:#444;margin:0 0 24px">${esc(body)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#0a0a0a;color:#fff;text-decoration:none;padding:14px 22px;font-size:14px">${esc(button)} &rarr;</a>
<p style="font-size:12px;line-height:1.5;color:#888;margin:28px 0 0">${esc(footer)}<br>${esc(link)}</p>
</div>`;
  return { text, html };
}

export function confirmEmail(to: string, link: string): Email {
  return {
    to,
    subject: "Confirm your email for Job Tracker",
    ...layout(
      "Confirm your email.",
      "Click the button to confirm this address for your Job Tracker account. The link works for 24 hours.",
      "Confirm email",
      link,
      "If you didn't ask for this, ignore this email.",
    ),
  };
}

export function resetEmail(to: string, link: string): Email {
  return {
    to,
    subject: "Reset your Job Tracker password",
    ...layout(
      "Reset your password.",
      "Someone (hopefully you) asked to reset your Job Tracker password. The link works for one hour, once.",
      "Choose a new password",
      link,
      "If you didn't ask for this, ignore this email: your password stays the same.",
    ),
  };
}
