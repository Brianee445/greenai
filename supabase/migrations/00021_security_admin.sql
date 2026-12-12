-- Security events (failed admin passcodes, bans, limits), admin-editable app settings,
-- agent run provider tracking and default kill-switch flags.
CREATE TABLE IF NOT EXISTS public.security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL,
  ip_address TEXT,
  user_id UUID,
  detail JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_security_events_lookup ON public.security_events(kind, ip_address, created_at DESC);
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY; -- service role only

CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}',
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY; -- service role only

ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS provider TEXT;
CREATE INDEX IF NOT EXISTS idx_agent_runs_created ON public.agent_runs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_status ON public.agent_runs(status, created_at DESC);

INSERT INTO public.feature_flags (flag_key, description, enabled, target_type) VALUES
  ('maintenance_mode', 'Stop all agent runs and show a maintenance message', false, 'global'),
  ('disable_web_search', 'Turn web search off for everyone', false, 'global'),
  ('disable_image_generation', 'Turn image generation off for everyone', false, 'global'),
  ('disable_connectors', 'Turn Telegram, Zotero and Mood tools off for everyone', false, 'global')
ON CONFLICT (flag_key) DO NOTHING;
