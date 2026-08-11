package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
)

func TestPhase7ProductionHardeningE2EWorkflow(t *testing.T) {
	cfg := &config.Config{
		Env:         "testing",
		StationName: "E2E Hardened Station #1",
	}
	memStore := db.NewMemoryStore()
	router := NewRouter(cfg, memStore)

	// ==========================================
	// 1. STATION & CONFIGURATION SETUP
	// ==========================================
	stationBody, _ := json.Marshal(map[string]interface{}{
		"id":          "STATION-E2E-01",
		"name":        "Nairobi Central Fuel Station",
		"location":    "Mombasa Road, Nairobi",
		"operating_hours": "24 Hours",
	})
	reqStation := httptest.NewRequest("POST", "/api/v1/station", bytes.NewBuffer(stationBody))
	reqStation.Header.Set("Content-Type", "application/json")
	recStation := httptest.NewRecorder()
	router.ServeHTTP(recStation, reqStation)
	if recStation.Code != http.StatusCreated && recStation.Code != http.StatusOK {
		t.Fatalf("Failed station setup: %d: %s", recStation.Code, recStation.Body.String())
	}

	// ==========================================
	// 2. USER ROLE PROVISIONING
	// ==========================================
	users := []map[string]string{
		{"id": "usr-owner-1", "username": "david_owner", "full_name": "David Owner", "role": "OWNER_MANAGER", "station_id": "STATION-E2E-01"},
		{"id": "usr-sup-1", "username": "grace_sup", "full_name": "Grace Supervisor", "role": "SUPERVISOR", "station_id": "STATION-E2E-01"},
		{"id": "usr-att-1", "username": "john_att", "full_name": "John Attendant", "role": "ATTENDANT", "station_id": "STATION-E2E-01"},
	}
	for _, u := range users {
		b, _ := json.Marshal(u)
		reqU := httptest.NewRequest("POST", "/api/v1/station/users", bytes.NewBuffer(b))
		reqU.Header.Set("Content-Type", "application/json")
		recU := httptest.NewRecorder()
		router.ServeHTTP(recU, reqU)
		if recU.Code != http.StatusCreated && recU.Code != http.StatusOK {
			t.Fatalf("Failed user creation for %s: %d: %s", u["name"], recU.Code, recU.Body.String())
		}
	}

	// ==========================================
	// 3. PUMP & FUEL CONFIGURATION
	// ==========================================
	fuels := []map[string]interface{}{
		{"name": "Super Unleaded", "fuel_type": "Super Unleaded", "price_per_litre": 185.50},
		{"name": "Diesel", "fuel_type": "Diesel", "price_per_litre": 172.00},
	}
	for _, f := range fuels {
		b, _ := json.Marshal(f)
		reqF := httptest.NewRequest("POST", "/api/v1/station/fuel-types", bytes.NewBuffer(b))
		reqF.Header.Set("Content-Type", "application/json")
		recF := httptest.NewRecorder()
		router.ServeHTTP(recF, reqF)
		if recF.Code != http.StatusCreated && recF.Code != http.StatusOK {
			t.Fatalf("Failed fuel creation: %d: %s", recF.Code, recF.Body.String())
		}
	}

	// ==========================================
	// 4. FETCH OR OPEN MORNING SHIFT
	// ==========================================
	reqActive := httptest.NewRequest("GET", "/api/v1/shifts/active", nil)
	recActive := httptest.NewRecorder()
	router.ServeHTTP(recActive, reqActive)

	var morningShiftID string
	if recActive.Code == http.StatusOK {
		var activeResp struct {
			Data struct {
				Shift db.Shift `json:"shift"`
			} `json:"data"`
		}
		if err := json.Unmarshal(recActive.Body.Bytes(), &activeResp); err == nil && activeResp.Data.Shift.ID != "" {
			morningShiftID = activeResp.Data.Shift.ID
		}
	}

	if morningShiftID == "" {
		openMorningBody, _ := json.Marshal(map[string]interface{}{
			"shift_type":      "MORNING",
			"attendant_name":  "John Attendant",
			"supervisor_name": "Grace Supervisor",
			"station_id":      "STATION-E2E-01",
		})
		reqOpenMorning := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(openMorningBody))
		reqOpenMorning.Header.Set("Content-Type", "application/json")
		recOpenMorning := httptest.NewRecorder()
		router.ServeHTTP(recOpenMorning, reqOpenMorning)
		if recOpenMorning.Code != http.StatusCreated {
			t.Fatalf("Failed to open Morning shift: %d: %s", recOpenMorning.Code, recOpenMorning.Body.String())
		}

		var morningResp struct {
			Data struct {
				Shift db.Shift `json:"shift"`
			} `json:"data"`
		}
		_ = json.Unmarshal(recOpenMorning.Body.Bytes(), &morningResp)
		morningShiftID = morningResp.Data.Shift.ID
	}

	// ==========================================
	// 5. RECORD CREDIT SALES & EXPENSES
	// ==========================================
	creditBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":           morningShiftID,
		"credit_reference":   "CR-E2E-999",
		"customer_name":      "National Transporters Ltd",
		"truck_registration": "KDA 777Z",
		"pump_id":            "Pump 1",
		"fuel_type":          "Diesel",
		"quantity_litres":    200.0,
		"unit_price":         172.00,
	})
	reqCr := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(creditBody))
	reqCr.Header.Set("Content-Type", "application/json")
	recCr := httptest.NewRecorder()
	router.ServeHTTP(recCr, reqCr)
	if recCr.Code != http.StatusCreated {
		t.Fatalf("Failed to record credit transaction: %d: %s", recCr.Code, recCr.Body.String())
	}

	expenseBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":       morningShiftID,
		"category":       "CLEANING",
		"amount":         50.00,
		"description":    "Station forecourt washing supplies",
		"receipt_number": "REC-E2E-01",
		"recorded_by":    "Grace Supervisor",
		"status":         "APPROVED",
	})
	reqExp := httptest.NewRequest("POST", "/api/v1/expenses", bytes.NewBuffer(expenseBody))
	reqExp.Header.Set("Content-Type", "application/json")
	recExp := httptest.NewRecorder()
	router.ServeHTTP(recExp, reqExp)
	if recExp.Code != http.StatusCreated {
		t.Fatalf("Failed to record expense: %d: %s", recExp.Code, recExp.Body.String())
	}

	// ==========================================
	// 6. INVALID METER READING PREVENTION
	// ==========================================
	invalidCloseBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": morningShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      185.50,
				"opening_reading": 1000.0,
				"closing_reading": 900.0, // Invalid: Closing < Opening
			},
		},
		"collections": map[string]interface{}{"cash_collected": 100.0},
	})
	reqInvClose := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(invalidCloseBody))
	reqInvClose.Header.Set("Content-Type", "application/json")
	recInvClose := httptest.NewRecorder()
	router.ServeHTTP(recInvClose, reqInvClose)
	if recInvClose.Code == http.StatusOK {
		t.Fatalf("Expected failure for invalid meter reading, got 200 OK")
	}

	// ==========================================
	// 7. VALID SHIFT CLOSE & RECONCILIATION
	// ==========================================
	// Super Unleaded: 100 L @ 185.50 = 18,550
	// Diesel: 300 L @ 172.00 = 51,600
	// Total Expected Sales = 70,150
	// Credit = 200 L * 172.00 = 34,400
	// Expenses = 50.00
	// Expected Cash = 70,150 - 34,400 - 50 = 35,700
	closeMorningBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": morningShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      185.50,
				"opening_reading": 125450.0,
				"closing_reading": 125550.0, // 100 L
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      172.00,
				"opening_reading": 89320.0,
				"closing_reading": 89620.0, // 300 L
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         35700.0,
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	})
	reqClose := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeMorningBody))
	reqClose.Header.Set("Content-Type", "application/json")
	recClose := httptest.NewRecorder()
	router.ServeHTTP(recClose, reqClose)
	if recClose.Code != http.StatusOK {
		t.Fatalf("Failed to close Morning shift: %d: %s", recClose.Code, recClose.Body.String())
	}

	// ==========================================
	// 8. SUPERVISOR APPROVE & LOCK
	// ==========================================
	approveBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": morningShiftID,
		"action":   "LOCK",
	})
	reqApprove := httptest.NewRequest("POST", "/api/v1/shifts/approve", bytes.NewBuffer(approveBody))
	reqApprove.Header.Set("Content-Type", "application/json")
	recApprove := httptest.NewRecorder()
	router.ServeHTTP(recApprove, reqApprove)
	if recApprove.Code != http.StatusOK {
		t.Fatalf("Failed to approve Morning shift: %d: %s", recApprove.Code, recApprove.Body.String())
	}

	// ==========================================
	// 9. LOCKED SHIFT MODIFICATION PREVENTION
	// ==========================================
	reqReclose := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeMorningBody))
	reqReclose.Header.Set("Content-Type", "application/json")
	recReclose := httptest.NewRecorder()
	router.ServeHTTP(recReclose, reqReclose)
	if recReclose.Code == http.StatusOK {
		t.Fatalf("Expected failure when re-closing a locked shift, got 200 OK")
	}

	// ==========================================
	// 10. OPEN & CLOSE EVENING SHIFT
	// ==========================================
	openEveningBody, _ := json.Marshal(map[string]interface{}{
		"shift_type":      "EVENING",
		"attendant_name":  "John Attendant",
		"supervisor_name": "Grace Supervisor",
		"station_id":      "STATION-E2E-01",
	})
	reqOpenEvening := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(openEveningBody))
	reqOpenEvening.Header.Set("Content-Type", "application/json")
	recOpenEvening := httptest.NewRecorder()
	router.ServeHTTP(recOpenEvening, reqOpenEvening)
	if recOpenEvening.Code != http.StatusCreated {
		t.Fatalf("Failed to open Evening shift: %d: %s", recOpenEvening.Code, recOpenEvening.Body.String())
	}

	var eveningResp struct {
		Data struct {
			Shift db.Shift `json:"shift"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recOpenEvening.Body.Bytes(), &eveningResp)
	eveningShiftID := eveningResp.Data.Shift.ID

	closeEveningBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": eveningShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      185.50,
				"opening_reading": 125550.0,
				"closing_reading": 125650.0, // 100 L
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      172.00,
				"opening_reading": 89620.0,
				"closing_reading": 89720.0, // 100 L
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         35750.0,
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

	// ==========================================
	// 11. OWNER DASHBOARD & DAILY SUMMARY
	// ==========================================
	reqDash := httptest.NewRequest("GET", "/api/v1/owner/dashboard", nil)
	recDash := httptest.NewRecorder()
	router.ServeHTTP(recDash, reqDash)
	if recDash.Code != http.StatusOK {
		t.Fatalf("Failed to retrieve Owner Dashboard: %d: %s", recDash.Code, recDash.Body.String())
	}

	var dashResp struct {
		Data OwnerDashboardResponse `json:"data"`
	}
	_ = json.Unmarshal(recDash.Body.Bytes(), &dashResp)
	dash := dashResp.Data

	if dash.MorningShift == nil || dash.EveningShift == nil {
		t.Fatalf("Expected both MorningShift and EveningShift present in Owner Dashboard")
	}
	if dash.DailySummary.ShiftCount < 2 {
		t.Errorf("Expected DailySummary shift count >= 2, got %d", dash.DailySummary.ShiftCount)
	}

	t.Logf("E2E Hardening Test Passed Successfully. Shifts processed: Morning (%s), Evening (%s)", morningShiftID, eveningShiftID)
}

func TestPhase7ConcurrencyResilience(t *testing.T) {
	cfg := &config.Config{
		Env:         "testing",
		StationName: "Concurrent Test Station",
	}
	memStore := db.NewMemoryStore()
	router := NewRouter(cfg, memStore)

	// Fetch owner dashboard to initialize active shift
	reqDash := httptest.NewRequest("GET", "/api/v1/owner/dashboard", nil)
	recDash := httptest.NewRecorder()
	router.ServeHTTP(recDash, reqDash)
	var dashResp struct {
		Data OwnerDashboardResponse `json:"data"`
	}
	_ = json.Unmarshal(recDash.Body.Bytes(), &dashResp)
	shiftID := dashResp.Data.MorningShift.ID

	// Test concurrent credit transactions on the same shift
	const numGoroutines = 10
	var wg sync.WaitGroup
	wg.Add(numGoroutines)

	for i := 0; i < numGoroutines; i++ {
		go func(index int) {
			defer wg.Done()
			crBody, _ := json.Marshal(map[string]interface{}{
				"shift_id":           shiftID,
				"credit_reference":   fmt.Sprintf("CR-CONCURRENT-%d", index),
				"customer_name":      "Express Logistics Ltd",
				"truck_registration": "KDA 100",
				"pump_id":            "Pump 1",
				"fuel_type":          "Diesel",
				"quantity_litres":    10.0,
				"unit_price":         1.72,
			})
			req := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(crBody))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
		}(i)
	}
	wg.Wait()

	// Verify credit transactions safely created without panic or corruption
	txs, err := memStore.GetCreditTransactions(shiftID)
	if err != nil {
		t.Fatalf("Failed to fetch credit transactions after concurrent execution: %v", err)
	}
	if len(txs) != numGoroutines {
		t.Errorf("Expected %d credit transactions, got %d", numGoroutines, len(txs))
	}
}
