package api

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"shiftfuel/internal/db"
	"shiftfuel/internal/logger"
)

type ShiftHandler struct {
	store db.Store
}

func NewShiftHandler(store db.Store) *ShiftHandler {
	return &ShiftHandler{store: store}
}

// HandleGetShifts returns all recorded shifts.
func (h *ShiftHandler) HandleGetShifts(w http.ResponseWriter, r *http.Request) {
	shifts, err := h.store.GetShifts()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve shifts")
		return
	}
	SendSuccess(w, http.StatusOK, shifts)
}

// HandleGetLastClosingMeters returns previous closing meter readings per pump/nozzle for a station.
func (h *ShiftHandler) HandleGetLastClosingMeters(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("station_id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	meters, err := h.store.GetLastClosingMeterReadings(stationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve last closing meters")
		return
	}
	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"station_id":             stationID,
		"last_closing_readings": meters,
	})
}

// HandleGetActiveShift returns the current open/active shift or null.
func (h *ShiftHandler) HandleGetActiveShift(w http.ResponseWriter, r *http.Request) {
	shift, err := h.store.GetActiveShift()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to fetch active shift")
		return
	}
	if shift == nil {
		SendSuccess(w, http.StatusOK, map[string]interface{}{"active_shift": nil})
		return
	}

	readings, _ := h.store.GetMeterReadings(shift.ID)
	collections, _ := h.store.GetCollections(shift.ID)
	creditTxs, _ := h.store.GetCreditTransactions(shift.ID)
	expenses, _ := h.store.GetExpenses(shift.ID)
	investigation, _ := h.store.GetVarianceInvestigation(shift.ID)
	assignments, _ := h.store.GetPumpAssignments(shift.ID)

	recon := CalculateReconciliationWithAssignments(readings, collections, creditTxs, expenses, shift.OtherSales, assignments)

	response := map[string]interface{}{
		"shift":                  shift,
		"meter_readings":         readings,
		"collections":            collections,
		"credit_transactions":    creditTxs,
		"expenses":               expenses,
		"pump_assignments":       assignments,
		"reconciliation":         recon,
		"variance_investigation": investigation,
	}

	SendSuccess(w, http.StatusOK, response)
}

