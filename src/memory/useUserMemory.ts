import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/hooks/useAuth';

// Guests: stored on this device. Signed in: stored in Supabase (user_memory) so
// the agent can read it, with a local copy as an offline fallback.
export interface UserMemory {
  projectTopic: string;
  department: string;
  supervisorStyle: string;
  writingStyle: string;
  notes: string[];
}

const KEY = 'greenai-user-memory';
const EMPTY: UserMemory = { projectTopic: '', department: '', supervisorStyle: '', writingStyle: '', notes: [] };

export function readUserMemory(): UserMemory {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<UserMemory>) };
  } catch {
    /* ignore */
  }
  return { ...EMPTY };
}

function writeLocal(m: UserMemory | null) {
  try {
    if (m) window.localStorage.setItem(KEY, JSON.stringify(m));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function useUserMemory() {
  const { user } = useAuth();
  const userId = user?.id;
  const [memory, setMemory] = useState<UserMemory>(readUserMemory);
  const [loaded, setLoaded] = useState(!userId);

  // Pull the saved copy when signed in
  useEffect(() => {
    if (!userId) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    supabase
      .from('user_memory')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) {
          const next: UserMemory = {
            projectTopic: data.project_topic,
            department: data.department,
            supervisorStyle: data.supervisor_style,
            writingStyle: data.writing_style,
            notes: Array.isArray(data.notes) ? (data.notes as unknown[]).filter((n): n is string => typeof n === 'string') : [],
          };
          setMemory(next);
          writeLocal(next);
        }
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const save = useCallback(
    async (next: UserMemory): Promise<boolean> => {
      setMemory(next);
      writeLocal(next);
      if (!userId) return true;
      const { error } = await supabase.from('user_memory').upsert({
        user_id: userId,
        project_topic: next.projectTopic,
        department: next.department,
        supervisor_style: next.supervisorStyle,
        writing_style: next.writingStyle,
        notes: next.notes,
        updated_at: new Date().toISOString(),
      });
      if (error) console.error('Could not save memory:', error);
      return !error;
    },
    [userId]
  );

  const clear = useCallback(async (): Promise<boolean> => {
    setMemory({ ...EMPTY });
    writeLocal(null);
    if (!userId) return true;
    const { error } = await supabase.from('user_memory').delete().eq('user_id', userId);
    if (error) console.error('Could not clear memory:', error);
    return !error;
  }, [userId]);

  return { memory, loaded, save, clear };
}
