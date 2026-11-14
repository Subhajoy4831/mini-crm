import express from "express";
import { env } from "./env.js";
import { whatsappRouter } from "./whatsapp.js";

const app = express();

// Keep the raw bytes: the WhatsApp webhook signature is computed over them.
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/webhooks/whatsapp", whatsappRouter);

app.listen(env.port, () => console.log(`API running on http://localhost:${env.port}`));
