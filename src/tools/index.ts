import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ClickMeetingClient } from "../client.js";
import { registerConferenceTools } from "./conferences.js";
import { registerRegistrationTools } from "./registrations.js";
import { registerTokenTools } from "./tokens.js";
import { registerSessionTools } from "./sessions.js";
import { registerRecordingTools } from "./recordings.js";
import { registerFileTools } from "./files.js";
import { registerMiscTools } from "./misc.js";

export function registerAllTools(
  server: McpServer,
  client: ClickMeetingClient,
): void {
  registerConferenceTools(server, client);
  registerRegistrationTools(server, client);
  registerTokenTools(server, client);
  registerSessionTools(server, client);
  registerRecordingTools(server, client);
  registerFileTools(server, client);
  registerMiscTools(server, client);
}
