import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import {
  PlusCircle,
  CreditCard,
  Receipt,
  Lock,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Fuel,
  RefreshCw,
} from 'lucide-react';

export const SupervisorView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const reconciliation = activeShiftData?.reconciliation;
  const creditTxs = activeShiftData?.credit_transactions || [];
  const expenses = activeShiftData?.expenses || [];
  const meterReadings = activeShiftData?.meter_readings || [];

  // Open Shift Form State
  const [shiftType, setShiftType] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [attendantName, setAttendantName] = useState('John Doe');
  const [supervisorName, setSupervisorName] = useState('Sarah Connor');
  const [openNotes, setOpenNotes] = useState('');
  const [lastClosingReadings, setLastClosingReadings] = useState<Record<string, number>>({});

  // Credit Record State
  const [creditRef, setCreditRef] = useState('');
  const [custName, setCustName] = useState('');
  const [truckReg, setTruckReg] = useState('');
  const [pumpId, setPumpId] = useState('Pump 1');
  const [fuelType, setFuelType] = useState('Diesel');
  const [qty, setQty] = useState<number | ''>(500);
  const [unitPrice, setUnitPrice] = useState<number | ''>(170);
  const [creditReceipt, setCreditReceipt] = useState('');

  // Auto-calculated total credit amount
  const calculatedCreditTotal = (typeof qty === 'number' && typeof unitPrice === 'number')
    ? Math.round(qty * unitPrice * 100) / 100
    : 0;

  // Expense Record State
  const [expCategory, setExpCategory] = useState('Transport');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState<number | ''>('');
  const [expPaidTo, setExpPaidTo] = useState('');
  const [expReceipt, setExpReceipt] = useState('');

  // Company Accounts & Payment State
  const [companyAccounts, setCompanyAccounts] = useState<any[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string>('');
  const [payAmount, setPayAmount] = useState<number | ''>('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');

  // Investigation & Correction State
  const [rootCause, setRootCause] = useState('Cash count discrepancy found during handover');
  const [actionTaken, setActionTaken] = useState('Recounted till drawer and verified safe drop receipts');
  const [recoveredAmt, setRecoveredAmt] = useState<number | ''>(0);
  const [isResolved, setIsResolved] = useState(false);

  const [corrReason, setCorrReason] = useState('Found unrecorded safe deposit receipt');
  const [corrCash, setCorrCash] = useState<number | ''>('');

  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const fetchAuditLogs = async (shiftId: string) => {
    try {
      const logs = await api.getAuditLogs(shiftId);
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch {
      setAuditLogs([]);
    }
  };

  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchCompanyAccounts = async () => {
    try {
      const res: any = await api.getCompanyAccounts();
      if (Array.isArray(res)) {
        setCompanyAccounts(res);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchCompanyAccounts();
    if (shift?.id) {
      fetchAuditLogs(shift.id);
    }
    if (!shift) {
      api.getLastClosingMeters('STATION-01')
        .then((res) => {
          if (res?.last_closing_readings) {
            setLastClosingReadings(res.last_closing_readings);
          }
        })
        .catch(() => {});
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

  const handleOpenShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setMessage(null);
      await api.openShift({
        shift_type: shiftType,
        attendant_name: attendantName,
        supervisor_name: supervisorName,
        station_id: 'STATION-01',
        notes: openNotes,
      });
      setMessage({ type: 'success', text: `Opened ${shiftType} shift successfully!` });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to open shift' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.addCreditRecord({
        shift_id: shift.id,
        credit_reference: creditRef || undefined,
        customer_name: custName,
        truck_registration: truckReg,
        pump_id: pumpId,
        fuel_type: fuelType,
        quantity_litres: Number(qty) || 0,
        unit_price: Number(unitPrice) || 0,
        amount: calculatedCreditTotal,
        receipt_number: creditReceipt,
        approved_by: supervisorName,
      });
      setMessage({ type: 'success', text: `Credit transaction recorded successfully! Total: KSh ${calculatedCreditTotal.toLocaleString()}` });
      setCustName('');
      setTruckReg('');
      setCreditRef('');
      setCreditReceipt('');
      await refreshData();
      await fetchCompanyAccounts();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record credit sale' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.addExpenseRecord({
        shift_id: shift.id,
        category: expCategory,
        description: expDesc,
        amount: Number(expAmt) || 0,
        paid_to: expPaidTo,
        receipt_number: expReceipt,
        status: 'PENDING',
        approved_by: supervisorName,
      });
      setMessage({ type: 'success', text: 'Expense submitted for supervisor approval!' });
      setExpDesc('');
      setExpPaidTo('');
      setExpReceipt('');
      setExpAmt('');
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record expense' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExpenseStatusUpdate = async (expenseId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      setSubmitting(true);
      setMessage(null);
      await api.updateExpenseStatus({
        expense_id: expenseId,
        status,
        updated_by: supervisorName,
      });
      setMessage({ type: 'success', text: `Expense ${status === 'APPROVED' ? 'approved' : 'rejected'} successfully!` });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update expense status' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !payAmount) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.addCreditPayment({
        customer_name: selectedCompany,
        amount: Number(payAmount),
        payment_method: payMethod,
        reference: payRef,
        recorded_by: supervisorName,
      });
      setMessage({ type: 'success', text: `Payment of KSh ${Number(payAmount).toLocaleString()} recorded for ${selectedCompany}` });
      setPayAmount('');
      setPayRef('');
      await fetchCompanyAccounts();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record payment' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveLock = async (action: 'APPROVE' | 'LOCK' | 'REOPEN') => {
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.approveShift(shift.id, action, `Supervisor ${action} completed`);
      setMessage({ type: 'success', text: `Shift ${action === 'LOCK' ? 'Locked' : action === 'APPROVE' ? 'Approved' : 'Reopened'} successfully!` });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update shift status' });
    } finally {
      setSubmitting(false);
    }
  };

  const isLocked = shift?.status === 'LOCKED';
  const isUnderReview = shift?.status === 'UNDER_REVIEW';

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Control Panel: Shift Opening if no active shift */}
      {!shift && (
        <Card title="Open New Shift" subtitle="Initialize Morning or Evening shift for fuel station attendant">
          <form onSubmit={handleOpenShiftSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shift Type</label>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value as 'MORNING' | 'EVENING')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs"
                >
                  <option value="MORNING">1. MORNING SHIFT (06:00 - 18:00)</option>
                  <option value="EVENING">2. EVENING SHIFT (18:00 - 06:00)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Attendant</label>
                <input
                  type="text"
                  required
                  value={attendantName}
                  onChange={(e) => setAttendantName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supervisor on Duty</label>
                <input
                  type="text"
                  required
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs"
                />
              </div>
            </div>

            {/* Last closing meter readings pre-fill info */}
            {Object.keys(lastClosingReadings).length > 0 && (
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg text-xs text-blue-900">
                <span className="font-bold block mb-1">ℹ️ Previous Shift Closing Meters Detected:</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  {Object.entries(lastClosingReadings).map(([k, v]) => (
                    <div key={k} className="bg-white/80 p-1.5 rounded border border-blue-100">
                      <span className="text-slate-500 block text-[10px]">{k}</span>
                      <span className="font-bold text-slate-800">{Number(v).toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={submitting}>
                <PlusCircle className="w-4 h-4 mr-2" />
                Open Shift
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Active Shift Supervisor Workbench */}
      {shift && (
        <>
          {/* Variance Warning Banner if shift is UNDER_REVIEW */}
          {isUnderReview && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="font-bold text-sm">Shift Flagged for Review (UNDER_REVIEW)</p>
                  <p className="text-amber-800 mt-0.5">
                    Variance detected (Cash Shortage/Excess or Meter Opening/Closing discrepancy). Supervisor review required before approval.
                  </p>
                </div>
              </div>
              <Badge value="UNDER_REVIEW" />
            </div>
          )}

          {/* Locked Shift Banner */}
          {isLocked && (
            <div className="p-4 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-700 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Lock className="w-5 h-5 text-slate-600 shrink-0" />
                <div>
                  <p className="font-bold text-sm">Shift Permanently Locked</p>
                  <p className="text-slate-500 mt-0.5">
                    This shift has been verified and locked. All meter readings, credit sales, and expenses are protected against changes.
                  </p>
                </div>
              </div>
              <Badge value="LOCKED" />
            </div>
          )}

          {/* Shift Reconciliation Summary Overview */}
          <Card
            title={`Shift Reconciliation Overview — ${shift.id}`}
            action={
              <div className="flex items-center gap-2">
                <Badge value={shift.shift_type} />
                <Badge value={shift.status} />
                <Badge value={shift.variance_status} />
              </div>
            }
          >
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 py-2 border-b border-slate-100 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Total Volume Sold</span>
                <span className="text-base font-bold text-blue-700 font-mono">
                  {reconciliation?.total_volume_sold ? reconciliation.total_volume_sold.toFixed(1) : '0.0'} L
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Expected Fuel Sales</span>
                <span className="text-base font-bold text-slate-900 font-mono">
                  KSh {shift.expected_fuel_sales.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Actual Collections</span>
                <span className="text-base font-bold text-emerald-800 font-mono">
                  KSh {shift.actual_collections.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Credit + Expenses</span>
                <span className="text-base font-bold text-purple-800 font-mono">
                  KSh {(shift.credit_sales + shift.expenses_total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Total Accounted</span>
                <span className="text-base font-bold text-emerald-900 font-mono">
                  KSh {((reconciliation?.total_accounted) || (shift.actual_collections + shift.credit_sales + shift.expenses_total)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Shift Variance</span>
                <span
                  className={`text-base font-bold font-mono ${
                    shift.variance === 0
                      ? 'text-emerald-700'
                      : shift.variance < 0
                      ? 'text-rose-700'
                      : 'text-amber-700'
                  }`}
                >
                  {shift.variance >= 0 ? '+' : ''}KSh {shift.variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Explanation text from Reconciliation Engine */}
            {reconciliation?.explanation && (
              <div className="mt-3 p-2.5 bg-blue-50/60 border border-blue-200/80 rounded-lg text-xs text-blue-900">
                <span className="font-bold">Reconciliation Explanation:</span> {reconciliation.explanation}
              </div>
            )}

            {/* Per-Pump Breakdown */}
            {reconciliation?.pump_summaries && reconciliation.pump_summaries.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-blue-600" />
                  Per-Pump Reconciliation Breakdown
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {reconciliation.pump_summaries.map((ps) => (
                    <div key={ps.pump_id} className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-bold text-slate-900">{ps.pump_number}</span>
                        {ps.has_discrepancy && (
                          <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">
                            Discrepancy
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between font-mono text-slate-600 text-[11px]">
                        <span>Volume: <strong>{ps.volume_sold.toFixed(1)} L</strong></span>
                        <span className="text-emerald-700 font-bold">KSh {ps.total_sales_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Approval & Locking Actions */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Supervisor must review collections, verify credit receipts, and approve shift before locking.
              </p>

              <div className="flex gap-2">
                {isLocked && (
                  <Button
                    variant="outline"
                    onClick={() => handleApproveLock('REOPEN')}
                    disabled={submitting}
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1 text-slate-600" />
                    Reopen Shift
                  </Button>
                )}

                <Button
                  variant="outline"
                  onClick={() => handleApproveLock('APPROVE')}
                  disabled={submitting || isLocked}
                >
                  <CheckCircle2 className="w-4 h-4 mr-1.5 text-emerald-600" />
                  Approve Shift
                </Button>

                <Button
                  variant="primary"
                  onClick={() => handleApproveLock('LOCK')}
                  disabled={submitting || isLocked}
                >
                  <Lock className="w-4 h-4 mr-1.5" />
                  Lock Shift Permanently
                </Button>
              </div>
            </div>
          </Card>

          {/* Meter Readings Table */}
          {meterReadings.length > 0 && (
            <Card title="Active Pump Meter Readings" subtitle="Current shift meter readings per pump nozzle">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Pump / Nozzle</th>
                      <th className="py-2.5 px-3">Fuel Type</th>
                      <th className="py-2.5 px-3">Unit Price</th>
                      <th className="py-2.5 px-3">Opening</th>
                      <th className="py-2.5 px-3">Closing</th>
                      <th className="py-2.5 px-3">Litres Sold</th>
                      <th className="py-2.5 px-3">Sales Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {meterReadings.map((mr) => {
                      const vol = Math.max(0, mr.closing_reading - mr.opening_reading);
                      const amt = vol * mr.unit_price;
                      return (
                        <tr key={mr.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {mr.pump_id} — {mr.nozzle_name}
                          </td>
                          <td className="py-2.5 px-3">{mr.fuel_type}</td>
                          <td className="py-2.5 px-3 font-mono">${mr.unit_price.toFixed(2)}</td>
                          <td className="py-2.5 px-3 font-mono">{mr.opening_reading.toFixed(1)}</td>
                          <td className="py-2.5 px-3 font-mono">{mr.closing_reading.toFixed(1)}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{vol.toFixed(1)} L</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">${amt.toFixed(2)}</td>
                          <td className="py-2.5 px-3">
                            {mr.discrepancy_flag ? (
                              <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">
                                Discrepancy
                              </span>
                            ) : (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-medium">
                                Normal
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Phase 5 — Supervisor Investigation, Corrections & Audit Trail */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Variance Investigation Form */}
            <Card
              title="Variance Investigation & Notes"
              subtitle="Record investigation details and root causes when shift is short/over"
            >
              <form onSubmit={handleInvestigateSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Investigated By</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Root Cause *</label>
                  <textarea
                    required
                    rows={2}
                    disabled={isLocked}
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    placeholder="e.g. Cash count discrepancy found during handover..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Action Taken *</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    placeholder="e.g. Recounted safe box and located $85 drop receipt"
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Recovered Amount (KSh)</label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={isLocked}
                      value={recoveredAmt}
                      onChange={(e) => setRecoveredAmt(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="e.g. 1500"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono font-bold"
                    />
                  </div>

                  <div className="pt-5">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={isResolved}
                        onChange={(e) => setIsResolved(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span>Mark Variance Resolved</span>
                    </label>
                  </div>
                </div>

                <Button type="submit" disabled={submitting || isLocked} className="w-full">
                  <ShieldAlert className="w-4 h-4 mr-2" />
                  Save Investigation Note (Flag UNDER_REVIEW)
                </Button>
              </form>
            </Card>

            {/* Authorized Supervisor Corrections & Audit Trail */}
            <Card
              title="Authorized Supervisor Corrections"
              subtitle="Correct legitimate errors with automated audit log creation"
            >
              <form onSubmit={handleCorrectionSubmit} className="space-y-3 text-xs">
                <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-amber-900 text-[11px]">
                  <p className="font-bold">⚠️ Audit Compliance Notice:</p>
                  <p className="mt-0.5">
                    Historical values are <strong>never silently overwritten</strong>. Every correction automatically logs the original value, corrected value, user, reason, and timestamp.
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Correction Reason *</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="e.g. Found unrecorded safe deposit receipt in till"
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Corrected Cash Collected (KSh) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    disabled={isLocked}
                    value={corrCash}
                    onChange={(e) => setCorrCash(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder={`Current: KSh ${shift.actual_collections}`}
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono font-bold text-emerald-800"
                  />
                </div>

                <Button type="submit" disabled={submitting || isLocked || corrCash === ''} className="w-full">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Apply Correction & Re-Reconcile Shift
                </Button>
              </form>

              {/* Audit Log History List */}
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-800 block mb-2">Shift Audit Trail ({(Array.isArray(auditLogs) ? auditLogs : []).length})</span>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {(Array.isArray(auditLogs) ? auditLogs : []).map((log) => (
                    <div key={log.id} className="p-2 bg-slate-50 rounded border border-slate-200 text-[11px]">
                      <div className="flex justify-between items-center text-slate-900 font-medium">
                        <span>{log.field_name}: <span className="line-through text-rose-600">{log.original_value}</span> → <span className="text-emerald-700 font-bold">{log.corrected_value}</span></span>
                        <span className="text-[10px] text-slate-400 font-mono">{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <p className="text-slate-600 text-[10px] mt-0.5">Reason: {log.reason}</p>
                      <span className="text-[10px] text-slate-400 block">User: {log.user}</span>
                    </div>
                  ))}
                  {auditLogs.length === 0 && <p className="text-xs text-slate-400 italic">No supervisor corrections recorded yet.</p>}
                </div>
              </div>
            </Card>
          </div>

          {/* Record Credit & Expense Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Record Credit Sales Form */}
            <Card title="Record Approved Credit Fuel" subtitle="Supervisor credit issuance — automatically calculates transaction total">
              <form onSubmit={handleAddCreditSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Credit Ref # (Optional)</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={creditRef}
                      onChange={(e) => setCreditRef(e.target.value)}
                      placeholder="e.g. CR-000104"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Company / Customer Name *</label>
                    <input
                      type="text"
                      required
                      disabled={isLocked}
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      placeholder="e.g. Company C"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Truck Reg. *</label>
                    <input
                      type="text"
                      required
                      disabled={isLocked}
                      value={truckReg}
                      onChange={(e) => setTruckReg(e.target.value)}
                      placeholder="e.g. KDQ 203Q"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Pump</label>
                    <select
                      value={pumpId}
                      disabled={isLocked}
                      onChange={(e) => setPumpId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    >
                      <option value="Pump 1">Pump 1</option>
                      <option value="Pump 2">Pump 2</option>
                      <option value="Pump 3">Pump 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Fuel Type</label>
                    <select
                      value={fuelType}
                      disabled={isLocked}
                      onChange={(e) => setFuelType(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    >
                      <option value="Diesel">Diesel</option>
                      <option value="Super Unleaded">Super Unleaded</option>
                      <option value="Kerosene">Kerosene</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Quantity (Litres) *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      disabled={isLocked}
                      value={qty}
                      onChange={(e) => setQty(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="e.g. 500"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Unit Price (KSh/L) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      disabled={isLocked}
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="e.g. 170"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Calculated Total (KSh)</label>
                    <div className="w-full bg-emerald-50 border border-emerald-300 rounded-md p-2 font-mono font-extrabold text-emerald-800 text-sm flex items-center justify-between">
                      <span>KSh {calculatedCreditTotal.toLocaleString()}</span>
                      <span className="text-[10px] text-emerald-600 font-sans font-normal">(Auto)</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Receipt / Voucher Number (Optional)</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={creditReceipt}
                    onChange={(e) => setCreditReceipt(e.target.value)}
                    placeholder="e.g. VOUCH-8801"
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <Button type="submit" disabled={submitting || isLocked} className="w-full">
                  <CreditCard className="w-4 h-4 mr-2" />
                  Record Credit Sale (KSh {calculatedCreditTotal.toLocaleString()})
                </Button>
              </form>

              {/* Shift Credit Records List */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-700 block mb-2">Shift Credit Records ({creditTxs.length})</span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {creditTxs.map((c, i) => (
                    <div key={i} className="flex justify-between items-center text-xs bg-slate-50 p-2 rounded border border-slate-100">
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{c.customer_name}</span>
                          {c.truck_registration && <span className="bg-slate-200 text-slate-800 text-[10px] px-1 rounded font-mono">{c.truck_registration}</span>}
                          {c.credit_reference && <span className="text-slate-400 text-[10px]">({c.credit_reference})</span>}
                        </div>
                        <span className="text-slate-500 block text-[10px]">
                          {c.quantity_litres} L {c.fuel_type} @ {c.unit_price ? `KSh ${c.unit_price}/L` : ''}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-rose-700 text-sm">KSh {c.amount.toLocaleString()}</span>
                    </div>
                  ))}
                  {creditTxs.length === 0 && <p className="text-xs text-slate-400 italic">No credit transactions recorded for this shift.</p>}
                </div>
              </div>
            </Card>

            {/* Record Expense & Approval Panel */}
            <Card title="Operational Expense Management" subtitle="Record payout expenses and manage supervisor approvals">
              <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-lg text-xs text-blue-900 mb-3">
                <p className="font-semibold">ℹ️ Shift Closing Rule:</p>
                <p className="text-[11px] mt-0.5">
                  The attendant is <strong>never required to re-enter individual expenses</strong> at shift closing. The system automatically calculates total <strong>APPROVED</strong> expenses.
                </p>
              </div>

              <form onSubmit={handleAddExpenseSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Category *</label>
                    <select
                      value={expCategory}
                      disabled={isLocked}
                      onChange={(e) => setExpCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    >
                      <option value="Transport">Transport</option>
                      <option value="Station Cleaning">Station Cleaning</option>
                      <option value="Supplies">Supplies</option>
                      <option value="Minor repairs">Minor repairs</option>
                      <option value="Other approved expenses">Other approved expenses</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Amount (KSh) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      disabled={isLocked}
                      value={expAmt}
                      onChange={(e) => setExpAmt(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="e.g. 2500"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Paid To</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={expPaidTo}
                      onChange={(e) => setExpPaidTo(e.target.value)}
                      placeholder="e.g. Driver John"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Receipt #</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={expReceipt}
                      onChange={(e) => setExpReceipt(e.target.value)}
                      placeholder="e.g. EXP-0012"
                      className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Description</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Reason for expense payout..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-md p-2"
                  />
                </div>

                <Button type="submit" disabled={submitting || isLocked} className="w-full">
                  <Receipt className="w-4 h-4 mr-2" />
                  Submit Expense Record
                </Button>
              </form>

              {/* Expenses List with Approve / Reject Controls */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-700 block mb-2">Shift Expenses & Approval Workflow ({expenses.length})</span>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {expenses.map((ex, i) => {
                    const st = ex.status || 'APPROVED';
                    return (
                      <div key={i} className="p-2 bg-slate-50 rounded border border-slate-200 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{ex.category}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                st === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : st === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {st}
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px] mt-0.5">{ex.description}</p>
                          <span className="text-slate-400 block text-[10px]">Paid to: {ex.paid_to || 'N/A'}</span>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-rose-700 block text-sm">KSh {ex.amount.toLocaleString()}</span>
                          {st === 'PENDING' && !isLocked && (
                            <div className="flex gap-1 mt-1">
                              <button
                                type="button"
                                onClick={() => ex.id && handleExpenseStatusUpdate(ex.id, 'APPROVED')}
                                className="bg-emerald-600 text-white text-[10px] px-2 py-0.5 rounded font-medium hover:bg-emerald-700"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => ex.id && handleExpenseStatusUpdate(ex.id, 'REJECTED')}
                                className="bg-rose-600 text-white text-[10px] px-2 py-0.5 rounded font-medium hover:bg-rose-700"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {expenses.length === 0 && <p className="text-xs text-slate-400 italic">No expense records submitted for this shift.</p>}
                </div>
              </div>
            </Card>
          </div>

          {/* Company Credit Accounts & Payment Ledger */}
          <Card title="Company Credit Accounts & Payment Ledger" subtitle="Track company credit balances, payments, and outstanding debt">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Accounts Overview Table */}
              <div className="lg:col-span-2 overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Company / Customer</th>
                      <th className="py-2.5 px-3">Total Credit Issued</th>
                      <th className="py-2.5 px-3">Total Payments</th>
                      <th className="py-2.5 px-3">Outstanding Balance</th>
                      <th className="py-2.5 px-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {companyAccounts.map((acc, i) => (
                      <tr key={i} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{acc.customer_name}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">KSh {acc.total_credit_issued.toLocaleString()}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">KSh {acc.total_payments.toLocaleString()}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-rose-700">KSh {acc.outstanding_balance.toLocaleString()}</td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => setSelectedCompany(acc.customer_name)}
                            className="text-xs text-blue-600 font-medium underline hover:text-blue-800"
                          >
                            Record Payment
                          </button>
                        </td>
                      </tr>
                    ))}
                    {companyAccounts.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-xs text-slate-400 italic">
                          No company credit accounts recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Record Payment Form */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                <h4 className="font-bold text-slate-800 mb-2">Record Company Payment</h4>
                <form onSubmit={handleAddPaymentSubmit} className="space-y-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Select Company</label>
                    <input
                      type="text"
                      required
                      value={selectedCompany}
                      onChange={(e) => setSelectedCompany(e.target.value)}
                      placeholder="e.g. Company C"
                      className="w-full bg-white border border-slate-300 rounded-md p-2"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Payment Amount (KSh) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="e.g. 50000"
                      className="w-full bg-white border border-slate-300 rounded-md p-2 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Payment Method</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-md p-2"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Mobile Money">Mobile Money</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Ref / Cheque #</label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g. BANK-998822"
                      className="w-full bg-white border border-slate-300 rounded-md p-2"
                    />
                  </div>

                  <Button type="submit" disabled={submitting || !selectedCompany || !payAmount} className="w-full">
                    Save Payment
                  </Button>
                </form>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
