-- Agent memory (what Green AI remembers about the user) and agent run state.

CREATE TABLE IF NOT EXISTS public.user_memory (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  project_topic TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  supervisor_style TEXT NOT NULL DEFAULT '',
  writing_style TEXT NOT NULL DEFAULT '',
  notes JSONB NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own memory"
  ON public.user_memory FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own memory"
  ON public.user_memory FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own memory"
  ON public.user_memory FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own memory"
  ON public.user_memory FOR DELETE USING (auth.uid() = user_id);

-- Agent runs. Users can only READ their runs; the v1-agent-run function writes
-- with the service role, so a client cannot forge the saved transcript or the
-- pending approval.
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'awaiting_approval', 'done', 'error')),
  contents JSONB NOT NULL DEFAULT '[]',
  pending JSONB,
  result_text TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id ON public.agent_runs(user_id, created_at DESC);

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own agent runs"
  ON public.agent_runs FOR SELECT USING (auth.uid() = user_id);
