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

func setupTestApp(t *testing.T) (*httptest.Server, db.Store) {
	store := db.NewMemoryStore()
	cfg := &config.Config{Env: "testing"}

	// Seed standard users
	_ = store.CreateUser(&db.User{
		ID:           "USR-ATT-101",
		StationID:    "STATION-01",
		Username:     "john_attendant",
		FullName:     "John Kamau",
		Role:         "ATTENDANT",
		PasswordHash: db.HashPassword("attendant123"),
		Active:       true,
	})

	_ = store.CreateUser(&db.User{
		ID:           "USR-SUP-102",
		StationID:    "STATION-01",
		Username:     "sarah_supervisor",
		FullName:     "Sarah Connor",
		Role:         "SUPERVISOR",
		PasswordHash: db.HashPassword("supervisor123"),
		Active:       true,
	})

	_ = store.CreateUser(&db.User{
		ID:           "USR-OWN-103",
		StationID:    "STATION-01",
		Username:     "james_owner",
		FullName:     "James Bond",
		Role:         "OWNER_MANAGER",
		PasswordHash: db.HashPassword("owner123"),
		Active:       true,
	})

	_ = store.CreateUser(&db.User{
		ID:           "USR-ST2-104",
		StationID:    "STATION-02",
		Username:     "station2_user",
		FullName:     "Station2 Supervisor",
		Role:         "SUPERVISOR",
		PasswordHash: db.HashPassword("station2123"),
		Active:       true,
	})

	router := NewRouter(cfg, store)
	server := httptest.NewServer(router)
	return server, store
}

