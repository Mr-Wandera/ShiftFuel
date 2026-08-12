import React from 'react';
import { ShiftStatus, VarianceStatus } from '../../types';

interface BadgeProps {
  type?: 'status' | 'variance' | 'custom';
  value: ShiftStatus | VarianceStatus | string;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ value, className = '' }) => {
  let colorClasses = 'bg-slate-800 text-slate-300 border-slate-700';

  if (value === 'BALANCED' || value === 'BALANCED') {
    colorClasses = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-semibold';
  } else if (value === 'SHORT' || value === 'SHORTAGE') {
    colorClasses = 'bg-rose-500/10 text-rose-400 border-rose-500/30 font-bold';
  } else if (value === 'OVER' || value === 'OVERAGE') {
    colorClasses = 'bg-amber-500/10 text-amber-400 border-amber-500/30 font-semibold';
  } else if (value === 'OPEN' || value === 'IN PROGRESS') {
    colorClasses = 'bg-sky-500/10 text-sky-400 border-sky-500/30 font-bold';
  } else if (value === 'UNDER_REVIEW' || value === 'PENDING') {
    colorClasses = 'bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold';
  } else if (value === 'RECONCILED' || value === 'APPROVED') {
    colorClasses = 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-semibold';
  } else if (value === 'LOCKED' || value === 'REJECTED') {
    colorClasses = 'bg-slate-800 text-slate-400 border-slate-700 font-medium';
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold rounded-md border font-mono ${colorClasses} ${className}`}
    >
      {value}
    </span>
  );
};