// HandleOpenShift creates and opens a new Morning/Evening shift.
func (h *ShiftHandler) HandleOpenShift(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ShiftType       string            `json:"shift_type"`
		AttendantName   string            `json:"attendant_name"`
		SupervisorName  string            `json:"supervisor_name"`
		StationID       string            `json:"station_id"`
		Notes           string            `json:"notes"`
		OpeningReadings []db.MeterReading `json:"opening_readings"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	shiftType := strings.ToUpper(strings.TrimSpace(req.ShiftType))
	if shiftType != "MORNING" && shiftType != "EVENING" {
		SendError(w, http.StatusBadRequest, "INVALID_SHIFT_TYPE", "Shift type must be MORNING or EVENING")
		return
	}

	if req.StationID == "" {
		req.StationID = "STATION-01"
	}

	active, _ := h.store.GetActiveShift()
	if active != nil {
		SendError(w, http.StatusConflict, "SHIFT_ALREADY_OPEN", fmt.Sprintf("Active shift %s (%s) is already open", active.ID, active.ShiftType))
		return
	}

	now := time.Now()
	today := now.Format("2006-01-02")
	shiftID := fmt.Sprintf("SHIFT-%s-%s-%s", req.StationID, today, shiftType)

	newShift := &db.Shift{
		ID:             shiftID,
		StationID:      req.StationID,
		ShiftType:      shiftType,
		ShiftDate:      today,
		AttendantName:  req.AttendantName,
		SupervisorName: req.SupervisorName,
		Status:         "OPEN",
		OpeningTime:    now,
		Notes:          req.Notes,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if err := h.store.CreateShift(newShift); err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to create shift")
		return
	}

	// Fetch previous closing readings to check for meter discrepancies
	lastClosingMeters, _ := h.store.GetLastClosingMeterReadings(req.StationID)

	var initialNozzles []db.MeterReading

	if len(req.OpeningReadings) > 0 {
		for i, mr := range req.OpeningReadings {
			mr.ID = fmt.Sprintf("%s-MR-%d", shiftID, i+1)
			mr.ShiftID = shiftID

			// Lookup previous closing meter
			key := mr.PumpID + ":" + mr.NozzleName
			prevClosing, exists := lastClosingMeters[key]
			if !exists {
				prevClosing = lastClosingMeters[mr.PumpID]
			}

			if exists && prevClosing > 0 && mr.OpeningReading != prevClosing {
				mr.DiscrepancyFlag = true
				mr.DiscrepancyReason = fmt.Sprintf("Opening reading %.2f does not match previous closing reading %.2f", mr.OpeningReading, prevClosing)
			}
			initialNozzles = append(initialNozzles, mr)
		}
	} else {
		// Populate default nozzles using last closing meter if available
		p1n1Prev := lastClosingMeters["Pump 1:Super Unleaded #1"]
		if p1n1Prev == 0 { p1n1Prev = 125450.0 }
		p1n2Prev := lastClosingMeters["Pump 1:Diesel #1"]
		if p1n2Prev == 0 { p1n2Prev = 89320.0 }
		p2n1Prev := lastClosingMeters["Pump 2:Super Unleaded #2"]
		if p2n1Prev == 0 { p2n1Prev = 210140.0 }
		p2n2Prev := lastClosingMeters["Pump 2:Diesel #2"]
		if p2n2Prev == 0 { p2n2Prev = 142800.0 }

		initialNozzles = []db.MeterReading{
			{ID: shiftID + "-P1N1", ShiftID: shiftID, PumpID: "Pump 1", NozzleName: "Super Unleaded #1", FuelType: "Super Unleaded", UnitPrice: 1.85, OpeningReading: p1n1Prev},
			{ID: shiftID + "-P1N2", ShiftID: shiftID, PumpID: "Pump 1", NozzleName: "Diesel #1", FuelType: "Diesel", UnitPrice: 1.72, OpeningReading: p1n2Prev},
			{ID: shiftID + "-P2N1", ShiftID: shiftID, PumpID: "Pump 2", NozzleName: "Super Unleaded #2", FuelType: "Super Unleaded", UnitPrice: 1.85, OpeningReading: p2n1Prev},
			{ID: shiftID + "-P2N2", ShiftID: shiftID, PumpID: "Pump 2", NozzleName: "Diesel #2", FuelType: "Diesel", UnitPrice: 1.72, OpeningReading: p2n2Prev},
		}
	}

	_ = h.store.AddMeterReadings(shiftID, initialNozzles)

	logger.Info("New shift opened", map[string]interface{}{"shift_id": shiftID, "type": shiftType})
	SendSuccess(w, http.StatusCreated, map[string]interface{}{
		"shift":          newShift,
		"meter_readings": initialNozzles,
	})
}

// HandleCloseShift processes closing meter entries from Attendant.
func (h *ShiftHandler) HandleCloseShift(w http.ResponseWriter, r *http.Request) {
	h.HandleReconcileShift(w, r)
}

// HandleReconcileShift processes closing readings and collections, validates readings, calculates variance, and updates shift status.
func (h *ShiftHandler) HandleReconcileShift(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ShiftID         string            `json:"shift_id"`
		ClosingReadings []db.MeterReading `json:"closing_readings"`
		Collections     db.Collection     `json:"collections"`
		OtherSales      float64           `json:"other_sales"`
		Notes           string            `json:"notes"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	shift, err := h.store.GetShiftByID(req.ShiftID)
	if err != nil || shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "Shift not found")
		return
	}

	if shift.Status == "LOCKED" {
		SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Shift is locked and cannot be modified")
		return
	}

	// Validate closing readings against opening readings
	for _, mr := range req.ClosingReadings {
		if mr.ClosingReading > 0 && mr.ClosingReading < mr.OpeningReading {
			SendError(w, http.StatusBadRequest, "INVALID_METER_READING", fmt.Sprintf("Closing reading (%.2f) cannot be less than opening reading (%.2f) for %s. Negative sales are strictly prevented.", mr.ClosingReading, mr.OpeningReading, mr.NozzleName))
			return
		}
	}

	_ = h.store.AddMeterReadings(req.ShiftID, req.ClosingReadings)

	collections := req.Collections
	collections.ShiftID = req.ShiftID
	collections.ID = "COLL-" + req.ShiftID
	collections.TotalCollected = collections.CashCollected + collections.CardCollected + collections.MobileMoneyCollected
	_ = h.store.SaveCollections(req.ShiftID, &collections)

	creditTxs, _ := h.store.GetCreditTransactions(req.ShiftID)
	expenses, _ := h.store.GetExpenses(req.ShiftID)

	recon := CalculateReconciliation(req.ClosingReadings, &collections, creditTxs, expenses, req.OtherSales)

	now := time.Now()
	shift.ClosingTime = &now
	shift.ExpectedFuelSales = recon.TotalExpectedFuelSales
	shift.OtherSales = recon.TotalOtherSales
	shift.CreditSales = recon.TotalCreditSales
	shift.ExpensesTotal = recon.TotalExpenses
	shift.NetExpectedCash = recon.NetExpectedCash
	shift.ActualCollections = recon.TotalActualCollection
	shift.Variance = recon.Variance
	shift.VarianceStatus = recon.VarianceStatus

	// Status transition: UNDER_REVIEW if variance or meter discrepancy exists, else APPROVED / CLOSING
	if recon.HasMeterDiscrepancy || recon.VarianceStatus == "SHORT" || recon.VarianceStatus == "OVER" {
		shift.Status = "UNDER_REVIEW"
	} else {
		shift.Status = "APPROVED"
	}

	if req.Notes != "" {
		shift.Notes = req.Notes
	}

	_ = h.store.UpdateShift(shift)

	logger.Info("Shift reconciled", map[string]interface{}{
		"shift_id":        req.ShiftID,
		"status":          shift.Status,
		"variance":        recon.Variance,
		"variance_status": recon.VarianceStatus,
	})

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"shift":          shift,
		"reconciliation": recon,
	})
}

