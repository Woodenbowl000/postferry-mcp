# Security

Use a private GitHub security advisory on the hosting repository. Include a minimal reproduction with dummy data. Revoke exposed credentials at the provider.

Only grant trusted clients access. MCP exposes drafts and metadata and can cancel scheduled deliveries or disconnect accounts. Credential entry and approval are browser actions. A process with shell, browser control or database access as the same OS user can exercise that user's privileges. Restrict agent permissions accordingly.

Credentials use OS keyring entries. SQLite stores plaintext content, account labels, events and images in the user profile. Protect backups and disk access. Deleting a draft leaves uploaded media in local storage. Disconnect clears the associated vault entry. Revoke remote access separately. Keep HTTP keys in local process settings. Avoid proxying the dashboard or sharing screenshots with secrets.

Reddit uses state-bound authorization code flow and refresh. Store only app-specific credentials. Bot tokens can grant broad authority. Limit access at channel, chat and repository level.