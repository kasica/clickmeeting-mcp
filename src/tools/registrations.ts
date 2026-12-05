import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe, flattenForm } from "./helpers.js";

export const registerRegistrationTools: RegisterFn = (server, client) => {
  server.registerTool(
    "register_participant",
    {
      title: "Register participant",
      description:
        "Register a participant for a webinar's registration form (POST /conferences/{room_id}/registration). Sent as form-urlencoded. Optionally triggers a confirmation email in the chosen language.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        first_name: z.string().describe("Participant first name."),
        last_name: z.string().describe("Participant last name."),
        email: z.string().email().describe("Participant email address."),
        company: z.string().optional().describe("Participant company (optional)."),
        send_confirmation_email: z
          .boolean()
          .default(true)
          .describe("Send a confirmation email to the participant."),
        confirmation_email_lang: z
          .string()
          .default("en")
          .describe("Confirmation email language, e.g. 'pl' or 'en'."),
      },
    },
    safe(async ({
      room_id,
      first_name,
      last_name,
      email,
      company,
      send_confirmation_email,
      confirmation_email_lang,
    }) => {
      const fields: Record<string, string | number | boolean> = {
        "registration[1]": first_name,
        "registration[2]": last_name,
        "registration[3]": email,
        "confirmation_email[enabled]": send_confirmation_email ? 1 : 0,
        "confirmation_email[lang]": confirmation_email_lang,
      };
      if (company) fields["registration[10]"] = company;
      const data = await client.postForm(
        `/conferences/${room_id}/registration`,
        fields,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "list_registrations",
    {
      title: "List registrations",
      description:
        "List people who registered for a webinar. scope='all' returns every registration; 'active' returns only confirmed/active ones.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        scope: z
          .enum(["all", "active"])
          .default("all")
          .describe("'all' or 'active'."),
      },
    },
    safe(async ({ room_id, scope }) => {
      const data = await client.get(
        `/conferences/${room_id}/registrations/${scope}`,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "send_invitation_email",
    {
      title: "Send invitation emails",
      description:
        "Send webinar invitation emails to one or more attendees in a given language (POST /conferences/{room_id}/invitation/email/{lang}). Choose a template and the role attendees join as.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        lang: z
          .string()
          .describe("Email language, e.g. 'pl' or 'en'."),
        attendees: z
          .array(z.string().email())
          .min(1)
          .describe("Email addresses to invite."),
        template: z
          .enum(["basic", "advanced"])
          .default("basic")
          .describe("Invitation email template."),
        role: z
          .enum(["listener", "presenter"])
          .default("listener")
          .describe("Role the invitee joins as."),
      },
    },
    safe(async ({ room_id, lang, attendees, template, role }) => {
      const body = flattenForm({
        attendees: attendees.map((email) => ({ email })),
        template,
        role,
      });
      const data = await client.postForm(
        `/conferences/${room_id}/invitation/email/${encodeURIComponent(lang)}`,
        body,
      );
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "create_autologin_url",
    {
      title: "Create autologin URL",
      description:
        "Generate an autologin hash for a room and return a ready-to-use join URL of the form {room_url}?l={hash}. Lets a named attendee join directly without the lobby form.",
      inputSchema: {
        room_id: z.number().int().describe("The conference room id."),
        email: z.string().email().describe("Attendee email."),
        nickname: z.string().describe("Display name in the room."),
        role: z
          .enum(["listener", "presenter", "host"])
          .default("listener")
          .describe("Role to join as."),
      },
    },
    safe(async ({ room_id, email, nickname, role }) => {
      const hashResp = (await client.postForm(
        `/conferences/${room_id}/room/autologin_hash`,
        flattenForm({ email, nickname, role }),
      )) as Record<string, unknown> | null;

      // The room URL is not returned by the hash endpoint; fetch it. The
      // GET /conferences/{id} response wraps the room under a `conference` key.
      const confResp = (await client.get(`/conferences/${room_id}`)) as Record<
        string,
        unknown
      > | null;
      const conf =
        (confResp?.conference as Record<string, unknown> | undefined) ??
        confResp ??
        undefined;

      const hash =
        (hashResp?.autologin_hash as string | undefined) ??
        (hashResp?.hash as string | undefined) ??
        (typeof hashResp === "string" ? hashResp : undefined);
      const roomUrl = conf?.room_url as string | undefined;

      const join_url =
        roomUrl && hash ? `${roomUrl}?l=${hash}` : undefined;

      return jsonResult({
        join_url,
        room_url: roomUrl,
        autologin_hash: hash,
        raw_hash_response: hashResp,
      });
    }),
  );
};
