import { GATE_QR_PREFIX, spacedCode } from "@fest/shared";
import QRCode from "qrcode";
import { sendEmail } from "../../email";
import { env } from "../../env";

interface GuestEmail {
  name: string;
  email: string;
  event: string;
  club: string;
  phones: string[];
  room: string | null;
  code: string;
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const safe = (text: string) => text.replace(/[&<>"']/g, (letter) => entities[letter] ?? letter);

// The QR is an attachment, because Gmail does not show pictures that are written into the email
// itself. The link is there for a room that is decided later. The code comes after a #, a part of
// the address that browsers never send to a server.
export async function guestEmail({ name, event, club, phones, room, code }: GuestEmail) {
  const link = `${env.APP_URL}/guest#${code}`;
  const facts: [string, string][] = [
    ["Event", event],
    ["Club", club],
    ["Contact", phones.join(", ") || "Not given"],
    ["Room", room ?? "To be announced"],
  ];
  const intro = "Show the attached QR at the main gate of the campus. It lets you in, once.";
  const more = "Open your pass, with the room as soon as it is decided";
  return {
    subject: `Your pass for ${event}`,
    text: [`Hello ${name},`, "", intro, "", ...facts.map(([label, value]) => `${label}: ${value}`), "", `Code: ${spacedCode(code)}`, `${more}: ${link}`].join("\n"),
    html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;max-width:480px">
<p>Hello ${safe(name)},</p>
<p>${intro}</p>
<table style="border-collapse:collapse">${facts.map(([label, value]) => `<tr><td style="padding:2px 16px 2px 0;color:#666">${label}</td><td><b>${safe(value)}</b></td></tr>`).join("")}</table>
<p>Code: <b>${spacedCode(code)}</b></p>
<p><a href="${link}">${more}</a></p>
</div>`,
    attachment: [{ name: "campus-fest-pass.png", content: (await QRCode.toBuffer(GATE_QR_PREFIX + code, { width: 600, margin: 4 })).toString("base64") }],
  };
}

export const emailGuest = async (guest: GuestEmail) => sendEmail({ email: guest.email, name: guest.name }, await guestEmail(guest));
