import React, { useEffect, useState } from 'react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { OwnerDashboardData, CreditTransaction } from '../../types';
import {
  TrendingUp,
  DollarSign,
  Fuel,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Building2,
  Truck,
  Filter,
  RefreshCw,
  Search,
  Eye,
  X,
  FileText,
  ShieldAlert,
} from 'lucide-react';

export const OwnerDashboard: React.FC = () => {
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [varianceFilter, setVarianceFilter] = useState<string>('ALL');
  const [creditSearch, setCreditSearch] = useState<string>('');
  const [selectedTransaction, setSelectedTransaction] = useState<CreditTransaction | null>(null);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getOwnerDashboard();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Owner Dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500 font-medium text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-emerald-600" />
        Loading Owner Executive Dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
        <p className="font-bold">Failed to load dashboard data:</p>
        <p className="mt-1">{error || 'Unknown error'}</p>
        <button
          onClick={loadDashboard}
          className="mt-3 px-3 py-1.5 bg-rose-700 text-white rounded font-semibold text-xs hover:bg-rose-800"
        >
          Retry
        </button>
      </div>
    );
  }

  // Filter variance history
  const filteredVarianceHistory = data.variance_history.filter((item) => {
    if (varianceFilter === 'ALL') return true;
    if (varianceFilter === 'BALANCED') return item.variance_status === 'BALANCED';
    if (varianceFilter === 'SHORT') return item.variance_status === 'SHORT';
    if (varianceFilter === 'OVER') return item.variance_status === 'OVER';
    if (varianceFilter === 'UNDER_REVIEW') return item.status === 'UNDER_REVIEW' || item.variance_status === 'UNDER_REVIEW';
    return true;
  });

  // Filter credit transactions
  const filteredCreditTxs = data.credit_summary.recent_transactions.filter((tx) => {
    if (!creditSearch) return true;
    const term = creditSearch.toLowerCase();
    return (
      tx.customer_name.toLowerCase().includes(term) ||
      tx.truck_registration.toLowerCase().includes(term) ||
      tx.credit_reference.toLowerCase().includes(term) ||
      tx.fuel_type.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">Station Executive Dashboard</h2>
            <span className="bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
              Live Audited Data
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational position for <span className="font-semibold text-slate-800">{data.today_date}</span> — Real-time meter readings, cash collections, and credit tracking.
          </p>
        </div>
        <button
          onClick={loadDashboard}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* TODAY'S SUMMARY METRIC CARDS */}
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Today's Summary ({data.today_date})</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>Total Fuel Sold</span>
              <Fuel className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
              {data.total_fuel_sold_litres.toLocaleString()} L
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Total Revenue: <span className="font-semibold text-slate-700">KSh {data.total_sales_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </span>
          </Card>

          <Card className="border-l-4 border-l-sky-500">
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>Total Collections</span>
              <DollarSign className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
              KSh {data.total_collections.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">Cash, Card, & Mobile Money</span>
          </Card>

          <Card className="border-l-4 border-l-amber-500">
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>Credit & Outstanding</span>
              <TrendingUp className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex justify-between items-baseline mt-2 font-mono">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase">Today's Credit</span>
                <span className="text-base font-bold text-slate-800">KSh {data.total_credit.toLocaleString()}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block uppercase">Outstanding</span>
                <span className="text-base font-bold text-amber-700">KSh {data.outstanding_credit.toLocaleString()}</span>
              </div>
            </div>
          </Card>

          <Card className={`border-l-4 ${data.current_variance < 0 ? 'border-l-rose-500' : 'border-l-emerald-500'}`}>
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>Approved Expenses & Variance</span>
              <AlertTriangle className={`w-4 h-4 ${data.current_variance < 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
            </div>
            <div className="flex justify-between items-baseline mt-2 font-mono">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase">Expenses</span>
                <span className="text-base font-bold text-slate-800">KSh {data.approved_expenses.toLocaleString()}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block uppercase">Variance</span>
                <span className={`text-base font-bold ${data.current_variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {data.current_variance >= 0 ? '+' : ''}KSh {data.current_variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* SHIFT STATUS CARDS — MORNING & EVENING SHIFTS */}
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Today's Shifts Status Breakdown</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Morning Shift Card */}
          <Card className="p-4 border border-slate-200">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">Morning Shift</span>
                  <span className="text-xs text-slate-400 font-mono">
                    {data.morning_shift ? data.morning_shift.id : 'No active shift'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attendant: <span className="font-semibold text-slate-700">{data.morning_shift?.attendant_name || 'Unassigned'}</span> | Supervisor: <span className="font-semibold text-slate-700">{data.morning_shift?.supervisor_name || 'Unassigned'}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800">
                  {data.morning_shift ? (
                    data.morning_shift.status === 'OPEN' ? '⚪ OPEN' :
                    data.morning_shift.status === 'UNDER_REVIEW' ? '🟡 UNDER REVIEW' :
                    data.morning_shift.variance_status === 'BALANCED' ? '🟢 BALANCED' :
                    data.morning_shift.variance_status === 'SHORT' ? '🔴 SHORT' :
                    data.morning_shift.variance_status === 'OVER' ? '🔵 OVER' : '⚪ ' + data.morning_shift.status
                  ) : '⚪ NOT STARTED'}
                </span>
              </div>
            </div>

            {data.morning_shift ? (
              <div className="grid grid-cols-3 gap-2 mt-3 pt-1 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Fuel Sales</span>
                  <span className="font-bold text-slate-800">KSh {data.morning_shift.expected_fuel_sales.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Collections</span>
                  <span className="font-bold text-slate-800">KSh {data.morning_shift.actual_collections.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Shift Variance</span>
                  <span className={`font-bold ${data.morning_shift.variance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {data.morning_shift.variance >= 0 ? '+' : ''}KSh {data.morning_shift.variance.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic mt-3">Morning shift has not been opened yet today.</p>
            )}
          </Card>

          {/* Evening Shift Card */}
          <Card className="p-4 border border-slate-200">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">Evening Shift</span>
                  <span className="text-xs text-slate-400 font-mono">
                    {data.evening_shift ? data.evening_shift.id : 'No active shift'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attendant: <span className="font-semibold text-slate-700">{data.evening_shift?.attendant_name || 'Unassigned'}</span> | Supervisor: <span className="font-semibold text-slate-700">{data.evening_shift?.supervisor_name || 'Unassigned'}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800">
                  {data.evening_shift ? (
                    data.evening_shift.status === 'OPEN' ? '⚪ OPEN' :
                    data.evening_shift.status === 'UNDER_REVIEW' ? '🟡 UNDER REVIEW' :
                    data.evening_shift.variance_status === 'BALANCED' ? '🟢 BALANCED' :
                    data.evening_shift.variance_status === 'SHORT' ? '🔴 SHORT' :
                    data.evening_shift.variance_status === 'OVER' ? '🔵 OVER' : '⚪ ' + data.evening_shift.status
                  ) : '⚪ NOT STARTED'}
                </span>
              </div>
            </div>

            {data.evening_shift ? (
              <div className="grid grid-cols-3 gap-2 mt-3 pt-1 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Fuel Sales</span>
                  <span className="font-bold text-slate-800">KSh {data.evening_shift.expected_fuel_sales.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Collections</span>
                  <span className="font-bold text-slate-800">KSh {data.evening_shift.actual_collections.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-sans">Shift Variance</span>
                  <span className={`font-bold ${data.evening_shift.variance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {data.evening_shift.variance >= 0 ? '+' : ''}KSh {data.evening_shift.variance.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic mt-3">Evening shift has not been opened yet today.</p>
            )}
          </Card>
        </div>
      </div>

      {/* DAILY SUMMARY (GENERATED AFTER SECOND SHIFT OR AGGREGATED FOR TODAY) */}
      <Card
        title={`Daily Financial & Volume Summary — ${data.daily_summary.date}`}
        subtitle="Consolidated multi-shift daily position statement"
      >
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-200 pb-3 gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-700">Shift Completion Status:</span>
              <span className="ml-2 font-mono text-xs font-bold text-slate-900">
                {data.daily_summary.shift_count} shift(s) recorded today
              </span>
            </div>
            <div className="flex items-center gap-2">
              {data.daily_summary.is_daily_complete ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Daily Reconciliation Complete (All Shifts Reconciled)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-full">
                  <Clock className="w-4 h-4 text-amber-600" />
                  Daily Operating Cycle In Progress
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mt-4 text-xs font-mono">
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Total Fuel Sold</span>
              <span className="text-base font-bold text-slate-900 mt-1 block">{data.daily_summary.total_fuel_sold_litres.toLocaleString()} L</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Total Revenue</span>
              <span className="text-base font-bold text-slate-900 mt-1 block">KSh {data.daily_summary.total_sales_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Total Collections</span>
              <span className="text-base font-bold text-sky-700 mt-1 block">KSh {data.daily_summary.total_collections.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Total Credit Sales</span>
              <span className="text-base font-bold text-amber-700 mt-1 block">KSh {data.daily_summary.total_credit.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Total Expenses</span>
              <span className="text-base font-bold text-rose-700 mt-1 block">KSh {data.daily_summary.total_expenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-[10px] font-sans text-slate-400 block uppercase font-semibold">Final Net Variance</span>
              <span className={`text-base font-bold mt-1 block ${data.daily_summary.final_variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {data.daily_summary.final_variance >= 0 ? '+' : ''}KSh {data.daily_summary.final_variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* CREDIT SUMMARY SECTION — TOP COMPANIES & RECENT CREDIT TRANSACTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Companies by Outstanding Credit Balance */}
        <Card
          title="Top Company Balances"
          subtitle={`Total Outstanding: KSh ${data.credit_summary.total_outstanding.toLocaleString()}`}
        >
          <div className="space-y-3">
            {data.credit_summary.top_companies.map((company) => (
              <div key={company.customer_name} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center text-xs">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Building2 className="w-3.5 h-3.5 text-amber-600" />
                    <span>{company.customer_name}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Total Credit: KSh {company.total_credit_issued.toLocaleString()}</span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-amber-800 text-sm block">
                    KSh {company.outstanding_balance.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Paid: KSh {company.total_payments.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
            {data.credit_summary.top_companies.length === 0 && (
              <p className="text-xs text-slate-400 italic py-4 text-center">No corporate credit accounts setup yet.</p>
            )}
          </div>
        </Card>

        {/* Recent Credit Fuel Transactions Table */}
        <div className="lg:col-span-2">
          <Card
            title="Credit Transactions Log"
            subtitle="Inspect commercial credit fuelings across all trucks & company accounts"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="relative w-full max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by company, truck reg, or ref..."
                  value={creditSearch}
                  onChange={(e) => setCreditSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <span className="text-[11px] text-slate-400 font-mono">{filteredCreditTxs.length} record(s)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Date / Shift</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Truck Reg</th>
                    <th className="py-2.5 px-3">Litres</th>
                    <th className="py-2.5 px-3">Amount (KSh)</th>
                    <th className="py-2.5 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {filteredCreditTxs.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 text-slate-600 font-sans">
                        <div className="text-[11px] font-medium">{new Date(tx.created_at || '').toLocaleDateString()}</div>
                        <span className="text-[10px] text-slate-400 font-mono">{tx.shift_id}</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold font-sans text-slate-900">{tx.customer_name}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">{tx.truck_registration}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{tx.quantity_litres} L</td>
                      <td className="py-2.5 px-3 font-bold text-amber-800">KSh {tx.amount.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right font-sans">
                        <button
                          onClick={() => setSelectedTransaction(tx)}
                          className="p-1 hover:bg-slate-200 rounded text-slate-600"
                          title="Inspect details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredCreditTxs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 font-sans italic">
                        No matching credit fuel transactions.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      {/* VARIANCE HISTORY TABLE & FILTERING */}
      <Card
        title="Shift Variance & Reconciliation History"
        subtitle="Complete historical register of all shift closing expectations vs actual accounted funds"
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-medium text-slate-600">Filter Variance Status:</span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {['ALL', 'BALANCED', 'SHORT', 'OVER', 'UNDER_REVIEW'].map((statusKey) => (
              <button
                key={statusKey}
                onClick={() => setVarianceFilter(statusKey)}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  varianceFilter === statusKey
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {statusKey === 'ALL' ? 'All Shifts' : statusKey.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date & Shift ID</th>
                <th className="py-2.5 px-3">Attendant / Supervisor</th>
                <th className="py-2.5 px-3">Expected Sales (KSh)</th>
                <th className="py-2.5 px-3">Accounted Funds (KSh)</th>
                <th className="py-2.5 px-3">Variance (KSh)</th>
                <th className="py-2.5 px-3">Shift Status Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {filteredVarianceHistory.map((item) => {
                const label = item.status === 'OPEN' ? '⚪ OPEN' :
                              item.status === 'UNDER_REVIEW' ? '🟡 UNDER REVIEW' :
                              item.variance_status === 'BALANCED' ? '🟢 BALANCED' :
                              item.variance_status === 'SHORT' ? '🔴 SHORT' :
                              item.variance_status === 'OVER' ? '🔵 OVER' : '⚪ ' + item.status;
                return (
                  <tr key={item.shift_id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-3 font-sans">
                      <div className="font-bold text-slate-900">{item.date} ({item.shift_type})</div>
                      <span className="text-[10px] text-slate-400 font-mono">{item.shift_id}</span>
                    </td>
                    <td className="py-3 px-3 font-sans">
                      <div className="text-slate-800 font-medium">{item.attendant_name}</div>
                      <span className="text-[10px] text-slate-400">Sup: {item.supervisor_name}</span>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800">
                      KSh {item.expected.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800">
                      KSh {item.accounted.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td
                      className={`py-3 px-3 font-bold ${
                        item.variance === 0
                          ? 'text-slate-700'
                          : item.variance < 0
                          ? 'text-rose-700'
                          : 'text-sky-700'
                      }`}
                    >
                      {item.variance >= 0 ? '+' : ''}KSh {item.variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 font-sans">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[11px]">
                        {label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredVarianceHistory.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-sans italic">
                    No shift variance records found matching filter "{varianceFilter}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* INSPECT TRANSACTION MODAL */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 border border-slate-200 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-slate-900 text-sm">Credit Fuel Transaction Details</h3>
              </div>
              <button
                onClick={() => setSelectedTransaction(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Ref Code:</span>
                <span className="font-bold text-slate-800">{selectedTransaction.credit_reference}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Company Name:</span>
                <span className="font-bold text-slate-900 font-sans">{selectedTransaction.customer_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Truck Registration:</span>
                <span className="font-bold text-slate-900">{selectedTransaction.truck_registration}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Fuel Grade:</span>
                <span className="font-bold text-slate-800 font-sans">{selectedTransaction.fuel_type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Pump & Litres:</span>
                <span className="font-bold text-slate-900">{selectedTransaction.pump_id} — {selectedTransaction.quantity_litres} Litres</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Unit Price / Total:</span>
                <span className="font-bold text-amber-800">KSh {selectedTransaction.unit_price} / KSh {selectedTransaction.amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-500">Shift ID:</span>
                <span className="font-bold text-slate-700">{selectedTransaction.shift_id}</span>
              </div>
            </div>

            <button
              onClick={() => setSelectedTransaction(null)}
              className="w-full py-2 bg-slate-900 text-white font-semibold text-xs rounded-lg hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
