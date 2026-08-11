import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { ShieldAlert, RefreshCw, CheckCircle2, AlertTriangle, Fuel, Gauge } from 'lucide-react';

export const SupervisorReconciliationReviewView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const reconciliation = activeShiftData?.reconciliation;
  const meterReadings = activeShiftData?.meter_readings || [];

  const [supervisorName, setSupervisorName] = useState('Sarah Connor');
  const [rootCause, setRootCause] = useState('Cash count discrepancy found during handover');
  const [actionTaken, setActionTaken] = useState('Recounted till drawer and verified safe drop receipts');
  const [recoveredAmt, setRecoveredAmt] = useState<number | ''>(0);
  const [isResolved, setIsResolved] = useState(false);

  const [corrReason, setCorrReason] = useState('Found unrecorded safe deposit receipt');
  const [corrCash, setCorrCash] = useState<number | ''>('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAuditLogs = async (shiftId: string) => {
    try {
      const logs = await api.getAuditLogs(shiftId);
      setAuditLogs(logs || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (shift?.id) {
      fetchAuditLogs(shift.id);
    }
  }, [shift]);

  const handleInvestigateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.investigateVariance({
        shift_id: shift.id,
        investigated_by: supervisorName,
        root_cause: rootCause,
        action_taken: actionTaken,
        recovered_amount: Number(recoveredAmt) || 0,
        resolved: isResolved,
      });
      setMessage({ type: 'success', text: 'Variance investigation recorded successfully!' });
      await refreshData();
      await fetchAuditLogs(shift.id);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record investigation' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift || corrCash === '') return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.correctShift({
        shift_id: shift.id,
        corrected_by: supervisorName,
        reason: corrReason || 'Supervisor correction',
        collection_correction: {
          cash_collected: Number(corrCash),
        },
      });
      setMessage({ type: 'success', text: 'Shift collection corrected & re-reconciled! Audit log entry created.' });
      setCorrReason('');
      setCorrCash('');
      await refreshData();
      await fetchAuditLogs(shift.id);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to submit correction' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Shift Reconciliation Review">
        <div className="py-12 text-center text-slate-500">
          <Gauge className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open for Review</p>
          <p className="text-xs text-slate-400 mt-1">
            Open an operating shift in Shift Control to perform reconciliation audits.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';
  const isUnderReview = shift.status === 'UNDER_REVIEW';

  return (
    <div className="space-y-6">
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

      {isUnderReview && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <p className="font-bold text-sm">Shift Flagged for Supervisor Review (UNDER_REVIEW)</p>
              <p className="text-amber-400/80 mt-0.5">
                Variance detected between expected fuel sales and accounted collections/credit/expenses.
              </p>
            </div>
          </div>
          <Badge value="UNDER_REVIEW" />
        </div>
      )}

      {/* Reconciliation Summary Overview */}
      <Card
        title={`Shift Financial Reconciliation — ${shift.id}`}
        action={
          <div className="flex items-center gap-2">
            <Badge value={shift.shift_type} />
            <Badge value={shift.status} />
            <Badge value={shift.variance_status} />
          </div>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 py-2 text-xs font-mono">
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Total Fuel Volume</span>
            <span className="text-sm font-bold text-slate-100">
              {reconciliation?.total_volume_sold ? reconciliation.total_volume_sold.toFixed(1) : '0.0'} L
            </span>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Expected Fuel Sales</span>
            <span className="text-sm font-bold text-slate-100">
              KSh {shift.expected_fuel_sales.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Actual Collections</span>
            <span className="text-sm font-bold text-sky-400">
              KSh {shift.actual_collections.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Credit + Expenses</span>
            <span className="text-sm font-bold text-amber-400">
              KSh {(shift.credit_sales + shift.expenses_total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Total Accounted</span>
            <span className="text-sm font-bold text-slate-100">
              KSh {((reconciliation?.total_accounted) || (shift.actual_collections + shift.credit_sales + shift.expenses_total)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
            <span className="text-slate-500 block text-[10px] font-sans uppercase">Net Shift Variance</span>
            <span
              className={`text-sm font-bold ${
                shift.variance === 0
                  ? 'text-slate-300'
                  : shift.variance < 0
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {shift.variance >= 0 ? '+' : ''}KSh {shift.variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {reconciliation?.explanation && (
          <div className="mt-4 p-3 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-slate-300 font-sans">
            <span className="font-bold text-amber-400 font-mono text-[11px] uppercase tracking-wider block mb-1">
              Engine Audit Explanation:
            </span>
            {reconciliation.explanation}
          </div>
        )}

        {/* Per-Pump Breakdown */}
        {reconciliation?.pump_summaries && reconciliation.pump_summaries.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold text-slate-300 mb-2.5 flex items-center gap-2">
              <Fuel className="w-4 h-4 text-amber-500" />
              Per-Pump Nozzle Breakdown & Discrepancy Checks
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {reconciliation.pump_summaries.map((ps) => (
                <div key={ps.pump_id} className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs font-mono">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-slate-100 font-sans">{ps.pump_number}</span>
                    {ps.attendant_name && (
                      <span className="text-amber-400 font-bold text-[11px] font-mono flex items-center gap-1">
                        👤 {ps.attendant_name}
                      </span>
                    )}
                    {ps.has_discrepancy && (
                      <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] px-1.5 py-0.5 rounded font-bold">
                        Discrepancy
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between text-slate-400 text-[11px] pt-1 border-t border-slate-900">
                    <span>Volume: <strong className="text-slate-200">{ps.volume_sold.toFixed(1)} L</strong></span>
                    <span className="text-emerald-400 font-bold">KSh {ps.total_sales_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Investigation & Correction Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Variance Investigation Form */}
        <Card
          title="Variance Investigation Register"
          subtitle="Record official supervisor audit findings and root causes"
        >
          <form onSubmit={handleInvestigateSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Investigated By</label>
              <input
                type="text"
                required
                disabled={isLocked}
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-semibold text-slate-100"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Root Cause Explanation *</label>
              <textarea
                required
                rows={2}
                disabled={isLocked}
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Describe root cause (e.g. M-Pesa network timeout, cash count error)..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200 font-sans"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Corrective Action Taken *</label>
              <input
                type="text"
                required
                disabled={isLocked}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="e.g. Recounted safe drop box and verified receipts"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-slate-300 mb-1 font-semibold">Recovered Amount (KSh)</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={recoveredAmt}
                  onChange={(e) => setRecoveredAmt(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono font-bold text-amber-400"
                />
              </div>

              <div className="pt-5">
                <label className="flex items-center gap-2 cursor-pointer text-slate-300 font-semibold select-none">
                  <input
                    type="checkbox"
                    disabled={isLocked}
                    checked={isResolved}
                    onChange={(e) => setIsResolved(e.target.checked)}
                    className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Mark Variance Resolved</span>
                </label>
              </div>
            </div>

            <Button type="submit" variant="amber" disabled={submitting || isLocked} className="w-full">
              <ShieldAlert className="w-4 h-4 mr-2" />
              Record Variance Investigation Note
            </Button>
          </form>
        </Card>

        {/* Supervisor Corrections & Audit Logs */}
        <Card
          title="Authorized Corrections & Audit Log"
          subtitle="Apply audited corrections with immutable audit trail creation"
        >
          <form onSubmit={handleCorrectionSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Correction Reason *</label>
              <input
                type="text"
                required
                disabled={isLocked}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="e.g. Found unrecorded safe drop cash voucher"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Corrected Cash Count (KSh) *</label>
              <input
                type="number"
                step="0.01"
                required
                disabled={isLocked}
                value={corrCash}
                onChange={(e) => setCorrCash(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder={`Current: KSh ${shift.actual_collections}`}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono font-bold text-emerald-400 text-sm"
              />
            </div>

            <Button type="submit" variant="secondary" disabled={submitting || isLocked || corrCash === ''} className="w-full">
              <RefreshCw className="w-4 h-4 mr-2" />
              Apply Correction & Re-Reconcile Shift
            </Button>
          </form>

          <div className="mt-5 pt-3 border-t border-slate-800 text-xs font-mono">
            <span className="font-bold text-slate-300 block mb-2 font-sans">Shift Audit Trail ({auditLogs.length})</span>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 text-[11px]">
                  <div className="flex justify-between items-center text-slate-200">
                    <span>
                      {log.field_name}: <span className="line-through text-rose-400">{log.original_value}</span> → <span className="text-emerald-400 font-bold">{log.corrected_value}</span>
                    </span>
                    <span className="text-[10px] text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-slate-400 text-[10px] mt-0.5 font-sans">Reason: {log.reason}</p>
                  <span className="text-[10px] text-slate-500 font-sans block">By: {log.user}</span>
                </div>
              ))}
              {auditLogs.length === 0 && <p className="text-xs text-slate-500 italic font-sans py-2">No supervisor corrections recorded.</p>}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
