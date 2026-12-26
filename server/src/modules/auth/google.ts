import type { TokenPayload } from "google-auth-library";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../env";

const google = new OAuth2Client();

// Returns what Google says about the person, or null if the note is not genuine.
export async function checkGoogleNote(credential: string): Promise<TokenPayload | null> {
  // Google's public keys. Fetched outside the try, so that failing to reach Google
  // is reported as our problem (500) and not as a fake note. The library caches them.
  await google.getFederatedSignonCertsAsync();

  try {
    // Checks the signature, the expiry, and that the note was made for our app.
    const ticket = await google.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    });
    return ticket.getPayload() ?? null;
  } catch {
    return null;
  }
}
