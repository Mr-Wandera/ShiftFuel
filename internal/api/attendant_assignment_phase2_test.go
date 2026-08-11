package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
)

func setupTestEnvironmentPhase2(t *testing.T) (*db.MemoryStore, http.Handler) {
	memStore := db.NewMemoryStore()
	cfg := &config.Config{
		Env:  "testing",
		Port: 8085,
	}
	router := NewRouter(cfg, memStore)
	return memStore, router
}

func TestPumpAttendantAssignments_Phase2(t *testing.T) {
	memStore, router := setupTestEnvironmentPhase2(t)

	// Create test shift MORNING
	now := time.Now()
	today := now.Format("2006-01-02")
	morningShiftID := "SHIFT-STATION-01-" + today + "-MORNING"

	morningShift := &db.Shift{
		ID:             morningShiftID,
		StationID:      "STATION-01",
		ShiftType:      "MORNING",
		ShiftDate:      today,
		SupervisorName: "Sarah Connor",
		Status:         "OPEN",
		OpeningTime:    now,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	_ = memStore.CreateShift(morningShift)

	// 1. Assign attendant to pumps (John Kamau -> Pump A, David Mwangi -> Pump B)
	t.Run("Assign Attendants to Pumps (Registered and Manual Names)", func(t *testing.T) {
		reqBody := SaveAssignmentsRequest{
			ShiftID:    morningShiftID,
			AssignedBy: "Sarah Connor (Supervisor)",
			Reason:     "Initial Morning Shift Pump Assignment",
			Assignments: []AssignmentItemInput{
				{
					PumpID:        "PUMP-01",
					PumpNumber:    "Pump A",
					AttendantName: "John Kamau",
					UserID:        "USR-101",
				},
				{
					PumpID:        "PUMP-02",
					PumpNumber:    "Pump B",
					AttendantName: "David Mwangi",
				},
			},
		}

		bodyBytes, _ := json.Marshal(reqBody)
		req := httptest.NewRequest("POST", "/api/v1/shifts/assignments", bytes.NewBuffer(bodyBytes))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("Expected status 200 OK, got %d. Body: %s", rr.Code, rr.Body.String())
		}

		var res struct {
			Status string `json:"status"`
			Data   struct {
				PumpAssignments []db.PumpAssignment `json:"pump_assignments"`
			} `json:"data"`
		}
		_ = json.NewDecoder(rr.Body).Decode(&res)

		assignments := res.Data.PumpAssignments
		if len(assignments) != 2 {
			t.Fatalf("Expected 2 assignments, got %d", len(assignments))
		}

		foundJohn := false
		foundDavid := false
		for _, a := range assignments {
			if a.PumpNumber == "Pump A" && a.AttendantName == "John Kamau" && a.Status == "ACTIVE" {
				foundJohn = true
			}
			if a.PumpNumber == "Pump B" && a.AttendantName == "David Mwangi" && a.Status == "ACTIVE" {
				foundDavid = true
			}
		}

		if !foundJohn || !foundDavid {
			t.Errorf("Assignments not saved correctly. Assignments: %+v", assignments)
		}
	})

	// 2. Assign different attendants to Evening shift for same pumps
	eveningShiftID := "SHIFT-STATION-01-" + today + "-EVENING"
	eveningShift := &db.Shift{
		ID:             eveningShiftID,
		StationID:      "STATION-01",
		ShiftType:      "EVENING",
		ShiftDate:      today,
		SupervisorName: "Sarah Connor",
		Status:         "OPEN",
		OpeningTime:    now.Add(12 * time.Hour),
		CreatedAt:      now.Add(12 * time.Hour),
		UpdatedAt:      now.Add(12 * time.Hour),
	}
	_ = memStore.CreateShift(eveningShift)

	t.Run("Assign Different Attendants to Evening Shift", func(t *testing.T) {
		reqBody := SaveAssignmentsRequest{
			ShiftID:    eveningShiftID,
			AssignedBy: "Sarah Connor (Supervisor)",
			Reason:     "Evening Shift Personnel",
			Assignments: []AssignmentItemInput{
				{
					PumpID:        "PUMP-01",
					PumpNumber:    "Pump A",
					AttendantName: "Peter Otieno",
				},
				{
					PumpID:        "PUMP-02",
					PumpNumber:    "Pump B",
					AttendantName: "James Kariuki",
				},
			},
		}

		bodyBytes, _ := json.Marshal(reqBody)
		req := httptest.NewRequest("POST", "/api/v1/shifts/assignments", bytes.NewBuffer(bodyBytes))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("Expected status 200 OK, got %d. Body: %s", rr.Code, rr.Body.String())
		}

		// Retrieve morning vs evening shift assignments and verify they are distinct per shift
		mAssignments, _ := memStore.GetPumpAssignments(morningShiftID)
		eAssignments, _ := memStore.GetPumpAssignments(eveningShiftID)

		var morningPumpAAttendant, eveningPumpAAttendant string
		for _, a := range mAssignments {
			if a.PumpNumber == "Pump A" && a.Status == "ACTIVE" {
				morningPumpAAttendant = a.AttendantName
			}
		}
		for _, a := range eAssignments {
			if a.PumpNumber == "Pump A" && a.Status == "ACTIVE" {
				eveningPumpAAttendant = a.AttendantName
			}
		}

		if morningPumpAAttendant != "John Kamau" {
			t.Errorf("Expected Morning Pump A attendant John Kamau, got %s", morningPumpAAttendant)
		}
		if eveningPumpAAttendant != "Peter Otieno" {
			t.Errorf("Expected Evening Pump A attendant Peter Otieno, got %s", eveningPumpAAttendant)
		}
	})

	// 3. Update existing active assignment and verify duplicate active assignment prevention + audit trail creation
	t.Run("Update Assignment and Verify Audit Trail", func(t *testing.T) {
		// Change Pump A Morning attendant from John Kamau to Samuel Njuguna
		reqBody := SaveAssignmentsRequest{
			ShiftID:    morningShiftID,
			AssignedBy: "Sarah Connor (Supervisor)",
			Reason:     "John Kamau called in sick, replaced by Samuel Njuguna",
			Assignments: []AssignmentItemInput{
				{
					PumpID:        "PUMP-01",
					PumpNumber:    "Pump A",
					AttendantName: "Samuel Njuguna",
				},
			},
		}

		bodyBytes, _ := json.Marshal(reqBody)
		req := httptest.NewRequest("POST", "/api/v1/shifts/assignments", bytes.NewBuffer(bodyBytes))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("Expected status 200 OK, got %d", rr.Code)
		}

		mAssignments, _ := memStore.GetPumpAssignments(morningShiftID)
		activeCount := 0
		var activeAttendant string
		for _, a := range mAssignments {
			if a.PumpNumber == "Pump A" && a.Status == "ACTIVE" {
				activeCount++
				activeAttendant = a.AttendantName
			}
		}

		if activeCount != 1 {
			t.Errorf("Duplicate active assignments detected! Expected 1 active assignment for Pump A, got %d", activeCount)
		}
		if activeAttendant != "Samuel Njuguna" {
			t.Errorf("Expected active attendant Samuel Njuguna, got %s", activeAttendant)
		}

		// Verify audit log entry was generated
		auditLogs, _ := memStore.GetAuditLogs(morningShiftID)
		foundAudit := false
		for _, log := range auditLogs {
			if log.EntityType == "PUMP_ASSIGNMENT" && log.OriginalValue == "John Kamau" && log.CorrectedValue == "Samuel Njuguna" {
				foundAudit = true
				if log.User != "Sarah Connor (Supervisor)" {
					t.Errorf("Expected audit user Sarah Connor (Supervisor), got %s", log.User)
				}
			}
		}
		if !foundAudit {
			t.Errorf("Expected audit log for attendant change not found in audit logs: %+v", auditLogs)
		}
	})

	// 4. Test locked shift modification prevention
	t.Run("Prevent Modification of Locked Shift Assignments", func(t *testing.T) {
		// Lock the morning shift
		morningShift.Status = "LOCKED"
		_ = memStore.UpdateShift(morningShift)

		reqBody := SaveAssignmentsRequest{
			ShiftID:    morningShiftID,
			AssignedBy: "Sarah Connor (Supervisor)",
			Reason:     "Attempt late change on locked shift",
			Assignments: []AssignmentItemInput{
				{
					PumpID:        "PUMP-01",
					PumpNumber:    "Pump A",
					AttendantName: "Unauthorized Person",
				},
			},
		}

		bodyBytes, _ := json.Marshal(reqBody)
		req := httptest.NewRequest("POST", "/api/v1/shifts/assignments", bytes.NewBuffer(bodyBytes))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()

		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusBadRequest && rr.Code != http.StatusConflict {
			t.Errorf("Expected status 400 or 409 when editing locked shift, got %d. Body: %s", rr.Code, rr.Body.String())
		}
	})

	// 5. Test retrieval of pump assignments endpoint
	t.Run("GET /api/v1/shifts/assignments Retrieval", func(t *testing.T) {
		req := httptest.NewRequest("GET", "/api/v1/shifts/assignments?shift_id="+eveningShiftID, nil)
		rr := httptest.NewRecorder()

		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("Expected status 200 OK, got %d", rr.Code)
		}

		var res struct {
			Status string `json:"status"`
			Data   struct {
				ShiftID         string               `json:"shift_id"`
				PumpAssignments []db.PumpAssignment `json:"assignments"`
			} `json:"data"`
		}
		_ = json.NewDecoder(rr.Body).Decode(&res)

		if len(res.Data.PumpAssignments) != 2 {
			t.Errorf("Expected 2 evening assignments, got %d", len(res.Data.PumpAssignments))
		}
	})
}
