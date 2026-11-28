import nodemailer, { type Transporter } from "nodemailer";
import { logger } from "./logger";

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_APP_PASSWORD;
  if (!user || !pass) {
    logger.warn("Email notifications disabled: EMAIL_USER / EMAIL_APP_PASSWORD not set");
    transporter = null;
    return transporter;
  }
  transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  return transporter;
}

export function isEmailConfigured(): boolean {
  return getTransporter() !== null;
}

export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const t = getTransporter();
  if (!t) return false;
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  try {
    await t.sendMail({ from, to, subject, html });
    return true;
  } catch (error) {
    logger.error({ error }, "Failed to send email");
    return false;
  }
}
