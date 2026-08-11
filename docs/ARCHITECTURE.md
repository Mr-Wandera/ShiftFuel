# ShiftFuel - Architecture Documentation

## Overview
ShiftFuel is a simple, high-reliability fuel-station shift reconciliation system. Its primary purpose is to reduce the manual effort required to reconcile fuel station shifts and clearly indicate whether each shift is **BALANCED**, **SHORT**, or **OVER**.

The station operates on **TWO SHIFTS PER DAY**:
1. **Morning Shift**
2. **Evening Shift**

---

## High-Level Architecture

```
+-------------------------------------------------------------+
|                      React Frontend                         |
|    (Role-Aware: Attendant, Supervisor, Owner/Manager)       |
+-------------------------------------------------------------+
                               |
                               | HTTP / REST JSON
                               v
+-------------------------------------------------------------+
|               Express + Vite Node Proxy Server              |
|              (Listens on Port 3000 - Entry Point)          |
+-------------------------------------------------------------+
                               |
                               | Proxies /api/* requests
                               v
+-------------------------------------------------------------+
|                     Go REST API Service                     |
|                 (Listens on Port 8080)                      |
|  - Shift Management & Status Engine                         |
|  - Business Logic & Reconciliation Calculations              |
|  - Structured Logging & Error Handling                      |
+-------------------------------------------------------------+
                               |
                               v
+-------------------------------------------------------------+
|                     PostgreSQL Database                     |
|            (SQL Migrations & Schema Persistence)            |
+-------------------------------------------------------------+
```

---

## Core Roles & Permissions

### 1. Attendant
- Confirm closing pump meter readings.
- Record actual collections (Cash, Card/POS, Mobile Money).
- Submit shift closing data for reconciliation.

### 2. Supervisor
- Open & manage Morning / Evening shifts.
- Record credit sales to verified account customers.
- Record operational expenses paid out of register cash.
- Review shift reconciliation results and variance calculations.
- Investigate shortages/overages and submit root cause analysis.
- Approve and lock completed shifts.

### 3. Owner / Manager
- View overall station operational dashboard & daily summaries.
- Track shift variance histories & trend metrics.
- Monitor active credit account balances and total expenses.
- Inspect detailed audit trail of past locked shifts.

---

## Business Logic & Reconciliation Rules

The reconciliation calculation is calculated entirely on the **Go Backend** (`internal/api/reconciliation.go`):

1. **Expected Fuel Sales ($)**:
   $$\text{Fuel Sales} = \sum (\text{Closing Reading} - \text{Opening Reading}) \times \text{Unit Price}$$

2. **Total Additions ($)**:
   $$\text{Total Additions} = \text{Expected Fuel Sales} + \text{Other Sales}$$

3. **Total Deductions ($)**:
   $$\text{Total Deductions} = \text{Credit Sales} + \text{Expenses Total}$$

4. **Net Expected Cash ($)**:
   $$\text{Net Expected Cash} = \text{Total Additions} - \text{Total Deductions}$$

5. **Actual Collections ($)**:
   $$\text{Actual Collections} = \text{Cash Collected} + \text{Card Collected} + \text{Mobile Money Collected}$$

6. **Shift Variance ($)**:
   $$\text{Variance} = \text{Actual Collections} - \text{Net Expected Cash}$$
   - If $\text{Variance} = 0$: **BALANCED**
   - If $\text{Variance} < 0$: **SHORT** (Deficit)
   - If $\text{Variance} > 0$: **OVER** (Surplus)
