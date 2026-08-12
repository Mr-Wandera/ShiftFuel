import React, { useEffect, useState } from 'react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { api } from '../../api/client';
import { OwnerDashboardData, CreditTransaction } from '../../types';
import { motion } from 'motion/react';
import {
  TrendingUp,
  DollarSign,
  Fuel,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Building2,
  RefreshCw,
  Search,
  Eye,
  X,
  FileText,
} from 'lucide-react';

export const OwnerDashboardOverviewView: React.FC = () => {
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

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
      <div className="space-y-6 animate-pulse">
        <div className="h-20 bg-slate-900/80 rounded-xl border border-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-28 bg-slate-900/80 rounded-xl border border-slate-800" />
          <div className="h-28 bg-slate-900/80 rounded-xl border border-slate-800" />
          <div className="h-28 bg-slate-900/80 rounded-xl border border-slate-800" />
          <div className="h-28 bg-slate-900/80 rounded-xl border border-slate-800" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-40 bg-slate-900/80 rounded-xl border border-slate-800" />
          <div className="h-40 bg-slate-900/80 rounded-xl border border-slate-800" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs">
        <p className="font-bold">Failed to load dashboard data:</p>
        <p className="mt-1">{error || 'Unknown error'}</p>
        <button
          onClick={loadDashboard}
          className="mt-3 px-3 py-1.5 bg-rose-600 text-white rounded font-semibold text-xs hover:bg-rose-500"
        >
          Retry
        </button>
      </div>
    );
  }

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
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header Bar */}
      <Card>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-100 font-mono tracking-tight">
                Station Executive Dashboard
              </h2>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full font-mono uppercase">
                Audited Data
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Operational & financial summary for <strong className="text-slate-200">{data.today_date}</strong>.
            </p>
          </div>
          <button
            onClick={loadDashboard}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-lg border border-slate-700/80 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </Card>

      {/* TODAY'S EXECUTIVE KPI CARDS */}
      <div>
        <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-3">
          Today's Executive Position ({data.today_date})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <div className="flex justify-between items-center text-xs text-slate-400 font-sans">
              <span>Total Fuel Volume Sold</span>
              <Fuel className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-extrabold font-mono text-slate-100 mt-2">
              {data.total_fuel_sold_litres.toLocaleString()} L
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block font-mono">
              Revenue: <strong className="text-slate-200">KSh {data.total_sales_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
            </span>
          </Card>

          <Card className="border-l-4 border-l-sky-500">
            <div className="flex justify-between items-center text-xs text-slate-400 font-sans">
              <span>Total Collections</span>
              <DollarSign className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-2xl font-extrabold font-mono text-sky-400 mt-2">
              KSh {data.total_collections.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block font-sans">Cash, Card & Mobile Money</span>
          </Card>

          <Card className="border-l-4 border-l-amber-500">
            <div className="flex justify-between items-center text-xs text-slate-400 font-sans">
              <span>Credit & Outstanding</span>
              <TrendingUp className="w-4 h-4 text-amber-400" />
            </div>
            <div className="flex justify-between items-baseline mt-2 font-mono">
              <div>
                <span className="text-[10px] text-slate-500 block uppercase font-sans">Today's Credit</span>
                <span className="text-base font-bold text-slate-100">KSh {data.total_credit.toLocaleString()}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 block uppercase font-sans">Outstanding</span>
                <span className="text-base font-bold text-amber-400">KSh {data.outstanding_credit.toLocaleString()}</span>
              </div>
            </div>
          </Card>

          <Card className={`border-l-4 ${data.current_variance < 0 ? 'border-l-rose-500' : 'border-l-emerald-500'}`}>
            <div className="flex justify-between items-center text-xs text-slate-400 font-sans">
              <span>Approved Expenses & Variance</span>
              <AlertTriangle className={`w-4 h-4 ${data.current_variance < 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
            </div>
            <div className="flex justify-between items-baseline mt-2 font-mono">
              <div>
                <span className="text-[10px] text-slate-500 block uppercase font-sans">Expenses</span>
                <span className="text-base font-bold text-slate-100">KSh {data.approved_expenses.toLocaleString()}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 block uppercase font-sans">Net Variance</span>
                <span className={`text-base font-bold ${data.current_variance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {data.current_variance >= 0 ? '+' : ''}KSh {data.current_variance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* TODAY'S SHIFT CYCLE BREAKDOWN */}
      <div>
        <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-3">
          Today's Shift Cycle Breakdown
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Morning Shift */}
          <Card>
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-100 text-sm font-mono">Morning Shift</span>
                  <span className="text-xs text-slate-500 font-mono">
                    {data.morning_shift ? data.morning_shift.id : 'No active shift'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Attendant: <strong className="text-slate-200">{data.morning_shift?.attendant_name || 'Unassigned'}</strong>
                </p>
              </div>
              <div>
                {data.morning_shift && <Badge value={data.morning_shift.status} />}
              </div>
            </div>

            {data.morning_shift ? (
              <div className="grid grid-cols-3 gap-2 mt-3 pt-1 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Expected Sales</span>
                  <span className="font-bold text-slate-200">KSh {data.morning_shift.expected_fuel_sales.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Collections</span>
                  <span className="font-bold text-sky-400">KSh {data.morning_shift.actual_collections.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Shift Variance</span>
                  <span className={`font-bold ${data.morning_shift.variance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {data.morning_shift.variance >= 0 ? '+' : ''}KSh {data.morning_shift.variance.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic mt-3 font-sans">Morning shift not opened yet today.</p>
            )}
          </Card>

          {/* Evening Shift */}
          <Card>
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-100 text-sm font-mono">Evening Shift</span>
                  <span className="text-xs text-slate-500 font-mono">
                    {data.evening_shift ? data.evening_shift.id : 'No active shift'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Attendant: <strong className="text-slate-200">{data.evening_shift?.attendant_name || 'Unassigned'}</strong>
                </p>
              </div>
              <div>
                {data.evening_shift && <Badge value={data.evening_shift.status} />}
              </div>
            </div>

            {data.evening_shift ? (
              <div className="grid grid-cols-3 gap-2 mt-3 pt-1 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Expected Sales</span>
                  <span className="font-bold text-slate-200">KSh {data.evening_shift.expected_fuel_sales.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Collections</span>
                  <span className="font-bold text-sky-400">KSh {data.evening_shift.actual_collections.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block font-sans">Shift Variance</span>
                  <span className={`font-bold ${data.evening_shift.variance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {data.evening_shift.variance >= 0 ? '+' : ''}KSh {data.evening_shift.variance.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic mt-3 font-sans">Evening shift not opened yet today.</p>
            )}
          </Card>
        </div>
      </div>

      {/* TOP CORPORATE ACCOUNTS & RECENT CREDIT LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card
          title="Top Corporate Balances"
          subtitle={`Total Outstanding: KSh ${data.credit_summary.total_outstanding.toLocaleString()}`}
        >
          <div className="space-y-3 font-sans">
            {data.credit_summary.top_companies.map((company) => (
              <div key={company.customer_name} className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex justify-between items-center text-xs">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-slate-100">
                    <Building2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{company.customer_name}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">Issued: KSh {company.total_credit_issued.toLocaleString()}</span>
                </div>
                <div className="text-right font-mono">
                  <span className="font-extrabold text-amber-400 text-sm block">
                    KSh {company.outstanding_balance.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Paid: KSh {company.total_payments.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
            {data.credit_summary.top_companies.length === 0 && (
              <p className="text-xs text-slate-500 italic py-4 text-center">No corporate credit accounts setup yet.</p>
            )}
          </div>
        </Card>

        <div className="lg:col-span-2">
          <Card
            title="Credit Transactions Log"
            subtitle="Inspect commercial credit fuelings across all trucks & company accounts"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="relative w-full max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search company, truck, or ref..."
                  value={creditSearch}
                  onChange={(e) => setCreditSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-700/80 rounded-lg text-xs text-slate-200"
                />
              </div>
              <span className="text-[11px] text-slate-500 font-mono">{filteredCreditTxs.length} record(s)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300 font-mono">
                <thead className="bg-slate-950 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800 font-sans">
                  <tr>
                    <th className="py-2.5 px-3">Date / Shift</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Truck Reg</th>
                    <th className="py-2.5 px-3">Litres</th>
                    <th className="py-2.5 px-3">Amount (KSh)</th>
                    <th className="py-2.5 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredCreditTxs.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 text-slate-400 font-sans">
                        <div className="text-[11px] font-medium text-slate-200">{new Date(tx.created_at || '').toLocaleDateString()}</div>
                        <span className="text-[10px] text-slate-500 font-mono">{tx.shift_id}</span>
                      </td>
                      <td className="py-2.5 px-3 font-bold font-sans text-slate-100">{tx.customer_name}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-200">{tx.truck_registration}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-100">{tx.quantity_litres} L</td>
                      <td className="py-2.5 px-3 font-bold text-amber-400">KSh {tx.amount.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right font-sans">
                        <button
                          onClick={() => setSelectedTransaction(tx)}
                          className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 cursor-pointer"
                          title="Inspect details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredCreditTxs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500 font-sans italic">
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

      {/* INSPECT TRANSACTION MODAL */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-slate-100 text-sm">Credit Fuel Transaction Audit Details</h3>
              </div>
              <button
                onClick={() => setSelectedTransaction(null)}
                className="p-1 text-slate-400 hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs font-mono text-slate-300">
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Ref Code:</span>
                <span className="font-bold text-slate-200">{selectedTransaction.credit_reference || 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Company Name:</span>
                <span className="font-bold text-slate-100 font-sans">{selectedTransaction.customer_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Truck Registration:</span>
                <span className="font-bold text-slate-200">{selectedTransaction.truck_registration}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Fuel Grade:</span>
                <span className="font-bold text-slate-200 font-sans">{selectedTransaction.fuel_type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Pump & Litres:</span>
                <span className="font-bold text-slate-100">{selectedTransaction.pump_id} — {selectedTransaction.quantity_litres} Litres</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Unit Price / Total:</span>
                <span className="font-bold text-amber-400">KSh {selectedTransaction.unit_price} / KSh {selectedTransaction.amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="font-sans text-slate-500">Shift ID:</span>
                <span className="font-bold text-slate-400">{selectedTransaction.shift_id}</span>
              </div>
            </div>

            <button
              onClick={() => setSelectedTransaction(null)}
              className="w-full py-2 bg-slate-800 text-slate-100 font-bold text-xs rounded-lg hover:bg-slate-700 cursor-pointer"
            >
              Close Window
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
