import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useRouteX } from '../../hooks/useRouteX';

export const AppLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { toasts, dismissToast, error, health } = useRouteX();

  return (
    <div className="min-h-screen flex bg-ivory text-ink">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onMenuClick={() => setSidebarOpen(true)} />

        {(error || (health && !health.engine.available)) && (
          <div className="mx-4 sm:mx-6 mt-4 px-4 py-3 rounded-2xl bg-[#F8EAE9] border border-[#EBCAC8] flex items-center gap-3 text-xs text-[#8E3630]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <p className="flex-1">
              <strong className="font-semibold">Engine Notice:</strong>{' '}
              {error || health?.engine?.error || 'Compiled C++ engine binary is currently unavailable.'}
            </p>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-hover border text-xs font-medium bg-white ${
              t.type === 'error'
                ? 'border-[#EBCAC8] text-[#8E3630]'
                : t.type === 'success'
                ? 'border-[#D4E2D4] text-sage-dark'
                : 'border-borderwarm text-ink'
            }`}
          >
            {t.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-roadred" />
            ) : t.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-sage" />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-ink-secondary" />
            )}
            <span className="flex-1">{t.message}</span>
            <button onClick={() => dismissToast(t.id)} className="text-ink-muted hover:text-ink">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
