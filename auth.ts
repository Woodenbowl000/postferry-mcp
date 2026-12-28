import { Entry } from "@napi-rs/keyring";
import { randomUUID } from "node:crypto";
import { base, type Store, type Draft } from "./core.ts";
export type Platform = Draft["platform"];
export type Credentials = {
  handle: string;
  secret: string;
  client: string;
  refresh?: string;
  expires?: number;
};
const vault = (slot: string) => new Entry("OpenSocial MCP", slot);
export function disconnect(s: Store, p: Platform) {
  const old = s.rows("select slot from accounts where platform=?", p)[0];
  s.run(
    "update posts set state='draft',due=null where json_extract(data,'$.platform')=? and state in ('pending','scheduled')",
    p,
  );
  s.run("delete from accounts where platform=?", p);
  if (old) vault(old.slot).deleteCredential();
}
export function store(s: Store, p: Platform, c: Credentials) {
  const slot = randomUUID();
  vault(slot).setPassword(JSON.stringify(c));
  disconnect(s, p);
  s.run("insert into accounts values(?,?,?)", p, c.handle, slot);
}
export async function api(
  url: string,
  headers: Record<string, string> = {},
  body?: any,
) {
  const form = body instanceof URLSearchParams || body instanceof FormData;
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "User-Agent": "windows:PostFerryMCP:0.1",
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: form ? body : JSON.stringify(body),
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.json() as Promise<any>;
}
const pending = new Map<
  string,
  { p: Platform; c: Credentials; time: number }
>();
const redirect_uri = base + "/callback";
export function begin(p: Platform, c: Credentials) {
  const state = randomUUID();
  for (const [key, item] of pending)
    if (Date.now() - item.time > 600000) pending.delete(key);
  pending.set(state, { p, c, time: Date.now() });
  if (p !== "Reddit") throw Error();
  const url = new URL("https://www.reddit.com/api/v1/authorize");
  url.search = new URLSearchParams({
    client_id: c.client,
    state,
    redirect_uri,
    response_type: "code",
    duration: "permanent",
    scope: "identity read submit",
  }).toString();
  return url.href;
}
async function exchange(
  p: Platform,
  c: Credentials,
  fields: Record<string, string>,
) {
  const r = await api(
    "https://www.reddit.com/api/v1/access_token",
    {
      Authorization:
        "Basic " + Buffer.from(c.client + ":" + c.secret).toString("base64"),
    },
    new URLSearchParams(fields),
  );
  if (!r.access_token) throw Error();
  c.refresh = r.refresh_token || c.refresh;
  c.expires = Date.now() + r.expires_in * 1000;
  return r.access_token as string;
}
const sessions = new Map<string, string>();
export async function callback(s: Store, state: string, code: string) {
  const a = pending.get(state);
  pending.delete(state);
  if (!a || Date.now() - a.time > 600000) throw Error();
  const { p, c } = a;
  const token = await exchange(p, c, {
    grant_type: "authorization_code",
    code,
    redirect_uri,
  });
  if (!c.refresh) throw Error();
  const me = await api("https://oauth.reddit.com/api/v1/me", {
    Authorization: "Bearer " + token,
  });
  c.handle = me.name;
  store(s, p, c);
}
export async function credentials(s: Store, p: Platform) {
  const row = s.rows("select slot,handle from accounts where platform=?", p)[0];
  if (!row) throw Error("Connect first");
  const c: Credentials = JSON.parse(vault(row.slot).getPassword()!);
  let token = c.secret;
  if (c.refresh) {
    token = sessions.get(row.slot) || "";
    if (!token || Date.now() + 60000 > c.expires!) {
      token = await exchange(p, c, {
        grant_type: "refresh_token",
        refresh_token: c.refresh,
      });
      if (!s.rows("select slot from accounts where slot=?", row.slot).length)
        throw Error();
      vault(row.slot).setPassword(JSON.stringify(c));
      sessions.set(row.slot, token);
    }
  }
  return { token, handle: c.handle, slot: row.slot };
}
