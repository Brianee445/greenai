# Green AI – steps 1–3 (theme, auth, shell)

NOT built or type-checked in the sandbox (no network for npm). Run `npm install && npm run build` first and fix any type errors.

## Step 1 – Themes
- `src/theme/` ThemeProvider (Day / Night / System), `useTheme`, `ThemeToggle`
- Colour tokens as CSS variables in `src/index.css`; Tailwind names in `tailwind.config.js`
  (`bg-bg bg-surface bg-surface-2 border-line text-fg text-muted bg-accent text-accent-ink text-on-accent text-danger`)
- No-flash theme script in `index.html`; Inter loaded there (removed the CSS @import)
- Existing users' old `darkMode` setting is migrated once; new users start on System
- Admin panel (`/ops`) is unchanged and stays dark-only

## Step 2 – Auth (Claude-style)
- Centred layout, Google button, divider, email + password (show/hide), theme toggle
- Login, Register, Forgot, Reset and the auth modal all use the new tokens
- Google sign-in: enable the Google provider in Supabase Auth and add `<your-url>/agent` to redirect URLs

## Step 3 – App shell
- Routes: `/agent`, `/agent/project`, `/humanize`, `/research`, `/companion`, `/connect`, `/memory`, `/chat`
- Bottom nav on mobile, left rail on desktop; account menu (theme, plan, billing, sign out)
- Real now: Humanize (rewrite via existing edge function, readability stats only), Memory and Project (stored locally), Connect toggles for built-in tools
- Preview only: Agent run (scripted sample, labelled), Research results, OAuth connectors ("Connect" shows a not-available note)
- Classic chat kept at `/chat`; `/companion` is the same chat forced into companion mode. It still has its old inner styling.

---

# Step 4 – Agent loop

## What it does
`supabase/functions/v1-agent-run` runs Gemini function-calling with server-side tools and streams progress (SSE) to the Agent screen.
- Tools: `set_plan`, `web_search` (web or scholar, real source links from Google grounding), `get_memory`, `save_memory`, `draft_message`
- `draft_message` pauses the run for approval. Approve / Edit / Decline resume it. It only saves a copyable draft; nothing is sent (no Gmail/WhatsApp connector yet)
- The agent is told which apps are not connected and not to pretend otherwise
- Signed-in users only. One run costs one daily chat message (resuming is free). Plan picks the model (free: gx-1.5, paid: gx-2.0). Max 8 model turns per run
- Run state lives in `agent_runs`, written only by the function (service role), so a client cannot forge the transcript or the pending approval

## Deploy
1. Run migration `supabase/migrations/00019_create_agent_tables.sql` (`supabase db push`)
2. Deploy the function (your GitHub Action deploys everything under `supabase/functions` on push to main). Secrets needed: `GEMINI_API_KEY`, `SB_URL`, `SB_SERVICE_ROLE_KEY` (already used by your other functions)
3. Redirect URLs for Google sign-in: `https://<your-site>/agent` and `http://localhost:5173/agent`

## Also changed
- Memory screen now saves to Supabase (`user_memory`) when signed in; guests stay on the device. The agent reads it
- Built-in tools (PDF, search, image) are on by default; the Connect screen toggles them. Turning "Web and Scholar search" off disables `web_search`
- Agent screen: real run view, sources list, draft cards, stop button, retry. Guests get the sign-in prompt

## Tested / not tested
- Tested: the function's loop, approval pause/resume, double-resume guard, decline, memory write, step cap and quota/charge-once logic, against a scripted fake Gemini and fake database (all passed)
- Not tested: real Gemini calls, real Supabase, the browser UI, `npm run build`

## Agent chat update

