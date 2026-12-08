import { Link } from 'react-router-dom';
import { Leaf, X } from 'lucide-react';

export interface AuthModalConfig {
  title: string;
  description: string;
}

interface AuthModalProps {
  isOpen: boolean;
  config: AuthModalConfig | null;
  onClose: () => void;
}

export function AuthModal({ isOpen, config, onClose }: AuthModalProps) {
  if (!isOpen || !config) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-surface text-fg border border-line rounded-2xl shadow-2xl p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 rounded-lg text-muted hover:text-fg hover:bg-surface-2 transition"
        >
          <X size={18} />
        </button>

        <div className="text-center">
          <div className="flex justify-center mb-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center bg-accent/15"
              
            >
              <Leaf className="w-7 h-7 text-accent-ink" />
            </div>
          </div>

          <h2 className="text-xl font-semibold text-fg mb-2">{config.title}</h2>
          <p className="text-muted text-sm mb-6 leading-relaxed">{config.description}</p>

          <div className="space-y-3">
            <Link
              to="/login"
              className="block w-full h-12 leading-[3rem] px-4 rounded-xl bg-accent hover:bg-accent-hover text-on-accent font-semibold text-center transition"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="block w-full h-12 leading-[3rem] px-4 rounded-xl border border-line hover:bg-surface-2 text-fg font-medium text-center transition"
            >
              Create account
            </Link>
            <button
              onClick={onClose}
              className="block w-full py-2 text-sm text-muted hover:text-fg transition"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
