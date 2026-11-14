import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { env } from "./env.js";
import { supabaseAdmin } from "./supabase.js";

// Raw body is captured in index.ts (express.json verify) for signature checks.
type RawRequest = Request & { rawBody?: Buffer };

// Subset of the WhatsApp Cloud API webhook payload that we use.
type WebhookPayload = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: InboundMessage[];
      };
    }[];
  }[];
};

type InboundMessage = {
  id: string;
  from: string;
  timestamp: string; // unix seconds
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
};

export const whatsappRouter = Router();

// Meta calls this once when you save the webhook URL, to check you own it.
whatsappRouter.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === env.whatsappVerifyToken && typeof challenge === "string") {
    console.log("[whatsapp] webhook verified by Meta");
    res.status(200).type("text/plain").send(challenge);
    return;
  }
  console.warn("[whatsapp] verification rejected: verify token does not match WHATSAPP_VERIFY_TOKEN");
  res.sendStatus(403);
});

// Every event (incoming message, delivery status, ...) arrives here.
whatsappRouter.post("/", async (req: RawRequest, res) => {
  console.log("[whatsapp] event received");
  if (!hasValidSignature(req)) {
    console.warn("[whatsapp] rejected: bad signature (check WHATSAPP_APP_SECRET)");
    res.sendStatus(401);
    return;
  }

  // Acknowledge first: Meta retries if we're slow, and ingestion is idempotent anyway.
  res.sendStatus(200);

  try {
    await handlePayload(req.body as WebhookPayload);
  } catch (err) {
    console.error("[whatsapp] failed to process webhook", err);
  }
});

// Meta signs the raw body with your app secret: X-Hub-Signature-256: sha256=<hex>.
function hasValidSignature(req: RawRequest): boolean {
  const header = req.get("x-hub-signature-256");
  if (!header?.startsWith("sha256=") || !req.rawBody) return false;

  const expected = createHmac("sha256", env.whatsappAppSecret).update(req.rawBody).digest();
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

async function handlePayload(payload: WebhookPayload) {
  if (payload.object !== "whatsapp_business_account") return;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;

      // Delivery/read receipts (value.statuses) are ignored until we send messages.
      for (const message of value?.messages ?? []) {
        const profileName = value?.contacts?.find((c) => c.wa_id === message.from)?.profile?.name;
        await ingest(phoneNumberId, message, profileName);
      }
    }
  }
}

async function ingest(phoneNumberId: string, message: InboundMessage, profileName?: string) {
  const { data, error } = await supabaseAdmin.rpc("ingest_whatsapp_message", {
    p_phone_number_id: phoneNumberId,
    p_from: message.from,
    p_profile_name: profileName ?? "",
    p_wa_message_id: message.id,
    p_body: messageText(message),
    p_sent_at: new Date(Number(message.timestamp) * 1000).toISOString(),
  });

  if (error) {
    console.error("[whatsapp] ingest failed", message.id, error.message);
  } else if (data === null) {
    console.warn(`[whatsapp] skipped ${message.id}: repeat, or number ${phoneNumberId} not linked to a team`);
  } else {
    console.log(`[whatsapp] stored ${message.type} from +${message.from}`);
  }
}

// Plain text for the inbox. Media is shown as a label until media download is built.
function messageText(m: InboundMessage): string {
  switch (m.type) {
    case "text":
      return m.text?.body ?? "";
    case "button":
      return m.button?.text ?? "[button]";
    case "interactive":
      return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "[interactive]";
    case "image":
    case "video":
      return m[m.type]?.caption ? `[${m.type}] ${m[m.type]?.caption}` : `[${m.type}]`;
    case "document":
      return `[document] ${m.document?.caption ?? m.document?.filename ?? ""}`.trim();
    default:
      return `[${m.type}]`;
  }
}
