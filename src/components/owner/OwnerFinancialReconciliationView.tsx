import React, { useEffect, useState } from 'react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { OwnerDashboardData, VarianceHistoryItem } from '../../types';
import { motion } from 'motion/react';
import { Filter, RefreshCw, FileSpreadsheet, Gauge } from 'lucide-react';

export const OwnerFinancialReconciliationView: React.FC = () => {
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [varianceFilter, setVarianceFilter] = useState<string>('ALL');

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getOwnerDashboard();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load financial reconciliation history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500 font-medium text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-amber-500" />
        Loading Financial Audit Log...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs">
        <p className="font-bold">Failed to load data:</p>
        <p className="mt-1">{error || 'Unknown error'}</p>
        <button onClick={loadData} className="mt-3 px-3 py-1.5 bg-rose-600 text-white rounded font-semibold text-xs">
          Retry
        </button>
      </div>
    );
  }

  const filteredVarianceHistory = data.variance_history.filter((item) => {
    if (varianceFilter === 'ALL') return true;
    if (varianceFilter === 'BALANCED') return item.variance_status === 'BALANCED';
    if (varianceFilter === 'SHORT') return item.variance_status === 'SHORT';
    if (varianceFilter === 'OVER') return item.variance_status === 'OVER';
    if (varianceFilter === 'UNDER_REVIEW') return item.status === 'UNDER_REVIEW' || item.variance_status === 'UNDER_REVIEW';
    return true;
  });

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header Bar */}
      <Card>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-100 font-mono tracking-tight">
                Shift Financial Reconciliation Audit
              </h2>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full font-mono uppercase">
                Audit Trail
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Historical ledger of expected fuel revenues, accounted collections, credit issuances, and variances.
            </p>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-lg border border-slate-700/80 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Data
          </button>
        </div>
      </Card>

      {/* Reconciliation History Table Card */}
      <Card
        title="Audited Shift Financial History"
        subtitle="Historical breakdown of nozzle sales vs till collections per shift cycle"
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 font-sans">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold text-slate-300">Filter Shift Variance Status:</span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {['ALL', 'BALANCED', 'SHORT', 'OVER', 'UNDER_REVIEW'].map((statusKey) => (
              <button
                key={statusKey}
                onClick={() => setVarianceFilter(statusKey)}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  varianceFilter === statusKey
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:bg-slate-900'
                }`}
              >
                {statusKey === 'ALL' ? 'All Shifts' : statusKey.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300 font-mono">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800 font-sans">
              <tr>
                <th className="py-2.5 px-3">Date & Shift ID</th>
                <th className="py-2.5 px-3">Attendant / Supervisor</th>
                <th className="py-2.5 px-3">Expected Sales</th>
                <th className="py-2.5 px-3">Accounted Funds</th>
                <th className="py-2.5 px-3">Variance</th>
                <th className="py-2.5 px-3 text-right">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredVarianceHistory.map((item) => (
                <tr key={item.shift_id} className="hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-sans">
                    <div className="font-bold text-slate-100">{item.date} ({item.shift_type})</div>
                    <span className="text-[10px] text-slate-500 font-mono">{item.shift_id}</span>
                  </td>
                  <td className="py-3 px-3 font-sans">
                    <div className="text-slate-200 font-medium">{item.attendant_name}</div>
                    <span className="text-[10px] text-slate-500">Sup: {item.supervisor_name}</span>
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-200">
                    KSh {item.expected.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 font-bold text-sky-400">
                    KSh {item.accounted.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td
                    className={`py-3 px-3 font-bold ${
                      item.variance === 0
                        ? 'text-slate-300'
                        : item.variance < 0
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {item.variance >= 0 ? '+' : ''}KSh {item.variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-sans">
                    <Badge value={item.status} />
                  </td>
                </tr>
              ))}
              {filteredVarianceHistory.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-sans italic">
                    No shift variance records found matching filter "{varianceFilter}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
};