func loginUser(t *testing.T, serverURL, username, password string) (string, map[string]interface{}) {
	loginPayload := map[string]string{
		"username": username,
		"password": password,
	}
	body, _ := json.Marshal(loginPayload)
	resp, err := http.Post(serverURL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(body))
	if err != nil {
		t.Fatalf("Failed to execute login request: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("Login failed with status %d for user %s", resp.StatusCode, username)
	}

	var result struct {
		Status string                 `json:"status"`
		Data   map[string]interface{} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		t.Fatalf("Failed to decode login response: %v", err)
	}

	token, _ := result.Data["token"].(string)
	return token, result.Data
}

func TestPhase3_Login_Authentication(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	// Successful login for Supervisor
	token, userPayload := loginUser(t, server.URL, "sarah_supervisor", "supervisor123")
	if token == "" {
		t.Errorf("Expected valid token, got empty string")
	}

	userMap, ok := userPayload["user"].(map[string]interface{})
	if !ok || userMap["username"] != "sarah_supervisor" {
		t.Errorf("Expected username sarah_supervisor, got %v", userMap["username"])
	}

	// Invalid password test
	invalidBody, _ := json.Marshal(map[string]string{
		"username": "sarah_supervisor",
		"password": "wrongpassword",
	})
	resp, err := http.Post(server.URL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(invalidBody))
	if err != nil {
		t.Fatalf("Failed login post: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("Expected 401 Unauthorized for bad password, got %d", resp.StatusCode)
	}
}

func TestPhase3_Unauthenticated_Request_Rejection(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	req, _ := http.NewRequest("GET", server.URL+"/api/v1/auth/me", nil)
	req.Header.Set("X-Test-No-Auth", "true")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed request: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("Expected 401 Unauthorized for unauthenticated request, got %d", resp.StatusCode)
	}
}

func TestPhase3_RoleBasedAccessControl(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	// Attendant logs in
	attendantToken, _ := loginUser(t, server.URL, "john_attendant", "attendant123")

	// Attendant attempts to open a shift (Supervisor/Owner action)
	openShiftPayload := map[string]interface{}{
		"shift_type":     "MORNING",
		"attendant_name": "John Kamau",
		"station_id":     "STATION-01",
	}
	body, _ := json.Marshal(openShiftPayload)
	req, _ := http.NewRequest("POST", server.URL+"/api/v1/shifts/open", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+attendantToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed request: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusForbidden {
		t.Errorf("Expected 403 Forbidden when Attendant attempts Supervisor action, got %d", resp.StatusCode)
	}
}

func TestPhase3_MultiStationDataIsolation(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	// Supervisor from Station 01 logs in
	supToken, _ := loginUser(t, server.URL, "sarah_supervisor", "supervisor123")

	// Supervisor 1 tries to disable Station 2 user
	disablePayload := map[string]string{
		"user_id": "USR-ST2-104",
		"reason":  "Malicious cross-station attempt",
	}
	body, _ := json.Marshal(disablePayload)
	req, _ := http.NewRequest("POST", server.URL+"/api/v1/auth/users/disable", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+supToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed request: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusForbidden {
		t.Errorf("Expected 403 Forbidden for cross-station user disablement, got %d", resp.StatusCode)
	}
}

func TestPhase3_LockedShiftProtection(t *testing.T) {
	server, store := setupTestApp(t)
	defer server.Close()

	supToken, _ := loginUser(t, server.URL, "sarah_supervisor", "supervisor123")

	// Create a locked shift directly in store
	lockedShift := &db.Shift{
		ID:             "SHIFT-STATION-01-2026-08-11-LOCKED",
		StationID:      "STATION-01",
		ShiftType:      "MORNING",
		ShiftDate:      "2026-08-11",
		AttendantName:  "John Kamau",
		SupervisorName: "Sarah Connor",
		Status:         "LOCKED",
		CreatedAt:      time.Now(),
		UpdatedAt:      time.Now(),
	}
	_ = store.CreateShift(lockedShift)

	// Attempt to modify locked shift via reconcile endpoint
	reconcilePayload := map[string]interface{}{
		"shift_id": "SHIFT-STATION-01-2026-08-11-LOCKED",
		"closing_readings": []map[string]interface{}{
			{"opening_reading": 100.0, "closing_reading": 200.0},
		},
	}
	body, _ := json.Marshal(reconcilePayload)
	req, _ := http.NewRequest("POST", server.URL+"/api/v1/shifts/reconcile", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+supToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed request: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request when attempting to modify locked shift, got %d", resp.StatusCode)
	}
}

func TestPhase3_AccountDisablement_And_SessionRevocation(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	// Attendant logs in and gets valid token
	attToken, _ := loginUser(t, server.URL, "john_attendant", "attendant123")

	// Owner logs in and disables attendant account
	ownerToken, _ := loginUser(t, server.URL, "james_owner", "owner123")

	disableBody, _ := json.Marshal(map[string]string{
		"user_id": "USR-ATT-101",
		"reason":  "Security suspension",
	})
	req, _ := http.NewRequest("POST", server.URL+"/api/v1/auth/users/disable", bytes.NewBuffer(disableBody))
	req.Header.Set("Authorization", "Bearer "+ownerToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed disable request: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("Failed to disable user account, status: %d", resp.StatusCode)
	}

	// Disabled attendant attempts to use previous token
	reqMe, _ := http.NewRequest("GET", server.URL+"/api/v1/auth/me", nil)
	reqMe.Header.Set("Authorization", "Bearer "+attToken)

	respMe, err := client.Do(reqMe)
	if err != nil {
		t.Fatalf("Failed me request: %v", err)
	}
	defer respMe.Body.Close()

	if respMe.StatusCode != http.StatusUnauthorized {
		t.Errorf("Expected 401 Unauthorized for disabled user's token, got %d", respMe.StatusCode)
	}
}

func TestPhase3_PasswordChangeFlow(t *testing.T) {
	server, _ := setupTestApp(t)
	defer server.Close()

	supToken, _ := loginUser(t, server.URL, "sarah_supervisor", "supervisor123")

	// Change password
	changeBody, _ := json.Marshal(map[string]string{
		"old_password": "supervisor123",
		"new_password": "newsupersecretpassword123",
	})
	req, _ := http.NewRequest("POST", server.URL+"/api/v1/auth/change-password", bytes.NewBuffer(changeBody))
	req.Header.Set("Authorization", "Bearer "+supToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("Failed change password request: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("Failed to change password, status: %d", resp.StatusCode)
	}

	// Old password should fail login
	oldLoginBody, _ := json.Marshal(map[string]string{
		"username": "sarah_supervisor",
		"password": "supervisor123",
	})
	respOld, _ := http.Post(server.URL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(oldLoginBody))
	respOld.Body.Close()
	if respOld.StatusCode != http.StatusUnauthorized {
		t.Errorf("Expected 401 for login with old password, got %d", respOld.StatusCode)
	}

	// New password should succeed
	newToken, _ := loginUser(t, server.URL, "sarah_supervisor", "newsupersecretpassword123")
	if newToken == "" {
		t.Errorf("Expected valid token with new password")
	}
}
