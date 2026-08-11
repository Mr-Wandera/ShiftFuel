# ShiftFuel ⛽

**ShiftFuel** is a simple, production-grade fuel-station shift reconciliation system.

Its core purpose is to:
> "Reduce the manual work required to reconcile a fuel station shift and clearly show whether the shift is balanced, short, or over."

The station operates **two shifts per day**:
1. **Morning Shift**
2. **Evening Shift**

---

## Core Roles & Capabilities

- **Attendant**: Confirm closing meter readings, input actual collections, submit shift for reconciliation.
- **Supervisor**: Manage shifts, record credit sales, record expenses, review reconciliation variance, investigate shortages/overages, approve and lock shifts.
- **Owner / Manager**: View overall station operational dashboard, daily shift results, credit account balances, expense totals, and variance history.

---

## Technical Stack

- **Backend**: Go (net/http, Go 1.22 routing)
- **Database**: PostgreSQL with SQL migrations (`migrations/`)
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Proxy/Dev Server**: Express full-stack bridge on Port 3000

---

## Quick Start Guide

### 1. Run Go Tests & Build
```bash
go test ./...
go vet ./...
go build -o bin/shiftfuel ./cmd/server
```

### 2. Start Application
```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to view the application shell and role-aware dashboards.

---

## Repository Layout
```
├── cmd/server/main.go       # Go server entry point
├── internal/
│   ├── api/                 # REST API handlers, routing, & reconciliation math
│   ├── config/              # Configuration loader
│   ├── db/                  # DB store & migration runner
│   └── logger/              # Structured JSON logging
├── migrations/              # Up/Down SQL migration scripts
├── docs/                    # Architecture & Setup guides
├── server.ts                # Express full-stack bridge & proxy
└── src/                     # React + TypeScript frontend
```
