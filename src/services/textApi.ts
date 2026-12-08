import { supabase } from '../lib/supabase';

/** Single-shot text completion through the existing v1-chat-completion edge function. */
export async function completeText(prompt: string, model: string, webSearch = false): Promise<string> {
  const { data, error } = await supabase.functions.invoke('v1-chat-completion', {
    body: { prompt, model, webSearch, files: [] },
  });
  if (error) throw new Error(error.message || 'Request failed. Please try again.');
  if (!data || typeof data.text !== 'string') {
    throw new Error((data && typeof data.error === 'string' && data.error) || 'Invalid response from server.');
  }
  return data.text;
}
