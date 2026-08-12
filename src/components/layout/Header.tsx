import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { Badge } from '../common/Badge';
import { Fuel, ShieldCheck, UserCheck, RefreshCw } from 'lucide-react';

export const Header: React.FC = () => {
  const { role, setRole, activeShiftData, health, refreshData, loading } = useAuth();
  const shift = activeShiftData?.shift;

  const handleRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setRole(e.target.value as UserRole);
  };

  return (
    <header className="h-16 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between px-6 md:px-8 sticky top-0 z-30 shrink-0 backdrop-blur-xs">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <Fuel className="w-4 h-4 text-amber-500" />
          <h1 className="text-sm md:text-base font-bold text-slate-100 flex items-center gap-2">
            <span className="text-slate-400 font-medium">Shift Context:</span>
            <span className="text-slate-100 font-mono font-bold">
              {shift ? `${shift.shift_date} (${shift.shift_type})` : 'No Shift Open'}
            </span>
          </h1>
        </div>
        {shift && (
          <div className="flex items-center gap-2">
            <Badge value={shift.status} />
            <Badge value={shift.variance_status} />
          </div>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={refreshData}
          disabled={loading}
          title="Refresh Shift Data"
          className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-lg transition-colors border border-slate-700/60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        {/* Active Role Mode Indicator & Switcher */}
        <div className="flex items-center gap-3 bg-slate-950/80 p-1.5 rounded-xl border border-slate-800/80">
          <div className="text-right hidden sm:block px-2">
            <div className="text-xs font-bold text-amber-400 flex items-center justify-end gap-1">
              <UserCheck className="w-3 h-3 text-amber-500" />
              {role === 'ATTENDANT' && 'Station Attendant'}
              {role === 'SUPERVISOR' && 'Shift Supervisor'}
              {role === 'OWNER_MANAGER' && 'Station Owner / Manager'}
            </div>
            <div className="text-[10px] font-sans text-slate-400 font-medium">{health?.station_name || 'Downtown Main Station'}</div>
          </div>

          <select
            value={role}
            onChange={handleRoleChange}
            className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-amber-500 p-2 font-semibold cursor-pointer"
          >
            <option value="ATTENDANT">Attendant Console</option>
            <option value="SUPERVISOR">Supervisor Console</option>
            <option value="OWNER_MANAGER">Owner / Executive Console</option>
          </select>
        </div>
      </div>
    </header>
  );
};
