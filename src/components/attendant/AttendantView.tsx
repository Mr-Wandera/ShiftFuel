import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { MeterReading } from '../../types';
import { Gauge, Calculator, CheckCircle2, AlertCircle, Lock, ShieldAlert } from 'lucide-react';

export const AttendantView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const initialReadings = activeShiftData?.meter_readings || [];

  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [cashCollected, setCashCollected] = useState<number>(0);
  const [cardCollected, setCardCollected] = useState<number>(0);
  const [mobileCollected, setMobileCollected] = useState<number>(0);
  const [otherSales, setOtherSales] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialReadings.length > 0) {
      setReadings(initialReadings.map(r => ({
        ...r,
        closing_reading: r.closing_reading > 0 ? r.closing_reading : r.opening_reading,
      })));
    }
  }, [initialReadings]);

  const handleClosingReadingChange = (index: number, val: string) => {
    const num = parseFloat(val) || 0;
    const updated = [...readings];
    updated[index].closing_reading = num;
    setReadings(updated);
  };

  const calculateExpectedSales = () => {
    return readings.reduce((acc, r) => {
      const vol = Math.max(0, r.closing_reading - r.opening_reading);
      return acc + vol * r.unit_price;
    }, 0);
  };

  const calculateTotalVolume = () => {
    return readings.reduce((acc, r) => {
      return acc + Math.max(0, r.closing_reading - r.opening_reading);
    }, 0);
  };

  const calculateTotalCollection = () => {
    return Number(cashCollected) + Number(cardCollected) + Number(mobileCollected);
  };

  // Check for any invalid meter readings (closing < opening)
  const hasInvalidReadings = readings.some(r => r.closing_reading > 0 && r.closing_reading < r.opening_reading);

  const handleReconcileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;

    if (hasInvalidReadings) {
      setMessage({
        type: 'error',
        text: 'Cannot submit: Closing meter reading cannot be less than opening reading. Please correct the reading value.',
      });
      return;
    }

    try {
      setIsSubmitting(true);
      setMessage(null);

      await api.closeShift({
        shift_id: shift.id,
        closing_readings: readings,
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
        text: 'Shift closing meter readings and collections submitted successfully!',
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to submit shift closing readings' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Station Attendant Console">
        <div className="py-12 text-center text-slate-500">
          <Gauge className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <p className="text-base font-semibold text-slate-800">No Active Shift Open</p>
          <p className="text-xs text-slate-500 mt-1">
            Please ask the Shift Supervisor to open a Morning or Evening Shift to begin entering meter readings.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';
  const totalFuelSales = calculateExpectedSales();
  const totalVolumeSold = calculateTotalVolume();
  const totalCollections = calculateTotalCollection();

  return (
    <div className="space-y-6">
      {/* Shift Overview Banner */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Active Shift
              </span>
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
              {isLocked && (
                <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-xs font-medium border border-slate-200">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Shift {shift.id} — {shift.shift_date}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Attendant: <strong>{shift.attendant_name}</strong> | Supervisor: <strong>{shift.supervisor_name}</strong>
            </p>
          </div>

          <div className="flex gap-4 border-l border-slate-200 pl-4 text-xs">
            <div>
              <span className="text-slate-400 block font-medium">Opening Time</span>
              <span className="font-semibold text-slate-800">{new Date(shift.opening_time).toLocaleTimeString()}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Station Total Volume</span>
              <span className="font-bold text-blue-700 font-mono">{totalVolumeSold.toFixed(1)} L</span>
            </div>
          </div>
        </div>
      </Card>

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
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {isLocked && (
        <div className="p-4 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-700 flex items-center gap-3">
          <Lock className="w-5 h-5 text-slate-500 shrink-0" />
          <div>
            <p className="font-bold">This shift is permanently LOCKED.</p>
            <p className="text-slate-500">
              Meter readings and collections cannot be modified once locked by the supervisor.
            </p>
          </div>
        </div>
      )}

      {hasInvalidReadings && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <p className="font-bold">Invalid Meter Reading Detected</p>
            <p className="text-rose-600">
              Closing meter reading cannot be less than opening reading (negative litres sold). Please review meter entries before submitting.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleReconcileSubmit} className="space-y-6">
        {/* Step 1: Pump Closing Meter Readings */}
        <Card
          title="1. Confirm Pump Nozzle Meter Readings"
          subtitle="Enter closing meter values for each nozzle. Volume sold is calculated automatically."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Pump & Nozzle</th>
                  <th className="py-2.5 px-3">Fuel Type</th>
                  <th className="py-2.5 px-3">Unit Price (KSh)</th>
                  <th className="py-2.5 px-3">Opening Reading</th>
                  <th className="py-2.5 px-3">Closing Reading</th>
                  <th className="py-2.5 px-3">Volume Sold (L)</th>
                  <th className="py-2.5 px-3">Expected Sales (KSh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {readings.map((r, idx) => {
                  const vol = Math.max(0, r.closing_reading - r.opening_reading);
                  const amt = vol * r.unit_price;
                  const isNegative = r.closing_reading > 0 && r.closing_reading < r.opening_reading;

                  return (
                    <tr key={r.id || idx} className={`hover:bg-slate-50/80 ${isNegative ? 'bg-rose-50/50' : ''}`}>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {r.pump_id} — {r.nozzle_name}
                        {r.discrepancy_flag && (
                          <span className="block text-[10px] text-amber-600 font-medium mt-0.5">
                            ⚠️ {r.discrepancy_reason || 'Opening reading discrepancy flagged'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                          {r.fuel_type}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-medium">KSh {r.unit_price.toFixed(2)}</td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-600">
                        {r.opening_reading.toFixed(1)}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.1"
                          required
                          disabled={isLocked}
                          value={r.closing_reading === 0 ? '' : r.closing_reading}
                          onChange={(e) => handleClosingReadingChange(idx, e.target.value)}
                          placeholder="e.g. 50721.0"
                          className={`w-36 bg-slate-50 border rounded-md px-2.5 py-1.5 font-mono text-xs focus:ring-2 ${
                            isNegative
                              ? 'border-rose-500 text-rose-900 focus:ring-rose-500 bg-rose-50'
                              : 'border-slate-300 focus:ring-blue-500'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        {isNegative ? (
                          <span className="text-rose-600">Error (negative)</span>
                        ) : (
                          `${vol.toFixed(1)} L`
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-700">
                        KSh {amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
            <span className="text-slate-500 font-medium">Station Totals:</span>
            <div className="flex gap-4 font-mono font-bold text-slate-900">
              <span>{totalVolumeSold.toFixed(1)} L</span>
              <span className="text-emerald-700">KSh {totalFuelSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        </Card>

        {/* Step 2: Actual Collections Entry */}
        <Card
          title="2. Actual Cash & Electronic Collections"
          subtitle="Count register cash and tally card / M-Pesa totals before submitting shift."
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cash Collected (KSh)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={isLocked}
                value={cashCollected === 0 ? '' : cashCollected}
                onChange={(e) => setCashCollected(parseFloat(e.target.value) || 0)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono text-sm focus:ring-2 focus:ring-blue-500 font-bold"
                placeholder="0.00"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mobile Money (M-Pesa) (KSh)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={isLocked}
                value={mobileCollected === 0 ? '' : mobileCollected}
                onChange={(e) => setMobileCollected(parseFloat(e.target.value) || 0)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono text-sm focus:ring-2 focus:ring-blue-500 font-bold"
                placeholder="0.00"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Card / POS Collected (KSh)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={isLocked}
                value={cardCollected === 0 ? '' : cardCollected}
                onChange={(e) => setCardCollected(parseFloat(e.target.value) || 0)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono text-sm focus:ring-2 focus:ring-blue-500 font-bold"
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
            <span className="text-slate-500 font-medium font-sans">Total Collections Counted:</span>
            <span className="text-base font-bold font-mono text-emerald-700">
              KSh {totalCollections.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </Card>

        {/* Step 3: Shift Closing Notes & Submit */}
        <Card title="3. Shift Closing Notes & Submit">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attendant Notes / Handover Comments
              </label>
              <textarea
                rows={2}
                disabled={isLocked}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-emerald-500"
                placeholder="Note any meter calibration changes, pump issues, or handover messages..."
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={isSubmitting || isLocked || hasInvalidReadings} size="lg">
                <Calculator className="w-4 h-4 mr-2" />
                {isSubmitting ? 'Calculating Shift Reconciliation...' : 'Submit Shift Closing Readings'}
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </div>
  );
};
