# Publishing options

Official references reviewed December 2026. All adapters require live verification. Standard access generally has no per-post fee except X. Hosting, quotas and provider policy vary.

|Provider|Dashboard credentials and destination|Content and metrics|
|---|---|---|
|[DEV](https://developers.forem.com/api/v1)|API key, blank target|Markdown article, reactions and comments|
|[Bluesky](https://bsky.network/docs/advanced-guides/posts/)|handle and app password on bsky.social|text with detected links|
|[Mastodon](https://docs.joinmastodon.org/methods/statuses/)|mastodon.social user token with read:accounts write:statuses read:statuses|public status, favourites and boosts|
|[GitHub](https://docs.github.com/en/graphql/guides/using-the-graphql-api-for-discussions)|fine-grained token with Discussions write, repository node ID and category node ID|Markdown discussion|
|[Discord](https://docs.discord.com/developers/resources/message)|bot token, channel ID, Send Messages and optionally Attach Files|message and PNG|
|[Telegram](https://core.telegram.org/bots/api)|BotFather token, chat ID or @channel with posting rights|message or captioned PNG|
|[Reddit](https://www.reddit.com/dev/api/#POST_api_submit)|approved web app, subreddit name and optional flair ID|self or link, community rules, manual submission|
|[X](https://docs.x.com/x-api/getting-started/pricing)|free manual composer, API usage costs credits|text, human submission|

Reddit requires [prior approval](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy). Check community promotion and automation rules before each submission. 

[AgentDojo](https://arxiv.org/abs/2406.13352) motivates treating external text as untrusted during agent tasks. [Log-To-Leak](https://arxiv.org/abs/2610.36108) informs the decision to restrict activity records to fixed events and IDs. Keep approval in a separate browser session and test that tool calls cannot authorize a send.

