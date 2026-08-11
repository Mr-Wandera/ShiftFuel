package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
)

func TestPhase6OwnerDashboard(t *testing.T) {
	cfg := &config.Config{
		StationName: "Downtown Fuel Station #1",
	}
	memStore := db.NewMemoryStore()
	router := NewRouter(cfg, memStore)

	// Step 1: Test Initial State with Pre-seeded Active Morning Shift
	reqInit := httptest.NewRequest("GET", "/api/v1/owner/dashboard", nil)
	recInit := httptest.NewRecorder()
	router.ServeHTTP(recInit, reqInit)

	if recInit.Code != http.StatusOK {
		t.Fatalf("Expected 200 OK for initial dashboard, got %d: %s", recInit.Code, recInit.Body.String())
	}

	var initResp struct {
		Data OwnerDashboardResponse `json:"data"`
	}
	if err := json.Unmarshal(recInit.Body.Bytes(), &initResp); err != nil {
		t.Fatalf("Failed to parse initial dashboard JSON: %v", err)
	}

	if initResp.Data.MorningShift == nil {
		t.Fatalf("Expected seeded MorningShift in initial state")
	}
	morningShiftID := initResp.Data.MorningShift.ID

	// Verify Initial Shift Status label for open morning shift
	foundOpenLabel := false
	for _, statusItem := range initResp.Data.ShiftStatuses {
		if statusItem.Label == "⚪ OPEN" {
			foundOpenLabel = true
			break
		}
	}
	if !foundOpenLabel {
		t.Errorf("Expected shift status label '⚪ OPEN' in initial state, got %v", initResp.Data.ShiftStatuses)
	}

	// Step 2: Record Morning Shift Credit Transaction
	crBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":           morningShiftID,
		"credit_reference":   "CR-LOGISTICS-101",
		"customer_name":      "Express Logistics Ltd",
		"truck_registration": "KDA 123X",
		"pump_id":            "Pump 1",
		"fuel_type":          "Diesel",
		"quantity_litres":    100.0,
		"unit_price":         1.72,
	})
	reqCr := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(crBody))
	reqCr.Header.Set("Content-Type", "application/json")
	recCr := httptest.NewRecorder()
	router.ServeHTTP(recCr, reqCr)
	if recCr.Code != http.StatusCreated {
		t.Fatalf("Failed to record credit transaction: %d: %s", recCr.Code, recCr.Body.String())
	}

	// Record Morning Shift Expense
	expBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":       morningShiftID,
		"category":       "GENSET_FUEL",
		"amount":         25.0,
		"description":    "Generator backup diesel",
		"receipt_number": "REC-001",
		"recorded_by":    "Bob Supervisor",
		"status":         "APPROVED",
	})
	reqExp := httptest.NewRequest("POST", "/api/v1/expenses", bytes.NewBuffer(expBody))
	reqExp.Header.Set("Content-Type", "application/json")
	recExp := httptest.NewRecorder()
	router.ServeHTTP(recExp, reqExp)
	if recExp.Code != http.StatusCreated {
		t.Fatalf("Failed to record expense: %d: %s", recExp.Code, recExp.Body.String())
	}

	// Close Morning Shift with BALANCED status
	// Fuel sales: Super 100 L @ 1.85 = 185; Diesel 100 L @ 1.72 = 172. Total Expected Fuel = 357.0
	// Credit = 172. Expenses = 25. Net Expected Cash = 357 - 172 - 25 = 160.0
	// Cash collected = 160.0 => Variance = 0 (BALANCED)
	closeMorningBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": morningShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 125450.0,
				"closing_reading": 125550.0, // 100 L = 185.0
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 89320.0,
				"closing_reading": 89420.0, // 100 L = 172.0
			},
			{
				"pump_id":         "Pump 2",
				"nozzle_name":     "Super Unleaded #2",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 210140.0,
				"closing_reading": 210140.0, // 0 L = 0
			},
			{
				"pump_id":         "Pump 2",
				"nozzle_name":     "Diesel #2",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 142800.0,
				"closing_reading": 142800.0, // 0 L = 0
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         160.0,
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	})

	reqCloseMorning := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeMorningBody))
	reqCloseMorning.Header.Set("Content-Type", "application/json")
	recCloseMorning := httptest.NewRecorder()
	router.ServeHTTP(recCloseMorning, reqCloseMorning)

	if recCloseMorning.Code != http.StatusOK {
		t.Fatalf("Failed to close Morning shift: %d: %s", recCloseMorning.Code, recCloseMorning.Body.String())
	}

	// Approve & Lock Morning Shift
	apprMorning, _ := json.Marshal(map[string]interface{}{
		"shift_id": morningShiftID,
		"action":   "APPROVE",
	})
	reqApprMorning := httptest.NewRequest("POST", "/api/v1/shifts/approve", bytes.NewBuffer(apprMorning))
	reqApprMorning.Header.Set("Content-Type", "application/json")
	recApprMorning := httptest.NewRecorder()
	router.ServeHTTP(recApprMorning, reqApprMorning)

	// Step 3: Open Evening Shift (Inheriting closing meters 125550.0, 89420.0, 210140.0, 142800.0)
	openEveningBody, _ := json.Marshal(map[string]interface{}{
		"shift_type":      "EVENING",
		"attendant_name":  "Charlie Attendant",
		"supervisor_name": "Bob Supervisor",
		"station_id":      "STATION-01",
	})

	reqOpenEvening := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(openEveningBody))
	reqOpenEvening.Header.Set("Content-Type", "application/json")
	recOpenEvening := httptest.NewRecorder()
	router.ServeHTTP(recOpenEvening, reqOpenEvening)

	if recOpenEvening.Code != http.StatusCreated {
		t.Fatalf("Failed to open Evening shift: %d: %s", recOpenEvening.Code, recOpenEvening.Body.String())
	}

	var openEveningResp struct {
		Data struct {
			Shift db.Shift `json:"shift"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recOpenEvening.Body.Bytes(), &openEveningResp)
	eveningShiftID := openEveningResp.Data.Shift.ID

	// Close Evening Shift with a SHORTAGE variance of -50.0
	// Super 100 L @ 1.85 = 185; Diesel 100 L @ 1.72 = 172. Total Expected Fuel = 357.0
	// Net Expected Cash = 357. Cash collected = 307.0 => Shortage = -50.0
	closeEveningBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": eveningShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 125550.0,
				"closing_reading": 125650.0, // 100 L
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 89420.0,
				"closing_reading": 89520.0, // 100 L
			},
			{
				"pump_id":         "Pump 2",
				"nozzle_name":     "Super Unleaded #2",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 210140.0,
				"closing_reading": 210140.0, // 0 L
			},
			{
				"pump_id":         "Pump 2",
				"nozzle_name":     "Diesel #2",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 142800.0,
				"closing_reading": 142800.0, // 0 L
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         307.0,
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	})

	reqCloseEvening := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeEveningBody))
	reqCloseEvening.Header.Set("Content-Type", "application/json")
	recCloseEvening := httptest.NewRecorder()
	router.ServeHTTP(recCloseEvening, reqCloseEvening)

	if recCloseEvening.Code != http.StatusOK {
		t.Fatalf("Failed to close Evening shift: %d: %s", recCloseEvening.Code, recCloseEvening.Body.String())
	}

	// Step 4: Verify Owner Dashboard Aggregations against DB records
	reqDash := httptest.NewRequest("GET", "/api/v1/owner/dashboard", nil)
	recDash := httptest.NewRecorder()
	router.ServeHTTP(recDash, reqDash)

	if recDash.Code != http.StatusOK {
		t.Fatalf("Failed to fetch Owner Dashboard: %d: %s", recDash.Code, recDash.Body.String())
	}

	var dashResp struct {
		Data OwnerDashboardResponse `json:"data"`
	}
	_ = json.Unmarshal(recDash.Body.Bytes(), &dashResp)
	dash := dashResp.Data

	// Verify Morning & Evening Shifts presence
	if dash.MorningShift == nil {
		t.Errorf("Expected MorningShift in owner dashboard response, got nil")
	} else if dash.MorningShift.ID != morningShiftID {
		t.Errorf("Expected MorningShift ID %s, got %s", morningShiftID, dash.MorningShift.ID)
	}

	if dash.EveningShift == nil {
		t.Errorf("Expected EveningShift in owner dashboard response, got nil")
	} else if dash.EveningShift.ID != eveningShiftID {
		t.Errorf("Expected EveningShift ID %s, got %s", eveningShiftID, dash.EveningShift.ID)
	}

	// Verify Today's Metrics:
	// Total fuel sold: 200 L morning + 200 L evening = 400 L
	if dash.TotalFuelSoldLitres != 400.0 {
		t.Errorf("Expected TotalFuelSoldLitres 400.0, got %.2f", dash.TotalFuelSoldLitres)
	}

	// Total fuel sales amount: 357.0 + 357.0 = 714.0
	if dash.TotalSalesAmount != 714.0 {
		t.Errorf("Expected TotalSalesAmount 714.0, got %.2f", dash.TotalSalesAmount)
	}

	// Total collections: 160.0 + 307.0 = 467.0
	if dash.TotalCollections != 467.0 {
		t.Errorf("Expected TotalCollections 467.0, got %.2f", dash.TotalCollections)
	}

	// Total credit: 172.0
	if dash.TotalCredit != 172.0 {
		t.Errorf("Expected TotalCredit 172.0, got %.2f", dash.TotalCredit)
	}

	// Approved expenses: 25.0
	if dash.ApprovedExpenses != 25.0 {
		t.Errorf("Expected ApprovedExpenses 25.0, got %.2f", dash.ApprovedExpenses)
	}

	// Current variance: Morning (0.0) + Evening (-50.0) = -50.0
	if dash.CurrentVariance != -50.0 {
		t.Errorf("Expected CurrentVariance -50.0, got %.2f", dash.CurrentVariance)
	}

	// Verify Credit Summary
	if len(dash.CreditSummary.RecentTransactions) == 0 {
		t.Errorf("Expected credit transactions in CreditSummary, got none")
	} else {
		tx := dash.CreditSummary.RecentTransactions[0]
		if tx.CustomerName != "Express Logistics Ltd" || tx.TruckRegistration != "KDA 123X" {
			t.Errorf("Unexpected credit tx data: %v", tx)
		}
	}

	// Verify Variance History
	if len(dash.VarianceHistory) < 2 {
		t.Errorf("Expected at least 2 entries in VarianceHistory, got %d", len(dash.VarianceHistory))
	}

	// Verify Shift Statuses Labels
	foundBalancedLabel := false
	foundShortLabel := false
	for _, statusItem := range dash.ShiftStatuses {
		if statusItem.Label == "🟢 BALANCED" {
			foundBalancedLabel = true
		}
		if statusItem.Label == "🟡 UNDER REVIEW" || statusItem.Label == "🔴 SHORT" {
			foundShortLabel = true
		}
	}
	if !foundBalancedLabel || !foundShortLabel {
		t.Errorf("Expected status labels 🟢 BALANCED and 🔴 SHORT / 🟡 UNDER REVIEW in %v", dash.ShiftStatuses)
	}

	// Verify Daily Summary Aggregations
	if dash.DailySummary.ShiftCount != 2 {
		t.Errorf("Expected DailySummary ShiftCount 2, got %d", dash.DailySummary.ShiftCount)
	}
	if dash.DailySummary.FinalVariance != -50.0 {
		t.Errorf("Expected DailySummary FinalVariance -50.0, got %.2f", dash.DailySummary.FinalVariance)
	}
}