// HandleAddCreditRecord records a credit sale transaction during shift.
func (h *ShiftHandler) HandleAddCreditRecord(w http.ResponseWriter, r *http.Request) {
	var tx db.CreditTransaction
	if err := json.NewDecoder(r.Body).Decode(&tx); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if tx.ShiftID != "" {
		shift, _ := h.store.GetShiftByID(tx.ShiftID)
		if shift != nil && shift.Status == "LOCKED" {
			SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Cannot add credit transactions to a locked shift")
			return
		}
	}

	if err := h.store.AddCreditTransaction(&tx); err != nil {
		errStr := err.Error()
		if strings.Contains(errStr, "duplicate credit reference") {
			SendError(w, http.StatusBadRequest, "DUPLICATE_REFERENCE", errStr)
			return
		}
		if strings.Contains(errStr, "invalid quantity") || strings.Contains(errStr, "invalid price") || strings.Contains(errStr, "must be greater than zero") {
			SendError(w, http.StatusBadRequest, "INVALID_AMOUNT", errStr)
			return
		}
		SendError(w, http.StatusInternalServerError, "DB_ERROR", errStr)
		return
	}

	SendSuccess(w, http.StatusCreated, tx)
}

// HandleGetCreditTransactions returns all credit transactions or filtered by shift_id.
func (h *ShiftHandler) HandleGetCreditTransactions(w http.ResponseWriter, r *http.Request) {
	shiftID := r.URL.Query().Get("shift_id")
	if shiftID != "" {
		txs, err := h.store.GetCreditTransactions(shiftID)
		if err != nil {
			SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve credit transactions")
			return
		}
		SendSuccess(w, http.StatusOK, txs)
		return
	}

	all, err := h.store.GetAllCreditTransactions()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve all credit transactions")
		return
	}
	SendSuccess(w, http.StatusOK, all)
}

// HandleGetCompanyAccounts returns all company credit accounts with balances.
func (h *ShiftHandler) HandleGetCompanyAccounts(w http.ResponseWriter, r *http.Request) {
	custName := r.URL.Query().Get("customer_name")
	if custName != "" {
		acc, err := h.store.GetCompanyAccount(custName)
		if err != nil {
			SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve company account")
			return
		}
		SendSuccess(w, http.StatusOK, acc)
		return
	}

	accounts, err := h.store.GetCompanyAccounts()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve company accounts")
		return
	}
	SendSuccess(w, http.StatusOK, accounts)
}

