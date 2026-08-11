# ShiftFuel - Development Setup & Specification

## Environment Requirements
- Go 1.22+
- Node.js 18+ / npm
- PostgreSQL 14+ (or default embedded fallback)

## Setup Instructions

### 1. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 2. Backend Setup & Verification
Run unit tests, static code analysis, and build the Go binary:
```bash
# Run unit tests
go test ./...

# Run static analysis
go vet ./...

# Build Go backend binary
mkdir -p bin
go build -o bin/shiftfuel ./cmd/server

# Start Go service directly
./bin/shiftfuel
```

### 3. Frontend Setup & Build
```bash
# Install dependencies
npm install

# Start full-stack development server
npm run dev

# Build frontend production bundle
npm run build
```

---

## REST API Specification

### Health Check
- `GET /api/v1/health`
  - Returns service status, uptime, database connection state.

### Shift Management
- `GET /api/v1/shifts` - List all shifts.
- `GET /api/v1/shifts/active` - Fetch current active shift with meter readings, collections, credit, expenses, and calculated reconciliation.
- `POST /api/v1/shifts/open` - Open a new Morning or Evening shift.
- `POST /api/v1/shifts/reconcile` - Submit closing meter readings and collections for backend reconciliation.
- `POST /api/v1/credit` - Record a credit transaction.
- `POST /api/v1/expenses` - Record a station expense.
- `POST /api/v1/shifts/approve` - Approve or lock a reconciled shift.
