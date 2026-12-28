# Architecture

MCP clients start index.ts over stdio. The dashboard starts the same entry point in dashboard mode. Each opens a SQLite WAL connection to the user's database. Optional stateless HTTP creates a server per request. Active clients report recent activity.

1. Tools validate payloads with Zod. Media passes through Sharp with pixel and byte limits. Only a UUID travels in draft data.
2. Publishing and scheduling record pending requests. Browser review checks the same payload, time and current credential slot. Editing or cancelling invalidates authorization.
3. The dashboard scans SQLite every two seconds. A conditional update claims a due scheduled row under a unique normalized content hash. The hash ignores destination within a platform, so deliberate reuse also triggers suppression.
4. A provider response with an identifier records publication. Rate limits pause delivery. Ambiguous outcomes stay in history for manual reconciliation. A crash during a send may leave a sending row. Check the remote account before acting.
5. Read operations can safely be repeated after backoff. Metrics are fetched on demand. Activity stores action, timestamp and post ID.

Each installation supports one account per provider. Local calendar times become absolute timestamps. Hosts use fixed destinations. Browser requests check Host, Origin and a session header. The design assumes trusted local processes.

## Open-source references

- [Crosspost](https://github.com/humanwhocodes/crosspost) illustrates independent posting strategies. Provider-specific checks live in publish.ts.
- [Bluesky AT Protocol](https://github.com/bluesky-social/atproto) documents post records and UTF-8 facet offsets.
- [QueueZen](https://github.com/epifive/queuezen) and [LightPost](https://github.com/brainstormity/LightPost) cover approval queues and personal scheduling.
- [Shoutrrr](https://github.com/coollabsio/shoutrrr) provides a reference for multi-network publishing.
- [Postiz](https://github.com/gitroomhq/postiz-app) and [Mixpost](https://github.com/inovector/mixpost) provide broader examples of self-hosted account management and calendars.
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) supplies the client, server and transport implementations.

The scheduler and dashboard were implemented locally. Review each project's license before adapting source.
