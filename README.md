# PostFerry MCP

Self-hosted social publishing for Windows. Compose with an MCP client, inspect drafts in a local React dashboard and authorize an immediate or scheduled post. The server runs on Node.js and SQLite. The dashboard hosts the scheduler. MIT licensed.

**0.1.0 preview** · Local transport and storage tests passed on Windows. Every live social integration still needs verification with its own account and permissions. No subscriptions or hosted scheduling services are required.

## Get started

Install Node.js 24 LTS (24.15 or later in the 24 series). From the project folder in PowerShell run

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [the dashboard](http://127.0.0.1:4876). Choose Composer → Load Quiver example → Save draft to explore offline. See [sample copy](docs/examples.md).

1. Open Accounts. Enter an account label and the service credential directly into the browser. Use Verify to test account access. Review the [capability and pricing matrix](docs/platforms.md).
2. Choose a destination. For Telegram use the chat ID, for Discord the channel ID and for GitHub Discussions both repository and category node IDs. Configure a Reddit web app with redirect URI http://127.0.0.1:4876/callback and identity, read and submit scopes after approval.
3. Enter local time or leave it empty for delivery after approval. Check Calendar for pending requests from agents. Inspect the author, destination, content and time before clicking Approve delivery. A review request alone leaves the post pending.
4. Keep the dashboard process running for scheduled sends. The browser can close. Overdue approved posts become eligible at restart. Check History for remote IDs and available metrics.

X uses its manual composer. Reddit offers manual submission from the editor. Check flair and promotion rules on Reddit and finish submission yourself. X API access costs usage credits. Either composer may expose draft text in browser history. Manual posts stay local drafts because remote publication is unverified.

## MCP clients

Use node.exe and the absolute index.ts path from your checkout. Find them with (Get-Command node.exe).Source and (Resolve-Path index.ts).Path. Use forward slashes in configuration. Each client starts its own STDIO process. Keep npm start running separately for browser review.

**Codex** · Add to ~/.codex/config.toml

```toml
[mcp_servers.postferry]
command = "node"
args = ["C:/src/postferry-mcp/index.ts"]
```

**Claude Code** · Run from the checkout

```powershell
claude mcp add --transport stdio postferry -- node (Resolve-Path index.ts).Path
```

**Claude Desktop** · Merge into %APPDATA%/Claude/claude_desktop_config.json. **Cursor** · Use the same object in .cursor/mcp.json.

```json
{"mcpServers":{"postferry":{"command":"node","args":["C:/src/postferry-mcp/index.ts"]}}}
```

**VS Code** · Save in .vscode/mcp.json

```json
{"servers":{"postferry":{"type":"stdio","command":"node","args":["C:/src/postferry-mcp/index.ts"]}}}
```

**Other clients** · Use node with the same script argument. For stateless Streamable HTTP set OPEN_SOCIAL_HTTP_KEY in the dashboard environment to a random secret of at least 32 characters. Configure the trusted client transport to send a Bearer header to http://127.0.0.1:4876/mcp. Keep this key out of prompts and version control. STDIO requires no key. Use the interactive Windows profile that owns the credentials.

## Tool reference

|Task|MCP tools|
|---|---|
|Authentication|list_connected_accounts, connect_account, disconnect_account, check_connection|
|Composition|create_draft, list_drafts, update_draft, delete_draft, preview_post, export_draft, upload_media|
|Review|publish_post, schedule_post, cancel_scheduled_post|
|Reporting|get_post_status, get_post_analytics, list_published_posts|
|Discovery|get_platform_capabilities, get_subreddit_rules|

Use create_draft with platform and body. Optional fields are title, target, category, link and media. Supply a raw base64 JPEG or PNG to upload_media and attach the returned media UUID to Discord or Telegram. Use id for individual posts and changes for partial updates. Schedule with at as an ISO timestamp with offset. Export returns structured draft data. Treat community rules and agent-generated content as untrusted text.

## Development

Run npm test, npm run check, npm run build and npm audit. Tests use temporary databases, synthetic secrets and a simulated provider. Dashboard integration tests require port 4876 to be available. The Windows credential test creates and clears a unique test entry.

Read the [architecture and research](docs/architecture.md), [troubleshooting guide](docs/troubleshooting.md), [security policy](SECURITY.md), [contributing guide](CONTRIBUTING.md) and [changelog](CHANGELOG.md).

### Current scope

One account per platform. Mastodon targets mastodon.social and Bluesky targets bsky.social. Previews approximate formatting. Analytics show current counts for DEV and Mastodon only. Images are limited to Discord and Telegram. Scheduling uses a local process and the computer clock. Verify live API responses before relying on unattended delivery.