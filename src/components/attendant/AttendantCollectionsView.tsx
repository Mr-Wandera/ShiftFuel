import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { motion } from 'motion/react';
import { ClipboardCheck, Calculator, CheckCircle2, AlertCircle, Lock, DollarSign, Smartphone, CreditCard, MessageSquare } from 'lucide-react';

export const AttendantCollectionsView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const initialReadings = activeShiftData?.meter_readings || [];

  const [cashCollected, setCashCollected] = useState<number>(0);
  const [mobileCollected, setMobileCollected] = useState<number>(0);
  const [cardCollected, setCardCollected] = useState<number>(0);
  const [otherSales, setOtherSales] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const calculateExpectedSales = () => {
    return initialReadings.reduce((acc, r) => {
      const vol = Math.max(0, r.closing_reading - r.opening_reading);
      return acc + vol * r.unit_price;
    }, 0);
  };

  const expectedSales = calculateExpectedSales();
  const totalCollections = Number(cashCollected) + Number(mobileCollected) + Number(cardCollected) + Number(otherSales);
  const liveVariance = totalCollections - expectedSales;

  let varianceTag = 'BALANCED';
  if (liveVariance < -5) varianceTag = 'SHORT';
  else if (liveVariance > 5) varianceTag = 'OVER';

  const handleCloseShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;

    try {
      setIsSubmitting(true);
      setMessage(null);

      await api.closeShift({
        shift_id: shift.id,
        closing_readings: initialReadings,
        collections: {
          cash_collected: Number(cashCollected),
          card_collected: Number(cardCollected),
          mobile_money_collected: Number(mobileCollected),
        },
        other_sales: Number(otherSales),
        notes,
      });

      setMessage({
        type: 'success',
        text: 'Shift collections & reconciliation submitted to supervisor successfully!',
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to submit shift collections' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Collections & Settlement Entry">
        <div className="py-12 text-center text-slate-500">
          <ClipboardCheck className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open</p>
          <p className="text-xs text-slate-400 mt-1">
            Please ask the Shift Supervisor to open an active shift before recording collections.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header Banner */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                Collections Settlement
              </span>
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
              {isLocked && (
                <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-xs font-mono font-medium border border-slate-700">
                  <Lock className="w-3 h-3 text-amber-500" /> Locked
                </span>
              )}
            </div>
            <h2 className="text-xl font-extrabold text-slate-100 mt-1 font-mono tracking-tight">
              Collections Entry — Shift {shift.id}
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Attendant on Duty: <strong className="text-slate-200">{shift.attendant_name}</strong>
            </p>
          </div>

          <div className="flex gap-6 border-l border-slate-800/80 pl-6 text-xs font-mono">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Expected Sales</span>
              <span className="font-extrabold text-amber-400 text-sm">
                KSh {expectedSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Total Counted</span>
              <span className="font-extrabold text-sky-400 text-sm">
                KSh {totalCollections.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Live Variance</span>
              <span className={`font-extrabold text-sm ${liveVariance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {liveVariance >= 0 ? '+' : ''}KSh {liveVariance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      </Card>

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

      <form onSubmit={handleCloseShiftSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form Inputs */}
          <div className="lg:col-span-2 space-y-6">
            <Card
              title="Record Register Collections"
              subtitle="Tally all cash, mobile money transactions, and card receipts from your shift."
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    Physical Cash Counted (KSh)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLocked}
                    value={cashCollected === 0 ? '' : cashCollected}
                    onChange={(e) => setCashCollected(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono text-sm text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                    M-Pesa / Mobile Money (KSh)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLocked}
                    value={mobileCollected === 0 ? '' : mobileCollected}
                    onChange={(e) => setMobileCollected(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono text-sm text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-sky-400" />
                    POS / Card Terminal (KSh)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLocked}
                    value={cardCollected === 0 ? '' : cardCollected}
                    onChange={(e) => setCardCollected(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono text-sm text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Lube / Shop / Other Sales (KSh)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLocked}
                    value={otherSales === 0 ? '' : otherSales}
                    onChange={(e) => setOtherSales(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono text-sm text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="mt-6">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  Handover Comments & Notes
                </label>
                <textarea
                  rows={3}
                  disabled={isLocked}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 font-sans"
                  placeholder="Note any M-Pesa delays, cash register differences, or pump maintenance details..."
                />
              </div>
            </Card>
          </div>

          {/* Live Reconciliation Summary Card */}
          <div>
            <Card title="Live Shift Balance" subtitle="Calculated variance feedback">
              <div className="space-y-4 font-mono text-xs">
                <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">Expected Sales:</span>
                    <span className="font-bold text-slate-200">KSh {expectedSales.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">Total Counted:</span>
                    <span className="font-bold text-sky-400">KSh {totalCollections.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                    <span className="text-slate-400 font-sans font-bold">Variance:</span>
                    <div className="text-right">
                      <span className={`font-extrabold text-sm ${liveVariance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {liveVariance >= 0 ? '+' : ''}KSh {liveVariance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 flex justify-between items-center">
                  <span className="text-slate-400 text-[11px] font-sans">Shift Status Preview:</span>
                  <Badge value={varianceTag} />
                </div>

                <Button
                  type="submit"
                  variant="emerald"
                  disabled={isSubmitting || isLocked}
                  className="w-full py-3"
                  size="lg"
                >
                  <Calculator className="w-4 h-4 mr-2" />
                  {isSubmitting ? 'Submitting Shift...' : 'Submit Collections & Reconcile'}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </form>
    </motion.div>
  );
};
