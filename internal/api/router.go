package api

import (
	"net/http"
	"time"
	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
	"shiftfuel/internal/logger"
)

func NewRouter(cfg *config.Config, store db.Store) http.Handler {
	mux := http.NewServeMux()

	authMgr := NewAuthManager()
	authHandler := NewAuthHandler(store, authMgr)
	shiftHandler := NewShiftHandler(store)
	stationHandler := NewStationHandler(store)
	ownerHandler := NewOwnerHandler(store)

	// Role shortcuts
	supervisorOrOwner := RequireRole("SUPERVISOR", "OWNER_MANAGER", "MANAGER")
	ownerOnly := RequireRole("OWNER_MANAGER", "MANAGER")

	// Health endpoint
	mux.HandleFunc("GET /api/v1/health", HandleHealth(cfg, store))

	// Phase 3 — Authentication Endpoints
	mux.HandleFunc("POST /api/v1/auth/login", authHandler.HandleLogin)
	mux.HandleFunc("POST /api/v1/auth/logout", authHandler.HandleLogout)
	mux.HandleFunc("GET /api/v1/auth/me", authHandler.HandleGetMe)
	mux.HandleFunc("POST /api/v1/auth/change-password", authHandler.HandleChangePassword)

	// User Management Endpoints
	mux.HandleFunc("GET /api/v1/auth/users", supervisorOrOwner(authHandler.HandleGetUsers))
	mux.HandleFunc("POST /api/v1/auth/users", supervisorOrOwner(authHandler.HandleCreateUser))
	mux.HandleFunc("POST /api/v1/auth/users/disable", supervisorOrOwner(authHandler.HandleDisableUser))

	// Phase 6 — Owner Dashboard Endpoint
	mux.HandleFunc("GET /api/v1/owner/dashboard", supervisorOrOwner(ownerHandler.HandleGetOwnerDashboard))

	// Shift & Credit/Expense endpoints
	mux.HandleFunc("GET /api/v1/shifts", shiftHandler.HandleGetShifts)
	mux.HandleFunc("GET /api/v1/shifts/active", shiftHandler.HandleGetActiveShift)
	mux.HandleFunc("GET /api/v1/shifts/last-closing-meters", shiftHandler.HandleGetLastClosingMeters)
	mux.HandleFunc("POST /api/v1/shifts/open", supervisorOrOwner(shiftHandler.HandleOpenShift))
	mux.HandleFunc("POST /api/v1/shifts/close", shiftHandler.HandleCloseShift)
	mux.HandleFunc("POST /api/v1/shifts/reconcile", supervisorOrOwner(shiftHandler.HandleReconcileShift))
	mux.HandleFunc("POST /api/v1/shifts/approve", supervisorOrOwner(shiftHandler.HandleApproveLockShift))

	// Phase 5 — Supervisor Review, Investigation, Audit & Handover Endpoints
	mux.HandleFunc("POST /api/v1/shifts/investigate", supervisorOrOwner(shiftHandler.HandleInvestigateVariance))
	mux.HandleFunc("POST /api/v1/shifts/correct", supervisorOrOwner(shiftHandler.HandleCorrectShift))
	mux.HandleFunc("GET /api/v1/shifts/audit-logs", shiftHandler.HandleGetAuditLogs)
	mux.HandleFunc("GET /api/v1/shifts/handover", shiftHandler.HandleGetHandoverSummary)

	// Phase 2 — Pump Attendant & Personnel Assignment Endpoints
	mux.HandleFunc("GET /api/v1/shifts/assignments", shiftHandler.HandleGetPumpAssignments)
	mux.HandleFunc("POST /api/v1/shifts/assignments", supervisorOrOwner(shiftHandler.HandleSavePumpAssignments))
	mux.HandleFunc("PUT /api/v1/shifts/assignments", supervisorOrOwner(shiftHandler.HandleSavePumpAssignments))

	// Phase 3 — Credit Fuel Endpoints
	mux.HandleFunc("POST /api/v1/credit", supervisorOrOwner(shiftHandler.HandleAddCreditRecord))
	mux.HandleFunc("GET /api/v1/credit", shiftHandler.HandleGetCreditTransactions)
	mux.HandleFunc("GET /api/v1/credit/companies", shiftHandler.HandleGetCompanyAccounts)
	mux.HandleFunc("POST /api/v1/credit/payments", supervisorOrOwner(shiftHandler.HandleAddCreditPayment))

	// Phase 3 — Expense Endpoints
	mux.HandleFunc("POST /api/v1/expenses", supervisorOrOwner(shiftHandler.HandleAddExpenseRecord))
	mux.HandleFunc("GET /api/v1/expenses", shiftHandler.HandleGetExpenses)
	mux.HandleFunc("POST /api/v1/expenses/status", supervisorOrOwner(shiftHandler.HandleUpdateExpenseStatus))
	mux.HandleFunc("PUT /api/v1/expenses/status", supervisorOrOwner(shiftHandler.HandleUpdateExpenseStatus))

	// Phase 1 — Station Configuration Endpoints
	mux.HandleFunc("GET /api/v1/currencies", stationHandler.HandleGetSupportedCurrencies)
	mux.HandleFunc("GET /api/v1/station", stationHandler.HandleGetStation)
	mux.HandleFunc("POST /api/v1/station", ownerOnly(stationHandler.HandleSaveStation))
	mux.HandleFunc("PUT /api/v1/station", ownerOnly(stationHandler.HandleSaveStation))

	mux.HandleFunc("GET /api/v1/station/users", supervisorOrOwner(stationHandler.HandleGetUsers))
	mux.HandleFunc("POST /api/v1/station/users", supervisorOrOwner(stationHandler.HandleCreateUser))
	mux.HandleFunc("PUT /api/v1/station/users", supervisorOrOwner(stationHandler.HandleUpdateUser))
	mux.HandleFunc("DELETE /api/v1/station/users", ownerOnly(stationHandler.HandleDeleteUser))

	mux.HandleFunc("GET /api/v1/station/pumps", stationHandler.HandleGetPumps)
	mux.HandleFunc("POST /api/v1/station/pumps", supervisorOrOwner(stationHandler.HandleCreatePump))
	mux.HandleFunc("PUT /api/v1/station/pumps", supervisorOrOwner(stationHandler.HandleUpdatePump))
	mux.HandleFunc("DELETE /api/v1/station/pumps", ownerOnly(stationHandler.HandleDeletePump))

	mux.HandleFunc("GET /api/v1/station/fuel-types", stationHandler.HandleGetFuelTypes)
	mux.HandleFunc("POST /api/v1/station/fuel-types", supervisorOrOwner(stationHandler.HandleCreateFuelType))
	mux.HandleFunc("PUT /api/v1/station/fuel-types", supervisorOrOwner(stationHandler.HandleCreateFuelType))
	mux.HandleFunc("DELETE /api/v1/station/fuel-types", ownerOnly(stationHandler.HandleDeleteFuelType))

	mux.HandleFunc("GET /api/v1/station/shift-config", stationHandler.HandleGetShiftConfig)
	mux.HandleFunc("POST /api/v1/station/shift-config", supervisorOrOwner(stationHandler.HandleSaveShiftConfig))
	mux.HandleFunc("PUT /api/v1/station/shift-config", supervisorOrOwner(stationHandler.HandleSaveShiftConfig))

	// Wrap in middleware chain
	env := "development"
	if cfg != nil {
		env = cfg.Env
	}

	handler := AuthMiddleware(authMgr, store, env)(mux)
	return corsMiddleware(loggingMiddleware(recoveryMiddleware(RequestLimitMiddleware(SecurityHeadersMiddleware(handler)))))
}

func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		logger.Debug("HTTP Request", map[string]interface{}{
			"method":   r.Method,
			"path":     r.URL.Path,
			"duration": time.Since(start).String(),
		})
	})
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func recoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				logger.Error("Panic recovered in HTTP handler", map[string]interface{}{"panic": err})
				SendError(w, http.StatusInternalServerError, "INTERNAL_SERVER_ERROR", "An unexpected server error occurred")
			}
		}()
		next.ServeHTTP(w, r)
	})
}
