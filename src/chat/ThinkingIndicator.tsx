import { useEffect, useState } from 'react';

const WORDS = [
  'Reckoning', 'Pondering', 'Blushing', 'Mulling it over', 'Brewing', 'Conjuring', 'Noodling',
  'Percolating', 'Simmering', 'Daydreaming', 'Connecting dots', 'Scheming', 'Marinating', 'Wondering',
];

export function ThinkingIndicator({ compact = false }: { compact?: boolean }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * WORDS.length));
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % WORDS.length), 2200);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="flex items-center gap-3 animate-fadeIn" role="status" aria-live="polite">
      <span className="relative grid h-7 w-7 place-items-center">
        <span className="absolute inset-0 rounded-full bg-accent/30 animate-ping-slow" />
        <span className="h-3 w-3 rounded-full bg-accent animate-orb" />
      </span>
      <span key={i} className={`shimmer-text font-medium animate-fadeIn ${compact ? 'text-sm' : 'text-[15px]'}`}>
        {WORDS[i]}
        <span className="dots" aria-hidden />
      </span>
    </div>
  );
}
