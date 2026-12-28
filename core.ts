import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import sharp from "sharp";
export const limits = {
  Reddit: 40000,
  X: 280,
  "DEV.to": 100000,
  Bluesky: 300,
  Mastodon: 500,
  "GitHub Discussions": 60000,
  Discord: 2000,
  Telegram: 4096,
};
export const platform = z.enum(Object.keys(limits) as (keyof typeof limits)[]);
export const draft = z
  .object({
    platform,
    title: z.string().max(300).default(""),
    body: z.string().trim().min(1).max(100000),
    target: z.string().max(150).default(""),
    category: z.string().max(150).default(""),
    link: z
      .url({ protocol: /^https$/ })
      .max(2048)
      .optional(),
    media: z.uuid().optional(),
  })
  .strict();
export type Draft = z.infer<typeof draft>;
export const base = "http://127.0.0.1:4876";
export function open(path = join(homedir(), ".open-social-mcp")) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(path, "social.db"));
  db.exec(`pragma busy_timeout=5000; pragma journal_mode=WAL;
create table if not exists posts(id text primary key,data text,state text default 'draft',due integer,hash text unique,remote text,created integer default(unixepoch()));
create table if not exists media(id text primary key,image blob);
create table if not exists accounts(platform text primary key,handle text,slot text);
create table if not exists throttle(name text primary key,until integer);create table if not exists events(time integer default(unixepoch()),action text,id text);
create table if not exists clients(id text primary key,seen integer);
create table if not exists throttle(name text primary key,until integer);`);
  const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
  const rows = (sql: string, ...args: any[]): any[] =>
    db.prepare(sql).all(...args);
  function post(id: string) {
    const row = rows("select * from posts where id=?", id)[0];
    if (!row) throw Error("Unknown post");
    return { ...row, data: draft.parse(JSON.parse(row.data)) };
  }
  function change(sql: string, ...args: any[]) {
    if (!run(sql, ...args).changes) throw Error("State changed or duplicate");
  }
  function save(data: Draft, id?: string) {
    const value = JSON.stringify(draft.parse(data));
    if (
      data.media &&
      !rows("select id from media where id=?", data.media).length
    )
      throw Error("Missing image");
    if (id)
      change(
        "update posts set data=?,state='draft',due=null where id=? and state in ('draft','pending','scheduled')",
        value,
        id,
      );
    else {
      id = randomUUID();
      run("insert into posts(id,data) values(?,?)", id, value);
    }
    return post(id);
  }
  function request(id: string, due = Date.now()) {
    change(
      "update posts set state='pending',due=? where id=? and state='draft'",
      due,
      id,
    );
    return post(id);
  }
  function claim(id: string) {
    const p = post(id);
    const hash = createHash("sha256")
      .update(
        JSON.stringify([
          p.data.platform,
          p.data.body.toLowerCase().replace(/\s+/g, " "),
          p.data.link,
        ]),
      )
      .digest("hex");
    change(
      "update posts set state='sending',hash=? where id=? and state='scheduled' and due<=? and data=?",
      hash,
      id,
      Date.now(),
      JSON.stringify(p.data),
    );
    return p.data as Draft;
  }
  async function upload(encoded: string) {
    const image = await sharp(Buffer.from(encoded, "base64"), {
      limitInputPixels: 16000000,
    });
    if (!["jpeg", "png"].includes((await image.metadata()).format || ""))
      throw Error("PNG or JPEG required");
    const bytes = await image
      .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    if (bytes.length > 8000000) throw Error("Image too large");
    const media = randomUUID();
    run("insert into media values(?,?)", media, bytes);
    return { media };
  }
  return { db, run, rows, post, save, request, claim, change, upload };
}
export type Store = ReturnType<typeof open>;
