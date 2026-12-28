import { env } from "./env";

interface Email {
  subject: string;
  text: string;
  html: string;
  attachment: { name: string; content: string }[]; // content in base64
}

const TEN_SECONDS = 10_000;

// Sends through Brevo's web API, because Render's free plan blocks the usual ports for email.
// Returns what went wrong, or null. It never throws, so the work before it is never lost.
export async function sendEmail(to: { email: string; name: string }, { text, html, ...email }: Email): Promise<string | null> {
  if (!env.BREVO_API_KEY || !env.EMAIL_FROM) return "No email was sent, because emails are not set up yet";
  try {
    const reply = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: "Campus Fest", email: env.EMAIL_FROM }, to: [to], textContent: text, htmlContent: html, ...email }),
      signal: AbortSignal.timeout(TEN_SECONDS),
    });
    if (reply.ok) return null;
    console.error(`Brevo refused an email: ${reply.status}`, await reply.text());
  } catch (err) {
    console.error("Brevo could not be reached", err);
  }
  return "The email could not be sent. Try again in a moment";
}
