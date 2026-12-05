import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe, compact, flattenForm } from "./helpers.js";

const registrationSchema = z
  .object({
    enabled: z.boolean().describe("Enable a registration form for the room."),
    template: z
      .number()
      .int()
      .min(1)
      .max(3)
      .optional()
      .describe("Registration form template id (1-3)."),
  })
  .describe("Registration configuration.");

const settingsSchema = z
  .object({
    thank_you_emails_enabled: z.boolean().optional(),
    recorder_autostart_enabled: z.boolean().optional(),
    thank_you_page_url: z.string().url().optional(),
    connection_tester_enabled: z.boolean().optional(),
    show_on_personal_page: z.boolean().optional(),
    phonegateway_enabled: z.boolean().optional(),
    room_invite_button_enabled: z.boolean().optional(),
    social_media_sharing_enabled: z.boolean().optional(),
  })
  .describe("Optional room settings.")
  .passthrough();

export const registerConferenceTools: RegisterFn = (server, client) => {
  server.registerTool(
    "list_conferences",
    {
      title: "List conferences",
      description:
        "List conferences (webinars/meetings) on the account. `status` = 'active' returns upcoming/ongoing rooms; 'inactive' returns past/ended rooms (paginated, 250 per page — pass `page` starting at 1). Use this to find a room_id.",
      inputSchema: {
        status: z
          .enum(["active", "inactive"])
          .default("active")
          .describe("'active' (upcoming/ongoing) or 'inactive' (past)."),
        page: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Page number for 'inactive' (250 rooms/page)."),
      },
    },
    safe(async ({ status, page }) => {
      let path = `/conferences/${status}`;
      if (status === "inactive" && page) {
        path += `?page=${page}`;
      }
      const data = await client.get(path);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "get_conference",
    {
      title: "Get conference",
      description:
        "Fetch full details of a single conference/webinar by its room_id, including the room URL, access settings, and schedule.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
      },
    },
    safe(async ({ room_id }) => {
      const data = await client.get(`/conferences/${room_id}`);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "create_conference",
    {
      title: "Create conference",
      description:
        "Create a new conference or webinar. For a scheduled webinar set room_type='webinar', permanent_room=false, and provide starts_at (ISO 8601), duration, and timezone. access_type: 1=open, 2=password (password required), 3=token. Returns the created room including its id and room_url.",
      inputSchema: {
        name: z.string().describe("Room name / webinar title."),
        room_type: z
          .enum(["meeting", "webinar"])
          .describe("'webinar' for one-to-many, 'meeting' for collaborative."),
        permanent_room: z
          .boolean()
          .describe(
            "false = scheduled event with a start time; true = always-available room.",
          ),
        access_type: z
          .union([z.literal(1), z.literal(2), z.literal(3)])
          .optional()
          .describe("1=open, 2=password-protected, 3=token."),
        password: z
          .string()
          .optional()
          .describe("Room password (required when access_type=2)."),
        starts_at: z
          .string()
          .optional()
          .describe(
            "Event start, ISO 8601 (e.g. '2026-07-24T14:00:00+02:00'). Required for scheduled rooms.",
          ),
        duration: z
          .string()
          .optional()
          .describe(
            "Planned duration as 'H:MM' (e.g. '1:30' for 90 minutes).",
          ),
        timezone: z
          .string()
          .optional()
          .describe("IANA time zone, e.g. 'Europe/Warsaw'."),
        lobby_enabled: z.boolean().optional().describe("Enable the waiting room/lobby."),
        lobby_description: z
          .string()
          .optional()
          .describe("Text shown to attendees in the lobby."),
        custom_room_url_name: z
          .string()
          .optional()
          .describe("Custom slug for the room URL."),
        registration: registrationSchema.optional(),
        settings: settingsSchema.optional(),
      },
    },
    safe(async (args) => {
      const body = flattenForm(compact(args as Record<string, unknown>));
      const data = await client.postForm("/conferences", body);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "update_conference",
    {
      title: "Update conference",
      description:
        "Update an existing conference by room_id. IMPORTANT: when changing starts_at or duration, the API also requires permanent_room to be re-sent — always include permanent_room in such updates. Only pass fields you want to change.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id to update."),
        name: z.string().optional(),
        room_type: z.enum(["meeting", "webinar"]).optional(),
        permanent_room: z
          .boolean()
          .optional()
          .describe("Required when changing starts_at or duration."),
        access_type: z
          .union([z.literal(1), z.literal(2), z.literal(3)])
          .optional(),
        password: z.string().optional(),
        starts_at: z.string().optional().describe("New start time, ISO 8601."),
        duration: z.string().optional().describe("New duration as 'H:MM'."),
        timezone: z.string().optional(),
        lobby_enabled: z.boolean().optional(),
        lobby_description: z.string().optional(),
        custom_room_url_name: z.string().optional(),
        registration: registrationSchema.optional(),
        settings: settingsSchema.optional(),
      },
    },
    safe(async (args) => {
      const { room_id, ...rest } = args as { room_id: number } & Record<
        string,
        unknown
      >;
      const body = flattenForm(compact(rest));
      const data = await client.putForm(`/conferences/${room_id}`, body);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "delete_conference",
    {
      title: "Delete conference",
      description:
        "DESTRUCTIVE: permanently delete a conference/webinar by room_id. This cannot be undone. Before calling, show the user which room (name + id + start time) will be deleted and get explicit confirmation.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id to delete."),
        confirm: z
          .boolean()
          .describe(
            "Must be true to proceed. Set only after the user has confirmed the deletion.",
          ),
      },
    },
    safe(async ({ room_id, confirm }) => {
      if (!confirm) {
        return jsonResult(
          "Deletion aborted: `confirm` was not true. Confirm the room with the user, then retry with confirm=true.",
        );
      }
      const data = await client.delete(`/conferences/${room_id}`);
      return jsonResult(data ?? { deleted: true, room_id });
    }),
  );
};
