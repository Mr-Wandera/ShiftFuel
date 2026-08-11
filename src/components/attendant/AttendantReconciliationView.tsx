import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { MeterReading } from '../../types';
import { Gauge, CheckCircle2, AlertCircle, Lock, ShieldAlert, Save } from 'lucide-react';

export const AttendantReconciliationView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const initialReadings = activeShiftData?.meter_readings || [];

  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialReadings.length > 0) {
      setReadings(
        initialReadings.map((r) => ({
          ...r,
          closing_reading: r.closing_reading > 0 ? r.closing_reading : r.opening_reading,
        }))
      );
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

  const hasInvalidReadings = readings.some(
    (r) => r.closing_reading > 0 && r.closing_reading < r.opening_reading
  );

  const handleSubmitMeterReadings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;

    if (hasInvalidReadings) {
      setMessage({
        type: 'error',
        text: 'Cannot submit: Closing meter reading cannot be less than opening reading. Please correct values.',
      });
      return;
    }

    try {
      setIsSubmitting(true);
      setMessage(null);

      await api.closeShift({
        shift_id: shift.id,
        closing_readings: readings,
      });

      setMessage({
        type: 'success',
        text: 'Nozzle closing meter readings saved successfully!',
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to submit meter readings' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Station Attendant Console — Meter Readings">
        <div className="py-12 text-center text-slate-500">
          <Gauge className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open</p>
          <p className="text-xs text-slate-400 mt-1">
            Please ask the Shift Supervisor to open a Morning or Evening Shift to begin entering meter readings.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';
  const totalFuelSales = calculateExpectedSales();
  const totalVolumeSold = calculateTotalVolume();

  return (
    <div className="space-y-6">
      {/* Shift Overview Banner */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                Active Shift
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
              Shift {shift.id} — {shift.shift_date}
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Attendant: <strong className="text-slate-200">{shift.attendant_name}</strong> | Supervisor: <strong className="text-slate-200">{shift.supervisor_name}</strong>
            </p>
          </div>

          <div className="flex gap-6 border-l border-slate-800/80 pl-6 text-xs font-mono">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Opening Time</span>
              <span className="font-bold text-slate-200">{new Date(shift.opening_time).toLocaleTimeString()}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Total Volume Sold</span>
              <span className="font-extrabold text-amber-400 text-sm">{totalVolumeSold.toFixed(1)} L</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase font-sans font-medium">Expected Fuel Sales</span>
              <span className="font-extrabold text-emerald-400 text-sm">
                KSh {totalFuelSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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

      {hasInvalidReadings && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
          <div>
            <p className="font-bold font-sans">Invalid Meter Reading Detected</p>
            <p className="text-rose-400 font-sans">
              Closing meter reading cannot be less than opening reading (negative litres sold). Please review meter entries before saving.
            </p>
          </div>
        </div>
      )}

      {/* Pump Nozzle Meter Readings Entry */}
      <form onSubmit={handleSubmitMeterReadings}>
        <Card
          title="Pump Nozzle Meter Readings"
          subtitle="Record closing meter counts for all station nozzles. Litres sold and revenue calculate live."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/80 text-slate-400 font-mono font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Pump & Nozzle</th>
                  <th className="py-2.5 px-3">Fuel Grade</th>
                  <th className="py-2.5 px-3">Unit Price</th>
                  <th className="py-2.5 px-3">Opening Reading</th>
                  <th className="py-2.5 px-3">Closing Reading Input</th>
                  <th className="py-2.5 px-3">Litres Sold</th>
                  <th className="py-2.5 px-3 text-right">Expected Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {readings.map((r, idx) => {
                  const vol = Math.max(0, r.closing_reading - r.opening_reading);
                  const amt = vol * r.unit_price;
                  const isNegative = r.closing_reading > 0 && r.closing_reading < r.opening_reading;

                  return (
                    <tr key={r.id || idx} className={`hover:bg-slate-800/40 ${isNegative ? 'bg-rose-500/10' : ''}`}>
                      <td className="py-3 px-3 font-bold text-slate-100 font-sans">
                        {r.pump_id} — {r.nozzle_name}
                        {r.discrepancy_flag && (
                          <span className="block text-[10px] text-amber-400 font-mono mt-0.5 font-normal">
                            ⚠️ {r.discrepancy_reason || 'Opening reading discrepancy flagged'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-[10px] font-semibold uppercase">
                          {r.fuel_type}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-amber-400">KSh {r.unit_price.toFixed(2)}</td>
                      <td className="py-3 px-3 text-slate-400">{r.opening_reading.toFixed(1)}</td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.1"
                          required
                          disabled={isLocked}
                          value={r.closing_reading === 0 ? '' : r.closing_reading}
                          onChange={(e) => handleClosingReadingChange(idx, e.target.value)}
                          placeholder="e.g. 50721.0"
                          className={`w-36 bg-slate-950 border rounded-lg px-3 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${
                            isNegative
                              ? 'border-rose-500 text-rose-300 focus:ring-rose-500 bg-rose-500/10'
                              : 'border-slate-700/80 focus:ring-amber-500'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3 font-extrabold text-slate-100">
                        {isNegative ? (
                          <span className="text-rose-400">Invalid</span>
                        ) : (
                          `${vol.toFixed(1)} L`
                        )}
                      </td>
                      <td className="py-3 px-3 font-extrabold text-emerald-400 text-right">
                        KSh {amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex justify-between items-center text-xs font-mono">
            <span className="text-slate-400 font-sans font-medium">Station Totals:</span>
            <div className="flex gap-6 font-bold text-slate-100">
              <span>{totalVolumeSold.toFixed(1)} L</span>
              <span className="text-emerald-400">
                KSh {totalFuelSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button
              type="submit"
              variant="amber"
              disabled={isSubmitting || isLocked || hasInvalidReadings}
              size="lg"
            >
              <Save className="w-4 h-4 mr-2" />
              {isSubmitting ? 'Saving Meter Readings...' : 'Save Nozzle Closing Readings'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
};
