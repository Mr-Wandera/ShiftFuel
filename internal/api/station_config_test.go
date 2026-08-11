package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"shiftfuel/internal/db"
)

func TestStationCreation(t *testing.T) {
	memStore := db.NewMemoryStore()
	handler := NewStationHandler(memStore)

	payload := map[string]string{
		"id":       "STATION-01",
		"name":     "Metro Station Alpha",
		"location": "456 City Center Avenue",
	}
	body, _ := json.Marshal(payload)

	req := httptest.NewRequest("POST", "/api/v1/station", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr := httptest.NewRecorder()

	handler.HandleSaveStation(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("Expected status 200, got %d. Body: %s", rr.Code, rr.Body.String())
	}

	st, err := memStore.GetStation("STATION-01")
	if err != nil {
		t.Fatalf("Failed to fetch created station: %v", err)
	}
	if st.Name != "Metro Station Alpha" {
		t.Errorf("Expected station name 'Metro Station Alpha', got '%s'", st.Name)
	}
}

func TestPumpCreationAndDuplicatePrevention(t *testing.T) {
	memStore := db.NewMemoryStore()
	handler := NewStationHandler(memStore)

	// 1. Create Pump X
	p1Payload := map[string]interface{}{
		"station_id":  "STATION-01",
		"pump_number": "Pump X",
		"active":      true,
	}
	body1, _ := json.Marshal(p1Payload)

	req1 := httptest.NewRequest("POST", "/api/v1/station/pumps", bytes.NewBuffer(body1))
	req1.Header.Set("Content-Type", "application/json")
	rr1 := httptest.NewRecorder()

	handler.HandleCreatePump(rr1, req1)

	if rr1.Code != http.StatusOK {
		t.Fatalf("Expected status 200 for initial pump creation, got %d. Body: %s", rr1.Code, rr1.Body.String())
	}

	// 2. Attempt creating duplicate Pump X (case-insensitive)
	p2Payload := map[string]interface{}{
		"station_id":  "STATION-01",
		"pump_number": "pump x",
		"active":      true,
	}
	body2, _ := json.Marshal(p2Payload)

	req2 := httptest.NewRequest("POST", "/api/v1/station/pumps", bytes.NewBuffer(body2))
	req2.Header.Set("Content-Type", "application/json")
	rr2 := httptest.NewRecorder()

	handler.HandleCreatePump(rr2, req2)

	if rr2.Code != http.StatusBadRequest {
		t.Errorf("Expected status 400 for duplicate pump creation, got %d. Body: %s", rr2.Code, rr2.Body.String())
	}
}

func TestFuelTypeCreationAndPriceValidation(t *testing.T) {
	memStore := db.NewMemoryStore()
	handler := NewStationHandler(memStore)

	// 1. Attempt invalid negative price
	invPayload := map[string]interface{}{
		"station_id":      "STATION-01",
		"name":            "High Octane Unleaded",
		"price_per_litre": -1.50,
	}
	bodyInv, _ := json.Marshal(invPayload)

	reqInv := httptest.NewRequest("POST", "/api/v1/station/fuel-types", bytes.NewBuffer(bodyInv))
	reqInv.Header.Set("Content-Type", "application/json")
	rrInv := httptest.NewRecorder()

	handler.HandleCreateFuelType(rrInv, reqInv)

	if rrInv.Code != http.StatusBadRequest {
		t.Errorf("Expected status 400 for invalid price, got %d", rrInv.Code)
	}

	// 2. Create valid fuel type
	valPayload := map[string]interface{}{
		"station_id":      "STATION-01",
		"name":            "High Octane Unleaded 98",
		"code":            "ULP98",
		"price_per_litre": 2.15,
		"active":          true,
	}
	bodyVal, _ := json.Marshal(valPayload)

	reqVal := httptest.NewRequest("POST", "/api/v1/station/fuel-types", bytes.NewBuffer(bodyVal))
	reqVal.Header.Set("Content-Type", "application/json")
	rrVal := httptest.NewRecorder()

	handler.HandleCreateFuelType(rrVal, reqVal)

	if rrVal.Code != http.StatusOK {
		t.Fatalf("Expected status 200 for valid fuel type, got %d", rrVal.Code)
	}
}

func TestUserRoleValidation(t *testing.T) {
	memStore := db.NewMemoryStore()
	handler := NewStationHandler(memStore)

	// 1. Invalid role
	invalidRolePayload := map[string]interface{}{
		"station_id": "STATION-01",
		"username":   "testuser",
		"full_name":  "Test User",
		"role":       "SUPER_ADMIN_HERO",
		"password":   "secret123",
	}
	body1, _ := json.Marshal(invalidRolePayload)

	req1 := httptest.NewRequest("POST", "/api/v1/station/users", bytes.NewBuffer(body1))
	req1.Header.Set("Content-Type", "application/json")
	rr1 := httptest.NewRecorder()

	handler.HandleCreateUser(rr1, req1)

	if rr1.Code != http.StatusBadRequest {
		t.Errorf("Expected status 400 for invalid role, got %d", rr1.Code)
	}

	// 2. Valid roles
	validRoles := []string{"ATTENDANT", "SUPERVISOR", "OWNER_MANAGER"}
	for _, r := range validRoles {
		uPayload := map[string]interface{}{
			"station_id": "STATION-01",
			"username":   "user_" + r,
			"full_name":  "User " + r,
			"role":       r,
			"password":   "secret123",
		}
		body, _ := json.Marshal(uPayload)

		req := httptest.NewRequest("POST", "/api/v1/station/users", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		handler.HandleCreateUser(rr, req)

		if rr.Code != http.StatusOK {
			t.Errorf("Expected status 200 for valid role '%s', got %d", r, rr.Code)
		}
	}
}

func TestShiftConfiguration(t *testing.T) {
	memStore := db.NewMemoryStore()
	handler := NewStationHandler(memStore)

	// 1. Missing times
	invPayload := map[string]interface{}{
		"station_id":         "STATION-01",
		"morning_start_time": "",
		"morning_end_time":   "18:00",
	}
	bodyInv, _ := json.Marshal(invPayload)

	reqInv := httptest.NewRequest("POST", "/api/v1/station/shift-config", bytes.NewBuffer(bodyInv))
	reqInv.Header.Set("Content-Type", "application/json")
	rrInv := httptest.NewRecorder()

	handler.HandleSaveShiftConfig(rrInv, reqInv)

	if rrInv.Code != http.StatusBadRequest {
		t.Errorf("Expected status 400 for invalid shift config, got %d", rrInv.Code)
	}

	// 2. Valid shift config
	valPayload := map[string]interface{}{
		"station_id":          "STATION-01",
		"morning_start_time": "07:00",
		"morning_end_time":   "19:00",
		"evening_start_time": "19:00",
		"evening_end_time":   "07:00",
	}
	bodyVal, _ := json.Marshal(valPayload)

	reqVal := httptest.NewRequest("POST", "/api/v1/station/shift-config", bytes.NewBuffer(bodyVal))
	reqVal.Header.Set("Content-Type", "application/json")
	rrVal := httptest.NewRecorder()

	handler.HandleSaveShiftConfig(rrVal, reqVal)

	if rrVal.Code != http.StatusOK {
		t.Fatalf("Expected status 200 for valid shift config, got %d", rrVal.Code)
	}

	cfg, err := memStore.GetShiftConfig("STATION-01")
	if err != nil {
		t.Fatalf("Failed to fetch shift config: %v", err)
	}
	if cfg.MorningStartTime != "07:00" || cfg.EveningEndTime != "07:00" {
		t.Errorf("Unexpected shift config times: %+v", cfg)
	}
}
