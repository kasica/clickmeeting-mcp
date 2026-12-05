import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe } from "./helpers.js";

export const registerRecordingTools: RegisterFn = (server, client) => {
  server.registerTool(
    "list_recordings",
    {
      title: "List recordings",
      description:
        "List recordings. Omit room_id to list all recordings on the account (GET /conferences/recordings); pass room_id to list recordings for a single room.",
      inputSchema: {
        room_id: z
          .number()
          .int()
          .optional()
          .describe("Optional room id to scope to one conference."),
      },
    },
    safe(async ({ room_id }) => {
      const path = room_id
        ? `/conferences/${room_id}/recordings`
        : "/conferences/recordings";
      const data = await client.get(path);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "publish_recording",
    {
      title: "Publish recording",
      description:
        "Publish a recording so it becomes accessible via its share URL.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        recording_id: z.number().int().describe("The recording id."),
      },
    },
    safe(async ({ room_id, recording_id }) => {
      const data = await client.postForm(
        `/conferences/${room_id}/recordings/${recording_id}/publish`,
        {},
      );
      return jsonResult(data ?? { published: true, recording_id });
    }),
  );

  server.registerTool(
    "unpublish_recording",
    {
      title: "Unpublish recording",
      description: "Unpublish (hide) a previously published recording.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        recording_id: z.number().int().describe("The recording id."),
      },
    },
    safe(async ({ room_id, recording_id }) => {
      const data = await client.postForm(
        `/conferences/${room_id}/recordings/${recording_id}/unpublish`,
        {},
      );
      return jsonResult(data ?? { unpublished: true, recording_id });
    }),
  );

  server.registerTool(
    "delete_recording",
    {
      title: "Delete recording",
      description:
        "DESTRUCTIVE: permanently delete a recording. Cannot be undone. Confirm with the user (recording id + room) before calling.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        recording_id: z.number().int().describe("The recording id to delete."),
        confirm: z
          .boolean()
          .describe("Must be true to proceed. Set only after user confirmation."),
      },
    },
    safe(async ({ room_id, recording_id, confirm }) => {
      if (!confirm) {
        return jsonResult(
          "Deletion aborted: `confirm` was not true. Confirm with the user, then retry with confirm=true.",
        );
      }
      const data = await client.delete(
        `/conferences/${room_id}/recordings/${recording_id}`,
      );
      return jsonResult(data ?? { deleted: true, recording_id });
    }),
  );
};
