import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import '../ops.css';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="ops flex overflow-hidden" style={{ position: 'fixed', inset: 0 }}>
      <AdminSidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen((prev) => !prev)} />
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <AdminHeader onMenuClick={() => setSidebarOpen((prev) => !prev)} />
        <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-24 lg:p-6" style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}>
          <Outlet />
        </main>
        <footer className="flex items-center justify-between border-t px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-gray-500 border-gray-800">
          <span>Green AI // Ops console</span>
          <span className="text-emerald-400">Encrypted link</span>
        </footer>
      </div>
      {sidebarOpen && <div className="fixed inset-0 bg-black/60 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}
    </div>
  );
}
