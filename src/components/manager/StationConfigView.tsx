import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { Station, StationUser, Pump, FuelType, ShiftConfig } from '../../types';
import { motion } from 'motion/react';
import { Building2, Fuel, Users, Clock, Settings, Plus, Trash2, CheckCircle, AlertCircle, Edit2, Shield } from 'lucide-react';

export const StationConfigView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'station' | 'pumps' | 'fuels' | 'users' | 'shifts'>('station');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Data state
  const [station, setStation] = useState<Station | null>(null);
  const [users, setUsers] = useState<StationUser[]>([]);
  const [pumps, setPumps] = useState<Pump[]>([]);
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([]);
  const [shiftConfig, setShiftConfig] = useState<ShiftConfig | null>(null);

  // Forms state
  const [stationForm, setStationForm] = useState({ name: '', location: '' });
  const [newPumpNumber, setNewPumpNumber] = useState('');
  const [newFuelName, setNewFuelName] = useState('');
  const [newFuelCode, setNewFuelCode] = useState('');
  const [newFuelPrice, setNewFuelPrice] = useState<number>(1.85);

  const [newUser, setNewUser] = useState({
    username: '',
    full_name: '',
    role: 'ATTENDANT' as 'ATTENDANT' | 'SUPERVISOR' | 'OWNER_MANAGER',
    password: '',
  });

  const [shiftForm, setShiftForm] = useState({
    morning_start_time: '06:00',
    morning_end_time: '18:00',
    evening_start_time: '18:00',
    evening_end_time: '06:00',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [stData, uData, pData, ftData, scData] = await Promise.all([
        api.getStation('STATION-01').catch(() => null),
        api.getUsers('STATION-01').catch(() => []),
        api.getPumps('STATION-01').catch(() => []),
        api.getFuelTypes('STATION-01').catch(() => []),
        api.getShiftConfig('STATION-01').catch(() => null),
      ]);

      if (stData) {
        setStation(stData);
        setStationForm({ name: stData.name, location: stData.location });
      }
      setUsers(uData);
      setPumps(pData);
      setFuelTypes(ftData);
      if (scData) {
        setShiftConfig(scData);
        setShiftForm({
          morning_start_time: scData.morning_start_time,
          morning_end_time: scData.morning_end_time,
          evening_start_time: scData.evening_start_time,
          evening_end_time: scData.evening_end_time,
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load station configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  // Station Save
  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const updated = await api.saveStation({
        id: station?.id || 'STATION-01',
        name: stationForm.name,
        location: stationForm.location,
      });
      setStation(updated);
      flashSuccess('Station details saved successfully.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Pump Add
  const handleAddPump = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPumpNumber.trim()) return;
    setError(null);
    try {
      await api.createPump({
        station_id: 'STATION-01',
        pump_number: newPumpNumber.trim(),
        active: true,
      });
      setNewPumpNumber('');
      flashSuccess('New pump added successfully.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeletePump = async (id: string) => {
    if (!confirm('Are you sure you want to delete this pump?')) return;
    setError(null);
    try {
      await api.deletePump(id);
      flashSuccess('Pump deleted.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Fuel Type Add
  const handleAddFuelType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFuelName.trim() || newFuelPrice <= 0) {
      setError('Please provide a valid fuel name and price greater than zero.');
      return;
    }
    setError(null);
    try {
      await api.createFuelType({
        station_id: 'STATION-01',
        name: newFuelName.trim(),
        code: newFuelCode.trim().toUpperCase(),
        price_per_litre: newFuelPrice,
        active: true,
      });
      setNewFuelName('');
      setNewFuelCode('');
      setNewFuelPrice(1.85);
      flashSuccess('Fuel type created successfully.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUpdateFuelPrice = async (ft: FuelType, newPrice: number) => {
    if (newPrice <= 0) {
      setError('Price per litre must be greater than zero.');
      return;
    }
    setError(null);
    try {
      await api.updateFuelType({ ...ft, price_per_litre: newPrice });
      flashSuccess(`Price for ${ft.name} updated to $${newPrice.toFixed(2)}.`);
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteFuelType = async (id: string) => {
    if (!confirm('Are you sure you want to delete this fuel type?')) return;
    setError(null);
    try {
      await api.deleteFuelType(id);
      flashSuccess('Fuel type deleted.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // User Add
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.username.trim() || !newUser.full_name.trim()) {
      setError('Username and Full Name are required.');
      return;
    }
    setError(null);
    try {
      await api.createUser({
        station_id: 'STATION-01',
        username: newUser.username.trim(),
        full_name: newUser.full_name.trim(),
        role: newUser.role,
        active: true,
        password: newUser.password || 'password123',
      });
      setNewUser({ username: '', full_name: '', role: 'ATTENDANT', password: '' });
      flashSuccess('Staff member account created.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm('Are you sure you want to delete this user account?')) return;
    setError(null);
    try {
      await api.deleteUser(id);
      flashSuccess('User account removed.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Shift Config Save
  const handleSaveShiftConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.saveShiftConfig({
        station_id: 'STATION-01',
        morning_start_time: shiftForm.morning_start_time,
        morning_end_time: shiftForm.morning_end_time,
        evening_start_time: shiftForm.evening_start_time,
        evening_end_time: shiftForm.evening_end_time,
      });
      flashSuccess('Operational shift schedule updated.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-slate-500 font-medium">
        Loading station configuration...
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-6 h-6 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">Station Configuration</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Manage station profile, pumps, fuel prices, user roles, and shift times.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-md">
          <Building2 className="w-4 h-4 text-slate-400" />
          <span>{station?.name || 'Downtown Station'}</span>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold">Configuration Error:</strong> {error}
          </div>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-lg text-sm flex items-center gap-2 font-medium">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveSubTab('station')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeSubTab === 'station'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Station Info
        </button>

        <button
          onClick={() => setActiveSubTab('pumps')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeSubTab === 'pumps'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Fuel className="w-4 h-4" />
          Pumps ({pumps.length})
        </button>

        <button
          onClick={() => setActiveSubTab('fuels')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeSubTab === 'fuels'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Fuel className="w-4 h-4" />
          Fuel Types & Prices ({fuelTypes.length})
        </button>

        <button
          onClick={() => setActiveSubTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeSubTab === 'users'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          Staff & Roles ({users.length})
        </button>

        <button
          onClick={() => setActiveSubTab('shifts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeSubTab === 'shifts'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          Shift Schedule
        </button>
      </div>

      {/* TAB 1: Station Info */}
      {activeSubTab === 'station' && (
        <Card title="Station Identity & Location" subtitle="Core metadata for receipt headers and reports">
          <form onSubmit={handleSaveStation} className="space-y-4 max-w-xl">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Station Name
              </label>
              <input
                type="text"
                value={stationForm.name}
                onChange={(e) => setStationForm({ ...stationForm, name: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Location Address
              </label>
              <textarea
                value={stationForm.location}
                onChange={(e) => setStationForm({ ...stationForm, location: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 h-20"
                required
              />
            </div>
            <Button type="submit">Save Station Details</Button>
          </form>
        </Card>
      )}

      {/* TAB 2: Pumps Management */}
      {activeSubTab === 'pumps' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card title="Add New Pump" className="md:col-span-1">
            <form onSubmit={handleAddPump} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Pump Number / Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Pump D, Pump 04"
                  value={newPumpNumber}
                  onChange={(e) => setNewPumpNumber(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="w-4 h-4 mr-1" /> Add Pump
              </Button>
            </form>
          </Card>

          <Card title="Active Station Pumps" className="md:col-span-2">
            <div className="divide-y divide-slate-200">
              {pumps.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800 text-sm">{p.pump_number}</div>
                    <div className="text-xs text-slate-500 font-mono">ID: {p.id}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge value={p.active ? 'BALANCED' : 'SHORT'} />
                    <button
                      onClick={() => handleDeletePump(p.id)}
                      className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                      title="Delete Pump"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {pumps.length === 0 && (
                <p className="py-4 text-center text-slate-500 text-sm">No pumps configured.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: Fuel Types & Prices */}
      {activeSubTab === 'fuels' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card title="Add Fuel Type" className="md:col-span-1">
            <form onSubmit={handleAddFuelType} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Fuel Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Kerosene, High Octane 98"
                  value={newFuelName}
                  onChange={(e) => setNewFuelName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Code / Short Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. KER, ULP98"
                  value={newFuelCode}
                  onChange={(e) => setNewFuelCode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Price Per Litre ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newFuelPrice}
                  onChange={(e) => setNewFuelPrice(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 font-mono"
                  required
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="w-4 h-4 mr-1" /> Add Fuel Type
              </Button>
            </form>
          </Card>

          <Card title="Configured Fuel Types & Prices" className="md:col-span-2">
            <div className="divide-y divide-slate-200">
              {fuelTypes.map((ft) => (
                <div key={ft.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800 text-sm flex items-center gap-2">
                      <span>{ft.name}</span>
                      {ft.code && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded uppercase font-mono">
                          {ft.code}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      Current Price: ${ft.price_per_litre.toFixed(2)} / Litre
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      defaultValue={ft.price_per_litre}
                      onBlur={(e) => {
                        const val = parseFloat(e.target.value);
                        if (val && val !== ft.price_per_litre) {
                          handleUpdateFuelPrice(ft, val);
                        }
                      }}
                      className="w-24 bg-slate-50 border border-slate-300 rounded p-1 text-xs font-mono font-bold text-blue-600"
                    />
                    <button
                      onClick={() => handleDeleteFuelType(ft.id)}
                      className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                      title="Delete Fuel Type"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: Users & Roles */}
      {activeSubTab === 'users' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card title="Register New User" className="md:col-span-1">
            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  placeholder="e.g. attendant_sam"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Samuel Green"
                  value={newUser.full_name}
                  onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Role
                </label>
                <select
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({
                      ...newUser,
                      role: e.target.value as 'ATTENDANT' | 'SUPERVISOR' | 'OWNER_MANAGER',
                    })
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ATTENDANT">ATTENDANT</option>
                  <option value="SUPERVISOR">SUPERVISOR</option>
                  <option value="OWNER_MANAGER">OWNER / MANAGER</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="Default: password123"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="w-4 h-4 mr-1" /> Add User Account
              </Button>
            </form>
          </Card>

          <Card title="Station Staff Roster" className="md:col-span-2">
            <div className="divide-y divide-slate-200">
              {users.map((u) => (
                <div key={u.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800 text-sm flex items-center gap-2">
                      <span>{u.full_name}</span>
                      <span className="text-xs text-slate-400 font-mono">(@{u.username})</span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                      <Shield className="w-3 h-3 text-slate-400" />
                      <span>Role: {u.role}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge value={u.role} />
                    <button
                      onClick={() => handleDeleteUser(u.id)}
                      className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                      title="Delete User"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: Shift Schedule */}
      {activeSubTab === 'shifts' && (
        <Card title="Operational Shift Hours" subtitle="Support exactly TWO daily shifts: Morning & Evening">
          <form onSubmit={handleSaveShiftConfig} className="space-y-6 max-w-xl">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                Morning Shift Schedule
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={shiftForm.morning_start_time}
                    onChange={(e) => setShiftForm({ ...shiftForm, morning_start_time: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={shiftForm.morning_end_time}
                    onChange={(e) => setShiftForm({ ...shiftForm, morning_end_time: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-sm font-mono"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                Evening Shift Schedule
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={shiftForm.evening_start_time}
                    onChange={(e) => setShiftForm({ ...shiftForm, evening_start_time: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={shiftForm.evening_end_time}
                    onChange={(e) => setShiftForm({ ...shiftForm, evening_end_time: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-sm font-mono"
                    required
                  />
                </div>
              </div>
            </div>

            <Button type="submit">Update Shift Times</Button>
          </form>
        </Card>
      )}
    </motion.div>
  );
};
