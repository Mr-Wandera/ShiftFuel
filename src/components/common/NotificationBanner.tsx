import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Wifi, AlertCircle, RefreshCw } from 'lucide-react';

export const NotificationBanner: React.FC = () => {
  const { health, error, refreshData, loading } = useAuth();

  if (error) {
    return (
      <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>Connection Warning:</strong> {error}
          </span>
        </div>
        <button
          onClick={refreshData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 font-semibold text-rose-900 hover:underline cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Retry Connection
        </button>
      </div>
    );
  }

  if (!health) return null;

  return (
    <div className="bg-slate-900 text-slate-300 text-xs px-4 py-1.5 flex items-center justify-between border-b border-slate-800">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
          <Wifi className="w-3.5 h-3.5" /> Go REST API Ready
        </span>
        <span className="text-slate-600">|</span>
        <span>Station: <strong>{health.station_name}</strong></span>
        <span className="text-slate-600">|</span>
        <span>DB: <strong className="capitalize">{health.database}</strong></span>
      </div>
      <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
        <span>Uptime: {health.uptime}</span>
        <span>v{health.version}</span>
      </div>
    </div>
  );
};
