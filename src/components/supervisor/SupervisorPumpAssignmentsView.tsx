import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { PumpAssignment, StationUser, Pump, Shift, AuditLog } from '../../types';
import {
  Users,
  UserCheck,
  Fuel,
  CheckCircle2,
  AlertCircle,
  Clock,
  History,
  Lock,
  Edit3,
  UserPlus,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

export const SupervisorPumpAssignmentsView: React.FC = () => {
  const { activeShiftData, refreshData, user } = useAuth();
  const activeShift = activeShiftData?.shift;

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);

  const [pumps, setPumps] = useState<Pump[]>([]);
  const [stationUsers, setStationUsers] = useState<StationUser[]>([]);
  const [assignments, setAssignments] = useState<PumpAssignment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Local state for assignments being edited per pump
  // map pump_id -> { attendant_name: string, user_id?: string, is_custom_name: boolean }
  const [pumpInputState, setPumpInputState] = useState<
    Record<string, { attendant_name: string; user_id?: string; is_custom_name: boolean }>
  >({});

  const [changeReason, setChangeReason] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load shifts, pumps, and users
  const loadInitialData = async () => {
    try {
      const [shiftsList, pumpsList, usersList] = await Promise.all([
        api.getShifts().catch(() => []),
        api.getPumps('STATION-01').catch(() => [
          { id: 'PUMP-01', station_id: 'STATION-01', pump_number: 'Pump A', active: true },
          { id: 'PUMP-02', station_id: 'STATION-01', pump_number: 'Pump B', active: true },
          { id: 'PUMP-03', station_id: 'STATION-01', pump_number: 'Pump C', active: true },
        ]),
        api.getUsers('STATION-01').catch(() => [
          { id: 'USR-101', station_id: 'STATION-01', username: 'john_kamau', full_name: 'John Kamau', role: 'ATTENDANT', active: true },
          { id: 'USR-102', station_id: 'STATION-01', username: 'peter_otieno', full_name: 'Peter Otieno', role: 'ATTENDANT', active: true },
          { id: 'USR-103', station_id: 'STATION-01', username: 'david_mwangi', full_name: 'David Mwangi', role: 'ATTENDANT', active: true },
          { id: 'USR-104', station_id: 'STATION-01', username: 'james_kariuki', full_name: 'James Kariuki', role: 'ATTENDANT', active: true },
        ]),
      ]);

      setShifts(shiftsList);
      setPumps(pumpsList.filter((p) => p.active !== false));
      setStationUsers(usersList);

      // Default shift selection to active shift or latest shift
      const initialShift = activeShift || (shiftsList.length > 0 ? shiftsList[0] : null);
      if (initialShift) {
        setSelectedShiftId(initialShift.id);
        setSelectedShift(initialShift);
        loadShiftAssignmentsAndLogs(initialShift.id, pumpsList, usersList);
      }
    } catch (err: any) {
      console.error('Failed to load pump assignment data', err);
    }
  };

  const loadShiftAssignmentsAndLogs = async (shiftId: string, availablePumps = pumps, availableUsers = stationUsers) => {
    try {
      const [fetchedAssignments, fetchedLogs] = await Promise.all([
        api.getPumpAssignments(shiftId).catch(() => []),
        api.getAuditLogs(shiftId).catch(() => []),
      ]);

      setAssignments(Array.isArray(fetchedAssignments) ? fetchedAssignments : []);
      setAuditLogs(Array.isArray(fetchedLogs) ? fetchedLogs.filter((l) => l.entity_type === 'PUMP_ASSIGNMENT') : []);

      // Map active assignments to input state per pump
      const newState: Record<string, { attendant_name: string; user_id?: string; is_custom_name: boolean }> = {};

      const currentPumps = availablePumps.length > 0 ? availablePumps : [
        { id: 'PUMP-01', station_id: 'STATION-01', pump_number: 'Pump A', active: true },
        { id: 'PUMP-02', station_id: 'STATION-01', pump_number: 'Pump B', active: true },
        { id: 'PUMP-03', station_id: 'STATION-01', pump_number: 'Pump C', active: true },
      ];

      currentPumps.forEach((p) => {
        // Find existing active assignment for this pump
        const activeA = fetchedAssignments.find(
          (a) => (a.pump_id === p.id || a.pump_number === p.pump_number) && a.status === 'ACTIVE'
        );

        if (activeA) {
          // Check if attendant_name matches a registered user
          const matchedUser = availableUsers.find(
            (u) => u.full_name.toLowerCase() === activeA.attendant_name.toLowerCase() || u.id === activeA.user_id
          );

          newState[p.id] = {
            attendant_name: activeA.attendant_name,
            user_id: matchedUser ? matchedUser.id : activeA.user_id,
            is_custom_name: !matchedUser,
          };
        } else {
          newState[p.id] = {
            attendant_name: '',
            user_id: '',
            is_custom_name: false,
          };
        }
      });

      setPumpInputState(newState);
    } catch (err: any) {
      console.error('Error fetching assignments for shift', shiftId, err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleShiftChange = (shiftId: string) => {
    setSelectedShiftId(shiftId);
    const found = shifts.find((s) => s.id === shiftId) || (activeShift?.id === shiftId ? activeShift : null);
    setSelectedShift(found);
    if (shiftId) {
      loadShiftAssignmentsAndLogs(shiftId);
    }
  };

  const handleUserSelectForPump = (pumpId: string, selectedUserId: string) => {
    if (selectedUserId === 'CUSTOM') {
      setPumpInputState((prev) => ({
        ...prev,
        [pumpId]: { attendant_name: '', user_id: '', is_custom_name: true },
      }));
    } else if (selectedUserId === '') {
      setPumpInputState((prev) => ({
        ...prev,
        [pumpId]: { attendant_name: '', user_id: '', is_custom_name: false },
      }));
    } else {
      const u = stationUsers.find((usr) => usr.id === selectedUserId);
      setPumpInputState((prev) => ({
        ...prev,
        [pumpId]: {
          attendant_name: u ? u.full_name : '',
          user_id: selectedUserId,
          is_custom_name: false,
        },
      }));
    }
  };

  const handleCustomNameChange = (pumpId: string, name: string) => {
    setPumpInputState((prev) => ({
      ...prev,
      [pumpId]: { ...prev[pumpId], attendant_name: name, user_id: undefined, is_custom_name: true },
    }));
  };

  const isShiftLocked = selectedShift?.status === 'LOCKED';

  const handleSaveAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShiftId) return;

    if (isShiftLocked) {
      setMessage({ type: 'error', text: 'This shift is locked. Assignments cannot be modified.' });
      return;
    }

    try {
      setSubmitting(true);
      setMessage(null);

      const itemsToSave: { pump_id: string; pump_number: string; attendant_name: string; user_id?: string }[] = [];

      pumps.forEach((p) => {
        const input = pumpInputState[p.id];
        if (input && input.attendant_name.trim()) {
          itemsToSave.push({
            pump_id: p.id,
            pump_number: p.pump_number,
            attendant_name: input.attendant_name.trim(),
            user_id: input.user_id,
          });
        }
      });

      if (itemsToSave.length === 0) {
        setMessage({ type: 'error', text: 'Please assign an attendant to at least one pump.' });
        setSubmitting(false);
        return;
      }

      await api.savePumpAssignments({
        shift_id: selectedShiftId,
        assigned_by: user?.full_name || 'Supervisor Sarah',
        reason: changeReason || 'Supervisor assigned pump personnel',
        assignments: itemsToSave,
      });

      setMessage({ type: 'success', text: 'Pump personnel assignments updated successfully!' });
      setChangeReason('');
      await loadShiftAssignmentsAndLogs(selectedShiftId);
      await refreshData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to save pump assignments' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/90 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <UserCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-100 tracking-tight">Pump Attendant & Personnel Management</h2>
              <p className="text-xs text-slate-400">Record and audit operating personnel assigned to pumps per shift cycle</p>
            </div>
          </div>
        </div>

        {/* Shift Selection Dropdown */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <label className="text-xs font-semibold text-slate-400 shrink-0">Operating Shift:</label>
          <select
            value={selectedShiftId}
            onChange={(e) => handleShiftChange(e.target.value)}
            className="bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 focus:ring-2 focus:ring-amber-500 font-mono w-full sm:w-64"
          >
            {activeShift && (
              <option value={activeShift.id}>
                ACTIVE: {activeShift.shift_type} ({activeShift.shift_date})
              </option>
            )}
            {shifts
              .filter((s) => s.id !== activeShift?.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_type} ({s.shift_date}) — {s.status}
                </option>
              ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => selectedShiftId && loadShiftAssignmentsAndLogs(selectedShiftId)}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Message Banner */}
      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all ${
            message.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-slate-200 text-xs font-bold px-2">
            ✕
          </button>
        </div>
      )}

      {/* Selected Shift Context Info */}
      {selectedShift && (
        <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Shift Cycle</span>
              <span className="font-bold text-amber-400 text-sm">{selectedShift.shift_type} SHIFT</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Date</span>
              <span className="font-bold text-slate-200">{selectedShift.shift_date}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Primary Shift Lead</span>
              <span className="font-bold text-slate-300">{selectedShift.attendant_name || 'N/A'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-sans uppercase block font-semibold">Supervisor</span>
              <span className="font-bold text-slate-300">{selectedShift.supervisor_name || 'N/A'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge value={selectedShift.status} />
            {isShiftLocked && (
              <span className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1">
                <Lock className="w-3 h-3" /> Shift Locked (Read Only)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Pump Assignment Grid */}
      <Card
        title="Pump Personnel Assignments"
        subtitle="Assign registered system attendants or record personnel names per pump"
        action={
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Users className="w-4 h-4 text-amber-400" />
            <span>Active Pumps: {pumps.length}</span>
          </div>
        }
      >
        <form onSubmit={handleSaveAssignments} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {pumps.map((p) => {
              const input = pumpInputState[p.id] || { attendant_name: '', user_id: '', is_custom_name: false };
              const currentActive = assignments.find(
                (a) => (a.pump_id === p.id || a.pump_number === p.pump_number) && a.status === 'ACTIVE'
              );

              return (
                <div
                  key={p.id}
                  className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3 relative overflow-hidden transition-all hover:border-slate-700"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center font-bold text-amber-400 font-mono text-xs">
                        <Fuel className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-100 text-sm">{p.pump_number}</h3>
                        <p className="text-[10px] text-slate-500 font-mono">ID: {p.id}</p>
                      </div>
                    </div>

                    {currentActive ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold font-mono flex items-center gap-1">
                        <UserCheck className="w-3 h-3" /> Assigned
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold font-mono">
                        Unassigned
                      </span>
                    )}
                  </div>

                  {/* Active Attendant Display */}
                  {currentActive && (
                    <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80 text-xs font-mono space-y-1">
                      <div className="flex justify-between items-center text-[10px] text-slate-500 uppercase">
                        <span>Current Attendant</span>
                        <span className="text-[9px] text-slate-400">By {currentActive.assigned_by}</span>
                      </div>
                      <p className="font-bold text-amber-400 text-sm truncate">{currentActive.attendant_name}</p>
                    </div>
                  )}

                  {/* Edit Attendant Controls */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-xs font-semibold text-slate-300">
                      Assign Attendant {isShiftLocked ? '(Locked)' : ''}
                    </label>

                    {!input.is_custom_name ? (
                      <select
                        disabled={isShiftLocked}
                        value={input.user_id || ''}
                        onChange={(e) => handleUserSelectForPump(p.id, e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 font-semibold focus:ring-2 focus:ring-amber-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Select Registered Attendant --</option>
                        {stationUsers
                          .filter((u) => u.active !== false)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name} ({u.role})
                            </option>
                          ))}
                        <option value="CUSTOM">✍️ Enter Name Manually (No Login Account)</option>
                      </select>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-amber-400 font-mono">Manual Operational Name</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPumpInputState((prev) => ({
                                ...prev,
                                [p.id]: { attendant_name: '', user_id: '', is_custom_name: false },
                              }))
                            }
                            className="text-[10px] text-slate-400 hover:text-slate-200 underline"
                          >
                            Back to Select List
                          </button>
                        </div>
                        <input
                          type="text"
                          disabled={isShiftLocked}
                          placeholder="e.g. John Kamau"
                          value={input.attendant_name}
                          onChange={(e) => handleCustomNameChange(p.id, e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 font-semibold focus:ring-2 focus:ring-amber-500 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Change Reason Field (for audit log recording) */}
          {!isShiftLocked && (
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Reason for Assignment / Personnel Change (Audit Log Reference)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Scheduled shift shift rotation / Replacing attendant John Kamau"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-lg p-2.5 text-xs text-slate-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={submitting} size="lg">
                  <UserCheck className="w-4 h-4 mr-2" />
                  {submitting ? 'Saving Assignments...' : 'Save & Lock Pump Personnel Assignments'}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Card>

      {/* Historical Audit Trail for Pump Assignments */}
      <Card
        title="Personnel Change History & Audit Logs"
        subtitle="Immutable audit record of all personnel assignment changes for this shift"
        action={
          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Total Changes: {auditLogs.length}</span>
          </div>
        }
      >
        {auditLogs.length === 0 ? (
          <div className="p-8 text-center bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-500">
            No assignment changes recorded for this shift. Initial personnel assignments remain active.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase font-sans tracking-wider border-b border-slate-800">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Pump ID</th>
                  <th className="p-3">Previous Person</th>
                  <th className="p-3">New Assigned Person</th>
                  <th className="p-3">Changed By</th>
                  <th className="p-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                {(Array.isArray(auditLogs) ? auditLogs : []).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-900/80 transition-colors">
                    <td className="p-3 text-slate-400 text-[11px]">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="p-3 font-bold text-slate-200">{log.entity_id}</td>
                    <td className="p-3 text-rose-400 font-semibold">{log.original_value || 'None'}</td>
                    <td className="p-3 text-emerald-400 font-semibold">{log.corrected_value}</td>
                    <td className="p-3 text-amber-300">{log.user}</td>
                    <td className="p-3 text-slate-300 max-w-xs truncate">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
