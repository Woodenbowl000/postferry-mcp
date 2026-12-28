import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { base, open, draft } from "./core.ts";
import { tick } from "./publish.ts";
import { randomUUID } from "node:crypto";
const dir = () => mkdtempSync(join(tmpdir(), "osm-"));
test("local queue survives restart, only one attempt after ambiguous response", async () => {
  const path = dir();
  const s = open(path);
  const post = s.save(
    draft.parse({
      platform: "Discord",
      body: "test",
      target: "123456789012345678",
    }),
  );
  s.request(post.id);
  s.run("update posts set state='scheduled' where id=?", post.id);
  s.db.close();
  const db = open(path);
  let calls = 0;
  async function fake(): Promise<string> {
    calls++;
    throw Error("timeout");
  }
  await tick(db, fake);
  await tick(db, fake);
  assert.equal(calls, 1);
  assert.equal(db.post(post.id).state, "uncertain");
  db.db.close();
});
test("stdio and streamable HTTP share state. MCP cannot approve", async () => {
  const env = {
    ...process.env,
    OPEN_SOCIAL_TEST_DIR: dir(),
    OPEN_SOCIAL_HTTP_KEY: randomUUID(),
  };
  const client = new Client({ name: "test", version: "1" });
  const http = new Client({ name: "test-http", version: "1" });
  const child = spawn(process.execPath, ["index.ts", "dashboard"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await Promise.race([
      new Promise<void>((resolve, reject) => {
        child.stdout.once("data", () => resolve());
        child.once("exit", () => reject(Error("dashboard startup failed")));
      }),
      wait(8000, undefined, { ref: false }).then(() => {
        throw Error("timeout");
      }),
    ]);
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["index.ts"],
        env: env as Record<string, string>,
      }),
    );
    const tools = (await client.listTools()).tools;
    assert.ok(tools.length >= 17);
    assert.ok(!tools.some((t) => t.name.includes("approve")));
    const result = await client.callTool({
      name: "create_draft",
      arguments: { platform: "Bluesky", body: "testing" },
    });
    assert.ok(!result.isError);
    const { id } = JSON.parse((result.content as any)[0].text);
    await http.connect(
      new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
        requestInit: {
          headers: { Authorization: "Bearer " + env.OPEN_SOCIAL_HTTP_KEY },
        },
      }),
    );
    const response = await http.callTool({
      name: "publish_post",
      arguments: { id },
    });
    assert.equal(
      JSON.parse((response.content as any)[0].text).state,
      "pending",
    );
    assert.equal(
      (await fetch(base + "/local", { method: "POST" })).status,
      403,
    );
    assert.equal((await fetch(base + "/mcp", { method: "POST" })).status, 401);
    assert.equal((await fetch(base)).status, 200);
  } finally {
    child.kill();
    await client.close();
    await http.close();
  }
});
import { store, disconnect } from "./auth.ts";
import { send } from "./publish.ts";
test(
  "Windows vault roundtrip and simulated bot delivery",
  { skip: process.platform !== "win32" },
  async () => {
    const s = open(dir());
    const original = globalThis.fetch;
    const secret = randomUUID();
    try {
      store(s, "Discord", { handle: "test", secret, client: "" });
      assert.ok(
        !JSON.stringify(s.rows("select * from accounts")).includes(secret),
      );
      globalThis.fetch = async (url, init) => {
        assert.equal(
          String(url),
          "https://discord.com/api/v10/channels/123456789012345678/messages",
        );
        assert.equal(
          new Headers(init?.headers).get("authorization"),
          "Bot " + secret,
        );
        assert.deepEqual(JSON.parse(String(init?.body)).allowed_mentions, {
          parse: [],
        });
        return Response.json({ id: "mock" });
      };
      assert.equal(
        await send(
          s,
          draft.parse({
            platform: "Discord",
            target: "123456789012345678",
            body: "test",
          }),
          randomUUID(),
        ),
        "mock",
      );
    } finally {
      globalThis.fetch = original;
      disconnect(s, "Discord");
      s.db.close();
    }
  },
);

