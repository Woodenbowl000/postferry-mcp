import test from "node:test";
import assert from "node:assert/strict";
import { open, draft } from "./core.ts";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const s = open(mkdtempSync(tmpdir() + "/osm"));
const data = draft.parse({ platform: "Discord", body: "hello" });
test("approval required and edits invalidate requests", () => {
  const { id } = s.save(data);
  s.request(id);
  assert.throws(() => s.claim(id));
  assert.equal(s.save(data, id).state, "draft");
});
test("single claim and duplicate suppression", () => {
  for (const duplicate of [false, true]) {
    const { id } = s.save(data);
    s.request(id);
    s.run("update posts set state='scheduled' where id=?", id);
    if (!duplicate) s.claim(id);
    assert.throws(() => s.claim(id));
  }
});
test("invalid media", async () => assert.rejects(s.upload("abcd")));
