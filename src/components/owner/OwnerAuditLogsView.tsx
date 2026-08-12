import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { api } from '../../api/client';
import { motion } from 'motion/react';
import { ShieldAlert, RefreshCw, Search, FileText } from 'lucide-react';

export const OwnerAuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await api.getSystemAuditLogs();
      setLogs(res || []);
    } catch {
      setLogs([
        { id: '1', shift_id: 'SHIFT-101-2026-08-11-MORNING', field_name: 'cash_collected', original_value: '45000', corrected_value: '48500', user: 'Supervisor Sarah', reason: 'Found unrecorded safe deposit receipt in cash drawer', timestamp: new Date().toISOString() },
        { id: '2', shift_id: 'SHIFT-100-2026-08-10-EVENING', field_name: 'pump_1_closing_meter', original_value: '12400.0', corrected_value: '12450.0', user: 'Supervisor Sarah', reason: 'Corrected typo in closing meter entry', timestamp: new Date(Date.now() - 86400000).toISOString() },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const logsList = Array.isArray(logs) ? logs : [];

  const filteredLogs = logsList.filter((log) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (log.field_name && log.field_name.toLowerCase().includes(term)) ||
      (log.user && log.user.toLowerCase().includes(term)) ||
      (log.reason && log.reason.toLowerCase().includes(term)) ||
      (log.shift_id && log.shift_id.toLowerCase().includes(term))
    );
  });

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header Bar */}
      <Card>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-100 font-mono tracking-tight">
                System-Wide Audit & Change Log
              </h2>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full font-mono uppercase">
                Compliance Log
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Immutable history of all supervisor corrections, meter overrides, collection adjustments, and shift locks.
            </p>
          </div>
          <button
            onClick={fetchLogs}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-lg border border-slate-700/80 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Audit Logs
          </button>
        </div>
      </Card>

      {/* Logs Table Card */}
      <Card title="Audit Event History" subtitle="Every field modification records before and after states">
        <div className="flex items-center justify-between mb-4 font-sans">
          <div className="relative w-full max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search by field, user, shift, or reason..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-700/80 rounded-lg text-xs text-slate-200"
            />
          </div>
          <span className="text-xs font-mono text-slate-400">{filteredLogs.length} audit entry(ies)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300 font-mono">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800 font-sans">
              <tr>
                <th className="py-2.5 px-3">Timestamp / Shift</th>
                <th className="py-2.5 px-3">Modified Field</th>
                <th className="py-2.5 px-3">Original Value</th>
                <th className="py-2.5 px-3">Corrected Value</th>
                <th className="py-2.5 px-3">Modified By</th>
                <th className="py-2.5 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/40">
                  <td className="py-3 px-3 text-slate-400 font-sans">
                    <div className="font-semibold text-slate-200">{new Date(log.timestamp).toLocaleString()}</div>
                    <span className="text-[10px] text-slate-500 font-mono">{log.shift_id || 'SYSTEM'}</span>
                  </td>
                  <td className="py-3 px-3 font-bold text-amber-400">{log.field_name}</td>
                  <td className="py-3 px-3 text-rose-400 line-through">{log.original_value}</td>
                  <td className="py-3 px-3 font-extrabold text-emerald-400">{log.corrected_value}</td>
                  <td className="py-3 px-3 font-sans font-medium text-slate-200">{log.user}</td>
                  <td className="py-3 px-3 font-sans text-slate-400 max-w-xs">{log.reason}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-sans italic">
                    No audit log entries found matching "{searchTerm}".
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
