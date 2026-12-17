import assert from "node:assert/strict";
import { it } from "vitest";
import {
  dshToolCallDetail,
  dshToolCallTransformer,
  type DshToolCallSnapshot,
} from "./tool-call-detail";

// The snapshot Paseo builds from a dsh-acp tool_call: kind "other", title = tool name.
function dshCall(name: string, input: unknown, outputText?: string): DshToolCallSnapshot {
  const content = outputText === undefined
    ? undefined
    : [{ type: "content", content: { type: "text", text: outputText } }];
  return {
    id: "call-1",
    title: name,
    kind: "other",
    status: outputText === undefined ? "in_progress" : "completed",
    input: input as DshToolCallSnapshot["input"],
    output: content ? { content } : null,
    locations: [],
    content,
  };
}

function present(call: DshToolCallSnapshot): DshToolCallSnapshot {
  return dshToolCallTransformer.toolCall!(call, { sessionId: "session-1" });
}

it("shows bash as a shell row with its command, workdir and output", () => {
  assert.deepEqual(
    present(dshCall("bash", { command: "ls -la", description: "list", workdir: "/w" }, "a\nb")).detail,
    { type: "shell", command: "ls -la", cwd: "/w", output: "a\nb" },
  );
});

it("shows read and read_image as read rows", () => {
  assert.deepEqual(present(dshCall("read", { file_path: "/w/a.ts", offset: 10, limit: 5 }, "x")).detail, {
    type: "read",
    filePath: "/w/a.ts",
    content: "x",
    offset: 10,
    limit: 5,
  });
  assert.deepEqual(present(dshCall("read_image", { file_path: "/w/a.png" })).detail, {
    type: "read",
    filePath: "/w/a.png",
    content: undefined,
  });
});

it("shows edit with its old and new strings and write with its content", () => {
  assert.deepEqual(
    present(dshCall("edit", { file_path: "/w/a.ts", old_string: "a", new_string: "b" })).detail,
    { type: "edit", filePath: "/w/a.ts", oldString: "a", newString: "b" },
  );
  assert.deepEqual(present(dshCall("write", { file_path: "/w/n.md", content: "hi" })).detail, {
    type: "write",
    filePath: "/w/n.md",
    content: "hi",
  });
});

it("shows grep, glob, web_search and web_fetch as search and fetch rows", () => {
  assert.deepEqual(present(dshCall("grep", { pattern: "foo", path: "/w" })).detail, {
    type: "search",
    query: "foo",
    toolName: "grep",
    content: undefined,
    filePaths: ["/w"],
  });
  assert.equal(present(dshCall("glob", { pattern: "**/*.ts" })).detail?.type, "search");
  assert.deepEqual(present(dshCall("web_search", { queries: ["a", "b"] })).detail, {
    type: "search",
    query: "a | b",
    toolName: "web_search",
    content: undefined,
  });
  assert.deepEqual(present(dshCall("web_fetch", { url: "https://example.com" })).detail, {
    type: "fetch",
    url: "https://example.com",
    prompt: undefined,
    result: undefined,
  });
});

it("leaves other tools, malformed input and real ACP kinds unchanged", () => {
  for (const call of [
    dshCall("job_output", { job_id: "j" }),
    dshCall("mcp__server__tool", { q: 1 }),
    dshCall("edit", { file_path: "a" }),
    dshCall("write", { file_path: "a" }),
    dshCall("web_search", { queries: ["ok", 42] }),
    dshCall("bash", "not json"),
    dshCall("bash", { description: "no command" }),
    { ...dshCall("bash", { command: "ls" }), kind: "execute" },
    { ...dshCall("bash", { command: "ls" }), detail: { type: "shell" as const, command: "x" } },
  ]) {
    assert.equal(present(call), call);
    assert.equal(dshToolCallDetail(call), undefined);
  }
});

it.each(["__proto__", "constructor", "toString", "hasOwnProperty"])("passes through %s", (name) => {
  const call = dshCall(name, {});
  assert.equal(present(call), call);
});

it("reads the full result from rawOutput on Paseo 0.17.0 through 0.17.3", () => {
  const text = "a".repeat(32_000) + " tail";
  const call = dshCall("bash", { command: "cat note" }, text);
  delete call.content;
  assert.deepEqual(present(call).detail, { type: "shell", command: "cat note", cwd: undefined, output: text });
});

it("keeps raw results that have no lossless typed representation", () => {
  const content: DshToolCallSnapshot["output"][] = [
    { type: "content", content: { type: "text", text: "image follows" } },
    { type: "content", content: { type: "image", mimeType: "image/png", data: "AA==" } },
  ];
  const calls: DshToolCallSnapshot[] = [
    { ...dshCall("read_image", { file_path: "a.png" }), status: "completed", content, output: { content } },
    dshCall("edit", { file_path: "a", old_string: "x", new_string: "" }, "Updated"),
    dshCall("write", { file_path: "a", content: "" }, "Created"),
    { ...dshCall("bash", { command: "ls" }, "a"), output: { extra: "metadata" } },
  ];
  for (const call of calls) assert.equal(present(call), call);
});

it("keeps all text blocks including replayed image placeholders", () => {
  const content = ["one", "[image]"].map(text => ({ type: "content", content: { type: "text", text } }));
  const call = { ...dshCall("read_image", { file_path: "a.png" }), content, output: { content } };
  assert.deepEqual(present(call).detail, { type: "read", filePath: "a.png", content: "one\n[image]" });
});
