import assert from "node:assert/strict";
import { mkdtemp, mkdir, open, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ClickMeetingClient } from "../dist/client.js";
import { registerAllTools } from "../dist/tools/index.js";

const TEST_KEY = "offline-test-key";

async function connectWithMockFetch(t, fetch) {
  t.mock.method(globalThis, "fetch", fetch);
  const server = new McpServer({ name: "clickmeeting-mcp", version: "1.0.0" });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(() => client.close());
  registerAllTools(server, new ClickMeetingClient(TEST_KEY));
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

function readResult(result) {
  assert.equal(result.isError, undefined, result.content[0]?.text);
  return JSON.parse(result.content[0].text);
}

test("starts over stdio and advertises the current tools", async (t) => {
  const client = new Client({ name: "test-client", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ["dist/index.js"],
    env: { CLICKMEETING_API_KEY: TEST_KEY },
    stderr: "pipe",
  }), { timeout: 5000 });

  const { tools } = await client.listTools();
  assert.equal(client.getServerVersion().name, "clickmeeting-mcp");
  assert.equal(tools.length, 25);
  assert.ok(tools.some(({ name }) => name === "upload_file"));
});

test("encodes invitations as attendee objects", async (t) => {
  const client = await connectWithMockFetch(t, async (url, request) => {
    assert.equal(url, "https://api.clickmeeting.com/v1/conferences/42/invitation/email/pl");
    assert.equal(request.method, "POST");
    assert.equal(request.headers["Content-Type"], "application/x-www-form-urlencoded");
    const form = Object.fromEntries(new URLSearchParams(request.body));
    assert.deepEqual(form, {
      "attendees[0][email]": "one@example.invalid",
      "attendees[1][email]": "two@example.invalid",
      template: "advanced",
      role: "presenter",
    });
    return Response.json({ status: "OK" });
  });

  const result = await client.callTool({
    name: "send_invitation_email",
    arguments: {
      room_id: 42, lang: "pl", attendees: ["one@example.invalid", "two@example.invalid"],
      template: "advanced", role: "presenter",
    },
  });
  assert.deepEqual(readResult(result), { status: "OK" });
});

test("uploads local files to the account or directly to a room", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "clickmeeting-mcp-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const uploadDir = join(root, "uploads");
  await mkdir(uploadDir);
  await writeFile(join(uploadDir, "slides.txt"), "Example slides");
  const previous = process.env.CLICKMEETING_UPLOAD_DIR;
  process.env.CLICKMEETING_UPLOAD_DIR = uploadDir;
  t.after(() => {
    if (previous === undefined) delete process.env.CLICKMEETING_UPLOAD_DIR;
    else process.env.CLICKMEETING_UPLOAD_DIR = previous;
  });

  const requests = [];
  const client = await connectWithMockFetch(t, async (url, request) => {
    const uploaded = request.body.get("uploaded");
    assert.ok(uploaded instanceof File);
    assert.equal(await uploaded.text(), "Example slides");
    assert.equal(request.method, "POST");
    assert.equal(request.headers["Content-Type"], undefined);
    assert.equal(request.body.has("file"), false);
    requests.push({ url, filename: uploaded.name });
    return Response.json({ id: 1 });
  });

  for (const args of [
    { file_path: "slides.txt" },
    { file_path: join(uploadDir, "slides.txt"), room_id: 42, filename: "presentation.txt" },
  ]) {
    assert.deepEqual(readResult(await client.callTool({ name: "upload_file", arguments: args })), { id: 1 });
  }
  assert.deepEqual(requests, [
    { url: "https://api.clickmeeting.com/v1/file-library", filename: "slides.txt" },
    { url: "https://api.clickmeeting.com/v1/file-library/conferences/42", filename: "presentation.txt" },
  ]);

  const outside = join(root, "outside.txt");
  await writeFile(outside, "Synthetic test content");
  const cases = [["../outside.txt", /inside CLICKMEETING_UPLOAD_DIR/]];
  if (process.platform !== "win32") {
    await symlink(outside, join(uploadDir, "link.txt"));
    cases.push(["link.txt", /inside CLICKMEETING_UPLOAD_DIR/]);
  }
  const largeFile = await open(join(uploadDir, "too-big.txt"), "w");
  try {
    await largeFile.truncate(25 * 1024 * 1024 + 1);
  } finally {
    await largeFile.close();
  }
  cases.push(["too-big.txt", /25 MiB limit/]);

  for (const [file_path, error] of cases) {
    const result = await client.callTool({ name: "upload_file", arguments: { file_path } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, error);
  }

  delete process.env.CLICKMEETING_UPLOAD_DIR;
  const disabled = await client.callTool({ name: "upload_file", arguments: { file_path: "slides.txt" } });
  assert.equal(disabled.isError, true);
  assert.match(disabled.content[0].text, /require an absolute CLICKMEETING_UPLOAD_DIR/);
  assert.equal(requests.length, 2);
});

test("lists files for a specific room", async (t) => {
  const files = [{ id: 1, name: "presentation.txt" }];
  const client = await connectWithMockFetch(t, async (url, request) => {
    assert.equal(url, "https://api.clickmeeting.com/v1/file-library/conferences/42");
    assert.equal(request.method, "GET");
    return Response.json(files);
  });
  const result = await client.callTool({ name: "list_files", arguments: { room_id: 42 } });
  assert.deepEqual(readResult(result), files);
});

const pdfTool = {
  name: "generate_pdf_report",
  arguments: { room_id: 42, session_id: 84, lang: "pl", max_wait_seconds: 1 },
};

test("returns the URL for a finished report and reports a ClickMeeting failure as an error", async (t) => {
  const finished = { status: "FINISHED", url: "https://example.invalid/report.pdf" };
  const replies = [finished, { status: "FAILED" }];
  const client = await connectWithMockFetch(t, async () => Response.json(replies.shift()));

  assert.deepEqual(readResult(await client.callTool(pdfTool)), finished);
  const failed = await client.callTool(pdfTool);
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /failed to generate the PDF report/);
  assert.equal(replies.length, 0);
});

test("applies the PDF deadline while waiting between requests", { timeout: 2800 }, async (t) => {
  const pending = { status: "IN_PROGRESS", progress: 10 };
  const client = await connectWithMockFetch(t, async () => Response.json(pending));
  const result = readResult(await client.callTool(pdfTool));
  assert.equal(result.timed_out, true);
  assert.deepEqual(result.last_status, pending);
});

test("applies the PDF deadline to a stalled request", { timeout: 2800 }, async (t) => {
  const client = await connectWithMockFetch(t, async (_url, request) => {
    await delay(5000, undefined, { signal: request.signal });
    assert.fail("Expected the in-flight request to be cancelled");
  });
  const result = readResult(await client.callTool(pdfTool));
  assert.equal(result.timed_out, true);
  assert.equal(result.last_status, null);
});
