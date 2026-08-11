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

func TestPhase3CreditAndExpenseManagement(t *testing.T) {
	cfg := &config.Config{Env: "testing"}
	store := db.NewMemoryStore()
	router := NewRouter(cfg, store)

	// Ensure there is an active open shift
	activeShift, _ := store.GetActiveShift()
	if activeShift == nil {
		t.Fatalf("Expected default active shift in memory store")
	}
	shiftID := activeShift.ID

	// ==========================================
	// 1. Credit Creation & Automatic Calculation
	// ==========================================
	// Example from prompt: Truck KDQ 203Q, Company C, Diesel, 500 L, 170/L -> KSh 85,000
	creditPayload := map[string]interface{}{
		"shift_id":           shiftID,
		"credit_reference":   "CR-000104",
		"customer_name":      "Company C",
		"truck_registration": "KDQ 203Q",
		"pump_id":            "Pump 1",
		"fuel_type":          "Diesel",
		"quantity_litres":    500.0,
		"unit_price":         170.0,
		"recorded_by":        "Sarah Connor",
	}

	body, _ := json.Marshal(creditPayload)
	req := httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("Expected 201 Created for credit transaction, got %d. Body: %s", rr.Code, rr.Body.String())
	}

	var creditResp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&creditResp)
	createdTx, _ := creditResp.Data.(map[string]interface{})

	// Verify automatic calculation: 500 * 170 = 85000
	amt, _ := createdTx["amount"].(float64)
	if amt != 85000.0 {
		t.Errorf("Expected automatically calculated total 85000.0, got %.2f", amt)
	}

	ref, _ := createdTx["credit_reference"].(string)
	if ref != "CR-000104" {
		t.Errorf("Expected credit reference CR-000104, got %s", ref)
	}

	// ==========================================
	// 2. Duplicate Reference Prevention
	// ==========================================
	dupCreditPayload := map[string]interface{}{
		"shift_id":           shiftID,
		"credit_reference":   "CR-000104", // duplicate reference
		"customer_name":      "Company C",
		"truck_registration": "KDA 111A",
		"pump_id":            "Pump 2",
		"fuel_type":          "Super Unleaded",
		"quantity_litres":    100.0,
		"unit_price":         180.0,
		"recorded_by":        "Sarah Connor",
	}

	body, _ = json.Marshal(dupCreditPayload)
	req = httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request for duplicate credit reference, got %d", rr.Code)
	}

	// ==========================================
	// 3. Invalid Amounts Prevention (Credit)
	// ==========================================
	invalidCreditPayload := map[string]interface{}{
		"shift_id":        shiftID,
		"customer_name":   "Company C",
		"quantity_litres": -50.0, // Invalid negative litres
		"unit_price":      170.0,
	}

	body, _ = json.Marshal(invalidCreditPayload)
	req = httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request for invalid negative litres, got %d", rr.Code)
	}

	// Add second credit transaction for Company C (200 L * 170 = 34,000)
	creditPayload2 := map[string]interface{}{
		"shift_id":           shiftID,
		"credit_reference":   "CR-000105",
		"customer_name":      "Company C",
		"truck_registration": "KCR 999Z",
		"pump_id":            "Pump 1",
		"fuel_type":          "Diesel",
		"quantity_litres":    200.0,
		"unit_price":         170.0,
		"recorded_by":        "Sarah Connor",
	}
	body, _ = json.Marshal(creditPayload2)
	req = httptest.NewRequest("POST", "/api/v1/credit", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("Expected 201 Created for second credit transaction, got %d", rr.Code)
	}

	// Total credit issued to Company C = 85,000 + 34,000 = 119,000

	// ==========================================
	// 4. Company Credit Account & Balance Check
	// ==========================================
	req = httptest.NewRequest("GET", "/api/v1/credit/companies?customer_name=Company%20C", nil)
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("Expected 200 OK for company account, got %d", rr.Code)
	}

	var compResp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&compResp)
	accData, _ := compResp.Data.(map[string]interface{})

	totalIssued, _ := accData["total_credit_issued"].(float64)
	outstanding, _ := accData["outstanding_balance"].(float64)

	if totalIssued != 119000.0 {
		t.Errorf("Expected total credit issued 119000.0, got %.2f", totalIssued)
	}
	if outstanding != 119000.0 {
		t.Errorf("Expected initial outstanding balance 119000.0, got %.2f", outstanding)
	}

	// ==========================================
	// 5. Partial Credit Payment & Balance Update
	// ==========================================
	paymentPayload := map[string]interface{}{
		"customer_name":  "Company C",
		"amount":         50000.0, // Partial payment of 50,000
		"payment_method": "Bank Transfer",
		"reference":      "BANK-REF-10023",
		"recorded_by":    "Sarah Connor",
	}

	body, _ = json.Marshal(paymentPayload)
	req = httptest.NewRequest("POST", "/api/v1/credit/payments", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("Expected 201 Created for credit payment, got %d. Body: %s", rr.Code, rr.Body.String())
	}

	// Verify updated outstanding balance: 119,000 - 50,000 = 69,000
	req = httptest.NewRequest("GET", "/api/v1/credit/companies?customer_name=Company%20C", nil)
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	var compResp2 APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&compResp2)
	accData2, _ := compResp2.Data.(map[string]interface{})

	totalPaid, _ := accData2["total_payments"].(float64)
	updatedOutstanding, _ := accData2["outstanding_balance"].(float64)

	if totalPaid != 50000.0 {
		t.Errorf("Expected total payments 50000.0, got %.2f", totalPaid)
	}
	if updatedOutstanding != 69000.0 {
		t.Errorf("Expected updated outstanding balance 69000.0, got %.2f", updatedOutstanding)
	}

	// ==========================================
	// 6. Expense Creation, Approval & Rejection
	// ==========================================
	// Create Expense 1: Transport (1500) -> To be APPROVED
	exp1Payload := map[string]interface{}{
		"shift_id":       shiftID,
		"category":       "Transport",
		"description":    "Generator fuel delivery transport",
		"amount":         1500.0,
		"paid_to":        "Driver Mike",
		"receipt_number": "RCPT-TR-01",
		"recorded_by":    "Sarah Connor",
		"status":         "PENDING",
	}

	body, _ = json.Marshal(exp1Payload)
	req = httptest.NewRequest("POST", "/api/v1/expenses", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("Expected 201 Created for expense 1, got %d", rr.Code)
	}

	var exp1Resp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&exp1Resp)
	exp1Obj, _ := exp1Resp.Data.(map[string]interface{})
	exp1ID, _ := exp1Obj["id"].(string)

	// Create Expense 2: Supplies (2000) -> To be REJECTED
	exp2Payload := map[string]interface{}{
		"shift_id":       shiftID,
		"category":       "Supplies",
		"description":    "Unapproved station snacks",
		"amount":         2000.0,
		"paid_to":        "Local Kiosk",
		"receipt_number": "RCPT-SUP-02",
		"recorded_by":    "Sarah Connor",
		"status":         "PENDING",
	}

	body, _ = json.Marshal(exp2Payload)
	req = httptest.NewRequest("POST", "/api/v1/expenses", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	var exp2Resp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&exp2Resp)
	exp2Obj, _ := exp2Resp.Data.(map[string]interface{})
	exp2ID, _ := exp2Obj["id"].(string)

	// Approve Expense 1
	approvePayload := map[string]interface{}{
		"expense_id": exp1ID,
		"status":     "APPROVED",
		"updated_by": "Sarah Connor",
	}
	body, _ = json.Marshal(approvePayload)
	req = httptest.NewRequest("POST", "/api/v1/expenses/status", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Errorf("Expected 200 OK for approving expense 1, got %d", rr.Code)
	}

	// Reject Expense 2
	rejectPayload := map[string]interface{}{
		"expense_id": exp2ID,
		"status":     "REJECTED",
		"updated_by": "Sarah Connor",
	}
	body, _ = json.Marshal(rejectPayload)
	req = httptest.NewRequest("POST", "/api/v1/expenses/status", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Errorf("Expected 200 OK for rejecting expense 2, got %d", rr.Code)
	}

	// ==========================================
	// 7. Verify Shift Association & Reconciliation Filter
	// ==========================================
	// Only APPROVED expense (1500) must participate in shift reconciliation! REJECTED expense (2000) must be excluded!
	req = httptest.NewRequest("GET", "/api/v1/shifts/active", nil)
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	var activeResp APIResponse
	_ = json.NewDecoder(rr.Body).Decode(&activeResp)
	activeData, _ := activeResp.Data.(map[string]interface{})
	recon, _ := activeData["reconciliation"].(map[string]interface{})

	totalExpensesRecon, _ := recon["total_expenses"].(float64)
	if totalExpensesRecon != 1500.0 {
		t.Errorf("CRITICAL RULE VIOLATION: Expected only APPROVED expenses (1500.0) in shift reconciliation, got %.2f", totalExpensesRecon)
	}

	// ==========================================
	// 8. Invalid Expense Amounts
	// ==========================================
	invalidExpPayload := map[string]interface{}{
		"shift_id":    shiftID,
		"category":    "Cleaning",
		"description": "Negative expense test",
		"amount":      -500.0,
	}
	body, _ = json.Marshal(invalidExpPayload)
	req = httptest.NewRequest("POST", "/api/v1/expenses", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	rr = httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Errorf("Expected 400 Bad Request for invalid negative expense amount, got %d", rr.Code)
	}
}
