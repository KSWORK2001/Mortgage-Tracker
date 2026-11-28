// Shared payment data for every device. Anyone can read; saving needs EDIT_PASSWORD.
import { get, put } from "@vercel/blob";
import { createHash, timingSafeEqual } from "node:crypto";

const PATH = "mortgage.json";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function clean(body) {
  const list = (v, key) => {
    if (!Array.isArray(v) || v.length > 1000) throw new Error("bad list");
    return v.map((e) => {
      const n = Number(e && e[key]);
      if (!MONTH.test(e && e.m) || !Number.isFinite(n) || n < 0 || n > 1e8) throw new Error("bad entry");
      return { m: e.m, [key]: Math.round(n * 100) / 100 };
    });
  };
  return { extras: list(body.extras, "a"), statements: list(body.statements || [], "b") };
}

const hash = (s) => createHash("sha256").update(String(s)).digest();
const json = (o, status = 200) =>
  Response.json(o, { status, headers: { "cache-control": "no-store" } });

export async function GET() {
  const r = await get(PATH, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return json(null);
  return json(JSON.parse(await new Response(r.stream).text()));
}

export async function POST(req) {
  const pw = process.env.EDIT_PASSWORD;
  if (!pw) return json({ error: "EDIT_PASSWORD is not set on Vercel" }, 500);
  if (!timingSafeEqual(hash(req.headers.get("x-password") || ""), hash(pw)))
    return json({ error: "wrong password" }, 401);
  let data;
  try { data = clean(await req.json()); } catch { return json({ error: "invalid data" }, 400); }
  // shortcut: last write wins; fine for one person editing, add ifMatch if several people edit at once
  await put(PATH, JSON.stringify(data), {
    access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json",
  });
  return json(data);
}
