import React from 'react';
import { Menu, SquarePen } from 'lucide-react';
import { AIMode } from '../types';

interface HeaderProps {
  currentMode: AIMode;
  currentModel: string;
  darkMode: boolean;
  companionMode: boolean;
  selectedLanguage: string;
  onSidebarToggle: () => void;
  onNewChat: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentModel, onSidebarToggle, onNewChat }) => {
  return (
    <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-bg border-b border-line">
      <button onClick={onSidebarToggle} aria-label="Open history" className="p-2 rounded-md text-muted hover:text-fg hover:bg-surface-2 transition">
        <Menu className="w-5 h-5" />
      </button>

      <div className="text-sm font-medium text-fg">{currentModel || 'Green AI'}</div>

      <button onClick={onNewChat} aria-label="New chat" className="p-2 rounded-md text-muted hover:text-fg hover:bg-surface-2 transition">
        <SquarePen className="w-5 h-5" />
      </button>
    </header>
  );
};
