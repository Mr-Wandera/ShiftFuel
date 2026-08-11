import React, { ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { NotificationBanner } from '../common/NotificationBanner';
import { useAuth } from '../../context/AuthContext';

interface ShellProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ activeTab, setActiveTab, children }) => {
  const { health } = useAuth();

  return (
    <div className="h-screen w-full bg-slate-950 font-sans text-slate-100 flex flex-col overflow-hidden">
      <NotificationBanner />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-950">
          <Header />
          <main className="flex-1 p-5 md:p-8 overflow-y-auto bg-slate-950/90">
            <div className="max-w-7xl mx-auto w-full">{children}</div>
          </main>
          <footer className="h-9 bg-slate-950 border-t border-slate-800/80 px-6 md:px-8 flex items-center justify-between text-[10px] text-slate-400 uppercase tracking-widest shrink-0 font-mono">
            <span>Station ID: #{health?.station_id || 'STATION-01'} ({health?.station_name || 'Downtown Main Station'})</span>
            <span className="hidden sm:inline">Engine: REST/Go Router</span>
            <span>DB: <strong className="text-slate-200 capitalize">{health?.database || 'PostgreSQL'}</strong></span>
          </footer>
        </div>
      </div>
    </div>
  );
};
