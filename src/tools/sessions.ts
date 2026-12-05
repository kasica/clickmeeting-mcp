import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe } from "./helpers.js";

export const registerSessionTools: RegisterFn = (server, client) => {
  server.registerTool(
    "list_sessions",
    {
      title: "List sessions",
      description:
        "List past sessions (occurrences) of a conference/webinar. Each session has a session_id used for attendance and reports.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
      },
    },
    safe(async ({ room_id }) => {
      const data = await client.get(`/conferences/${room_id}/sessions`);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "get_session",
    {
      title: "Get session",
      description:
        "Get summary details of a single session (start/end, attendee counts, duration).",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        session_id: z.number().int().describe("The session id."),
      },
    },
    safe(async ({ room_id, session_id }) => {
      const data = await client.get(
        `/conferences/${room_id}/sessions/${session_id}`,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "list_session_attendees",
    {
      title: "List session attendees",
      description:
        "List attendees of a specific session, including time in room, ratings, and poll answers where available.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        session_id: z.number().int().describe("The session id."),
      },
    },
    safe(async ({ room_id, session_id }) => {
      const data = await client.get(
        `/conferences/${room_id}/sessions/${session_id}/attendees`,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "list_session_registrations",
    {
      title: "List session registrations",
      description:
        "List registrations tied to a specific session (who registered for that occurrence).",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        session_id: z.number().int().describe("The session id."),
      },
    },
    safe(async ({ room_id, session_id }) => {
      const data = await client.get(
        `/conferences/${room_id}/sessions/${session_id}/registrations`,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "generate_pdf_report",
    {
      title: "Generate session PDF report",
      description:
        "Request a PDF attendance/statistics report and wait for its download URL. Returns an error if generation fails, or a status update if the wait limit expires.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        session_id: z.number().int().describe("The session id."),
        lang: z
          .string()
          .default("en")
          .describe("Report language, e.g. 'pl' or 'en'."),
        max_wait_seconds: z
          .number()
          .int()
          .min(1)
          .max(120)
          .default(60)
          .describe("Total seconds allowed for requests and polling pauses."),
      },
    },
    safe(async ({ room_id, session_id, lang, max_wait_seconds }) => {
      const path = `/conferences/${room_id}/sessions/${session_id}/generate-pdf/${encodeURIComponent(
        lang,
      )}`;

      const deadline = AbortSignal.timeout(max_wait_seconds * 1000);
      let last: unknown = null;

      try {
        while (true) {
          deadline.throwIfAborted();
          last = await client.get(path, deadline);
          const report = typeof last === "object" && last !== null
            ? last as Record<string, unknown>
            : {};
          const state = report.status ?? report.state;
          const status = typeof state === "string" ? state.toUpperCase().replaceAll(" ", "_") : undefined;
          const url = report.url ?? report.file_url;

          if (status === "FAILED") throw new Error("ClickMeeting failed to generate the PDF report.");
          if (status === "FINISHED" || (status === undefined && typeof url === "string")) {
            if (typeof url !== "string" || !url) throw new Error("The finished PDF report has no download URL.");
            return jsonResult(last);
          }
          if (status !== "NEW" && status !== "IN_PROGRESS") {
            throw new Error("ClickMeeting returned an unrecognized PDF report status.");
          }
          await delay(3000, undefined, { signal: deadline });
        }
      } catch (error) {
        if (!deadline.aborted) throw error;
        return jsonResult({
          timed_out: true,
          note: "The report wait limit expired. Call generate_pdf_report again to check its status.",
          last_status: last,
        });
      }
    }),
  );
};
