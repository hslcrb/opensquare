import test from "node:test";
import assert from "node:assert/strict";
import { endpoint, files, agent } from "../public/engine.js";
test("only secure or local endpoints, no embedded credentials", () => {
  for (const url of [
    "http://example.com",
    "https://user@example.com",
    "https://a.test?key=x",
    "file:///test",
  ])
    assert.throws(() => endpoint(url));
  assert.equal(
    endpoint("http://localhost:9999/v1/"),
    "http://localhost:9999/v1",
  );
});
test("reject traversal before touching the directory", async () => {
  const [, read, write] = files({});
  for (const path of [
    "../key",
    "/etc/test",
    "a/../b",
    "a//b",
    "./x",
    "C:/secret",
    "a\\b",
  ]) {
    for (const tool of [read, write])
      await assert.rejects(tool.run({ path, content: "x" }), /Invalid path/);
  }
});
test("bounded loop and refusal never runs tool", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            tool_calls: [{ id: "1", function: { name: "x", arguments: "{}" } }],
          },
        },
      ],
    }),
  );
  let executions = 0;
  await assert.rejects(
    agent({
      config: { base: "https://example.com" },
      messages: [],
      tools: [{ name: "x", run: () => executions++ }],
      approve: () => false,
      report: () => {},
      signal: new AbortController().signal,
    }),
    /8/,
  );
  assert.equal(mock.mock.callCount(), 8);
  assert.equal(executions, 0);
});
