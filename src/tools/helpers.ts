import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ClickMeetingClient, ClickMeetingError } from "../client.js";

export type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

/** Wrap arbitrary data as a pretty-printed JSON text result. */
export function jsonResult(data: unknown): ToolResult {
  const text =
    typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: "text", text }] };
}

/** Turn a thrown error into a readable error tool result. */
export function errorResult(err: unknown): ToolResult {
  let text: string;
  if (err instanceof ClickMeetingError) {
    text = err.message;
  } else if (err instanceof Error) {
    text = err.message;
  } else {
    text = String(err);
  }
  return { content: [{ type: "text", text: `Error: ${text}` }], isError: true };
}

/**
 * Wrap a tool handler so any thrown error becomes a clean error result instead
 * of crashing the MCP request.
 */
export function safe<A>(
  handler: (args: A) => Promise<ToolResult>,
): (args: A) => Promise<ToolResult> {
  return async (args: A) => {
    try {
      return await handler(args);
    } catch (err) {
      return errorResult(err);
    }
  };
}

export type RegisterFn = (server: McpServer, client: ClickMeetingClient) => void;

/** Drop undefined values so we don't send null-ish fields to the API. */
export function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

/**
 * Flatten a nested object into form-urlencoded fields using PHP-style bracket
 * notation, e.g. { registration: { enabled: true } } -> "registration[enabled]"=1.
 * Booleans become 1/0; undefined/null are dropped. The ClickMeeting API expects
 * this shape for conference create/update.
 */
export function flattenForm(
  obj: Record<string, unknown>,
  prefix = "",
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;
    const fieldKey = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        const itemKey = `${fieldKey}[${i}]`;
        if (item && typeof item === "object") {
          Object.assign(out, flattenForm(item as Record<string, unknown>, itemKey));
        } else if (item !== undefined && item !== null) {
          out[itemKey] = typeof item === "boolean" ? (item ? 1 : 0) : (item as string | number);
        }
      });
    } else if (typeof value === "object") {
      Object.assign(out, flattenForm(value as Record<string, unknown>, fieldKey));
    } else {
      out[fieldKey] = typeof value === "boolean" ? (value ? 1 : 0) : (value as string | number);
    }
  }
  return out;
}