- The Agent screen is now the chat. Sending a message hides the shortcuts and sample tasks and turns the screen into a thread at `/agent/:threadId`. Threads persist in `conversations` and `messages`, listed at `/history` (Chats tab).
- Removed: the old chat UI, the Companion screen and tab, voice notes and audio upload, Google sign-in.
- Every message goes straight to `v1-agent-run` (Gemini). No scripted replies. Memory is read or saved only when the user asks.
- `vercel.json` rewrites all paths to `index.html`, so refreshing any page no longer 404s.
- Telegram replaces WhatsApp. Connectors use icon tiles. To use an official logo, set `logo` on the connector in `src/connectors/catalog.ts`.
- Deploy: run migration `00019`, deploy `v1-agent-run` (secrets `GEMINI_API_KEY`, `SB_URL`, `SB_SERVICE_ROLE_KEY`), then redeploy on Vercel.
- Not build-tested here (no npm access). Only syntax and import checks, plus fake-Gemini tests of the function.

## Polish update

- Research is now **Explore** (`/explore`): general capability cards (Companion, Research, Write, Learn, Code, Draft, Summarise, Image, Humanize, Project). `/research` redirects there.
- Home shortcuts and sample tasks show only until someone has chatted (device flag, plus a check of saved chats). After that, a minimal "What's on your mind?" home.
- Composer: dictation (mic, browser speech recognition) and a three-dot menu with Web search, Image generation, Model (Smart/Fast), Design systems and Plugins (both "Soon").
- Memory page redone: Use-memory switch, remembered notes (add/forget), editable "About you", reset. Memory is also saved by the agent on request (`notes`).
- Settings (`/settings`) and Privacy and data (`/settings/privacy`): theme, model, memory, export, reset memory, delete all chats. Admin console link appears for admins.
- Thinking phases (Reckoning, Blushing, Pondering...), page and message animations, reduced-motion respected.
- `v1-agent-run`: rate limits now say "Green is getting a lot of traffic right now"; accepts `model` and `memory` preferences. Redeploy it.
- Admin: sign in at `/ops/login`. The account needs `role = 'super_admin'` in `profiles`, and `v1-admin-check` must be deployed.

## Admin passcode

- Set a Supabase secret `ADMIN_PASSCODE`. Anyone signed in who enters it at `/ops/login` gets full admin. Change the secret and every holder is locked out on their next request. The `profiles.role` route still works but is no longer needed.
- Redeploy all `v1-admin-*` functions (they share `_shared/admin.ts`).
- Brute-force protection is the existing per-IP rate limit. The passcode is kept in sessionStorage and sent as the `x-admin-passcode` header.

## Double send + Ops console reskin

- Double send: a synchronous lock in `useAgentChat.send`, a duplicate-tap guard in the composer, and dictation de-duplication (Android Chrome repeats phrases).
- Admin console reskinned as a tactical HUD (`src/admin/ops.css`, scoped to `.ops`): grid and scanlines, corner brackets, mono and Rajdhani type, live UTC clock, status lights. Existing admin pages inherit it via class remapping.
- Admin functions URL falls back to `VITE_SUPABASE_URL/functions/v1` (`admin/services/functionsUrl.ts`).
- Still placeholders: Prompts, Files, Feature Flags, Audit Logs, System Health.

## Gemini first, NVIDIA fallback

