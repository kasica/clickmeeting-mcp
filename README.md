# Unofficial MCP server for ClickMeeting

Manage ClickMeeting webinars from an MCP client. The server runs locally over `stdio` and calls the [ClickMeeting REST API](https://dev.clickmeeting.com/api-doc/).

The maintainer has no affiliation with ClickMeeting. The ClickMeeting name identifies the service this integration connects to.

## Quick start

You need [Node.js 24 LTS](https://nodejs.org/en/download) or newer and a ClickMeeting account with API access. Generate an API key in ClickMeeting under **Account settings > API**.

```sh
git clone https://github.com/kasica/clickmeeting-mcp.git
cd clickmeeting-mcp
npm ci
npm run build
```

Configure your MCP client to run `node` with the absolute path to `dist/index.js`. Set `CLICKMEETING_API_KEY` in the server process environment. Run `ping` from your MCP client to check that the server can reach ClickMeeting with your key.

### Claude Code

Copy [`.mcp.json.example`](.mcp.json.example) to `.mcp.json`, or merge its `clickmeeting` entry into your existing file. Replace the path to `dist/index.js`. Set `CLICKMEETING_API_KEY` in the environment you launch Claude Code from. Claude Code expands the `${CLICKMEETING_API_KEY}` placeholder. Run `/mcp` to check the connection. [Claude Code MCP configuration](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcp-json)

### Claude Desktop

Add the `clickmeeting` entry to `mcpServers` in your local `claude_desktop_config.json`. Replace `${CLICKMEETING_API_KEY}` with your key in that file. Keep the config outside the repository. Use an absolute path for `command` if Desktop cannot find `node`, then restart the app.

- macOS config: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows config: `%APPDATA%\Claude\claude_desktop_config.json`

### Codex on your computer

If you already use this server in Claude Code, you can import that setup into local Codex from **Settings > Import** in the ChatGPT desktop app. Select the MCP configuration and the webinar skill if you have it installed. Review the imported settings and test `ping`. [OpenAI's import guide](https://learn.chatgpt.com/docs/import)

For a manual setup, add this entry to `~/.codex/config.toml` and start Codex with `CLICKMEETING_API_KEY` set in its environment.

```toml
[mcp_servers.clickmeeting]
command = "node"
args = ["/absolute/path/to/clickmeeting-mcp/dist/index.js"]
env_vars = ["CLICKMEETING_API_KEY"]
```

Use the absolute path to Node.js if the desktop app cannot find `node`. In a new local Codex chat, check `/mcp` and ask Codex to run `ping`. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

### ChatGPT via Secure MCP Tunnel

ChatGPT on the web uses MCP through plugins. OpenAI's Secure MCP Tunnel can launch this `stdio` server on your computer and connect it to ChatGPT over outbound HTTPS. Your plan and workspace must allow custom MCP plugins. Write tools, such as creating webinars and sending invitations, require access to full MCP. [ChatGPT custom MCP support](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)

1. Create a tunnel in [OpenAI Platform tunnel settings](https://platform.openai.com/settings/organization/tunnels) and associate it with the ChatGPT workspace you want to use. Download `tunnel-client` there or from the [official releases](https://github.com/openai/tunnel-client/releases/latest).
2. Set `CONTROL_PLANE_TUNNEL_ID` to your tunnel ID. Load the OpenAI runtime key into `CONTROL_PLANE_API_KEY` and the ClickMeeting key into `CLICKMEETING_API_KEY` in the same terminal. Replace the path below with the absolute path from your build. [Secure MCP Tunnel setup and permissions](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)

   ```sh
   tunnel-client init \
     --sample sample_mcp_stdio_local \
     --profile clickmeeting \
     --tunnel-id "$CONTROL_PLANE_TUNNEL_ID" \
     --mcp-command 'node "/absolute/path/to/clickmeeting-mcp/dist/index.js"'

   tunnel-client doctor --profile clickmeeting --explain
   tunnel-client run --profile clickmeeting
   ```

3. Keep the tunnel client running. In ChatGPT, open **Plugins > + > Add custom MCP server**, choose **Tunnel**, and select or enter your tunnel ID. This local server uses the ClickMeeting API key from its process environment. Select **No authentication** for the MCP server itself and keep the plugin private while testing. [OpenAI's custom MCP guide](https://developers.openai.com/api/docs/guides/custom-mcp-server)
4. Open a chat with the plugin enabled and ask ChatGPT to run the ClickMeeting `ping` tool.

### Optional webinar skill

[The `clickmeeting-webinar` skill](skill/SKILL.md) guides webinar setup, invitations, access, and follow-up. Set up the MCP connection first so the skill has the tools it needs.

After creating a webinar, the skill checks pre-event email reminders. The 24 h and 1 h offsets are suggested workflow defaults, not a product limit. Configure and verify each offset in the webinar’s **Automation** settings in the ClickMeeting panel. The public REST API has no documented operation to set or read reminders, and sending an invitation does not schedule one. Report each offset as confirmed or unverified. Confirmation covers the setting, not email delivery. Flag any reminder window that has already closed. [ClickMeeting registration and reminder settings](https://knowledge.clickmeeting.com/knowledge-base/tools/registration/)

**Claude Code and Codex.** Both clients can load the same folder through symlinks. Run this from the repository root on macOS or Linux. Pulling updates to this checkout also updates the linked skill. If you already have a copy of the skill installed, the commands leave it in place. [Claude Code skill locations](https://code.claude.com/docs/en/skills#choose-where-skills-load) · [Codex skill locations](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills)

```sh
for skill_dir in "$HOME/.claude/skills" "$HOME/.agents/skills"; do
  mkdir -p "$skill_dir"
  skill_link="$skill_dir/clickmeeting-webinar"
  if [ ! -e "$skill_link" ] && [ ! -L "$skill_link" ]; then
    ln -s "$PWD/skill" "$skill_link"
  fi
done
```

For a project-only install, use `.claude/skills` or `.agents/skills` in that project. On systems without symlink support, copy `skill/SKILL.md` and `LICENSE` into a folder named `clickmeeting-webinar` in the chosen location. Invoke the skill with `/clickmeeting-webinar` in Claude Code or `$clickmeeting-webinar` in Codex.

**ChatGPT.** To keep the tools and the workflow under one plugin, open your ClickMeeting plugin, choose **⋯ > Edit**, and add the skill using the name, description, and instructions from `SKILL.md`. Include `LICENSE` among its files. If you prefer a standalone skill and your workspace supports uploads, create the ZIP below from the repository root on macOS or Linux and use **Plugins > Skills > Add > Upload from your computer**. [Edit a ChatGPT plugin](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) · [Upload a skill](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

```sh
(
  set -e
  skill_bundle_dir="$(mktemp -d)"
  trap 'rm -r "$skill_bundle_dir"' EXIT
  mkdir "$skill_bundle_dir/clickmeeting-webinar"
  cp skill/SKILL.md LICENSE "$skill_bundle_dir/clickmeeting-webinar/"
  (cd "$skill_bundle_dir" && zip -qr clickmeeting-webinar.zip clickmeeting-webinar)
  mv "$skill_bundle_dir/clickmeeting-webinar.zip" ./clickmeeting-webinar.zip
)
```

## Common workflows

### Schedule and manage a webinar

1. Run `create_conference` with `room_type: "webinar"` and `permanent_room: false`. Pass an ISO 8601 start time with an offset, the IANA time zone, and a duration such as `"1:30"`.
2. Use the returned room ID for registration, invitations, or access tokens. `send_invitation_email` sends real emails. `register_participant` also sends a confirmation by default. Set `send_confirmation_email: false` to register silently.
3. For schedule edits with `update_conference`, include the room's `permanent_room` value alongside `starts_at` or `duration`.

### Get attendance and a session report

1. Use `list_sessions` to select the occurrence and `list_session_attendees` for individual attendance.
2. Call `generate_pdf_report` with the room ID, session ID, and a language such as `pl` or `en`. The tool returns the download URL when ready. If it returns `timed_out: true`, call it again to check the same report. A ClickMeeting `FAILED` response is returned as a tool error.

### Upload presentation files

Set `CLICKMEETING_UPLOAD_DIR` in the MCP server's `env` to an absolute path for a folder containing only files you intend to share. Uploads are disabled until that folder is configured. Paths must resolve inside it and each file can be up to 25 MiB.

- Account library: `upload_file` with `{"file_path":"slides.pdf"}`.
- Room library: `upload_file` with `{"file_path":"slides.pdf","room_id":12345}`. Check it with `list_files` for the same room ID.

## Tools

| Area | Tools |
| --- | --- |
| Conferences | `list_conferences`, `get_conference`, `create_conference`, `update_conference`, `delete_conference` |
| Registration and access | `register_participant`, `list_registrations`, `send_invitation_email`, `create_autologin_url`, `generate_tokens`, `list_tokens` |
| Sessions and analytics | `list_sessions`, `get_session`, `list_session_attendees`, `list_session_registrations`, `generate_pdf_report` |
| Recordings | `list_recordings`, `publish_recording`, `unpublish_recording`, `delete_recording` |
| Files | `list_files`, `upload_file` |
| Account helpers | `ping`, `list_timezones`, `add_contact` |

Use the server only with clients and ClickMeeting accounts you trust. It uses the permissions of your API key. Treat autologin URLs, access tokens, and attendance data as private. Both delete tools require `confirm: true`.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Server fails to start | Confirm `npm run build` succeeded, the client can locate Node.js, and `CLICKMEETING_API_KEY` is set in the server process. |
| `ping` returns an API error | Check the HTTP status in the tool result. Verify the key and account access for `401` or `403`. |
| Upload is rejected | Check `CLICKMEETING_UPLOAD_DIR`, whether the file resolves inside it, and the 25 MiB limit. |
| A PDF is still pending | Use the same room, session, and language to check its status again. |

## Development

```sh
npm ci
npm run typecheck
npm test
```

`npm test` builds the project and runs the tests offline with a mock ClickMeeting API. It also checks startup over `stdio`. GitHub Actions runs the same checks on Node.js 24 and 26. The source entry point is [src/index.ts](src/index.ts), HTTP handling lives in [src/client.ts](src/client.ts), and [src/tools/](src/tools/) groups the MCP tools by feature.

## License

The source is available under the MIT License with the [Commons Clause 1.0](https://commonsclause.com/). You can use the project free of charge in your business. The Commons Clause restricts selling the package itself and charging others for access to it as a service. See [LICENSE](LICENSE) for the full terms.
