import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { motion } from 'motion/react';
import { Lock, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw, FileText, Check } from 'lucide-react';

export const SupervisorShiftApprovalView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const reconciliation = activeShiftData?.reconciliation;
  const meterReadings = activeShiftData?.meter_readings || [];
  const creditTxs = activeShiftData?.credit_transactions || [];
  const expenses = activeShiftData?.expenses || [];

  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleApproveLock = async (action: 'APPROVE' | 'LOCK' | 'REOPEN') => {
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.approveShift(shift.id, action, notes || `Supervisor ${action} completed`);
      setMessage({
        type: 'success',
        text: `Shift ${action === 'LOCK' ? 'Locked permanently' : action === 'APPROVE' ? 'Approved' : 'Reopened'} successfully!`,
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update shift status' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Shift Sign-off & Lock Console">
        <div className="py-12 text-center text-slate-500">
          <Lock className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open for Sign-off</p>
          <p className="text-xs text-slate-400 mt-1">
            Open an active shift in Shift Control to perform sign-off and locking operations.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';
  const hasMeters = meterReadings.length > 0;
  const pendingExpensesCount = expenses.filter((e) => e.status === 'PENDING').length;

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Main Approval Banner */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                Supervisor Sign-Off Console
              </span>
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
              <Badge value={shift.variance_status} />
            </div>
            <h2 className="text-xl font-extrabold text-slate-100 mt-1 font-mono tracking-tight">
              Sign-Off Shift {shift.id} — {shift.shift_date}
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Attendant: <strong className="text-slate-200">{shift.attendant_name}</strong> | Supervisor: <strong className="text-slate-200">{shift.supervisor_name}</strong>
            </p>
          </div>

          <div className="border-l border-slate-800/80 pl-6 text-xs font-mono">
            <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Shift Variance</span>
            <span
              className={`font-extrabold text-lg ${
                shift.variance === 0
                  ? 'text-slate-200'
                  : shift.variance < 0
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {shift.variance >= 0 ? '+' : ''}KSh {shift.variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </Card>

      {/* Readiness Checklist Card */}
      <Card title="Shift Sign-Off Readiness Checklist" subtitle="Verify all operational audit prerequisites before locking shift">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans text-xs">
          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-start gap-3">
            <CheckCircle2 className={`w-5 h-5 shrink-0 ${hasMeters ? 'text-emerald-400' : 'text-slate-600'}`} />
            <div>
              <span className="font-bold text-slate-100 block">Meter Readings</span>
              <span className="text-[11px] text-slate-400">
                {hasMeters ? `${meterReadings.length} nozzle readings recorded` : 'No meter readings entered'}
              </span>
            </div>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            <div>
              <span className="font-bold text-slate-100 block">Register Collections</span>
              <span className="text-[11px] text-slate-400">
                KSh {shift.actual_collections.toLocaleString()} counted
              </span>
            </div>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            <div>
              <span className="font-bold text-slate-100 block">Credit Vouchers</span>
              <span className="text-[11px] text-slate-400">
                {creditTxs.length} transaction(s) (KSh {shift.credit_sales.toLocaleString()})
              </span>
            </div>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-start gap-3">
            <CheckCircle2 className={`w-5 h-5 shrink-0 ${pendingExpensesCount === 0 ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div>
              <span className="font-bold text-slate-100 block">Expenses Approval</span>
              <span className="text-[11px] text-slate-400">
                {pendingExpensesCount > 0 ? `${pendingExpensesCount} pending expense(s)` : 'All expenses audited'}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Final Action Controls Card */}
      <Card title="Supervisor Sign-Off Actions" subtitle="Permanently lock shift to protect audit financial figures">
        <div className="space-y-4 text-xs font-sans">
          <div>
            <label className="block text-slate-300 mb-1.5 font-semibold">Supervisor Approval Remarks / Notes</label>
            <textarea
              rows={3}
              disabled={isLocked}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200 focus:ring-2 focus:ring-amber-500 font-sans"
              placeholder="e.g. All safe drop cash deposits verified against register tallies..."
            />
          </div>

          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="font-bold text-slate-100 block text-sm">Lock Shift Permanently</span>
              <span className="text-slate-400 text-xs">
                Once locked, meter readings and collections become immutable and read-only for auditors.
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isLocked ? (
                <Button
                  variant="outline"
                  onClick={() => handleApproveLock('REOPEN')}
                  disabled={submitting}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Reopen Shift
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    onClick={() => handleApproveLock('APPROVE')}
                    disabled={submitting}
                  >
                    <Check className="w-4 h-4 mr-2 text-emerald-400" />
                    Approve Shift
                  </Button>
                  <Button
                    variant="amber"
                    onClick={() => handleApproveLock('LOCK')}
                    disabled={submitting}
                  >
                    <Lock className="w-4 h-4 mr-2" />
                    Lock Shift Permanently
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
};

