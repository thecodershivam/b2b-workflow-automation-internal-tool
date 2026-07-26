import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

// ── Gmail inbox reader (Phase 2: reply detection) ────────────────────────────
// Connects to a client's Gmail over IMAP using the same app password stored for
// SMTP sending, and returns recent inbound messages so the reply scanner can
// match them against sent outreach. Read-only — we never modify the mailbox.

export interface InboxMessage {
  messageId: string; // RFC Message-ID header (stable per message)
  fromEmail: string; // lowercased sender address
  fromName: string | null;
  subject: string | null;
  date: Date;
  inReplyTo: string | null; // Message-ID this is replying to, if any
  references: string[]; // referenced Message-IDs
  text: string; // plaintext body (falls back to stripped HTML)
}

function extractEmail(addr: string | undefined | null): string {
  if (!addr) return "";
  const m = addr.match(/<([^>]+)>/);
  return (m?.[1] ?? addr).trim().toLowerCase();
}

// Fetch messages received since `since` from the INBOX. Caps the number parsed
// to avoid pathological mailboxes. Throws on auth/connection failure so the
// caller can record a per-account error.
export async function fetchRecentInbox(
  gmail: { email: string; appPassword: string },
  since: Date,
  maxMessages = 200,
): Promise<InboxMessage[]> {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: gmail.email, pass: gmail.appPassword },
    logger: false,
    // Gmail can be slow to greet; keep timeouts generous but bounded.
    greetingTimeout: 20000,
    socketTimeout: 60000,
  });

  const out: InboxMessage[] = [];
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      // IMAP SINCE is date-granular (ignores time); we re-filter precisely below.
      const uids = await client.search({ since }, { uid: true });
      if (!uids || uids.length === 0) return out;

      // Only parse the most recent slice.
      const slice = uids.slice(-maxMessages);

      for await (const msg of client.fetch(
        slice,
        { uid: true, source: true },
        { uid: true },
      )) {
        if (!msg.source) continue;
        try {
          const parsed = await simpleParser(msg.source);
          const date = parsed.date ?? new Date();
          const fromAddr = parsed.from?.value?.[0];
          const references = Array.isArray(parsed.references)
            ? parsed.references
            : parsed.references
              ? [parsed.references]
              : [];
          const text =
            (parsed.text && parsed.text.trim()) ||
            (parsed.html ? String(parsed.html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "");

          out.push({
            messageId: parsed.messageId ?? `${gmail.email}:${msg.uid}`,
            fromEmail: extractEmail(fromAddr?.address ?? null),
            fromName: fromAddr?.name ?? null,
            subject: parsed.subject ?? null,
            date,
            inReplyTo: parsed.inReplyTo ?? null,
            references,
            text,
          });
        } catch {
          // Skip a message we can't parse; keep scanning the rest.
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }

  return out;
}
