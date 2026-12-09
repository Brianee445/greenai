// Falls back to <VITE_SUPABASE_URL>/functions/v1 so no extra env var is needed.
export const FUNCTIONS_URL: string =
  import.meta.env.VITE_SUPABASE_FUNCTIONS_URL || `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
