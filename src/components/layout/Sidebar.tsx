import React from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Gauge,
  ClipboardCheck,
  CreditCard,
  Receipt,
  PieChart,
  History,
  Lock,
  PlusCircle,
  Settings,
  Fuel,
  CheckCircle2,
  DollarSign,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ForwardRefExoticComponent<any>;
  badge?: string | null;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab }) => {
  const { role, health, activeShiftData } = useAuth();
  const shift = activeShiftData?.shift;

  const attendantNav: NavItem[] = [
    { id: 'reconciliation', label: 'Shift Meter Entry', icon: Gauge, badge: shift?.status === 'OPEN' ? 'Active' : null },
    { id: 'meter-readings', label: 'Nozzle Register Table', icon: Fuel },
    { id: 'collections', label: 'Record Collections', icon: ClipboardCheck },
  ];

  const supervisorNav: NavItem[] = [
    { id: 'shift-control', label: 'Shift Control', icon: PlusCircle },
    { id: 'pump-assignments', label: 'Pump Personnel Assignment', icon: UserCheck },
    { id: 'reconciliation-review', label: 'Reconciliation Review', icon: Gauge, badge: shift?.status === 'UNDER_REVIEW' ? 'Review' : null },
    { id: 'credit-sales', label: 'Credit Fuel Sales', icon: CreditCard },
    { id: 'expenses', label: 'Station Expenses', icon: Receipt },
    { id: 'shift-approval', label: 'Approve & Lock Shift', icon: Lock },
    { id: 'station-config', label: 'Station Setup', icon: Settings },
  ];

  const managerNav: NavItem[] = [
    { id: 'dashboard', label: 'Executive Dashboard', icon: PieChart },
    { id: 'financial-reconciliation', label: 'Shift Audit & History', icon: History },
    { id: 'tank-inventory', label: 'Tank Stock Inventory', icon: Fuel },
    { id: 'price-management', label: 'Fuel Pricing & Tariff', icon: DollarSign },
    { id: 'station-config', label: 'Station Configuration', icon: Settings },
    { id: 'audit-logs', label: 'System Audit Trail', icon: ShieldCheck },
  ];

  const navItems =
    role === 'ATTENDANT'
      ? attendantNav
      : role === 'SUPERVISOR'
      ? supervisorNav
      : managerNav;

  return (
    <aside className="w-64 bg-slate-950 text-slate-100 flex flex-col justify-between shrink-0 h-full border-r border-slate-800/80 select-none">
      <div>
        {/* Brand Logo Header */}
        <div className="p-5 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gradient-to-br from-amber-500 to-amber-600 rounded-lg flex items-center justify-center font-extrabold text-base text-slate-950 shadow-md shadow-amber-500/10">
              <Fuel className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white block leading-none">
                SHIFT<span className="text-amber-500">FUEL</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono tracking-wider block mt-0.5 uppercase">
                Station OS v1.0
              </span>
            </div>
          </div>
        </div>

        {/* Section Category Header */}
        <div className="px-4 pt-5 pb-2">
          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono flex items-center justify-between">
            <span>
              {role === 'ATTENDANT' && 'Attendant Workbench'}
              {role === 'SUPERVISOR' && 'Shift Management'}
              {role === 'OWNER_MANAGER' && 'Executive Controls'}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500/80"></span>
          </div>

          <nav className="mt-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-slate-800/90 text-amber-400 border border-slate-700/80 shadow-inner'
                      : 'text-slate-400 hover:bg-slate-900/80 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="px-1.5 py-0.5 text-[9px] font-bold font-mono rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Current Active Shift Card in Sidebar */}
        <div className="mx-4 mt-4 p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs space-y-1.5">
          <div className="flex justify-between items-center text-[10px] font-mono text-slate-400 uppercase tracking-wider">
            <span>Active Shift</span>
            <span className={`w-2 h-2 rounded-full ${shift ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`}></span>
          </div>
          <p className="font-bold text-slate-200 truncate">
            {shift ? `${shift.shift_type} — ${shift.id}` : 'No Active Shift'}
          </p>
          <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1 border-t border-slate-800 font-mono">
            <span>Status:</span>
            <span className="font-bold text-slate-200">{shift?.status || 'IDLE'}</span>
          </div>
        </div>
      </div>

      {/* Footer System Diagnostics */}
      <div className="p-4 border-t border-slate-800/80 text-[11px] text-slate-400 font-mono space-y-1 bg-slate-950/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-400">Rest API:</span>
          <span className="text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Online
          </span>
        </div>
        <div className="flex justify-between items-center text-[10px]">
          <span className="text-slate-400">Station: #{health?.station_id || 'STATION-01'}</span>
          <span className="text-slate-400">v{health?.version || '1.0.0'}</span>
        </div>
      </div>
    </aside>
  );
};