import { facets } from "./publish.ts";
test("Bluesky links use UTF-8 offsets", () => {
  const [link] = facets("?? https://example.com.");
  assert.equal(link.index.byteStart, Buffer.byteLength("?? "));
  assert.equal(link.index.byteEnd, Buffer.byteLength("?? https://example.com"));
});
test(
  "provider payloads stay offline during adapter checks",
  { skip: process.platform !== "win32" },
  async () => {
    const db = open(dir());
    const original = globalThis.fetch;
    const cases = [
      ["DEV.to", "dev.to"],
      ["Mastodon", "mastodon.social"],
      ["Telegram", "api.telegram.org"],
      ["GitHub Discussions", "api.github.com"],
      ["Reddit", "oauth.reddit.com"],
      ["Bluesky", "bsky.social"],
    ];
    try {
      for (const [platform, host] of cases) {
        const post = draft.parse({
          platform,
          title: "Test",
          body: "A post",
          target: "1234567",
          category: "category",
        });
        try {
          store(db, post.platform, {
            handle: "example",
            client: "",
            secret: randomUUID(),
          });
          let calls = 0;
          globalThis.fetch = async (url, init) => {
            calls++;
            assert.equal(new URL(String(url)).hostname, host);
            assert.equal(init?.method, "POST");
            return Response.json({
              id: "mock",
              uri: "mock",
              did: "did:plc:demo",
              accessJwt: "example",
              result: { message_id: "mock" },
              json: { data: { name: "mock" } },
              data: { createDiscussion: { discussion: { id: "mock" } } },
            });
          };
          assert.equal(await send(db, post, randomUUID()), "mock");
          assert.equal(calls, platform === "Bluesky" ? 2 : 1);
        } finally {
          disconnect(db, post.platform);
        }
      }
    } finally {
      globalThis.fetch = original;
      db.db.close();
    }
  },
);

import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
const browserPath = "C:/Program Files/Google/Chrome/Application/chrome.exe";
test(
  "browser creates and requests review for a local example",
  { skip: !existsSync(browserPath) },
  async () => {
    const temp = dir();
    const child = spawn(process.execPath, ["index.ts", "dashboard"], {
      env: { ...process.env, OPEN_SOCIAL_TEST_DIR: temp },
      stdio: ["ignore", "pipe", "inherit"],
    });
    try {
      await new Promise<void>((resolve, reject) => {
        child.stdout.once("data", () => resolve());
        child.once("exit", () => reject(Error("port unavailable")));
      });
      const browser = await chromium.launch({
        executablePath: browserPath,
        headless: true,
      });
      try {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        await page.route("**/*", (route) =>
          new URL(route.request().url()).origin === base
            ? route.continue()
            : route.abort(),
        );
        await page.goto(base);
        const click = (name: string) =>
          page.getByRole("button", { name, exact: true }).click();
        await click("Load Quiver example");
        await click("Save draft");
        await click("Edit");
        await page
          .locator("input[type=datetime-local]")
          .fill("2099-05-09T10:15");
        await click("Review schedule");
        await page.getByRole("dialog").waitFor();
        assert.match(await page.getByRole("dialog").innerText(), /Quiver/);
        assert.equal(
          await page.getByRole("button", { name: "Approve delivery" }).count(),
          0,
        );
        const store = open(temp);
        try {
          const account = randomUUID();
          store.run(
            "insert into accounts values(?,?,?)",
            "Bluesky",
            "example",
            account,
          );
          await page.reload();
          await page.getByRole("button", { name: /^Calendar/ }).click();
          await click("Review");
          await click("Approve delivery");
          await page.getByRole("dialog").waitFor({ state: "hidden" });
          assert.equal(
            store.rows("select state from posts")[0].state,
            "scheduled",
          );
          await click("Cancel request");
          await page.getByText("Cancel request").waitFor({ state: "hidden" });
          assert.equal(store.rows("select state from posts")[0].state, "draft");
        } finally {
          store.db.close();
        }
      } finally {
        await browser.close();
      }
    } finally {
      child.kill();
    }
  },
);
