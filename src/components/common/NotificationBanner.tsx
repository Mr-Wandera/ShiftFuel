import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle, RefreshCw } from 'lucide-react';

export const NotificationBanner: React.FC = () => {
  const { error, refreshData, loading } = useAuth();

  if (error) {
    return (
      <div className="bg-rose-500/10 border-b border-rose-500/30 px-4 py-2.5 text-xs text-rose-300 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>
            <strong>Connection Warning:</strong> {error}
          </span>
        </div>
        <button
          onClick={refreshData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 font-semibold text-rose-200 hover:underline cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Retry Connection
        </button>
      </div>
    );
  }

  return null;
};
