import env from '../config/env.js';
import { serviceUnavailable } from '../utils/errors.js';

export function isEmailConfigured() {
  return Boolean(env.EMAIL_DELIVERY_ENABLED && env.BREVO_API_KEY && env.EMAIL_FROM_EMAIL);
}

function normalizeRecipient(recipient) {
  if (!recipient) return null;
  if (typeof recipient === 'string') return { email: recipient };
  if (recipient.email) return { email: recipient.email, ...(recipient.name ? { name: recipient.name } : {}) };
  return null;
}

export async function sendEmail({ to, subject, html, text, replyTo }) {
  if (!isEmailConfigured()) {
    throw serviceUnavailable('Email delivery is not configured');
  }

  const senderEmail = env.BREVO_SENDER_EMAIL || env.EMAIL_FROM_EMAIL;
  const senderName = env.BREVO_SENDER_NAME || env.EMAIL_FROM_NAME || 'FAB FOODS';
  const normalizedReplyTo = normalizeRecipient(replyTo);

  let response;
  try {
    response = await fetch(env.BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [normalizeRecipient(to)].filter(Boolean),
        ...(normalizedReplyTo ? { replyTo: normalizedReplyTo } : {}),
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw serviceUnavailable('The email provider could not be reached');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw serviceUnavailable(body?.message ?? 'The email provider rejected the message');
  }

  return { messageId: body?.messageId ?? null };
}

export default sendEmail;
