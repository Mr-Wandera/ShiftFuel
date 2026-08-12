import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { motion } from 'motion/react';
import {
  PlusCircle,
  Clock,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Lock,
  Fuel,
  Gauge,
  ClipboardCheck,
  CreditCard,
  Receipt,
  Check,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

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

  // Determine current workflow stage
  const getStepIndex = () => {
    if (!shift) return 0;
    if (shift.status === 'OPEN') return 1;
    if (shift.status === 'UNDER_REVIEW') return 3;
    if (shift.status === 'APPROVED') return 4;
    if (shift.status === 'LOCKED') return 5;
    return 1;
  };

  const currentStep = getStepIndex();

  const workflowSteps = [
    { num: 1, title: 'Open Shift', desc: 'Initialize Cycle', icon: PlusCircle },
    { num: 2, title: 'Staff Assignment', desc: 'Pump Personnel', icon: UserCheck },
    { num: 3, title: 'Meter & Collections', desc: 'Record Readings', icon: Gauge },
    { num: 4, title: 'Reconciliation', desc: 'Variance Review', icon: ClipboardCheck },
    { num: 5, title: 'Supervisor Approval', desc: 'Sign-Off Shift', icon: ShieldCheck },
    { num: 6, title: 'Shift Locked', desc: 'Audit Ledger', icon: Lock },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* 12-Step Operational Workflow Timeline Indicator */}
      <Card title="Shift Reconciliation Workflow" subtitle="Operational sequence for fuel station shift processing">
        <div className="py-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {workflowSteps.map((step, idx) => {
              const Icon = step.icon;
              const isCompleted = idx < currentStep;
              const isCurrent = idx === currentStep;

              return (
                <div
                  key={step.num}
                  className={`p-3 rounded-xl border transition-all duration-200 ${
                    isCurrent
                      ? 'bg-amber-500/10 border-amber-500/50 text-amber-300 ring-1 ring-amber-500/30'
                      : isCompleted
                      ? 'bg-slate-900/90 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        isCurrent
                          ? 'bg-amber-500 text-slate-950'
                          : isCompleted
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      STEP 0{step.num}
                    </span>
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Icon className={`w-3.5 h-3.5 ${isCurrent ? 'text-amber-400' : 'text-slate-500'}`} />
                    )}
                  </div>
                  <h4 className={`text-xs font-bold leading-tight ${isCurrent ? 'text-amber-200' : isCompleted ? 'text-slate-100' : 'text-slate-400'}`}>
                    {step.title}
                  </h4>
                  <p className="text-[10px] font-sans text-slate-400 mt-0.5">{step.desc}</p>
                </div>
              );
            })}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-slate-950/80 rounded-xl border border-slate-800 text-xs">
            <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Shift Date</span>
              <span className="text-sm font-bold font-mono text-slate-100 mt-0.5 block">{shift.shift_date}</span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Attendant on Duty</span>
              <span className="text-sm font-bold font-mono text-amber-400 mt-0.5 block">{shift.attendant_name}</span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Supervisor</span>
              <span className="text-sm font-bold font-mono text-slate-200 mt-0.5 block">{shift.supervisor_name}</span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Opening Timestamp</span>
              <span className="text-sm font-bold font-mono text-sky-400 mt-0.5 block">
                {new Date(shift.opening_time).toLocaleTimeString()}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs font-sans text-slate-400">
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
                    <div key={k} className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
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
    </motion.div>
  );
};

