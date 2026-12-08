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
