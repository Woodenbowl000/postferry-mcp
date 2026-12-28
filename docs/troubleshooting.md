# Troubleshooting

- PowerShell execution policy errors can be avoided with npm.cmd. Check node -v for Node 24. Run npm ci on the target computer to install Windows native modules.
- On EADDRINUSE check the existing dashboard on port 4876. Use the numeric loopback URL. Use the same Windows profile for clients and dashboard.
- If OAuth fails, check approval, exact redirect URI and web app secret. Restarting clears outstanding OAuth states.
- Verify saved credentials in Accounts. Check destination permissions separately. For GitHub use GraphQL node IDs. For Discord use a bot with channel access. For Reddit check subreddit rules and required flair.
- A pending post needs review in Calendar. A scheduled post needs a running dashboard. Keeping the PC asleep delays delivery. Overdue approved jobs run when the dashboard resumes.
- For uncertain or sending states inspect the destination before composing anything else. A limited job leaves a cooldown. Duplicate fingerprints persist in the database.
- If the Windows vault is unavailable, connect from the interactive Windows profile. The app requires access to the credential store.