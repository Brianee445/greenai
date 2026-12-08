import { useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { Card, PrimaryButton, Screen, ScreenHeader, useGoBack } from '../shell/ui';
import { useUserMemory } from '../memory/useUserMemory';
import { useAuth } from '../auth/hooks/useAuth';
import { useSubscriptionContext } from '../subscriptions/providers/SubscriptionProvider';
import { getAllowedModels } from '../subscriptions/utils/quota';
import { checkQuota, recordUsage } from '../subscriptions/services/api';
import { completeText } from '../services/textApi';

type Tone = 'formal' | 'simple';

function stats(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim()).length || 1;
  return { words, avg: Math.round((words / sentences) * 10) / 10 };
}

export function HumanizeScreen() {
  const back = useGoBack('/agent');
  const { isAuthenticated } = useAuth();
  const { plan } = useSubscriptionContext();
  const { memory } = useUserMemory();
  const [tone, setTone] = useState<Tone>('formal');
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ tone: Tone; before: string; after: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const run = async () => {
    const source = text.trim();
    if (!source || busy) return;
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      if (isAuthenticated) {
        const quota = await checkQuota('chat').catch(() => null);
        if (quota && !quota.allowed) throw new Error("You've used all your daily messages. Upgrade for more.");
      }
      const models = getAllowedModels(plan?.slug);
      const model = models[models.length - 1];
      const register = tone === 'formal' ? 'a formal academic register' : 'simple, plain language';
      const style = memory.writingStyle.trim();
      const prompt = [
        `Rewrite the passage below in ${register}.`,
        'Keep every fact, number, name and citation exactly as given. Do not add claims or sources. Keep paragraph breaks and vary sentence length naturally.',
        style ? `Match this writing style: ${style}.` : '',
        'Return only the rewritten passage, with no preface.',
        '',
        'PASSAGE:',
        '"""',
        source,
        '"""',
      ].filter((l, i) => l !== '' || i > 3).join('\n');
      const after = (await completeText(prompt, model)).trim();
      setResult({ tone, before: source, after });
      if (isAuthenticated) recordUsage('chat_message', { model, mode: 'humanize' }).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.after);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  const before = result ? stats(result.before) : null;
  const after = result ? stats(result.after) : null;

  return (
    <Screen>
      <ScreenHeader title="Humanize" subtitle="Rewrite in your own style" onBack={back} />
      <div className="space-y-3 px-4">
        <div className="flex gap-3">
          {(['formal', 'simple'] as Tone[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTone(t)}
              aria-pressed={tone === t}
              className={`h-12 rounded-full border px-6 font-semibold capitalize transition ${
                tone === t ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-fg hover:bg-surface-2'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <Card className="p-4">
          <label htmlFor="humanize-text" className="text-[15px] text-muted">
            Your text
          </label>
          <textarea
            id="humanize-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="Paste your paragraph here"
            className="mt-1 w-full resize-none bg-transparent text-base text-fg outline-none placeholder:text-muted"
          />
        </Card>

        <PrimaryButton onClick={run} disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
          {busy ? 'Rewriting…' : 'Humanize'}
        </PrimaryButton>

        {error && <p className="rounded-2xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}

        {result && before && after && (
          <>
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-[15px] text-muted">{result.tone === 'formal' ? 'Formal' : 'Simple'} version</p>
                <button type="button" onClick={copy} className="flex items-center gap-1.5 text-sm font-medium text-accent-ink">
                  <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-lg leading-snug">{result.after}</p>
            </Card>
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-[15px] text-muted">Before</p>
                <p className="text-3xl font-bold">{before.words}</p>
                <p className="text-xs text-muted">words · {before.avg} per sentence</p>
              </Card>
              <Card className="p-4">
                <p className="text-[15px] text-muted">After</p>
                <p className="text-3xl font-bold text-accent-ink">{after.words}</p>
                <p className="text-xs text-muted">words · {after.avg} per sentence</p>
              </Card>
            </div>
            <p className="text-xs text-muted">
              Readability figures only. No AI-detector is connected, so no detection scores are shown. Review the rewrite before you submit it.
            </p>
          </>
        )}
      </div>
    </Screen>
  );
}
