import {
  ActiveShiftDetails,
  CreditTransaction,
  CreditPayment,
  CompanyAccount,
  Expense,
  HealthState,
  MeterReading,
  Collection,
  Shift,
  Station,
  StationUser,
  Pump,
  FuelType,
  ShiftConfig,
  OwnerDashboardData,
  PumpAssignment,
} from '../types';

const API_BASE = '/api/v1';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('shiftfuel_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  let json: any;
  try {
    json = await res.json();
  } catch {
    throw new Error(`Server returned HTTP ${res.status}`);
  }
  if (json.status === 'error') {
    if (res.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('shiftfuel_token');
      localStorage.removeItem('shiftfuel_user');
    }
    throw new Error(json.error?.message || 'API error occurred');
  }
  return json.data as T;
}

export const api = {
  // Auth API
  async login(username: string, password: string): Promise<{ token: string; user: any }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await handleResponse<{ token: string; user: any }>(res);
    if (data.token) {
      localStorage.setItem('shiftfuel_token', data.token);
      localStorage.setItem('shiftfuel_user', JSON.stringify(data.user));
    }
    return data;
  },

  async logout(): Promise<void> {
    const token = localStorage.getItem('shiftfuel_token');
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ token }),
      });
    } finally {
      localStorage.removeItem('shiftfuel_token');
      localStorage.removeItem('shiftfuel_user');
    }
  },

  async getCurrentUser(): Promise<any> {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<any>(res);
  },

  async changePassword(old_password: string, new_password: string): Promise<void> {
    const res = await fetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ old_password, new_password }),
    });
    await handleResponse<any>(res);
  },

  async disableUser(user_id: string, reason?: string): Promise<void> {
    const res = await fetch(`${API_BASE}/auth/users/disable`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ user_id, reason }),
    });
    await handleResponse<any>(res);
  },
  async getHealth(): Promise<HealthState> {
    const res = await fetch(`${API_BASE}/health`, { headers: getAuthHeaders() });
    return handleResponse<HealthState>(res);
  },

  async getShifts(): Promise<Shift[]> {
    const res = await fetch(`${API_BASE}/shifts`, { headers: getAuthHeaders() });
    const data = await handleResponse<Shift[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async getActiveShift(): Promise<ActiveShiftDetails> {
    const res = await fetch(`${API_BASE}/shifts/active`, { headers: getAuthHeaders() });
    return handleResponse<ActiveShiftDetails>(res);
  },

  async getLastClosingMeters(station_id?: string): Promise<{ station_id: string; last_closing_readings: Record<string, number> }> {
    const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
    const res = await fetch(`${API_BASE}/shifts/last-closing-meters${query}`, { headers: getAuthHeaders() });
    return handleResponse<{ station_id: string; last_closing_readings: Record<string, number> }>(res);
  },

  async openShift(data: {
    shift_type: 'MORNING' | 'EVENING';
    attendant_name: string;
    supervisor_name: string;
    station_id: string;
    notes?: string;
    opening_readings?: Partial<MeterReading>[];
  }): Promise<{ shift: Shift; meter_readings: MeterReading[] } | Shift> {
    const res = await fetch(`${API_BASE}/shifts/open`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ shift: Shift; meter_readings: MeterReading[] } | Shift>(res);
  },

  async closeShift(data: {
    shift_id: string;
    closing_readings: MeterReading[];
    collections?: {
      cash_collected: number;
      card_collected: number;
      mobile_money_collected: number;
    };
    other_sales?: number;
    notes?: string;
  }): Promise<{ shift: Shift; reconciliation: any }> {
    const res = await fetch(`${API_BASE}/shifts/close`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ shift: Shift; reconciliation: any }>(res);
  },

  async reconcileShift(data: {
    shift_id: string;
    closing_readings: MeterReading[];
    collections: {
      cash_collected: number;
      card_collected: number;
      mobile_money_collected: number;
    };
    other_sales: number;
    notes?: string;
  }): Promise<{ shift: Shift; reconciliation: any }> {
    const res = await fetch(`${API_BASE}/shifts/reconcile`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ shift: Shift; reconciliation: any }>(res);
  },

  async addCreditRecord(data: Omit<CreditTransaction, 'id'>): Promise<CreditTransaction> {
    const res = await fetch(`${API_BASE}/credit`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<CreditTransaction>(res);
  },

  async getCreditTransactions(shift_id?: string): Promise<CreditTransaction[]> {
    const query = shift_id ? `?shift_id=${encodeURIComponent(shift_id)}` : '';
    const res = await fetch(`${API_BASE}/credit${query}`, { headers: getAuthHeaders() });
    const data = await handleResponse<CreditTransaction[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async getCompanyAccounts(customer_name?: string): Promise<CompanyAccount[]> {
    const query = customer_name ? `?customer_name=${encodeURIComponent(customer_name)}` : '';
    const res = await fetch(`${API_BASE}/credit/companies${query}`, { headers: getAuthHeaders() });
    const data = await handleResponse<any>(res);
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') return [data];
    return [];
  },

  async addCreditPayment(data: {
    customer_name: string;
    amount: number;
    payment_method: string;
    reference?: string;
    recorded_by?: string;
  }): Promise<{ payment: CreditPayment; account: CompanyAccount }> {
    const res = await fetch(`${API_BASE}/credit/payments`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ payment: CreditPayment; account: CompanyAccount }>(res);
  },

  async addExpenseRecord(data: Omit<Expense, 'id'>): Promise<Expense> {
    const res = await fetch(`${API_BASE}/expenses`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<Expense>(res);
  },

  async getExpenses(shift_id?: string): Promise<Expense[]> {
    const query = shift_id ? `?shift_id=${encodeURIComponent(shift_id)}` : '';
    const res = await fetch(`${API_BASE}/expenses${query}`, { headers: getAuthHeaders() });
    const data = await handleResponse<Expense[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async updateExpenseStatus(data: {
    expense_id: string;
    status: 'APPROVED' | 'REJECTED' | 'PENDING';
    updated_by: string;
  }): Promise<{ expense_id: string; status: string; updated_by: string }> {
    const res = await fetch(`${API_BASE}/expenses/status`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ expense_id: string; status: string; updated_by: string }>(res);
  },

  async approveShift(shift_id: string, action: 'APPROVE' | 'LOCK' | 'REOPEN', notes?: string): Promise<Shift> {
    const res = await fetch(`${API_BASE}/shifts/approve`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ shift_id, action, notes }),
    });
    return handleResponse<Shift>(res);
  },

  // Station Configuration API
  async getStation(id?: string): Promise<Station> {
    const query = id ? `?id=${encodeURIComponent(id)}` : '';
    const res = await fetch(`${API_BASE}/station${query}`);
    return handleResponse<Station>(res);
  },

  async saveStation(data: Partial<Station>): Promise<Station> {
    const res = await fetch(`${API_BASE}/station`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Station>(res);
  },

  async getUsers(station_id?: string): Promise<StationUser[]> {
    const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
    const res = await fetch(`${API_BASE}/station/users${query}`);
    const data = await handleResponse<StationUser[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async createUser(data: Omit<StationUser, 'id'>): Promise<StationUser> {
    const res = await fetch(`${API_BASE}/station/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<StationUser>(res);
  },

  async updateUser(data: StationUser): Promise<StationUser> {
    const res = await fetch(`${API_BASE}/station/users`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<StationUser>(res);
  },

  async deleteUser(id: string): Promise<{ message: string; id: string }> {
    const res = await fetch(`${API_BASE}/station/users?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return handleResponse<{ message: string; id: string }>(res);
  },

  async getPumps(station_id?: string): Promise<Pump[]> {
    const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
    const res = await fetch(`${API_BASE}/station/pumps${query}`);
    const data = await handleResponse<Pump[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async createPump(data: Omit<Pump, 'id'>): Promise<Pump> {
    const res = await fetch(`${API_BASE}/station/pumps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Pump>(res);
  },

  async updatePump(data: Pump): Promise<Pump> {
    const res = await fetch(`${API_BASE}/station/pumps`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<Pump>(res);
  },

  async deletePump(id: string): Promise<{ message: string; id: string }> {
    const res = await fetch(`${API_BASE}/station/pumps?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return handleResponse<{ message: string; id: string }>(res);
  },

  async getFuelTypes(station_id?: string): Promise<FuelType[]> {
    const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
    const res = await fetch(`${API_BASE}/station/fuel-types${query}`);
    const data = await handleResponse<FuelType[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async createFuelType(data: Omit<FuelType, 'id'>): Promise<FuelType> {
    const res = await fetch(`${API_BASE}/station/fuel-types`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<FuelType>(res);
  },

  async updateFuelType(data: FuelType): Promise<FuelType> {
    const res = await fetch(`${API_BASE}/station/fuel-types`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<FuelType>(res);
  },

  async deleteFuelType(id: string): Promise<{ message: string; id: string }> {
    const res = await fetch(`${API_BASE}/station/fuel-types?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return handleResponse<{ message: string; id: string }>(res);
  },

  async getShiftConfig(station_id?: string): Promise<ShiftConfig> {
    const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
    const res = await fetch(`${API_BASE}/station/shift-config${query}`);
    return handleResponse<ShiftConfig>(res);
  },

  async saveShiftConfig(data: ShiftConfig): Promise<ShiftConfig> {
    const res = await fetch(`${API_BASE}/station/shift-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<ShiftConfig>(res);
  },

  async investigateVariance(data: {
    shift_id: string;
    investigated_by: string;
    root_cause: string;
    action_taken: string;
    recovered_amount: number;
    resolved: boolean;
  }): Promise<{ investigation: any; shift: Shift }> {
    const res = await fetch(`${API_BASE}/shifts/investigate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<{ investigation: any; shift: Shift }>(res);
  },

  async correctShift(data: {
    shift_id: string;
    corrected_by: string;
    reason: string;
    meter_corrections?: Partial<MeterReading>[];
    collection_correction?: Partial<Collection>;
  }): Promise<{ shift: Shift; reconciliation: any; message: string }> {
    const res = await fetch(`${API_BASE}/shifts/correct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<{ shift: Shift; reconciliation: any; message: string }>(res);
  },

  async getAuditLogs(shift_id: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/shifts/audit-logs?shift_id=${encodeURIComponent(shift_id)}`);
    const data = await handleResponse<any[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async getSystemAuditLogs(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/shifts/audit-logs?shift_id=ALL`);
    const data = await handleResponse<any[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async getFuelPrices(station_id?: string): Promise<any[]> {
    const res = await this.getFuelTypes(station_id);
    return res.map((ft: any) => ({
      id: ft.id,
      station_id: ft.station_id || 'STATION-01',
      fuel_type: ft.name || ft.fuel_type,
      price_per_litre: ft.price_per_litre || ft.price,
      effective_date: ft.updated_at || new Date().toISOString(),
      updated_by: 'Owner',
    }));
  },

  async updateFuelPrice(data: {
    station_id: string;
    fuel_type: string;
    price_per_litre: number;
    effective_date?: string;
    updated_by?: string;
  }): Promise<any> {
    const fuelTypes = await this.getFuelTypes(data.station_id);
    const existing = fuelTypes.find((f: any) => f.name === data.fuel_type || f.code === data.fuel_type);
    if (existing) {
      return this.updateFuelType({
        ...existing,
        price_per_litre: data.price_per_litre,
      });
    }
    return this.createFuelType({
      station_id: data.station_id,
      name: data.fuel_type,
      code: data.fuel_type.toUpperCase().replace(/\s+/g, '_'),
      price_per_litre: data.price_per_litre,
    });
  },

  async getTankLevels(station_id?: string): Promise<any[]> {
    try {
      const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
      const res = await fetch(`${API_BASE}/station/tanks${query}`);
      return await handleResponse<any[]>(res);
    } catch {
      return [
        { tank_id: 'TANK-PMS-01', fuel_type: 'Super Unleaded (PMS)', capacity: 30000, current_volume: 24500, dip_mm: 2100, last_dip_time: new Date().toISOString() },
        { tank_id: 'TANK-AGO-01', fuel_type: 'Diesel (AGO)', capacity: 40000, current_volume: 31200, dip_mm: 2450, last_dip_time: new Date().toISOString() },
        { tank_id: 'TANK-IK-01', fuel_type: 'Kerosene (IK)', capacity: 15000, current_volume: 11800, dip_mm: 1800, last_dip_time: new Date().toISOString() },
      ];
    }
  },

  async getTankVariances(station_id?: string): Promise<any[]> {
    try {
      const query = station_id ? `?station_id=${encodeURIComponent(station_id)}` : '';
      const res = await fetch(`${API_BASE}/station/tanks/variances${query}`);
      return await handleResponse<any[]>(res);
    } catch {
      return [
        { tank_id: 'TANK-PMS-01', opening_volume: 25000, closing_volume: 24500, meter_sales_volume: 500, variance_litres: 0, status: 'BALANCED' },
        { tank_id: 'TANK-AGO-01', opening_volume: 32000, closing_volume: 31200, meter_sales_volume: 800, variance_litres: 0, status: 'BALANCED' },
      ];
    }
  },

  async addTankDip(data: {
    tank_id: string;
    station_id: string;
    dip_mm: number;
    volume_litres: number;
    water_dip_mm?: number;
    recorded_by?: string;
    notes?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/station/tanks/dip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<any>(res);
  },

  async getHandoverSummary(shift_id?: string): Promise<any> {
    const query = shift_id ? `?shift_id=${encodeURIComponent(shift_id)}` : '';
    const res = await fetch(`${API_BASE}/shifts/handover${query}`);
    return handleResponse<any>(res);
  },

  async getOwnerDashboard(): Promise<OwnerDashboardData> {
    const res = await fetch(`${API_BASE}/owner/dashboard`);
    return handleResponse<OwnerDashboardData>(res);
  },

  async getPumpAssignments(shift_id?: string): Promise<PumpAssignment[]> {
    const query = shift_id ? `?shift_id=${encodeURIComponent(shift_id)}` : '';
    const res = await fetch(`${API_BASE}/shifts/assignments${query}`);
    const data = await handleResponse<{ assignments?: PumpAssignment[]; pump_assignments?: PumpAssignment[] }>(res);
    return data.assignments || data.pump_assignments || [];
  },

  async savePumpAssignments(data: {
    shift_id: string;
    assigned_by: string;
    reason?: string;
    assignments: {
      pump_id: string;
      pump_number?: string;
      attendant_name: string;
      user_id?: string;
    }[];
  }): Promise<PumpAssignment[]> {
    const res = await fetch(`${API_BASE}/shifts/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await handleResponse<{ pump_assignments: PumpAssignment[] }>(res);
    return result.pump_assignments;
  },
};

