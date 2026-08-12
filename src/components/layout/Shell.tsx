import React, { ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { NotificationBanner } from '../common/NotificationBanner';

interface ShellProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ activeTab, setActiveTab, children }) => {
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
        </div>
      </div>
    </div>
  );
};
