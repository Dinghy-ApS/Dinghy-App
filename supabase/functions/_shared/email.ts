// supabase/functions/_shared/email.ts
// Centrale email-konstanter og HTML-builder til alle Dinghy-mails.

export const EMAIL_FROM      = "Dinghy <support@dinghy.dk>";
export const EMAIL_REPLY_TO  = "support.dinghy@gmail.com";
export const RESEND_API_URL  = "https://api.resend.com/emails";

// ─── Brand tokens ──────────────────────────────────────────────
const BRAND_BLUE   = "#0a84ff";
const BRAND_DARK   = "#0f172a";
const BRAND_MUTED  = "#64748b";
const BRAND_BORDER = "#e2e8f0";
const BRAND_BG     = "#f8fafc";
const BRAND_WHITE  = "#ffffff";
const BRAND_GREEN  = "#16a34a";
const BRAND_RED    = "#dc2626";

// ─── Helpers ───────────────────────────────────────────────────
export function formatAmountDkk(minorAmount: number | null | undefined, currency = "dkk"): string {
  if (minorAmount == null || !Number.isFinite(minorAmount)) return "–";
  const major = minorAmount / 100;
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(major);
}

export function formatDateDa(isoString: string | null | undefined): string {
  if (!isoString) return "–";
  return new Intl.DateTimeFormat("da-DK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(isoString));
}

// ─── HTML-wrapper (brugt af alle mails) ────────────────────────
export interface EmailWrapperOptions {
  previewText?: string;
  body: string;           // inner HTML — placeres i card-containeren
}

export function buildEmailHtml({ previewText = "", body }: EmailWrapperOptions): string {
  return `<!DOCTYPE html>
<html lang="da">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Dinghy</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:${BRAND_BG};font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
  ${previewText ? `<div style="display:none;max-height:0;overflow:hidden;font-size:1px;color:${BRAND_BG};">${previewText}&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>` : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${BRAND_BG};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;" cellpadding="0" cellspacing="0">

          <!-- LOGO-HEADER -->
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:${BRAND_BLUE};border-radius:12px;padding:10px 20px;">
                    <span style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:900;color:${BRAND_WHITE};letter-spacing:-0.5px;">⚓ Dinghy</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CARD -->
          <tr>
            <td style="background-color:${BRAND_WHITE};border-radius:16px;border:1px solid ${BRAND_BORDER};padding:32px 32px 24px;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
              ${body}
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="padding-top:24px;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:${BRAND_MUTED};">
                Spørgsmål? Skriv til os på
                <a href="mailto:${EMAIL_REPLY_TO}" style="color:${BRAND_BLUE};text-decoration:none;">${EMAIL_REPLY_TO}</a>
              </p>
              <p style="margin:0;font-size:11px;color:${BRAND_BORDER};">
                © ${new Date().getFullYear()} Dinghy ApS · Du modtager denne mail fordi du er tilmeldt Dinghy
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ─── Sections (genbrugelige byggeblokke) ───────────────────────

export function sectionHeading(title: string, subtitle?: string): string {
  return `
    <h1 style="margin:0 0 6px;font-size:22px;font-weight:900;color:${BRAND_DARK};line-height:1.25;">${title}</h1>
    ${subtitle ? `<p style="margin:0 0 24px;font-size:15px;color:${BRAND_MUTED};">${subtitle}</p>` : `<div style="margin-bottom:24px;"></div>`}
  `;
}

export interface ReceiptRow {
  label: string;
  value: string;
  bold?: boolean;
  accent?: boolean;
}

export function receiptTable(rows: ReceiptRow[], title?: string): string {
  const rowsHtml = rows.map((r) => `
    <tr>
      <td style="padding:10px 0;font-size:14px;color:${BRAND_MUTED};border-bottom:1px solid ${BRAND_BORDER};width:45%;">${r.label}</td>
      <td style="padding:10px 0;font-size:14px;text-align:right;border-bottom:1px solid ${BRAND_BORDER};
                 color:${r.accent ? BRAND_GREEN : BRAND_DARK};
                 font-weight:${r.bold ? "700" : "400"};">${r.value}</td>
    </tr>`).join("");

  return `
    ${title ? `<p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:${BRAND_MUTED};">${title}</p>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      ${rowsHtml}
    </table>
  `;
}

export function infoBox(text: string, color: "blue" | "green" | "red" = "blue"): string {
  const bg    = color === "green" ? "#f0fdf4" : color === "red" ? "#fef2f2" : "#eff6ff";
  const border= color === "green" ? BRAND_GREEN : color === "red" ? BRAND_RED : BRAND_BLUE;
  const fg    = color === "green" ? BRAND_GREEN : color === "red" ? BRAND_RED : BRAND_BLUE;
  return `
    <div style="background-color:${bg};border-left:4px solid ${border};border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:24px;">
      <p style="margin:0;font-size:14px;color:${fg};font-weight:600;">${text}</p>
    </div>
  `;
}

export function divider(): string {
  return `<hr style="margin:24px 0;border:none;border-top:1px solid ${BRAND_BORDER};">`;
}

export function bodyText(html: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${BRAND_DARK};">${html}</p>`;
}

export function mutedText(html: string): string {
  return `<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${BRAND_MUTED};">${html}</p>`;
}

// ─── Resend sender ─────────────────────────────────────────────

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  resendApiKey: string;
}

export async function sendEmail({ to, subject, html, resendApiKey }: SendEmailOptions): Promise<{ ok: boolean; id?: string; error?: unknown }> {
  const res = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${resendApiKey}`,
    },
    body: JSON.stringify({
      from:    EMAIL_FROM,
      to:      [to],
      subject,
      html,
      replyTo: EMAIL_REPLY_TO,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body };
  return { ok: true, id: body?.id };
}
