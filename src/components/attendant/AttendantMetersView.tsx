import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { MeterReading } from '../../types';
import { api } from '../../api/client';
import { Fuel, CheckCircle2, AlertCircle, Save, Lock } from 'lucide-react';

export const AttendantMetersView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const initialReadings = activeShiftData?.meter_readings || [];

  const [closingReadings, setClosingReadings] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleReadingChange = (id: string, val: number) => {
    setClosingReadings((prev) => ({ ...prev, [id]: val }));
  };

  const getMeterClosingValue = (mr: MeterReading) => {
    if (closingReadings[mr.id] !== undefined) return closingReadings[mr.id];
    return mr.closing_reading;
  };

  const handleSaveMetersSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;

    try {
      setIsSubmitting(true);
      setMessage(null);

      const updatedReadings: MeterReading[] = initialReadings.map((mr) => ({
        ...mr,
        closing_reading: getMeterClosingValue(mr),
      }));

      await api.closeShift({
        shift_id: shift.id,
        closing_readings: updatedReadings,
      });

      setMessage({
        type: 'success',
        text: 'Pump nozzle meter closing readings recorded successfully!',
      });
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to save meter readings' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!shift) {
    return (
      <Card title="Nozzle Meter Readings Entry">
        <div className="py-12 text-center text-slate-500">
          <Fuel className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <p className="text-base font-bold text-slate-200">No Active Shift Open</p>
          <p className="text-xs text-slate-400 mt-1">
            Please ask the Shift Supervisor to open an active shift before recording meter readings.
          </p>
        </div>
      </Card>
    );
  }

  const isLocked = shift.status === 'LOCKED';

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                Dispenser Meter Readings
              </span>
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
              {isLocked && (
                <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-xs font-mono font-medium border border-slate-700">
                  <Lock className="w-3 h-3 text-amber-500" /> Read-Only
                </span>
              )}
            </div>
            <h2 className="text-xl font-extrabold text-slate-100 mt-1 font-mono tracking-tight">
              Shift {shift.id} — Meter Closing Entry
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Record physical register closing numbers for all active pump nozzles.
            </p>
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

      <form onSubmit={handleSaveMetersSubmit}>
        <Card title="Nozzle Register Closing Table" subtitle="Ensure closing meter value is >= opening reading.">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300 font-mono">
              <thead className="bg-slate-950 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800 font-sans">
                <tr>
                  <th className="py-2.5 px-3">Pump & Nozzle</th>
                  <th className="py-2.5 px-3">Fuel Type</th>
                  <th className="py-2.5 px-3">Tariff (KSh)</th>
                  <th className="py-2.5 px-3">Opening Reading</th>
                  <th className="py-2.5 px-3">Closing Reading</th>
                  <th className="py-2.5 px-3">Volume Sold</th>
                  <th className="py-2.5 px-3 text-right">Expected Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {initialReadings.map((mr) => {
                  const closingVal = getMeterClosingValue(mr);
                  const volumeSold = Math.max(0, closingVal - mr.opening_reading);
                  const lineRevenue = volumeSold * mr.unit_price;

                  return (
                    <tr key={mr.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-slate-100 font-sans">
                        {mr.pump_id} — {mr.nozzle_name}
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-bold text-amber-400 text-[10px]">
                          {mr.fuel_type}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-400">KSh {mr.unit_price.toFixed(2)}</td>
                      <td className="py-3 px-3 text-slate-400">{mr.opening_reading.toFixed(1)}</td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.1"
                          disabled={isLocked}
                          min={mr.opening_reading}
                          value={closingVal}
                          onChange={(e) => handleReadingChange(mr.id, parseFloat(e.target.value) || 0)}
                          className="w-32 bg-slate-950 border border-slate-700/80 rounded-lg p-1.5 font-mono font-bold text-slate-100 text-xs focus:ring-2 focus:ring-amber-500"
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-amber-400">{volumeSold.toFixed(1)} L</td>
                      <td className="py-3 px-3 text-right font-extrabold text-emerald-400 text-sm">
                        KSh {lineRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex justify-end border-t border-slate-800/80 pt-4">
            <Button type="submit" variant="amber" disabled={isSubmitting || isLocked} size="lg">
              <Save className="w-4 h-4 mr-2" />
              {isSubmitting ? 'Saving Readings...' : 'Save Meter Readings'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
};
