import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { api } from '../../api/client';
import { CreditTransaction, CompanyAccount } from '../../types';
import { motion } from 'motion/react';
import { CreditCard, Building2, CheckCircle2, AlertCircle, DollarSign } from 'lucide-react';

export const SupervisorCreditSalesView: React.FC = () => {
  const { activeShiftData, refreshData } = useAuth();
  const shift = activeShiftData?.shift;
  const creditTxs = activeShiftData?.credit_transactions || [];

  const [creditRef, setCreditRef] = useState('');
  const [custName, setCustName] = useState('');
  const [truckReg, setTruckReg] = useState('');
  const [pumpId, setPumpId] = useState('Pump 1');
  const [fuelType, setFuelType] = useState('Diesel');
  const [qty, setQty] = useState<number | ''>(500);
  const [unitPrice, setUnitPrice] = useState<number | ''>(170);
  const [creditReceipt, setCreditReceipt] = useState('');
  const [supervisorName, setSupervisorName] = useState('Sarah Connor');

  const [companyAccounts, setCompanyAccounts] = useState<CompanyAccount[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string>('');
  const [payAmount, setPayAmount] = useState<number | ''>('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const calculatedCreditTotal =
    typeof qty === 'number' && typeof unitPrice === 'number'
      ? Math.round(qty * unitPrice * 100) / 100
      : 0;

  const fetchCompanyAccounts = async () => {
    try {
      const res: any = await api.getCompanyAccounts();
      if (Array.isArray(res)) {
        setCompanyAccounts(res);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchCompanyAccounts();
  }, [shift]);

  const handleAddCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.addCreditRecord({
        shift_id: shift.id,
        credit_reference: creditRef || undefined,
        customer_name: custName,
        truck_registration: truckReg,
        pump_id: pumpId,
        fuel_type: fuelType,
        quantity_litres: Number(qty) || 0,
        unit_price: Number(unitPrice) || 0,
        amount: calculatedCreditTotal,
        receipt_number: creditReceipt,
        approved_by: supervisorName,
      });
      setMessage({
        type: 'success',
        text: `Credit transaction recorded successfully! Total: KSh ${calculatedCreditTotal.toLocaleString()}`,
      });
      setCustName('');
      setTruckReg('');
      setCreditRef('');
      setCreditReceipt('');
      await refreshData();
      await fetchCompanyAccounts();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record credit sale' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !payAmount) return;
    try {
      setSubmitting(true);
      setMessage(null);
      await api.addCreditPayment({
        customer_name: selectedCompany,
        amount: Number(payAmount),
        payment_method: payMethod,
        reference: payRef,
        recorded_by: supervisorName,
      });
      setMessage({
        type: 'success',
        text: `Payment of KSh ${Number(payAmount).toLocaleString()} recorded for ${selectedCompany}`,
      });
      setPayAmount('');
      setPayRef('');
      await fetchCompanyAccounts();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to record corporate payment' });
    } finally {
      setSubmitting(false);
    }
  };

  const isLocked = shift?.status === 'LOCKED';

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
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

      {/* Corporate Account Ledger Table */}
      <Card
        title="Corporate Credit Accounts Ledger"
        subtitle="Monitored company credit limits, total fuel issued, and outstanding balances"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300 font-mono">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3 font-sans">Company Account</th>
                <th className="py-2.5 px-3">Credit Limit</th>
                <th className="py-2.5 px-3">Total Credit Issued</th>
                <th className="py-2.5 px-3">Total Payments</th>
                <th className="py-2.5 px-3 text-right">Outstanding Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {companyAccounts.map((account) => (
                <tr key={account.customer_name} className="hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-bold text-slate-100 font-sans flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{account.customer_name}</span>
                  </td>
                  <td className="py-3 px-3 text-slate-400">KSh {account.credit_limit.toLocaleString()}</td>
                  <td className="py-3 px-3 font-bold text-slate-200">KSh {account.total_credit_issued.toLocaleString()}</td>
                  <td className="py-3 px-3 text-emerald-400 font-bold">KSh {account.total_payments.toLocaleString()}</td>
                  <td className="py-3 px-3 text-right font-extrabold text-amber-400 text-sm">
                    KSh {account.outstanding_balance.toLocaleString()}
                  </td>
                </tr>
              ))}
              {companyAccounts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 font-sans italic">
                    No corporate credit accounts configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Record Approved Credit Fuel Form */}
        <Card title="Issue Corporate Credit Fueling" subtitle="Supervisor credit issuance with auto-calculated total">
          {shift ? (
            <form onSubmit={handleAddCreditSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold">Credit Voucher / Ref #</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={creditRef}
                    onChange={(e) => setCreditRef(e.target.value)}
                    placeholder="e.g. CR-10904"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold">Company / Account Name *</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="e.g. Company C Transporters"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-100 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold">Truck Reg. *</label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={truckReg}
                    onChange={(e) => setTruckReg(e.target.value)}
                    placeholder="e.g. KDA 901X"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono font-bold text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold">Pump</label>
                  <select
                    value={pumpId}
                    disabled={isLocked}
                    onChange={(e) => setPumpId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
                  >
                    <option value="Pump 1">Pump 1</option>
                    <option value="Pump 2">Pump 2</option>
                    <option value="Pump 3">Pump 3</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold">Fuel Grade</label>
                  <select
                    value={fuelType}
                    disabled={isLocked}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
                  >
                    <option value="Diesel">Diesel</option>
                    <option value="Super Unleaded">Super Unleaded</option>
                    <option value="Kerosene">Kerosene</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 font-mono">
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold font-sans">Litres Fuelled *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    disabled={isLocked}
                    value={qty}
                    onChange={(e) => setQty(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-bold text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold font-sans">Unit Price (KSh) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    disabled={isLocked}
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-bold text-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-semibold font-sans">Total Amount (KSh)</label>
                  <div className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 font-bold text-amber-400 text-sm flex items-center justify-between">
                    <span>KSh {calculatedCreditTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <Button type="submit" variant="amber" disabled={submitting || isLocked} className="w-full">
                <CreditCard className="w-4 h-4 mr-2" />
                Issue Credit Fueling (KSh {calculatedCreditTotal.toLocaleString()})
              </Button>
            </form>
          ) : (
            <p className="text-xs text-slate-500 py-6 italic text-center">Open an active shift to record credit sales.</p>
          )}

          {/* Active Shift Credit Log */}
          <div className="mt-5 pt-3 border-t border-slate-800 font-mono text-xs">
            <span className="font-bold text-slate-300 block mb-2 font-sans">Active Shift Credit Records ({creditTxs.length})</span>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {creditTxs.map((c, i) => (
                <div key={i} className="flex justify-between items-center bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div>
                    <span className="font-bold text-slate-100 font-sans block">{c.customer_name}</span>
                    <span className="text-[10px] text-slate-400">{c.truck_registration} — {c.quantity_litres} L {c.fuel_type}</span>
                  </div>
                  <span className="font-extrabold text-amber-400 text-sm">KSh {c.amount.toLocaleString()}</span>
                </div>
              ))}
              {creditTxs.length === 0 && <p className="text-xs text-slate-500 italic font-sans py-2">No credit sales recorded for active shift.</p>}
            </div>
          </div>
        </Card>

        {/* Corporate Credit Payment Entry Form */}
        <Card title="Record Corporate Payment" subtitle="Receive bank transfers, cheques, or direct deposits from credit clients">
          <form onSubmit={handleAddPaymentSubmit} className="space-y-3.5 text-xs font-sans">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Select Company Account *</label>
              <select
                required
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-100 font-semibold"
              >
                <option value="">-- Choose Corporate Client --</option>
                {companyAccounts.map((comp) => (
                  <option key={comp.customer_name} value={comp.customer_name}>
                    {comp.customer_name} (Outstanding: KSh {comp.outstanding_balance.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1 font-semibold">Payment Amount (KSh) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  placeholder="e.g. 50000"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 font-mono font-bold text-emerald-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-semibold">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200"
                >
                  <option value="Bank Transfer">Bank Transfer / RTGS</option>
                  <option value="Cheque">Corporate Cheque</option>
                  <option value="M-Pesa Paybill">M-Pesa Paybill</option>
                  <option value="Cash Deposit">Direct Bank Deposit</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">Bank Reference / Cheque #</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. TXN-88019231"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg p-2.5 text-slate-200 font-mono"
              />
            </div>

            <Button type="submit" variant="emerald" disabled={submitting || !selectedCompany || !payAmount} className="w-full">
              <DollarSign className="w-4 h-4 mr-2" />
              Record Payment & Reduce Balance
            </Button>
          </form>
        </Card>
      </div>
    </motion.div>
  );
};
