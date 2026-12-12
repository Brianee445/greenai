import { BookOpen, Briefcase, Code2, GraduationCap, LineChart, Mic2, type LucideIcon } from 'lucide-react';

export interface PluginDef {
  id: string; // instructions live on the server, keyed by this id
  name: string;
  description: string;
  icon: LucideIcon;
  tone: string;
}

export const PLUGINS: PluginDef[] = [
  { id: 'study', name: 'Study Coach', description: 'Step-by-step teaching with practice questions', icon: GraduationCap, tone: 'bg-sky-500/15 text-sky-500' },
  { id: 'code', name: 'Code Reviewer', description: 'Bugs, security and fixes, by severity', icon: Code2, tone: 'bg-violet-500/15 text-violet-500' },
  { id: 'academic', name: 'Academic Writer (APA)', description: 'Formal writing with APA 7 structure', icon: BookOpen, tone: 'bg-rose-500/15 text-rose-500' },
  { id: 'business', name: 'Business and Letters', description: 'Letterhead letters, proposals and memos', icon: Briefcase, tone: 'bg-amber-500/15 text-amber-500' },
  { id: 'data', name: 'Data Analyst', description: 'Assumptions, method and tables', icon: LineChart, tone: 'bg-emerald-500/15 text-emerald-500' },
  { id: 'interview', name: 'Interview Coach', description: 'Mock questions with feedback', icon: Mic2, tone: 'bg-fuchsia-500/15 text-fuchsia-500' },
];

export interface DesignPreset {
  id: string;
  name: string;
  description: string;
  swatch: string[]; // preview colours
}

export const DESIGNS: DesignPreset[] = [
  { id: 'green', name: 'Green AI', description: 'Green on dark, rounded and calm', swatch: ['#0b0f0d', '#15803d', '#22c55e'] },
  { id: 'mono', name: 'Minimal Mono', description: 'Black and white, monospace, square', swatch: ['#ffffff', '#111111', '#9ca3af'] },
  { id: 'corporate', name: 'Corporate Blue', description: 'Formal blue on light grey', swatch: ['#f8fafc', '#1d4ed8', '#64748b'] },
  { id: 'editorial', name: 'Editorial Serif', description: 'Warm paper, serif headings', swatch: ['#faf7f2', '#1a1a1a', '#9a3412'] },
  { id: 'pastel', name: 'Playful Pastel', description: 'Soft colours, very rounded', swatch: ['#fde68a', '#bfdbfe', '#7c3aed'] },
];
