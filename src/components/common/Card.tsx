import React, { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ title, subtitle, action, children, className = '' }) => {
  return (
    <div className={`bg-slate-900/90 rounded-xl border border-slate-800/80 shadow-lg shadow-black/20 overflow-hidden backdrop-blur-xs transition-all duration-200 hover:border-slate-700/80 ${className}`}>
      {(title || action) && (
        <div className="px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/95 flex items-center justify-between gap-4">
          <div>
            {title && <h3 className="font-bold text-slate-100 text-sm md:text-base tracking-tight">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-400 mt-0.5 font-normal">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
};