// HandleAddCreditPayment records a payment from a company.
func (h *ShiftHandler) HandleAddCreditPayment(w http.ResponseWriter, r *http.Request) {
	var payment db.CreditPayment
	if err := json.NewDecoder(r.Body).Decode(&payment); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if err := h.store.AddCreditPayment(&payment); err != nil {
		errStr := err.Error()
		if strings.Contains(errStr, "invalid payment amount") || strings.Contains(errStr, "required") {
			SendError(w, http.StatusBadRequest, "INVALID_AMOUNT", errStr)
			return
		}
		SendError(w, http.StatusInternalServerError, "DB_ERROR", errStr)
		return
	}

	acc, _ := h.store.GetCompanyAccount(payment.CustomerName)
	SendSuccess(w, http.StatusCreated, map[string]interface{}{
		"payment": payment,
		"account": acc,
	})
}

// HandleAddExpenseRecord records an operational expense paid during shift.
func (h *ShiftHandler) HandleAddExpenseRecord(w http.ResponseWriter, r *http.Request) {
	var exp db.Expense
	if err := json.NewDecoder(r.Body).Decode(&exp); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if exp.ShiftID != "" {
		shift, _ := h.store.GetShiftByID(exp.ShiftID)
		if shift != nil && shift.Status == "LOCKED" {
			SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Cannot add expenses to a locked shift")
			return
		}
	}

	if err := h.store.AddExpense(&exp); err != nil {
		errStr := err.Error()
		if strings.Contains(errStr, "invalid expense amount") || strings.Contains(errStr, "required") {
			SendError(w, http.StatusBadRequest, "INVALID_AMOUNT", errStr)
			return
		}
		SendError(w, http.StatusInternalServerError, "DB_ERROR", errStr)
		return
	}

	SendSuccess(w, http.StatusCreated, exp)
}

// HandleGetExpenses returns all expenses or filtered by shift_id.
func (h *ShiftHandler) HandleGetExpenses(w http.ResponseWriter, r *http.Request) {
	shiftID := r.URL.Query().Get("shift_id")
	if shiftID != "" {
		exps, err := h.store.GetExpenses(shiftID)
		if err != nil {
			SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve expenses")
			return
		}
		SendSuccess(w, http.StatusOK, exps)
		return
	}

	all, err := h.store.GetAllExpenses()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to retrieve all expenses")
		return
	}
	SendSuccess(w, http.StatusOK, all)
}

// HandleUpdateExpenseStatus approves or rejects an expense.
func (h *ShiftHandler) HandleUpdateExpenseStatus(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ExpenseID string `json:"expense_id"`
		Status    string `json:"status"` // APPROVED, REJECTED, PENDING
		UpdatedBy string `json:"updated_by"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if err := h.store.UpdateExpenseStatus(req.ExpenseID, req.Status, req.UpdatedBy); err != nil {
		errStr := err.Error()
		if strings.Contains(errStr, "not found") {
			SendError(w, http.StatusNotFound, "EXPENSE_NOT_FOUND", errStr)
			return
		}
		SendError(w, http.StatusBadRequest, "INVALID_STATUS", errStr)
		return
	}

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"expense_id": req.ExpenseID,
		"status":     strings.ToUpper(req.Status),
		"updated_by": req.UpdatedBy,
	})
}

// HandleApproveLockShift approves or locks a shift after supervisor review.
func (h *ShiftHandler) HandleApproveLockShift(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ShiftID string `json:"shift_id"`
		Action  string `json:"action"` // APPROVE, LOCK, REOPEN
		Notes   string `json:"notes"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	shift, err := h.store.GetShiftByID(req.ShiftID)
	if err != nil || shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "Shift not found")
		return
	}

	if shift.Status == "LOCKED" && req.Action != "UNLOCK" {
		SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Locked shift cannot be modified")
		return
	}

	switch strings.ToUpper(req.Action) {
	case "LOCK":
		shift.Status = "LOCKED"
	case "APPROVE":
		shift.Status = "APPROVED"
	case "REOPEN":
		shift.Status = "OPEN"
	default:
		shift.Status = "APPROVED"
	}

	if req.Notes != "" {
		shift.Notes = req.Notes
	}

	_ = h.store.UpdateShift(shift)

	logger.Info("Shift status updated", map[string]interface{}{"shift_id": req.ShiftID, "status": shift.Status})
	SendSuccess(w, http.StatusOK, shift)
}

