-- Migration Up: Create ShiftFuel Core Schema

CREATE TABLE IF NOT EXISTS shifts (
    id VARCHAR(64) PRIMARY KEY,
    station_id VARCHAR(64) NOT NULL,
    shift_type VARCHAR(20) NOT NULL CHECK (shift_type IN ('MORNING', 'EVENING')),
    shift_date DATE NOT NULL,
    attendant_name VARCHAR(100) NOT NULL,
    supervisor_name VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RECONCILED', 'APPROVED', 'LOCKED')),
    opening_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closing_time TIMESTAMP WITH TIME ZONE,
    expected_fuel_sales NUMERIC(12, 2) DEFAULT 0.00,
    other_sales NUMERIC(12, 2) DEFAULT 0.00,
    credit_sales NUMERIC(12, 2) DEFAULT 0.00,
    expenses_total NUMERIC(12, 2) DEFAULT 0.00,
    net_expected_cash NUMERIC(12, 2) DEFAULT 0.00,
    actual_collections NUMERIC(12, 2) DEFAULT 0.00,
    variance NUMERIC(12, 2) DEFAULT 0.00,
    variance_status VARCHAR(20) DEFAULT 'BALANCED' CHECK (variance_status IN ('BALANCED', 'SHORT', 'OVER')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meter_readings (
    id VARCHAR(64) PRIMARY KEY,
    shift_id VARCHAR(64) NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    pump_id VARCHAR(20) NOT NULL,
    nozzle_name VARCHAR(50) NOT NULL,
    fuel_type VARCHAR(30) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL,
    opening_reading NUMERIC(12, 2) NOT NULL,
    closing_reading NUMERIC(12, 2) NOT NULL,
    volume_sold NUMERIC(12, 2) GENERATED ALWAYS AS (closing_reading - opening_reading) STORED,
    total_sales_amount NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS collections (
    id VARCHAR(64) PRIMARY KEY,
    shift_id VARCHAR(64) NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    cash_collected NUMERIC(12, 2) DEFAULT 0.00,
    card_collected NUMERIC(12, 2) DEFAULT 0.00,
    mobile_money_collected NUMERIC(12, 2) DEFAULT 0.00,
    total_collected NUMERIC(12, 2) DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS credit_transactions (
    id VARCHAR(64) PRIMARY KEY,
    shift_id VARCHAR(64) NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    customer_name VARCHAR(100) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    fuel_type VARCHAR(30) NOT NULL,
    quantity_litres NUMERIC(10, 2) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    receipt_number VARCHAR(50) NOT NULL,
    approved_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS expenses (
    id VARCHAR(64) PRIMARY KEY,
    shift_id VARCHAR(64) NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    paid_to VARCHAR(100) NOT NULL,
    receipt_number VARCHAR(50) NOT NULL,
    approved_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS variance_investigations (
    id VARCHAR(64) PRIMARY KEY,
    shift_id VARCHAR(64) NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    investigated_by VARCHAR(100) NOT NULL,
    root_cause TEXT NOT NULL,
    action_taken TEXT NOT NULL,
    recovered_amount NUMERIC(12, 2) DEFAULT 0.00,
    resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_shifts_date ON shifts(shift_date);
CREATE INDEX IF NOT EXISTS idx_shifts_status ON shifts(status);
