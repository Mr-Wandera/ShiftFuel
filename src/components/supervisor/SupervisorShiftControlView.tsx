import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { PlusCircle, Clock, UserCheck, CheckCircle2, AlertCircle, ShieldAlert, Lock, Fuel } from 'lucide-react';

export const SupervisorShiftControlView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;

  const [shiftType, setShiftType] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [attendantName, setAttendantName] = useState('John Doe');
  const [supervisorName, setSupervisorName] = useState('Sarah Connor');
  const [openNotes, setOpenNotes] = useState('');
  const [lastClosingReadings, setLastClosingReadings] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!shift) {
      api
        .getLastClosingMeters('STATION-01')
        .then((res) => {
          if (res?.last_closing_readings) {
            setLastClosingReadings(res.last_closing_readings);
          }
        })
        .catch(() => {});
    }
  }, [shift]);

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
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Active Shift Card or Open New Shift Form */}
      {shift ? (
        <Card
          title={`Active Operating Shift — ${shift.id}`}
          subtitle="Station shift currently open and actively recording sales"
          action={
            <div className="flex items-center gap-2">
              <Badge value={shift.shift_type} />
              <Badge value={shift.status} />
              <Badge value={shift.variance_status} />
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-slate-950/80 rounded-xl border border-slate-800 font-mono text-xs">
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Shift Date</span>
              <span className="text-sm font-bold text-slate-100 mt-0.5 block">{shift.shift_date}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Attendant on Duty</span>
              <span className="text-sm font-bold text-amber-400 mt-0.5 block">{shift.attendant_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Supervisor</span>
              <span className="text-sm font-bold text-slate-200 mt-0.5 block">{shift.supervisor_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Opening Timestamp</span>
              <span className="text-sm font-bold text-sky-400 mt-0.5 block">
                {new Date(shift.opening_time).toLocaleTimeString()}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs font-sans text-slate-400">
            <span>To open a new shift, complete and lock the current active shift first.</span>
            <Button variant="outline" onClick={refreshData} size="sm">
              Refresh Shift Status
            </Button>
          </div>
        </Card>
      ) : (
        <Card title="Open Station Operating Shift" subtitle="Initialize Morning or Evening shift assignment for pump attendants">
          <form onSubmit={handleOpenShiftSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Operating Shift Cycle</label>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value as 'MORNING' | 'EVENING')}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 font-semibold focus:ring-2 focus:ring-amber-500"
                >
                  <option value="MORNING">1. MORNING SHIFT (06:00 - 18:00)</option>
                  <option value="EVENING">2. EVENING SHIFT (18:00 - 06:00)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Assigned Attendant *</label>
                <input
                  type="text"
                  required
                  value={attendantName}
                  onChange={(e) => setAttendantName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 font-semibold focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Supervisor on Duty *</label>
                <input
                  type="text"
                  required
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 font-semibold focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Pre-filled previous closing meters */}
            {Object.keys(lastClosingReadings).length > 0 && (
              <div className="bg-slate-950/90 border border-slate-800 p-4 rounded-xl text-xs space-y-2">
                <span className="font-bold text-amber-400 font-mono text-[11px] block uppercase tracking-wider">
                  ℹ️ Pre-filled Nozzle Opening Meter Readings (Transferred from Previous Shift):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                  {Object.entries(lastClosingReadings).map(([k, v]) => (
                    <div key={k} className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                      <span className="text-slate-500 block text-[10px] font-sans">{k}</span>
                      <span className="font-bold text-slate-100 text-sm">{Number(v).toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Shift Handover Notes / Opening Remarks</label>
              <textarea
                rows={2}
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-200 focus:ring-2 focus:ring-amber-500 font-sans"
                placeholder="Note any pump maintenance, tank dip levels, or staff assignments..."
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="amber" disabled={submitting} size="lg">
                <PlusCircle className="w-4 h-4 mr-2" />
                Open & Initialize Operating Shift
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};
