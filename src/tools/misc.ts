import { z } from "zod";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe, flattenForm } from "./helpers.js";

export const registerMiscTools: RegisterFn = (server, client) => {
  server.registerTool(
    "ping",
    {
      title: "Ping ClickMeeting API",
      description:
        "Verify that the configured ClickMeeting API key is valid by calling GET /ping. Returns account/service status. Use this first to confirm connectivity before other operations.",
      inputSchema: {},
    },
    safe(async () => {
      const data = await client.get("/ping");
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "list_timezones",
    {
      title: "List time zones",
      description:
        "List ClickMeeting-supported time zones. Optionally pass a two-letter country code (e.g. 'PL', 'US') to narrow results. Use these values for the `timezone` field when creating conferences.",
      inputSchema: {
        country: z
          .string()
          .length(2)
          .optional()
          .describe("Two-letter ISO country code, e.g. 'PL', 'GB', 'RO'."),
      },
    },
    safe(async ({ country }) => {
      const path = country
        ? `/time_zone_list/${encodeURIComponent(country.toUpperCase())}`
        : "/time_zone_list";
      const data = await client.get(path);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "add_contact",
    {
      title: "Add contact",
      description:
        "Add (upsert by email) a contact to the ClickMeeting account address book. Useful before sending invitations.",
      inputSchema: {
        email: z.string().email().describe("Contact email address."),
        firstname: z.string().optional().describe("Contact first name."),
        lastname: z.string().optional().describe("Contact last name."),
      },
    },
    safe(async ({ email, firstname, lastname }) => {
      const body: Record<string, string> = { email };
      if (firstname) body.firstname = firstname;
      if (lastname) body.lastname = lastname;
      const data = await client.postForm("/contacts", flattenForm(body));
      return jsonResult(data);
    }),
  );
};
