export type UserRole = 'ATTENDANT' | 'SUPERVISOR' | 'OWNER_MANAGER';

export type ShiftType = 'MORNING' | 'EVENING';

export type ShiftStatus = 'OPEN' | 'CLOSING' | 'UNDER_REVIEW' | 'APPROVED' | 'LOCKED' | 'RECONCILED';

export type VarianceStatus = 'BALANCED' | 'SHORT' | 'OVER';

export interface MeterReading {
  id: string;
  shift_id: string;
  pump_id: string;
  nozzle_name: string;
  fuel_type: string;
  unit_price: number;
  opening_reading: number;
  closing_reading: number;
  volume_sold?: number;
  total_sales_amount?: number;
  discrepancy_flag?: boolean;
  discrepancy_reason?: string;
}

export interface Collection {
  id?: string;
  shift_id: string;
  cash_collected: number;
  card_collected: number;
  mobile_money_collected: number;
  total_collected?: number;
}

export interface CreditTransaction {
  id?: string;
  credit_reference?: string;
  shift_id: string;
  customer_name: string;
  account_number?: string;
  truck_registration?: string;
  pump_id?: string;
  fuel_type: string;
  quantity_litres: number;
  unit_price?: number;
  amount: number;
  receipt_number?: string;
  status?: string;
  approved_by?: string;
  created_at?: string;
}

export interface CreditPayment {
  id?: string;
  payment_ref?: string;
  customer_name: string;
  amount: number;
  payment_method: string;
  reference?: string;
  recorded_by?: string;
  created_at?: string;
}

export interface CompanyAccount {
  customer_name: string;
  total_credit_issued: number;
  total_payments: number;
  outstanding_balance: number;
}

export interface Expense {
  id?: string;
  shift_id: string;
  category: string;
  description: string;
  amount: number;
  paid_to?: string;
  receipt_number?: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  approved_by?: string;
  created_at?: string;
}

export interface VarianceInvestigation {
  id?: string;
  shift_id: string;
  investigated_by: string;
  root_cause: string;
  action_taken: string;
  recovered_amount: number;
  resolved: boolean;
  created_at?: string;
}

export interface Shift {
  id: string;
  station_id: string;
  shift_type: ShiftType;
  shift_date: string;
  attendant_name: string;
  supervisor_name: string;
  status: ShiftStatus;
  opening_time: string;
  closing_time?: string;
  expected_fuel_sales: number;
  other_sales: number;
  credit_sales: number;
  expenses_total: number;
  net_expected_cash: number;
  actual_collections: number;
  variance: number;
  variance_status: VarianceStatus;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface PumpAssignment {
  id: string;
  shift_id: string;
  pump_id: string;
  pump_number?: string;
  attendant_name: string;
  user_id?: string;
  shift_type: ShiftType;
  shift_date: string;
  assigned_by: string;
  assigned_at: string;
  status: 'ACTIVE' | 'REPLACED' | 'INACTIVE';
}

export interface PumpSummary {
  pump_id: string;
  pump_number: string;
  attendant_name?: string;
  volume_sold: number;
  total_sales_amount: number;
  has_discrepancy?: boolean;
}

export interface ReconciliationSummary {
  shift_id: string;
  total_expected_fuel_sales: number;
  total_volume_sold?: number;
  total_other_sales: number;
  total_credit_sales: number;
  total_expenses: number;
  net_expected_cash: number;
  actual_cash_collected: number;
  actual_card_collected: number;
  actual_mobile_collected: number;
  total_actual_collection: number;
  total_accounted?: number;
  variance: number;
  variance_amount?: number;
  variance_status: VarianceStatus;
  explanation?: string;
  nozzles_processed: number;
  pump_summaries?: PumpSummary[];
  has_meter_discrepancy?: boolean;
}

export interface ActiveShiftDetails {
  shift: Shift | null;
  meter_readings: MeterReading[];
  collections: Collection | null;
  credit_transactions: CreditTransaction[];
  expenses: Expense[];
  pump_assignments?: PumpAssignment[];
  reconciliation: ReconciliationSummary | null;
  variance_investigation: VarianceInvestigation | null;
}

export interface HealthState {
  status: string;
  service_name: string;
  version: string;
  uptime: string;
  database: string;
  station_name: string;
}

export interface Station {
  id: string;
  name: string;
  location: string;
  created_at?: string;
  updated_at?: string;
}

export interface StationUser {
  id: string;
  station_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  active: boolean;
  password?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Pump {
  id: string;
  station_id: string;
  pump_number: string;
  active: boolean;
  fuel_type_ids?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface FuelType {
  id: string;
  station_id: string;
  name: string;
  code?: string;
  price_per_litre: number;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ShiftConfig {
  station_id: string;
  morning_start_time: string;
  morning_end_time: string;
  evening_start_time: string;
  evening_end_time: string;
  auto_close_tolerance_mins?: number;
  updated_at?: string;
}

export interface AuditLog {
  id: string;
  shift_id: string;
  entity_type: string;
  entity_id?: string;
  field_name: string;
  original_value: string;
  corrected_value: string;
  reason: string;
  user: string;
  timestamp: string;
}

export interface HandoverSummary {
  previous_shift: Shift;
  closing_readings: MeterReading[];
  collections: Collection | null;
  credit_transactions: CreditTransaction[];
  expenses: Expense[];
  pump_assignments?: PumpAssignment[];
  reconciliation: ReconciliationSummary;
  variance: number;
  variance_status: VarianceStatus;
  approval_status: ShiftStatus;
  expected_next_meter: Record<string, number>;
  variance_investigation?: VarianceInvestigation | null;
  audit_logs?: AuditLog[];
}

export interface VarianceHistoryItem {
  shift_id: string;
  date: string;
  shift_type: string;
  attendant_name: string;
  supervisor_name: string;
  expected: number;
  accounted: number;
  variance: number;
  status: ShiftStatus;
  variance_status: VarianceStatus;
}

export interface CreditDashboardSummary {
  total_outstanding: number;
  top_companies: CompanyAccount[];
  recent_transactions: CreditTransaction[];
}

export interface DailySummaryData {
  date: string;
  total_fuel_sold_litres: number;
  total_sales_amount: number;
  total_collections: number;
  total_credit: number;
  total_expenses: number;
  final_variance: number;
  shift_count: number;
  is_daily_complete: boolean;
}

export interface ShiftStatusItem {
  shift_id: string;
  shift_type: string;
  date: string;
  status: ShiftStatus;
  variance_status: VarianceStatus;
  variance: number;
  label: string;
}

export interface OwnerDashboardData {
  today_date: string;
  morning_shift: Shift | null;
  evening_shift: Shift | null;
  total_fuel_sold_litres: number;
  total_sales_amount: number;
  total_collections: number;
  total_credit: number;
  outstanding_credit: number;
  approved_expenses: number;
  current_variance: number;
  credit_summary: CreditDashboardSummary;
  variance_history: VarianceHistoryItem[];
  daily_summary: DailySummaryData;
  shift_statuses: ShiftStatusItem[];
}

