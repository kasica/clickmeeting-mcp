#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ClickMeetingClient } from "./client.js";
import { registerAllTools } from "./tools/index.js";

async function main(): Promise<void> {
  const client = new ClickMeetingClient();

  const server = new McpServer({
    name: "clickmeeting-mcp",
    version: "1.0.0",
  });

  registerAllTools(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // stdio transport keeps the process alive; log to stderr only (stdout is the
  // MCP channel and must carry protocol messages exclusively).
  process.stderr.write("clickmeeting-mcp server running on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal error starting clickmeeting-mcp: ${String(err)}\n`);
  process.exit(1);
});
