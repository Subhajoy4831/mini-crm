import express from "express";
import "dotenv/config";

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(4000, () => console.log("API running on http://localhost:4000"));