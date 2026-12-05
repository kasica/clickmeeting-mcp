import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe, flattenForm } from "./helpers.js";

export const registerTokenTools: RegisterFn = (server, client) => {
  server.registerTool(
    "generate_tokens",
    {
      title: "Generate access tokens",
      description:
        "Generate access tokens for a token-protected room (access_type=3). Max 1000 per request. Only generate as many tokens as you realistically need for expected attendees.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        how_many: z
          .number()
          .int()
          .min(1)
          .max(1000)
          .describe("Number of tokens to generate (1-1000)."),
      },
    },
    safe(async ({ room_id, how_many }) => {
      const data = await client.postForm(
        `/conferences/${room_id}/tokens`,
        flattenForm({ how_many }),
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "list_tokens",
    {
      title: "List access tokens",
      description:
        "List access tokens already generated for a token-protected room, including their used/unused status.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
      },
    },
    safe(async ({ room_id }) => {
      const data = await client.get(`/conferences/${room_id}/tokens`);
      return jsonResult(data);
    }),
  );
};
