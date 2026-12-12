-- Connected accounts (service role only: tokens never reach the browser) and mood logs.
CREATE TABLE IF NOT EXISTS user_connectors (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, connector_id)
);
ALTER TABLE user_connectors ENABLE ROW LEVEL SECURITY; -- no policies: only edge functions (service role) can read or write

CREATE TABLE IF NOT EXISTS mood_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score int NOT NULL CHECK (score BETWEEN 1 AND 10),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mood_logs_user_idx ON mood_logs (user_id, created_at DESC);
ALTER TABLE mood_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mood_logs_owner" ON mood_logs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
