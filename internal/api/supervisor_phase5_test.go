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

func TestPhase5SupervisorReviewAndHandover(t *testing.T) {
	cfg := &config.Config{
		StationName: "Downtown Fuel Station #1",
	}
	memStore := db.NewMemoryStore()
	router := NewRouter(cfg, memStore)

	// Clear pre-seeded active shift to test opening shift cleanly
	active, _ := memStore.GetActiveShift()
	if active != nil {
		active.Status = "LOCKED"
		_ = memStore.UpdateShift(active)
	}

	// Step 1: Open Morning Shift
	openBody, _ := json.Marshal(map[string]interface{}{
		"shift_type":      "MORNING",
		"attendant_name":  "Alice Attendant",
		"supervisor_name": "Bob Supervisor",
		"station_id":      "STATION-01",
		"opening_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 1000.0,
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 2000.0,
			},
		},
	})

	reqOpen := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(openBody))
	reqOpen.Header.Set("Content-Type", "application/json")
	recOpen := httptest.NewRecorder()
	router.ServeHTTP(recOpen, reqOpen)

	if recOpen.Code != http.StatusCreated {
		t.Fatalf("Failed to open shift: expected 201, got %d: %s", recOpen.Code, recOpen.Body.String())
	}

	var openResp struct {
		Data struct {
			Shift db.Shift `json:"shift"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recOpen.Body.Bytes(), &openResp)
	shiftID := openResp.Data.Shift.ID

	// Step 2: Add Credit fuel transaction
	crBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":          shiftID,
		"credit_reference":  "CR-TEST-501",
		"customer_name":     "Express Logistics Ltd",
		"truck_registration": "KDA 123X",
		"pump_id":           "Pump 1",
		"fuel_type":         "Diesel",
		"quantity_litres":   100.0,
		"unit_price":        1.72,
	})
	reqCr := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(crBody))
	reqCr.Header.Set("Content-Type", "application/json")
	recCr := httptest.NewRecorder()
	router.ServeHTTP(recCr, reqCr)
	if recCr.Code != http.StatusCreated {
		t.Fatalf("Failed to add credit transaction: %d: %s", recCr.Code, recCr.Body.String())
	}

	// Step 3: Close shift with a SHORTAGE variance ($1.85 * 100 = 185; $1.72 * 100 = 172 => total sales = 357. Credit = 172 => net expected cash = 185. Actual cash collected = 100 => Shortage = -85)
	closeBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": shiftID,
		"closing_readings": []map[string]interface{}{
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Super Unleaded #1",
				"fuel_type":       "Super Unleaded",
				"unit_price":      1.85,
				"opening_reading": 1000.0,
				"closing_reading": 1100.0, // 100 L = $185.00
			},
			{
				"pump_id":         "Pump 1",
				"nozzle_name":     "Diesel #1",
				"fuel_type":       "Diesel",
				"unit_price":      1.72,
				"opening_reading": 2000.0,
				"closing_reading": 2100.0, // 100 L = $172.00
			},
		},
		"collections": map[string]interface{}{
			"cash_collected":         100.00, // Shortage of -85.00
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	})

	reqClose := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeBody))
	reqClose.Header.Set("Content-Type", "application/json")
	recClose := httptest.NewRecorder()
	router.ServeHTTP(recClose, reqClose)

	if recClose.Code != http.StatusOK {
		t.Fatalf("Failed to close shift: expected 200, got %d: %s", recClose.Code, recClose.Body.String())
	}

	var closeResp struct {
		Data struct {
			Shift          db.Shift `json:"shift"`
			Reconciliation struct {
				Variance       float64 `json:"variance"`
				VarianceStatus string  `json:"variance_status"`
			} `json:"reconciliation"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recClose.Body.Bytes(), &closeResp)

	if closeResp.Data.Reconciliation.VarianceStatus != "SHORT" {
		t.Errorf("Expected variance status SHORT, got %s", closeResp.Data.Reconciliation.VarianceStatus)
	}
	if closeResp.Data.Shift.Status != "UNDER_REVIEW" {
		t.Errorf("Expected shift status UNDER_REVIEW due to shortage, got %s", closeResp.Data.Shift.Status)
	}

	// Step 4: Supervisor Review & Investigation
	invBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":         shiftID,
		"investigated_by":  "Bob Supervisor",
		"root_cause":       "Attendant unrecorded $85 cash drawer drop",
		"action_taken":     "Recounted safe box and located $85 drop receipt",
		"recovered_amount": 85.0,
		"resolved":         false,
	})

	reqInv := httptest.NewRequest("POST", "/api/v1/shifts/investigate", bytes.NewBuffer(invBody))
	reqInv.Header.Set("Content-Type", "application/json")
	recInv := httptest.NewRecorder()
	router.ServeHTTP(recInv, reqInv)

	if recInv.Code != http.StatusOK {
		t.Fatalf("Failed to record investigation: expected 200, got %d: %s", recInv.Code, recInv.Body.String())
	}

	// Step 5: Supervisor Correction & Audit Trail Creation
	corrBody, _ := json.Marshal(map[string]interface{}{
		"shift_id":     shiftID,
		"corrected_by": "Bob Supervisor",
		"reason":       "Found $85 safe drop receipt in till drawer",
		"collection_correction": map[string]interface{}{
			"cash_collected":         185.00, // Corrected cash collected!
			"card_collected":         0.0,
			"mobile_money_collected": 0.0,
		},
	})

	reqCorr := httptest.NewRequest("POST", "/api/v1/shifts/correct", bytes.NewBuffer(corrBody))
	reqCorr.Header.Set("Content-Type", "application/json")
	recCorr := httptest.NewRecorder()
	router.ServeHTTP(recCorr, reqCorr)

	if recCorr.Code != http.StatusOK {
		t.Fatalf("Failed to correct shift: expected 200, got %d: %s", recCorr.Code, recCorr.Body.String())
	}

	var corrResp struct {
		Data struct {
			Shift          db.Shift `json:"shift"`
			Reconciliation struct {
				Variance       float64 `json:"variance"`
				VarianceStatus string  `json:"variance_status"`
				Status         string  `json:"status"`
			} `json:"reconciliation"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recCorr.Body.Bytes(), &corrResp)

	if corrResp.Data.Reconciliation.VarianceStatus != "BALANCED" {
		t.Errorf("Expected variance status BALANCED after correction, got %s (variance: %.2f)", corrResp.Data.Reconciliation.VarianceStatus, corrResp.Data.Reconciliation.Variance)
	}

	// Verify Audit Trail
	reqAudit := httptest.NewRequest("GET", "/api/v1/shifts/audit-logs?shift_id="+shiftID, nil)
	recAudit := httptest.NewRecorder()
	router.ServeHTTP(recAudit, reqAudit)

	if recAudit.Code != http.StatusOK {
		t.Fatalf("Failed to fetch audit logs: expected 200, got %d", recAudit.Code)
	}

	var auditResp struct {
		Data []db.AuditLog `json:"data"`
	}
	_ = json.Unmarshal(recAudit.Body.Bytes(), &auditResp)

	if len(auditResp.Data) == 0 {
		t.Errorf("Expected audit log entries for correction, got none")
	} else {
		foundCashCorrection := false
		for _, log := range auditResp.Data {
			if log.FieldName == "cash_collected" && log.OriginalValue == "100.00" && log.CorrectedValue == "185.00" {
				foundCashCorrection = true
				if log.User != "Bob Supervisor" {
					t.Errorf("Expected audit log user Bob Supervisor, got %s", log.User)
				}
				if log.Reason != "Found $85 safe drop receipt in till drawer" {
					t.Errorf("Expected audit log reason, got %s", log.Reason)
				}
			}
		}
		if !foundCashCorrection {
			t.Errorf("Cash collection audit log entry not found in %v", auditResp.Data)
		}
	}

	// Step 6: Approval
	apprBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": shiftID,
		"action":   "APPROVE",
		"notes":    "Shift reconciled and verified by supervisor",
	})
	reqAppr := httptest.NewRequest("POST", "/api/v1/shifts/approve", bytes.NewBuffer(apprBody))
	reqAppr.Header.Set("Content-Type", "application/json")
	recAppr := httptest.NewRecorder()
	router.ServeHTTP(recAppr, reqAppr)

	if recAppr.Code != http.StatusOK {
		t.Fatalf("Failed to approve shift: expected 200, got %d: %s", recAppr.Code, recAppr.Body.String())
	}

	// Step 7: Locking & Locked-Shift Protection
	lockBody, _ := json.Marshal(map[string]interface{}{
		"shift_id": shiftID,
		"action":   "LOCK",
		"notes":    "Locked for end-of-day auditing",
	})
	reqLock := httptest.NewRequest("POST", "/api/v1/shifts/approve", bytes.NewBuffer(lockBody))
	reqLock.Header.Set("Content-Type", "application/json")
	recLock := httptest.NewRecorder()
	router.ServeHTTP(recLock, reqLock)

	if recLock.Code != http.StatusOK {
		t.Fatalf("Failed to lock shift: expected 200, got %d: %s", recLock.Code, recLock.Body.String())
	}

	// Test Locked-Shift Protection: normal close attempt should fail
	reqCloseLocked := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(closeBody))
	reqCloseLocked.Header.Set("Content-Type", "application/json")
	recCloseLocked := httptest.NewRecorder()
	router.ServeHTTP(recCloseLocked, reqCloseLocked)

	if recCloseLocked.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request when modifying locked shift, got %d", recCloseLocked.Code)
	}

	// Step 8: Handover Summary
	reqHandover := httptest.NewRequest("GET", "/api/v1/shifts/handover?shift_id="+shiftID, nil)
	recHandover := httptest.NewRecorder()
	router.ServeHTTP(recHandover, reqHandover)

	if recHandover.Code != http.StatusOK {
		t.Fatalf("Failed to fetch handover summary: expected 200, got %d: %s", recHandover.Code, recHandover.Body.String())
	}

	var handoverResp struct {
		Data struct {
			ApprovalStatus   string             `json:"approval_status"`
			ExpectedNextMeter map[string]float64 `json:"expected_next_meter"`
			ClosingReadings  []db.MeterReading  `json:"closing_readings"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recHandover.Body.Bytes(), &handoverResp)

	if handoverResp.Data.ApprovalStatus != "LOCKED" {
		t.Errorf("Expected handover approval status LOCKED, got %s", handoverResp.Data.ApprovalStatus)
	}

	expectedMeterPump1 := handoverResp.Data.ExpectedNextMeter["Pump 1:Super Unleaded #1"]
	if expectedMeterPump1 != 1100.0 {
		t.Errorf("Expected handover closing meter 1100.0 for Pump 1:Super Unleaded #1, got %.2f", expectedMeterPump1)
	}

	// Step 9: Next-Shift Inherits Previous Closing Meter as Opening Meter
	openNextBody, _ := json.Marshal(map[string]interface{}{
		"shift_type":      "EVENING",
		"attendant_name":  "Charlie Attendant",
		"supervisor_name": "Bob Supervisor",
		"station_id":      "STATION-01",
	})
	reqOpenNext := httptest.NewRequest("POST", "/api/v1/shifts/open", bytes.NewBuffer(openNextBody))
	reqOpenNext.Header.Set("Content-Type", "application/json")
	recOpenNext := httptest.NewRecorder()
	router.ServeHTTP(recOpenNext, reqOpenNext)

	if recOpenNext.Code != http.StatusCreated {
		t.Fatalf("Failed to open next shift: expected 201, got %d: %s", recOpenNext.Code, recOpenNext.Body.String())
	}

	var openNextResp struct {
		Data struct {
			MeterReadings []db.MeterReading `json:"meter_readings"`
		} `json:"data"`
	}
	_ = json.Unmarshal(recOpenNext.Body.Bytes(), &openNextResp)

	foundInheritedMeter := false
	for _, mr := range openNextResp.Data.MeterReadings {
		if mr.PumpID == "Pump 1" && mr.NozzleName == "Super Unleaded #1" && mr.OpeningReading == 1100.0 {
			foundInheritedMeter = true
		}
	}

	if !foundInheritedMeter {
		t.Errorf("Next shift did not inherit previous closing meter 1100.0 for Pump 1. Got readings: %v", openNextResp.Data.MeterReadings)
	}
}
