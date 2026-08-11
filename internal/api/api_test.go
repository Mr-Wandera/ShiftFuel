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

func TestHealthEndpoint(t *testing.T) {
	cfg := &config.Config{
		StationName: "Test Station #1",
	}
	memStore := db.NewMemoryStore()
	handler := HandleHealth(cfg, memStore)

	req := httptest.NewRequest("GET", "/api/v1/health", nil)
	rr := httptest.NewRecorder()

	handler.ServeHTTP(rr, req)

	if status := rr.Code; status != http.StatusOK {
		t.Errorf("Health endpoint returned wrong status code: got %v want %v", status, http.StatusOK)
	}

	var resp APIResponse
	if err := json.NewDecoder(rr.Body).Decode(&resp); err != nil {
		t.Fatalf("Failed to decode response: %v", err)
	}

	if resp.Status != StatusSuccess {
		t.Errorf("Expected status 'success', got '%s'", resp.Status)
	}
}

func TestReconciliationCalculation(t *testing.T) {
	readings := []db.MeterReading{
		{
			ID:             "MR-1",
			PumpID:         "Pump 1",
			NozzleName:     "Super Unleaded #1",
			UnitPrice:      2.00,
			OpeningReading: 1000.0,
			ClosingReading: 1100.0, // 100 sold * 2.00 = 200.00
		},
		{
			ID:             "MR-2",
			PumpID:         "Pump 2",
			NozzleName:     "Diesel #1",
			UnitPrice:      1.50,
			OpeningReading: 2000.0,
			ClosingReading: 2200.0, // 200 sold * 1.50 = 300.00
		},
	}

	creditTxs := []db.CreditTransaction{
		{Amount: 50.00},
	}

	expenses := []db.Expense{
		{Amount: 20.00},
	}

	collections := &db.Collection{
		CashCollected:        300.00,
		CardCollected:        100.00,
		MobileMoneyCollected: 30.00, // Total = 430.00
	}

	// Fuel sales = 200 + 300 = 500.00
	// Deductions = 50 (credit) + 20 (expenses) = 70.00
	// Net expected cash = 500 - 70 = 430.00
	// Actual collections = 430.00
	// Variance = 430 - 430 = 0.00 -> BALANCED

	result := CalculateReconciliation(readings, collections, creditTxs, expenses, 0.0)

	if result.TotalExpectedFuelSales != 500.00 {
		t.Errorf("Expected fuel sales 500.00, got %.2f", result.TotalExpectedFuelSales)
	}

	if result.NetExpectedCash != 430.00 {
		t.Errorf("Expected net cash 430.00, got %.2f", result.NetExpectedCash)
	}

	if result.TotalActualCollection != 430.00 {
		t.Errorf("Expected collections 430.00, got %.2f", result.TotalActualCollection)
	}

	if result.VarianceStatus != "BALANCED" {
		t.Errorf("Expected status BALANCED, got %s", result.VarianceStatus)
	}
}

func TestReconciliationShortage(t *testing.T) {
	readings := []db.MeterReading{
		{
			UnitPrice:      2.00,
			OpeningReading: 1000.0,
			ClosingReading: 1100.0, // 200.00
		},
	}

	collections := &db.Collection{
		CashCollected: 180.00, // Expected 200, actual 180 -> Short 20
	}

	result := CalculateReconciliation(readings, collections, nil, nil, 0.0)

	if result.Variance != -20.00 {
		t.Errorf("Expected variance -20.00, got %.2f", result.Variance)
	}

	if result.VarianceStatus != "SHORT" {
		t.Errorf("Expected status SHORT, got %s", result.VarianceStatus)
	}
}

func TestGetShiftsAPI(t *testing.T) {
	cfg := config.LoadConfig()
	store := db.NewMemoryStore()
	router := NewRouter(cfg, store)

	req := httptest.NewRequest("GET", "/api/v1/shifts", nil)
	rr := httptest.NewRecorder()

	router.ServeHTTP(rr, req)

	if status := rr.Code; status != http.StatusOK {
		t.Errorf("GetShifts returned status code %d, want %d", status, http.StatusOK)
	}
}

func TestAddCreditAPI(t *testing.T) {
	cfg := config.LoadConfig()
	store := db.NewMemoryStore()
	router := NewRouter(cfg, store)

	creditPayload := map[string]interface{}{
		"shift_id":        "SHIFT-01",
		"customer_name":   "Metro Bus Ltd",
		"account_number":  "ACC-992",
		"fuel_type":       "Diesel",
		"quantity_litres": 100.0,
		"amount":          172.00,
		"receipt_number":  "REC-8801",
		"approved_by":     "Sarah Connor",
	}

	body, _ := json.Marshal(creditPayload)
	req := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr := httptest.NewRecorder()

	router.ServeHTTP(rr, req)

	if status := rr.Code; status != http.StatusCreated {
		t.Errorf("Add credit returned status %d, want %d", status, http.StatusCreated)
	}
}