- `v1-agent-run` tries Gemini first. If Gemini is rate limited or down before it says anything, NVIDIA (`nvidia/nemotron-3-super-120b-a12b`) takes over for the rest of that run. Safety blocks do not fall back.
- Search: Google's built-in grounding on Gemini, Tavily on NVIDIA (and if Gemini search fails).
- Secrets: `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `TAVILY_API_KEY`. Optional: `NVIDIA_MODEL`, `NVIDIA_VISION_MODEL` (images on NVIDIA; without it images are ignored there), `NVIDIA_THINKING=on`, `LLM_PROVIDER=nvidia` (NVIDIA first).
- Identity rules (from the old `geminiApi.ts`: creator Sofiri Clarkson Isaiah-Green, Greenxchange Tech Lab, RSU/VC info) are now in the agent's system prompt, and the model must never name Google, Gemini, NVIDIA or any provider as its maker.

## Artifacts, uploads, copilot pill

- Artifacts: the model writes `<artifact ...>` blocks (code, html, markdown, svg). The chat shows a card; the panel has an editor-style code view (line numbers, live typing), Preview/Run (HTML, SVG and JavaScript in a sandboxed frame; Markdown rendered), Copy and Download (documents: PDF via print dialog, Word .doc, .md, .html). Stored inside the message text, so they survive reloads; re-sending the same id creates v2, v3.
- Uploads: PDF, DOCX, ZIP (file tree plus readable text files), images, and many text/code formats. Click a file chip for a preview (this session only; after a reload only the names are kept).
- Navigation: inside a chat the bottom tabs fold into a draggable circular pill on the right edge; tap it for the page list. Desktop keeps the side rail.
- `v1-agent-run`: artifact instructions in the prompt, 16k output tokens, longer history and attachment limits. Redeploy it.
- Python is not run in the browser (HTML and JavaScript only).

- NVIDIA models are a list in code (`NVIDIA_MODELS` array in `v1-agent-run/index.ts`); a model returning 404/410 is skipped.

## Documents, modes, pill everywhere, Artifacts tab

- Documents render on a designed "paper" page (serif, accent rules, tables, callouts, nested lists, working table-of-contents links); PDF/Word/HTML exports use the same styling.
- Emojis are stripped from code, web and SVG artifacts and banned in the prompt; icons must come from real icon packs.
- Uploaded file contents (zip, docx, pdf, text) are now saved with the message and fed back on later turns. Artifacts page (`/artifacts`) lists everything written, with "Download all (.zip)".
- Companion (emotional) and Humanize are agent modes (server prompt sections), started from Explore. The old Humanize screen is removed; `/humanize` redirects to the agent in Humanize mode.
- Bottom tabs removed; the draggable pill appears on every page (Agent, Explore, Chats, Artifacts, Connect, Memory).
- Glowing animated ring on the composer; animated Green card while an artifact is being written.
- Redeploy `v1-agent-run`.

## Identity lock, longer answers, real documents, connectors batch

- Identity: prompt rewritten (name only for the creator, lead engineer Ede Wesley when asked, no university or personal details). Direct "who built you / what model are you" questions get a fixed answer with no model call. A streaming filter rewrites any sentence where the model claims to be, or to be built by, a named model or vendor (skips code, fences and artifacts).
- Answers: prompt now asks for full, well-explained answers (about 150-400 words for explanations), short for small talk.
- Documents: new engine in `src/chat/doc/` (front matter, letterhead left/center/band, `::: right|center|justify`, `\newpage`, nested lists, tables). Same parser drives the preview, the print/PDF page and a real `.docx` (letterhead on page 1, slim header after, page X of Y, native lists and tables). PDF still uses the browser print dialog (Save as PDF).
- Connectors: Telegram (bot token, link chat, approved messages are really delivered to your own chat), Zotero (search + APA), Mood Tracker. New function `v1-connectors`, migration `00020_connectors_plugins.sql`. Tokens stay server side.
- Plugins (6 built-in + 3 custom) and Design systems (5 presets + custom): Connect screen now has Connectors / Plugins / Design tabs; the composer menu links to them.
- Deploy: run migration 00020, deploy `v1-connectors`, redeploy `v1-agent-run`.

## Security pass and the full admin console

- Admin layout fixed: the console is its own fixed-height scroll area (the page body no longer has to scroll).
- New admin pages: Feature flags (kill switches enforced by the agent), Audit logs (+ security events), System health (DB latency, secrets set/missing, runs, error rate, provider split, recent errors), Prompts (analytics + operator notes appended to the agent prompt), Files.
- Agent: refuses banned/suspended accounts, 20 runs/min burst limit, maintenance mode and tool kill switches, untrusted-content rule, provider recorded per run.
- Admin passcode lockout (5 failures per 15 min per address) and sign-in events.
- Telegram is back to "Soon" in the UI; Zotero and Mood stay live.
- vercel.json security headers; SECURITY.md checklist.
- Deploy: run migration 00021, deploy the 5 new `v1-admin-*` functions, `_shared/admin.ts` users and `v1-agent-run`, then the frontend.
