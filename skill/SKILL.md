---
name: clickmeeting-webinar
description: Create and manage ClickMeeting webinars end-to-end — scheduling,
  registration setup, invitations, tokens, post-event reports and recordings.
  Use when the user asks to create a webinar, manage registrations, send
  invitations, or pull attendance/stats from ClickMeeting.
---

# ClickMeeting webinar workflow

This skill drives the `clickmeeting` MCP server. The tool descriptions already
document each endpoint's parameters — this file is about *workflow*: what to ask,
what defaults to apply, the order of operations, and the API pitfalls that are
easy to get wrong.

If `ping` fails, stop and report the error. For authorization errors, check the
API key and account access. The server reads its API key from `CLICKMEETING_API_KEY`.

## 1. Creating a webinar

Ask the user for whatever isn't already clear:

- **Name / title** (required)
- **Date and start time** — convert to ISO 8601 with the correct offset
  (e.g. `2026-09-10T14:00:00+02:00` for Warsaw summer time)
- **Duration** — pass as an `"H:MM"` string, e.g. `"1:30"` for 90 minutes
- **Access type** — open (1), password (2), or token (3). For password, collect
  the password; for token, plan to generate tokens after creation
- **Registration** — on or off

Apply these defaults unless the user says otherwise:

| Field | Default |
|---|---|
| `timezone` | `Europe/Warsaw` |
| `room_type` | `webinar` |
| `permanent_room` | `false` (scheduled event) |
| `access_type` | `1` (open) |
| `registration` | `{ enabled: true, template: 1 }` |
| `settings.thank_you_emails_enabled` | `true` |

After `create_conference`, report back the **room_url**, the **id**, and the
scheduled start — the user usually wants the link immediately.

### Pre-event email reminders

After every webinar creation, include a reminder check in the same reply.
Propose emails 24 h and 1 h before the scheduled start as a workflow default.
ClickMeeting may support other schedules. For each offset:

- Compare its scheduled instant with the current time using the event's time
  zone. If it is due or past, say the window has closed and do not promise a send.
- Direct the organizer to the webinar's **Automation** settings in the
  ClickMeeting panel to check the enabled pre-event email schedule.
- Report each offset separately as **confirmed** only when the panel or the
  organizer confirms that exact setting for this webinar. Otherwise report
  **unverified** and include any known reason (for example, disabled).
  Confirmation refers to configuration, not delivery.

The public REST API has no documented operation to set or read these reminders.
Neither `create_conference` nor `send_invitation_email` configures or verifies them.

## 2. Multilingual conventions

Match the language to the event audience. Check the language codes documented
for each API action before using a language that may not be supported.

- `send_invitation_email` `lang` and `register_participant`
  `confirmation_email_lang` should match the audience's language.
- Write `lobby_description` in the event's language.
- If the user doesn't specify, infer from the webinar title's language, and
  confirm if unsure.

## 3. Registration, invitations, access

- **`register_participant`** — for manually adding someone to the registration
  list; sends a confirmation email when enabled.
- **`send_invitation_email`** — sends real emails to attendees. This is an
  outbound action: **confirm the recipient list and language with the user
  before sending.** Choose `role: listener` for a normal webinar audience.
- **Token rooms (access_type=3)** — after creating, use `generate_tokens`. Only
  generate roughly as many as the expected audience; do not mass-generate.
- **`create_autologin_url`** — the fastest way to give one named person a
  direct join link. Returns a ready `join_url`.

## 4. Post-event workflow

Run in this order after a webinar has happened:

1. `list_sessions` — find the `session_id` of the occurrence
2. `get_session` — headline numbers (attendees, duration)
3. `list_session_attendees` — per-person attendance, ratings, poll answers
4. `generate_pdf_report` returns a download URL once the report is ready. If it
   times out, call it again with the same room, session, and language. If
   ClickMeeting reports `FAILED`, tell the user generation failed.
5. `list_recordings` — find the recording; `publish_recording` to share it

## 5. Safety rules

- **Before any delete** (`delete_conference`, `delete_recording`): show the user
  exactly what will be removed (name + id + start time) and get an explicit yes.
  These tools require `confirm: true`, which you set only after that yes.
- **Before sending invitation emails**: confirm recipients and language.
- Never generate tokens far beyond the realistic attendee count.

## 6. API pitfalls (handled by the server, but know them)

- The ClickMeeting API is **form-urlencoded**, not JSON. The MCP server handles
  this — you just pass structured tool arguments.
- **Editing the date:** when you change `starts_at` or `duration` via
  `update_conference`, you must also pass `permanent_room` (the API requires it).
  Always include it in schedule edits.
- **Listing past webinars:** `list_conferences` with `status: "inactive"` is
  paginated (250 per page) — pass `page` starting at 1 and continue if a page
  is full.
- `duration` is an `"H:MM"` string (e.g. `"2:00"`), not a number of minutes.
