import { useCallback, useState } from 'react';

// Local-only for now; moves to a Supabase table when the agent backend lands.
export interface UserMemory {
  projectTopic: string;
  department: string;
  supervisorStyle: string;
  writingStyle: string;
}

const KEY = 'greenai-user-memory';
const EMPTY: UserMemory = { projectTopic: '', department: '', supervisorStyle: '', writingStyle: '' };

export function readUserMemory(): UserMemory {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<UserMemory>) };
  } catch {
    /* ignore */
  }
  return { ...EMPTY };
}

export function useUserMemory() {
  const [memory, setMemory] = useState<UserMemory>(readUserMemory);

  const save = useCallback((next: UserMemory) => {
    setMemory(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch (err) {
      console.error('Could not save memory:', err);
    }
  }, []);

  const clear = useCallback(() => {
    setMemory({ ...EMPTY });
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, []);

  return { memory, save, clear };
}
