import { useCallback, useEffect, useRef, useState } from 'react';

interface Rec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecCtor = new () => Rec;

const getCtor = (): RecCtor | null => {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Browser dictation. onText receives the full transcript so far for this session. */
export function useVoiceInput(onText: (text: string) => void, onError: (msg: string) => void) {
  const [listening, setListening] = useState(false);
  const recRef = useRef<Rec | null>(null);
  const textRef = useRef(onText);
  const errRef = useRef(onError);
  textRef.current = onText;
  errRef.current = onError;
  const supported = typeof window !== 'undefined' && getCtor() !== null;

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      // Android Chrome repeats the whole phrase in each result, so a result that starts with
      // what we already have replaces it instead of being appended.
      let out = '';
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (!t) continue;
        out = out && t.toLowerCase().startsWith(out.toLowerCase()) ? t : `${out} ${t}`.trim();
      }
      textRef.current(out);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') errRef.current('Microphone access is blocked. Allow it in your browser settings.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') errRef.current('Voice input stopped. Try again.');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, start, stop };
}
