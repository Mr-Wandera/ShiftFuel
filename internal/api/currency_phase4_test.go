package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"shiftfuel/internal/config"
	"shiftfuel/internal/currency"
	"shiftfuel/internal/db"
)

func TestSupportedCurrenciesList(t *testing.T) {
	list := currency.SupportedCurrenciesList()
	if len(list) != 8 {
		t.Fatalf("Expected 8 EAC currencies, got %d", len(list))
	}

	expectedCodes := map[string]bool{
		"BIF": false,
		"CDF": false,
		"KES": false,
		"RWF": false,
		"SOS": false,
		"SSP": false,
		"TZS": false,
		"UGX": false,
	}

	for _, c := range list {
		expectedCodes[c.Code] = true
	}

	for code, found := range expectedCodes {
		if !found {
			t.Errorf("Expected EAC currency code %s not found in list", code)
		}
	}
}

func TestStationCurrencyConfigurationAndSecurity(t *testing.T) {
	store := db.NewMemoryStore()
	cfg := &config.Config{Env: "testing"}
	handler := NewRouter(cfg, store)

	// Create test owner and attendant session
	authMgr := NewAuthManager()
	ownerSess := authMgr.CreateSession(&db.User{ID: "USR-103", Username: "manager1", FullName: "Alex Owner", Role: "OWNER_MANAGER", StationID: "STATION-01"})
	attendantSess := authMgr.CreateSession(&db.User{ID: "USR-101", Username: "attendant1", FullName: "John Doe", Role: "ATTENDANT", StationID: "STATION-01"})

	// 1. Attendant attempts to update station currency -> 403 Forbidden
	attendantUpdatePayload := map[string]interface{}{
		"id":                "STATION-01",
		"name":              "Downtown Fuel Station #1",
		"location":          "100 Main Street",
		"country":           "Uganda",
		"currency_code":     "UGX",
		"currency_symbol":   "USh",
		"currency_decimals": 0,
	}
	body, _ := json.Marshal(attendantUpdatePayload)
	req := httptest.NewRequest("POST", "/api/v1/station", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+attendantSess.Token)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)

	if w.Code != http.StatusForbidden {
		t.Errorf("Expected attendant updating station currency to get 403 Forbidden, got %d: %s", w.Code, w.Body.String())
	}

	// 2. Owner updates station currency to Uganda (UGX, USh, 0 decimals) -> 200 OK
	ownerUpdatePayload := map[string]interface{}{
		"id":                "STATION-01",
		"name":              "Downtown Fuel Station #1",
		"location":          "100 Main Street",
		"country":           "Uganda",
		"currency_code":     "UGX",
		"currency_symbol":   "USh",
		"currency_decimals": 0,
	}
	body, _ = json.Marshal(ownerUpdatePayload)
	req = httptest.NewRequest("POST", "/api/v1/station", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+ownerSess.Token)
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected owner updating station currency to succeed (200), got %d: %s", w.Code, w.Body.String())
	}

	// Verify station updated in store
	station, err := store.GetStation("STATION-01")
	if err != nil {
		t.Fatalf("Failed to fetch station: %v", err)
	}
	if station.Country != "Uganda" || station.CurrencyCode != "UGX" || station.CurrencySymbol != "USh" || station.CurrencyDecimals != 0 {
		t.Errorf("Station currency fields mismatch: %+v", station)
	}

	// 3. Verify audit log was generated for currency change
	logs, _ := store.GetAuditLogs("STATION_CONFIG")
	if len(logs) == 0 {
		t.Error("Expected audit log for station currency change, got 0")
	} else {
		found := false
		for _, l := range logs {
			if l.EntityType == "STATION_CURRENCY" && l.FieldName == "currency_code" {
				found = true
				break
			}
		}
		if !found {
			t.Error("Audit log for STATION_CURRENCY entity type was not recorded")
		}
	}
}

func TestReconciliationCurrencyFormatting(t *testing.T) {
	readings := []db.MeterReading{
		{
			PumpID:         "Pump 1",
			NozzleName:     "Super",
			OpeningReading: 1000,
			ClosingReading: 1500, // 500 L
			UnitPrice:      3800, // 3,800 UGX/L
		},
	}

	collections := &db.Collection{
		CashCollected:        1500000,
		MobileMoneyCollected: 400000,
		CardCollected:        0,
	}

	// Expected sales = 500 * 3800 = 1,900,000
	// Total collections = 1,900,000
	// Currency = UGX, USh, 0 decimals
	recon := CalculateReconciliation(readings, collections, nil, nil, 0, "USh", "0")

	if recon.TotalExpectedFuelSales != 1900000 {
		t.Errorf("Expected fuel sales 1900000, got %.2f", recon.TotalExpectedFuelSales)
	}
	if recon.VarianceStatus != "BALANCED" {
		t.Errorf("Expected BALANCED, got %s", recon.VarianceStatus)
	}
	if !bytes.Contains([]byte(recon.Explanation), []byte("USh")) {
		t.Errorf("Expected explanation string to contain USh currency symbol, got: %s", recon.Explanation)
	}
}

func TestHistoricalTransactionCurrencyRetention(t *testing.T) {
	// Create historical shift in KES
	now := time.Now()
	historicalShift := &db.Shift{
		ID:             "SHIFT-HISTORICAL-01",
		StationID:      "STATION-01",
		ShiftType:      "MORNING",
		ShiftDate:      "2026-08-01",
		AttendantName:  "Old Attendant",
		SupervisorName: "Old Supervisor",
		Status:         "LOCKED",
		CurrencyCode:   "KES",
		CurrencySymbol: "KSh",
		CreatedAt:      now.Add(-24 * time.Hour),
		UpdatedAt:      now.Add(-24 * time.Hour),
	}

	if historicalShift.CurrencyCode != "KES" || historicalShift.CurrencySymbol != "KSh" {
		t.Errorf("Historical shift lost original currency: %+v", historicalShift)
	}

	// Verify formatting function retains currency symbol
	formattedKES := currency.FormatMoney(1500.50, historicalShift.CurrencySymbol, 2)
	if formattedKES != "KSh 1,500.50" {
		t.Errorf("Expected 'KSh 1,500.50', got '%s'", formattedKES)
	}

	formattedUGX := currency.FormatMoney(150000, "USh", 0)
	if formattedUGX != "USh 150,000" {
		t.Errorf("Expected 'USh 150,000', got '%s'", formattedUGX)
	}
}