// HandleInvestigateVariance records supervisor investigation notes on a shift.
func (h *ShiftHandler) HandleInvestigateVariance(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ShiftID         string  `json:"shift_id"`
		InvestigatedBy  string  `json:"investigated_by"`
		RootCause       string  `json:"root_cause"`
		ActionTaken     string  `json:"action_taken"`
		RecoveredAmount float64 `json:"recovered_amount"`
		Resolved        bool    `json:"resolved"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	shift, err := h.store.GetShiftByID(req.ShiftID)
	if err != nil || shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "Shift not found")
		return
	}

	if shift.Status == "LOCKED" {
		SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Cannot investigate a locked shift")
		return
	}

	inv := &db.VarianceInvestigation{
		ID:              fmt.Sprintf("INV-%06d", time.Now().UnixNano()%1000000),
		ShiftID:         req.ShiftID,
		InvestigatedBy:  req.InvestigatedBy,
		RootCause:       req.RootCause,
		ActionTaken:     req.ActionTaken,
		RecoveredAmount: req.RecoveredAmount,
		Resolved:        req.Resolved,
		CreatedAt:       time.Now(),
	}

	if err := h.store.AddVarianceInvestigation(inv); err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", err.Error())
		return
	}

	if req.Resolved {
		if math.Abs(shift.Variance) < 0.01 {
			shift.Status = "APPROVED"
		} else {
			shift.Status = "RECONCILED"
		}
	} else {
		shift.Status = "UNDER_REVIEW"
	}

	if req.RootCause != "" {
		if shift.Notes != "" {
			shift.Notes = fmt.Sprintf("%s | Investigation: %s", shift.Notes, req.RootCause)
		} else {
			shift.Notes = fmt.Sprintf("Investigation: %s", req.RootCause)
		}
	}

	_ = h.store.UpdateShift(shift)

	// Create audit record
	_ = h.store.AddAuditLog(&db.AuditLog{
		ShiftID:        req.ShiftID,
		EntityType:     "VARIANCE_INVESTIGATION",
		EntityID:       inv.ID,
		FieldName:      "status",
		OriginalValue:  shift.VarianceStatus,
		CorrectedValue: fmt.Sprintf("Resolved: %t, Cause: %s", req.Resolved, req.RootCause),
		Reason:         req.ActionTaken,
		User:           req.InvestigatedBy,
		Timestamp:      time.Now(),
	})

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"investigation": inv,
		"shift":         shift,
	})
}

// HandleCorrectShift allows authorized supervisors to make corrections to readings or collections, logging audit records.
func (h *ShiftHandler) HandleCorrectShift(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ShiftID              string            `json:"shift_id"`
		CorrectedBy          string            `json:"corrected_by"`
		Reason               string            `json:"reason"`
		MeterCorrections     []db.MeterReading `json:"meter_corrections"`
		CollectionCorrection *db.Collection    `json:"collection_correction"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	shift, err := h.store.GetShiftByID(req.ShiftID)
	if err != nil || shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "Shift not found")
		return
	}

	if strings.TrimSpace(req.Reason) == "" {
		SendError(w, http.StatusBadRequest, "REASON_REQUIRED", "Correction reason is required")
		return
	}

	if strings.TrimSpace(req.CorrectedBy) == "" {
		req.CorrectedBy = "Supervisor"
	}

	now := time.Now()

	// Apply meter corrections
	if len(req.MeterCorrections) > 0 {
		existingMeters, _ := h.store.GetMeterReadings(req.ShiftID)
		meterMap := make(map[string]db.MeterReading)
		for _, m := range existingMeters {
			key := m.PumpID + ":" + m.NozzleName
			meterMap[key] = m
		}

		var updatedMeters []db.MeterReading
		for _, corr := range req.MeterCorrections {
			key := corr.PumpID + ":" + corr.NozzleName
			orig, exists := meterMap[key]
			if exists {
				if corr.ClosingReading != orig.ClosingReading {
					_ = h.store.AddAuditLog(&db.AuditLog{
						ShiftID:        req.ShiftID,
						EntityType:     "METER_READING",
						EntityID:       orig.ID,
						FieldName:      "closing_reading",
						OriginalValue:  fmt.Sprintf("%.2f", orig.ClosingReading),
						CorrectedValue: fmt.Sprintf("%.2f", corr.ClosingReading),
						Reason:         req.Reason,
						User:           req.CorrectedBy,
						Timestamp:      now,
					})
					orig.ClosingReading = corr.ClosingReading
				}
				if corr.OpeningReading != orig.OpeningReading && corr.OpeningReading > 0 {
					_ = h.store.AddAuditLog(&db.AuditLog{
						ShiftID:        req.ShiftID,
						EntityType:     "METER_READING",
						EntityID:       orig.ID,
						FieldName:      "opening_reading",
						OriginalValue:  fmt.Sprintf("%.2f", orig.OpeningReading),
						CorrectedValue: fmt.Sprintf("%.2f", corr.OpeningReading),
						Reason:         req.Reason,
						User:           req.CorrectedBy,
						Timestamp:      now,
					})
					orig.OpeningReading = corr.OpeningReading
				}
				orig.VolumeSold = roundTwoDecimals(orig.ClosingReading - orig.OpeningReading)
				orig.TotalSalesAmount = roundTwoDecimals(orig.VolumeSold * orig.UnitPrice)
				updatedMeters = append(updatedMeters, orig)
			} else {
				updatedMeters = append(updatedMeters, corr)
			}
		}

		// Re-populate existing meters not in corrections list
		for key, orig := range meterMap {
			found := false
			for _, u := range updatedMeters {
				if u.PumpID+":"+u.NozzleName == key {
					found = true
					break
				}
			}
			if !found {
				updatedMeters = append(updatedMeters, orig)
			}
		}

		_ = h.store.AddMeterReadings(req.ShiftID, updatedMeters)
	}

	// Apply collection corrections
	if req.CollectionCorrection != nil {
		origColl, _ := h.store.GetCollections(req.ShiftID)
		if origColl == nil {
			origColl = &db.Collection{ShiftID: req.ShiftID}
		}

		if req.CollectionCorrection.CashCollected != origColl.CashCollected {
			_ = h.store.AddAuditLog(&db.AuditLog{
				ShiftID:        req.ShiftID,
				EntityType:     "COLLECTION",
				EntityID:       req.ShiftID,
				FieldName:      "cash_collected",
				OriginalValue:  fmt.Sprintf("%.2f", origColl.CashCollected),
				CorrectedValue: fmt.Sprintf("%.2f", req.CollectionCorrection.CashCollected),
				Reason:         req.Reason,
				User:           req.CorrectedBy,
				Timestamp:      now,
			})
			origColl.CashCollected = req.CollectionCorrection.CashCollected
		}

		if req.CollectionCorrection.MobileMoneyCollected != origColl.MobileMoneyCollected {
			_ = h.store.AddAuditLog(&db.AuditLog{
				ShiftID:        req.ShiftID,
				EntityType:     "COLLECTION",
				EntityID:       req.ShiftID,
				FieldName:      "mobile_money_collected",
				OriginalValue:  fmt.Sprintf("%.2f", origColl.MobileMoneyCollected),
				CorrectedValue: fmt.Sprintf("%.2f", req.CollectionCorrection.MobileMoneyCollected),
				Reason:         req.Reason,
				User:           req.CorrectedBy,
				Timestamp:      now,
			})
			origColl.MobileMoneyCollected = req.CollectionCorrection.MobileMoneyCollected
		}

		if req.CollectionCorrection.CardCollected != origColl.CardCollected {
			_ = h.store.AddAuditLog(&db.AuditLog{
				ShiftID:        req.ShiftID,
				EntityType:     "COLLECTION",
				EntityID:       req.ShiftID,
				FieldName:      "card_collected",
				OriginalValue:  fmt.Sprintf("%.2f", origColl.CardCollected),
				CorrectedValue: fmt.Sprintf("%.2f", req.CollectionCorrection.CardCollected),
				Reason:         req.Reason,
				User:           req.CorrectedBy,
				Timestamp:      now,
			})
			origColl.CardCollected = req.CollectionCorrection.CardCollected
		}

		origColl.TotalCollected = roundTwoDecimals(origColl.CashCollected + origColl.MobileMoneyCollected + origColl.CardCollected)
		_ = h.store.SaveCollections(req.ShiftID, origColl)
	}

	// Re-run backend reconciliation automatically
	readings, _ := h.store.GetMeterReadings(req.ShiftID)
	collections, _ := h.store.GetCollections(req.ShiftID)
	creditTxs, _ := h.store.GetCreditTransactions(req.ShiftID)
	expenses, _ := h.store.GetExpenses(req.ShiftID)

	recon := CalculateReconciliation(readings, collections, creditTxs, expenses, shift.OtherSales)

	shift.ExpectedFuelSales = recon.TotalExpectedFuelSales
	shift.CreditSales = recon.TotalCreditSales
	shift.ExpensesTotal = recon.TotalExpenses
	shift.NetExpectedCash = recon.NetExpectedCash
	shift.ActualCollections = recon.TotalActualCollection
	shift.Variance = recon.Variance
	shift.VarianceStatus = recon.VarianceStatus

	if shift.Status != "LOCKED" {
		if math.Abs(recon.Variance) < 0.01 {
			shift.Status = "RECONCILED"
		} else {
			shift.Status = "UNDER_REVIEW"
		}
	}

	_ = h.store.UpdateShift(shift)

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"shift":          shift,
		"reconciliation": recon,
		"message":        "Shift corrected and re-reconciled successfully",
	})
}

