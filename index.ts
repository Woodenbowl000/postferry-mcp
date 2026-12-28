import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { base, open, draft, platform, limits } from "./core.ts";
import { begin, callback, disconnect, store } from "./auth.ts";
import { read, tick, validate } from "./publish.ts";
import { randomUUID, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
const s = open(process.env.OPEN_SOCIAL_TEST_DIR);
const accounts = () => s.rows("select platform,handle from accounts");
const posts = () =>
  s.rows("select id from posts order by rowid desc").map((r) => s.post(r.id));
const id = z.uuid();
const tools = {
  list_connected_accounts: [{}, accounts],
  connect_account: [
    { platform },
    (a: any) => ({ open: base + "/#" + encodeURIComponent(a.platform) }),
  ],
  disconnect_account: [{ platform }, (a: any) => disconnect(s, a.platform)],
  create_draft: [draft.shape, (a: any) => s.save(a)],
  update_draft: [
    { id, changes: draft.partial() },
    ({ id, changes }: any) => s.save({ ...s.post(id).data, ...changes }, id),
  ],
  delete_draft: [
    { id },
    ({ id }: any) =>
      s.change("delete from posts where id=? and state='draft'", id),
  ],
  preview_post: [{ id }, ({ id }: any) => s.post(id).data],
  publish_post: [{ id }, ({ id }: any) => s.request(id)],
  schedule_post: [
    { id, at: z.iso.datetime({ offset: true }) },
    ({ id, at }: any) => {
      if (Date.parse(at) <= Date.now()) throw Error();
      return s.request(id, Date.parse(at));
    },
  ],
  cancel_scheduled_post: [
    { id },
    ({ id }: any) =>
      s.change(
        "update posts set state='draft',due=null where id=? and state in ('pending','scheduled')",
        id,
      ),
  ],
  upload_media: [
    { base64: z.base64().max(11000000) },
    (a: any) => s.upload(a.base64),
  ],
  get_post_status: [{ id }, ({ id }: any) => s.post(id)],
  get_post_analytics: [
    { id },
    ({ id }: any) => {
      const p = s.post(id);
      if (!p.remote || !["DEV.to", "Mastodon"].includes(p.data.platform))
        return { available: false };
      return read(s, p.data.platform, p.remote);
    },
  ],
  list_published_posts: [
    {},
    () => posts().filter((p) => p.state === "published"),
  ],
  get_platform_capabilities: [
    { platform },
    ({ platform: p }: any) => ({
      limit: limits[p as keyof typeof limits],
      manual: ["Reddit", "X"].includes(p),
      api: p !== "X",
      image: ["Telegram", "Discord"].includes(p),
      metrics: ["DEV.to", "Mastodon"].includes(p),
    }),
  ],
  check_connection: [
    { platform },
    async ({ platform }: any) => ({ verified: await read(s, platform) }),
  ],
  export_draft: [{ id }, ({ id }: any) => s.post(id).data],
  list_drafts: [{}, () => posts().filter((p) => p.state === "draft")],
  get_subreddit_rules: [
    { community: z.string().regex(/^\w{2,21}$/) },
    ({ community }: any) => read(s, "Reddit", undefined, community),
  ],
} as const;

async function call(name: string, input: unknown) {
  if (!Object.hasOwn(tools, name)) throw Error();
  const [shape, handler] = tools[name as keyof typeof tools];
  const args = z
    .object(shape as z.ZodRawShape)
    .strict()
    .parse(input);
  const result = await (handler as Function)(args);
  s.run("insert into events(action,id) values(?,?)", name, args.id || "");
  return result ?? { completed: true };
}
function server() {
  const m = new McpServer({ name: "postferry-mcp", version: "0.1.0" });
  for (const [name, [inputSchema]] of Object.entries(tools)) {
    m.registerTool(
      name,
      {
        inputSchema,
        description:
          name.includes("publish_post") || name === "schedule_post"
            ? "Request browser review. Only human approval can authorize delivery."
            : name.replaceAll("_", " "),
      },
      async (a: any) => {
        try {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(await call(name, a)),
              },
            ],
          };
        } catch {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text:
                  "Check input, account, duplicate or post state in " + base,
              },
            ],
          };
        }
      },
    );
  }
  return m;
}
if (process.argv[2] !== "dashboard") {
  const client = randomUUID();
  const pulse = () =>
    s.run("insert or replace into clients values(?,unixepoch())", client);
  await server().connect(new StdioServerTransport());
  pulse();
  setInterval(pulse, 10000).unref();
} else {
  const app = express();
  const key = randomUUID();
  let count = 0;
  setInterval(() => (count = 0), 60000);
  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (
      req.headers.host !== "127.0.0.1:4876" ||
      (req.headers.origin && req.headers.origin !== base) ||
      (req.headers["sec-fetch-site"] === "cross-site" &&
        req.path !== "/callback")
    )
      return res.sendStatus(403);
    if (++count > 360) return res.sendStatus(429);
    next();
  });
  app.use(express.json({ limit: "12mb" }));
  const httpKey = process.env.OPEN_SOCIAL_HTTP_KEY;
  if (httpKey && httpKey.length >= 32)
    app.post("/mcp", async (req, res) => {
      if (req.headers.authorization !== "Bearer " + httpKey)
        return res.sendStatus(401);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      const m = server();
      res.on("close", () => void m.close());
      await m.connect(transport);
      s.run("insert or replace into clients values('http',unixepoch())");
      await transport.handleRequest(req, res, req.body);
    });
  app.get("/callback", async (req, res) => {
    try {
      await callback(s, String(req.query.state), String(req.query.code));
      res.redirect("/");
    } catch {
      res.status(400).send("Authorization failed. Return to dashboard.");
    }
  });
  app.get("/session", (req, res) => {
    res.json({ key });
  });
  app.post("/local", async (req, res) => {
    if (req.headers["x-session"] !== key || req.headers.origin !== base)
      return res.sendStatus(403);
    try {
      const { action, input } = req.body;
      if (action === "state")
        return res.json({
          posts: posts(),
          accounts: s.rows("select platform,handle,slot from accounts"),
          limits,
          events: s.rows("select * from events order by rowid desc limit 50"),
          active: s.rows(
            "select count(*) n from clients where seen>unixepoch()-25",
          )[0].n,
        });
      if (action === "connect") {
        const p = platform.parse(input.platform);
        const c = z
          .object({
            handle: z.string().max(150),
            client: z.string().max(150),
            secret: z.string().min(5).max(1600),
          })
          .parse(input);
        if (p === "X") throw Error();
        if (p === "Reddit") return res.json({ url: begin(p, c) });
        store(s, p, c);
        return res.json({});
      }
      if (action === "save")
        return res.json(
          s.save(draft.parse(input.data), id.optional().parse(input.id)),
        );
      if (action === "image")
        return res.json(
          Buffer.from(
            s.rows("select image from media where id=?", id.parse(input))[0]
              .image,
          ).toString("base64"),
        );
      if (action === "approve") {
        const post = s.post(id.parse(input.id));
        validate(post.data);
        if (
          !s.rows(
            "select slot from accounts where platform=? and slot=?",
            post.data.platform,
            id.parse(input.slot),
          ).length
        )
          throw Error();
        s.change(
          "update posts set state='scheduled' where id=? and state='pending' and data=? and due=?",
          post.id,
          JSON.stringify(input.data),
          input.due,
        );
        s.run("insert into events(action,id) values('approved',?)", post.id);
        return res.json({});
      }
      res.json(await call(action, input));
    } catch {
      res.status(400).json({
        error:
          "Check account, destination, length, attachment and current state.",
      });
    }
  });
  app.use(express.static(fileURLToPath(new URL("./dist/", import.meta.url))));
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      res.sendStatus(400);
    },
  );
  app.listen(4876, "127.0.0.1", () => {
    console.log(base);
    let busy = false;
    setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        await tick(s);
      } catch {
        console.error("Queue unavailable");
      } finally {
        busy = false;
      }
    }, 2000);
  });
}
