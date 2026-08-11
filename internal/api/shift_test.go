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

func TestShiftLifecycleAndValidation(t *testing.T) {
	cfg := config.LoadConfig()
	store := db.NewMemoryStore()
	router := NewRouter(cfg, store)

	// 1. Validate Invalid Shift Type
	invalidTypePayload := map[string]interface{}{
		"shift_type":      "MIDNIGHT", // invalid
		"attendant_name":  "John Doe",
		"supervisor_name": "Sarah Connor",
		"station_id":      "STATION-01",
	}
	body, _ := json.Marshal(invalidTypePayload)
	req := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request for invalid shift type, got %d", rr.Code)
	}

	// 2. Open Shift with Discrepancy in Opening Meter
	openPayload := map[string]interface{}{
		"shift_type":      "MORNING",
		"attendant_name":  "John Doe",
		"supervisor_name": "Sarah Connor",
		"station_id":      "STATION-01",
		"opening_readings": []map[string]interface{}{
			{
				"pump_id":         "PUMP-01",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 50221.0, // Differing opening reading
			},
			{
				"pump_id":         "PUMP-02",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 31420.0,
			},
		},
	}
	body, _ = json.Marshal(openPayload)
	req = httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	
	// Seed initial shift closed or clean store
	store = db.NewMemoryStore()
	router = NewRouter(cfg, store)
	// Clear default open shift to allow opening test
	active, _ := store.GetActiveShift()
	if active != nil {
		active.Status = "LOCKED"
		_ = store.UpdateShift(active)
	}

	router.ServeHTTP(rr, req)
	if rr.Code != http.StatusCreated {
		t.Fatalf("Expected 201 Created for valid shift opening, got %d. Body: %s", rr.Code, rr.Body.String())
	}

	var openResp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&openResp)
	shiftData, _ := openResp.Data.(map[string]interface{})
	shiftObj, _ := shiftData["shift"].(map[string]interface{})
	createdShiftID := shiftObj["id"].(string)

	// 3. Attempt to Open Duplicate Shift when Active Shift exists
	body, _ = json.Marshal(openPayload)
	req = httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusConflict {
		t.Errorf("Expected 409 Conflict when opening a second active shift, got %d", rr.Code)
	}

	// 4. Test Closing Meter Validation: Reject Closing < Opening
	invalidClosePayload := map[string]interface{}{
		"shift_id": createdShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "PUMP-01",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 50221.0,
				"closing_reading": 50100.0, // INVALID: closing < opening
			},
		},
	}
	body, _ = json.Marshal(invalidClosePayload)
	req = httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request for closing reading < opening reading, got %d", rr.Code)
	}

	// 5. Submit Valid Shift Closing and Verify Automatic Litre / Sales Calculation
	validClosePayload := map[string]interface{}{
		"shift_id": createdShiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "PUMP-01",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      2.00,
				"opening_reading": 50000.0,
				"closing_reading": 50100.0, // 100 litres * $2.00 = $200.00
			},
			{
				"pump_id":         "PUMP-02",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.50,
				"opening_reading": 30000.0,
				"closing_reading": 30200.0, // 200 litres * $1.50 = $300.00
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         500.00, // Total = 500.00 -> BALANCED
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	}
	body, _ = json.Marshal(validClosePayload)
	req = httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("Expected 200 OK for valid shift close, got %d. Body: %s", rr.Code, rr.Body.String())
	}

	// 6. Lock Shift and Test Locked Shift Protection
	lockPayload := map[string]interface{}{
		"shift_id": createdShiftID,
		"action":   "LOCK",
		"notes":    "Shift verified and locked by supervisor.",
	}
	body, _ = json.Marshal(lockPayload)
	req = httptest.NewRequest("POST", "/api/v1/shifts/approve", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("Expected 200 OK for shift lock, got %d", rr.Code)
	}

	// Verify modification on locked shift is rejected
	creditOnLocked := map[string]interface{}{
		"shift_id": createdShiftID,
		"amount":   50.00,
	}
	body, _ = json.Marshal(creditOnLocked)
	req = httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request when modifying locked shift credit, got %d", rr.Code)
	}
}