// HandleGetAuditLogs retrieves audit trail entries for a shift.
func (h *ShiftHandler) HandleGetAuditLogs(w http.ResponseWriter, r *http.Request) {
	shiftID := r.URL.Query().Get("shift_id")
	if shiftID == "" {
		SendError(w, http.StatusBadRequest, "SHIFT_ID_REQUIRED", "shift_id query parameter is required")
		return
	}

	logs, err := h.store.GetAuditLogs(shiftID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", err.Error())
		return
	}

	SendSuccess(w, http.StatusOK, logs)
}

// HandleGetHandoverSummary returns the handover summary for shift transitions.
func (h *ShiftHandler) HandleGetHandoverSummary(w http.ResponseWriter, r *http.Request) {
	shiftID := r.URL.Query().Get("shift_id")
	var shift *db.Shift

	if shiftID != "" {
		shift, _ = h.store.GetShiftByID(shiftID)
	} else {
		shift, _ = h.store.GetActiveShift()
		if shift == nil {
			shifts, _ := h.store.GetShifts()
			if len(shifts) > 0 {
				shift = &shifts[len(shifts)-1]
			}
		}
	}

	if shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "No shift found for handover summary")
		return
	}

	readings, _ := h.store.GetMeterReadings(shift.ID)
	collections, _ := h.store.GetCollections(shift.ID)
	creditTxs, _ := h.store.GetCreditTransactions(shift.ID)
	expenses, _ := h.store.GetExpenses(shift.ID)
	investigation, _ := h.store.GetVarianceInvestigation(shift.ID)
	auditLogs, _ := h.store.GetAuditLogs(shift.ID)
	assignments, _ := h.store.GetPumpAssignments(shift.ID)

	recon := CalculateReconciliationWithAssignments(readings, collections, creditTxs, expenses, shift.OtherSales, assignments)

	expectedNextMeters := make(map[string]float64)
	for _, r := range readings {
		if r.ClosingReading > 0 {
			key := r.PumpID + ":" + r.NozzleName
			expectedNextMeters[key] = r.ClosingReading
			expectedNextMeters[r.PumpID] = r.ClosingReading
		}
	}

	summary := map[string]interface{}{
		"previous_shift":         shift,
		"closing_readings":       readings,
		"collections":            collections,
		"credit_transactions":    creditTxs,
		"expenses":               expenses,
		"pump_assignments":       assignments,
		"reconciliation":         recon,
		"variance":               shift.Variance,
		"variance_status":        shift.VarianceStatus,
		"approval_status":        shift.Status,
		"expected_next_meter":    expectedNextMeters,
		"variance_investigation": investigation,
		"audit_logs":             auditLogs,
	}

	SendSuccess(w, http.StatusOK, summary)
}

