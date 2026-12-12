# Green AI security checklist

Built in
- All secrets live in Supabase secrets; none in the repo or the browser. Connector tokens (Telegram, Zotero) are stored in a table with no client access.
- Row level security on every user table; agent runs and connector rows are written only by edge functions.
- Banned, suspended or deleted accounts are refused by the agent. Burst limit: 20 runs a minute per account, plus the daily plan quota.
- Admin: role or `ADMIN_PASSCODE`; 5 wrong passcodes from one address in 15 minutes locks that address for 15 minutes; every admin change is written to the audit log; failed and successful console sign-ins are recorded.
- Kill switches (Feature flags page): maintenance mode, web search, image generation, connectors.
- Output filter and fixed answers keep the model from revealing what it runs on. Tool, web and file text is treated as untrusted data in the prompt.
- Document preview escapes all text; HTML artifact previews run in a sandboxed frame with no access to the app.
- Response headers (vercel.json): nosniff, frame denial, referrer policy, HSTS, permissions policy, no-store and noindex on /ops.

Do in the dashboards
1. Set `ADMIN_PASSCODE` to a long random value (20+ characters) and change it if shared with someone who leaves.
2. Supabase Auth: turn on email confirmation and leaked-password protection; set the Site URL and redirect URLs to your Vercel domain only.
3. Keep the service role key out of Vercel env vars. Only `VITE_SUPABASE_URL` and the anon key belong there.
4. Rotate any key that was ever pasted in a chat or committed.
5. Back up the database (Supabase scheduled backups) before running migrations.
