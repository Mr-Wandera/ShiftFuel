import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { motion } from 'motion/react';
import { Receipt, CheckCircle2, AlertCircle, XCircle, Check } from 'lucide-react';

export const SupervisorExpensesView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const expenses = activeShiftData?.expenses || [];

  const [expCategory, setExpCategory] = useState('Transport');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState<number | ''>('');
  const [expPaidTo, setExpPaidTo] = useState('');
  const [expReceipt, setExpReceipt] = useState('');
  const [supervisorName, setSupervisorName] = useState('Sarah Connor');

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const totalApprovedExpenses = expenses
    .filter((e) => e.status === 'APPROVED')
    .reduce((acc, e) => acc + e.amount, 0);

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
      setMessage({ type: 'success', text: 'Operational expense submitted for supervisor approval!' });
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
      setMessage({
        type: 'success',
        text: `Expense ${status === 'APPROVED' ? 'approved' : 'rejected'} successfully!`,
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update expense status' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Station Expense Management">
        <div className="py-12 text-center text-slate-500">
          <Receipt className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open</p>
          <p className="text-xs text-slate-400 mt-1">
            Open an active shift in Shift Control to log and manage operational payout expenses.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';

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
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                Expense Management
              </span>
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
            </div>
            <h2 className="text-xl font-extrabold text-slate-100 mt-1 font-mono tracking-tight">
              Shift {shift.id} — Operational Payout Expenses
            </h2>
          </div>

          <div className="border-l border-slate-800/80 pl-6 text-xs font-mono">
            <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Total Approved Expenses</span>
            <span className="font-extrabold text-rose-400 text-lg">
              KSh {totalApprovedExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Record Expense Form */}
        <Card title="Record Station Payout Expense" subtitle="Log cash drawer payouts for station operations">
          <form onSubmit={handleAddExpenseSubmit} className="space-y-3.5 text-xs font-sans">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Category *</label>
              <select
                value={expCategory}
                disabled={isLocked}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
              >
                <option value="Transport">Transport</option>
                <option value="Station Cleaning">Station Cleaning</option>
                <option value="Supplies">Supplies / Stationery</option>
                <option value="Minor repairs">Minor Repairs / Maintenance</option>
                <option value="Other approved expenses">Other Approved Expenses</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Amount (KSh) *</label>
              <input
                type="number"
                step="0.01"
                required
                disabled={isLocked}
                value={expAmt}
                onChange={(e) => setExpAmt(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="e.g. 2500"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono font-bold text-rose-400 text-sm"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Paid To / Recipient</label>
              <input
                type="text"
                disabled={isLocked}
                value={expPaidTo}
                onChange={(e) => setExpPaidTo(e.target.value)}
                placeholder="e.g. Driver / Cleaner / Technician"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Receipt / Voucher #</label>
              <input
                type="text"
                disabled={isLocked}
                value={expReceipt}
                onChange={(e) => setExpReceipt(e.target.value)}
                placeholder="e.g. RCPT-90021"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Description / Purpose</label>
              <textarea
                rows={2}
                disabled={isLocked}
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Details of expense..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
              />
            </div>

            <Button type="submit" variant="amber" disabled={submitting || isLocked} className="w-full">
              <Receipt className="w-4 h-4 mr-2" />
              Submit Expense for Approval
            </Button>
          </form>
        </Card>

        {/* Expenses List & Supervisor Approval Console */}
        <div className="lg:col-span-2">
          <Card
            title="Shift Expenses Approval Console"
            subtitle="Only APPROVED expenses reduce the net shift revenue target"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300 font-mono">
                <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-sans">
                  <tr>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Paid To / Purpose</th>
                    <th className="py-2.5 px-3">Amount (KSh)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-slate-100 font-sans">
                        {exp.category}
                        {exp.receipt_number && <span className="block text-[10px] text-slate-500 font-mono">#{exp.receipt_number}</span>}
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="text-slate-200 font-semibold">{exp.paid_to || 'N/A'}</span>
                        {exp.description && <span className="block text-[10px] text-slate-400">{exp.description}</span>}
                      </td>
                      <td className="py-3 px-3 font-extrabold text-rose-400">KSh {exp.amount.toLocaleString()}</td>
                      <td className="py-3 px-3 font-sans">
                        <Badge value={exp.status} />
                      </td>
                      <td className="py-3 px-3 text-right font-sans">
                        {exp.status === 'PENDING' && !isLocked && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleExpenseStatusUpdate(exp.id, 'APPROVED')}
                              disabled={submitting}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Approve
                            </button>
                            <button
                              onClick={() => handleExpenseStatusUpdate(exp.id, 'REJECTED')}
                              disabled={submitting}
                              className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" /> Reject
                            </button>
                          </div>
                        )}
                        {exp.status !== 'PENDING' && (
                          <span className="text-[10px] text-slate-500 italic">Audited</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {expenses.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 font-sans italic">
                        No expenses recorded for active shift.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </motion.div>
  );
};