type AssignmentItemInput struct {
	PumpID        string `json:"pump_id"`
	PumpNumber    string `json:"pump_number"`
	AttendantName string `json:"attendant_name"`
	UserID        string `json:"user_id,omitempty"`
}

type SaveAssignmentsRequest struct {
	ShiftID     string                `json:"shift_id"`
	AssignedBy  string                `json:"assigned_by"`
	Reason      string                `json:"reason,omitempty"`
	Assignments []AssignmentItemInput `json:"assignments"`
}

func (h *ShiftHandler) HandleGetPumpAssignments(w http.ResponseWriter, r *http.Request) {
	shiftID := r.URL.Query().Get("shift_id")
	if shiftID == "" {
		active, _ := h.store.GetActiveShift()
		if active != nil {
			shiftID = active.ID
		}
	}
	if shiftID == "" {
		all, err := h.store.GetAllPumpAssignments()
		if err != nil {
			SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to fetch pump assignments")
			return
		}
		SendSuccess(w, http.StatusOK, map[string]interface{}{"assignments": all})
		return
	}

	assignments, err := h.store.GetPumpAssignments(shiftID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to fetch pump assignments")
		return
	}
	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"shift_id":    shiftID,
		"assignments": assignments,
	})
}

func (h *ShiftHandler) HandleSavePumpAssignments(w http.ResponseWriter, r *http.Request) {
	var req SaveAssignmentsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request payload")
		return
	}

	if strings.TrimSpace(req.ShiftID) == "" {
		SendError(w, http.StatusBadRequest, "MISSING_SHIFT_ID", "Shift ID is required")
		return
	}

	shift, err := h.store.GetShiftByID(req.ShiftID)
	if err != nil || shift == nil {
		SendError(w, http.StatusNotFound, "SHIFT_NOT_FOUND", "Shift not found")
		return
	}

	if shift.Status == "LOCKED" {
		SendError(w, http.StatusBadRequest, "SHIFT_LOCKED", "Cannot modify pump assignments for a locked shift")
		return
	}

	if strings.TrimSpace(req.AssignedBy) == "" {
		req.AssignedBy = "Supervisor"
	}

	// Fetch existing active assignments for audit logging
	existingAssignments, _ := h.store.GetPumpAssignments(req.ShiftID)
	existingActiveMap := make(map[string]db.PumpAssignment)
	for _, a := range existingAssignments {
		if a.Status == "ACTIVE" {
			pKey := a.PumpID
			if pKey == "" {
				pKey = a.PumpNumber
			}
			existingActiveMap[pKey] = a
		}
	}

	var newAssignments []db.PumpAssignment
	now := time.Now()

	for _, item := range req.Assignments {
		pName := strings.TrimSpace(item.AttendantName)
		if pName == "" {
			continue
		}
		pID := strings.TrimSpace(item.PumpID)
		pNum := strings.TrimSpace(item.PumpNumber)
		if pID == "" {
			pID = pNum
		}
		if pNum == "" {
			pNum = pID
		}

		pKey := pID
		existing, hasOld := existingActiveMap[pKey]

		if hasOld && existing.AttendantName != pName {
			// Record audit log entry for changes to historical or active personnel
			auditReason := req.Reason
			if auditReason == "" {
				auditReason = fmt.Sprintf("Updated attendant for %s from %s to %s", pNum, existing.AttendantName, pName)
			}
			auditLog := &db.AuditLog{
				ID:             fmt.Sprintf("AUD-PA-%d", now.UnixNano()),
				ShiftID:        req.ShiftID,
				EntityType:     "PUMP_ASSIGNMENT",
				EntityID:       pID,
				FieldName:      "pump_attendant_" + pID,
				OriginalValue:  existing.AttendantName,
				CorrectedValue: pName,
				Reason:         auditReason,
				User:           req.AssignedBy,
				Timestamp:      now,
			}
			_ = h.store.AddAuditLog(auditLog)
		}

		assignment := db.PumpAssignment{
			ID:            fmt.Sprintf("PA-%s-%s-%d", req.ShiftID, pID, now.UnixNano()),
			ShiftID:       req.ShiftID,
			PumpID:        pID,
			PumpNumber:    pNum,
			AttendantName: pName,
			UserID:        item.UserID,
			ShiftType:     shift.ShiftType,
			ShiftDate:     shift.ShiftDate,
			AssignedBy:    req.AssignedBy,
			AssignedAt:    now,
			Status:        "ACTIVE",
		}
		newAssignments = append(newAssignments, assignment)
	}

	if len(newAssignments) == 0 {
		SendError(w, http.StatusBadRequest, "NO_ASSIGNMENTS_PROVIDED", "At least one pump assignment with an attendant name is required")
		return
	}

	if err := h.store.SavePumpAssignments(req.ShiftID, newAssignments); err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", "Failed to save pump assignments")
		return
	}

	// Fetch updated active assignments list
	updatedAssignments, _ := h.store.GetPumpAssignments(req.ShiftID)

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"message":          "Pump assignments updated successfully",
		"shift_id":         req.ShiftID,
		"pump_assignments": updatedAssignments,
	})
}
