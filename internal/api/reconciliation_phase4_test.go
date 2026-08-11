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

func TestPhase4ReconciliationEngine(t *testing.T) {
	cfg := config.LoadConfig()

	// ==========================================
	// 1. Example from Prompt: Balanced Shift with Credit
	// ==========================================
	// Opening: 50,221, Closing: 50,721 -> 500 L @ 180/L = KSh 90,000 Expected
	// Cash 50,000 + M-Pesa 35,000 + Card 4,000 + Credit 1,000 = 90,000 Accounted -> BALANCED
	t.Run("Prompt Example - Balanced with Credit", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		// Record credit transaction KSh 1,000
		_ = store.AddCreditTransaction(&db.CreditTransaction{
			ShiftID:        shiftID,
			CustomerName:   "Fleet Alpha",
			FuelType:       "Super Unleaded",
			QuantityLitres: 1000.0 / 180.0,
			UnitPrice:      180.0,
			Amount:         1000.0,
		})

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Super Unleaded #1",
					FuelType:       "Super Unleaded",
					UnitPrice:      180.0,
					OpeningReading: 50221.0,
					ClosingReading: 50721.0, // 500 L sold = KSh 90,000
				},
			},
			"collections": db.Collection{
				CashCollected:        50000.0,
				MobileMoneyCollected: 35000.0,
				CardCollected:        40000.0 - 36000.0, // 4,000
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("Expected 200 OK for shift close, got %d. Body: %s", rr.Code, rr.Body.String())
		}

		var resp APIResponse
		_ = json.NewDecoder(rr.Body).Decode(&resp)
		respData, _ := resp.Data.(map[string]interface{})
		recon, _ := respData["reconciliation"].(map[string]interface{})

		expected, _ := recon["total_expected_fuel_sales"].(float64)
		accounted, _ := recon["total_accounted"].(float64)
		variance, _ := recon["variance"].(float64)
		status, _ := recon["variance_status"].(string)

		if expected != 90000.0 {
			t.Errorf("Expected sales 90000.0, got %.2f", expected)
		}
		if accounted != 90000.0 {
			t.Errorf("Expected accounted 90000.0, got %.2f", accounted)
		}
		if variance != 0.0 {
			t.Errorf("Expected 0.0 variance, got %.2f", variance)
		}
		if status != "BALANCED" {
			t.Errorf("Expected BALANCED status, got %s", status)
		}
	})

	// ==========================================
	// 2. Variance Example: Shortage (SHORT KSh 1,500)
	// ==========================================
	// Expected = 90,000, Accounted = 88,500 -> SHORT 1,500
	t.Run("Shortage Example - SHORT KSh 1,500", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Super Unleaded #1",
					FuelType:       "Super Unleaded",
					UnitPrice:      180.0,
					OpeningReading: 50221.0,
					ClosingReading: 50721.0, // 500 L = 90,000 Expected
				},
			},
			"collections": db.Collection{
				CashCollected:        50000.0,
				MobileMoneyCollected: 34500.0, // Shortage of 1,500
				CardCollected:        40000.0 - 36000.0,
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		var resp APIResponse
		_ = json.NewDecoder(rr.Body).Decode(&resp)
		respData, _ := resp.Data.(map[string]interface{})
		recon, _ := respData["reconciliation"].(map[string]interface{})

		accounted, _ := recon["total_accounted"].(float64)
		variance, _ := recon["variance"].(float64)
		varAmt, _ := recon["variance_amount"].(float64)
		status, _ := recon["variance_status"].(string)

		if accounted != 88500.0 {
			t.Errorf("Expected accounted 88500.0, got %.2f", accounted)
		}
		if variance != -1500.0 {
			t.Errorf("Expected variance -1500.0, got %.2f", variance)
		}
		if varAmt != 1500.0 {
			t.Errorf("Expected absolute variance amount 1500.0, got %.2f", varAmt)
		}
		if status != "SHORT" {
			t.Errorf("Expected SHORT status, got %s", status)
		}
	})

	// ==========================================
	// 3. Overage Example: OVER KSh 1,000
	// ==========================================
	t.Run("Overage Example - OVER KSh 1,000", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Super Unleaded #1",
					FuelType:       "Super Unleaded",
					UnitPrice:      180.0,
					OpeningReading: 50221.0,
					ClosingReading: 50721.0, // 500 L = 90,000 Expected
				},
			},
			"collections": db.Collection{
				CashCollected:        51000.0, // +1,000 cash overage
				MobileMoneyCollected: 36000.0,
				CardCollected:        4000.0,
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		var resp APIResponse
		_ = json.NewDecoder(rr.Body).Decode(&resp)
		respData, _ := resp.Data.(map[string]interface{})
		recon, _ := respData["reconciliation"].(map[string]interface{})

		variance, _ := recon["variance"].(float64)
		status, _ := recon["variance_status"].(string)

		if variance != 1000.0 {
			t.Errorf("Expected variance +1000.0, got %.2f", variance)
		}
		if status != "OVER" {
			t.Errorf("Expected OVER status, got %s", status)
		}
	})

	// ==========================================
	// 4. Edge Case: Zero Sales
	// ==========================================
	t.Run("Zero Sales", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Super Unleaded #1",
					FuelType:       "Super Unleaded",
					UnitPrice:      180.0,
					OpeningReading: 50000.0,
					ClosingReading: 50000.0, // 0 L sold
				},
			},
			"collections": db.Collection{
				CashCollected:        0.0,
				MobileMoneyCollected: 0.0,
				CardCollected:        0.0,
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		var resp APIResponse
		_ = json.NewDecoder(rr.Body).Decode(&resp)
		respData, _ := resp.Data.(map[string]interface{})
		recon, _ := respData["reconciliation"].(map[string]interface{})

		expected, _ := recon["total_expected_fuel_sales"].(float64)
		status, _ := recon["variance_status"].(string)

		if expected != 0.0 {
			t.Errorf("Expected 0.0 sales, got %.2f", expected)
		}
		if status != "BALANCED" {
			t.Errorf("Expected BALANCED status for zero sales, got %s", status)
		}
	})

	// ==========================================
	// 5. Edge Case: Credit-Only Sales
	// ==========================================
	t.Run("Credit Only Sales", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		_ = store.AddCreditTransaction(&db.CreditTransaction{
			ShiftID:        shiftID,
			CustomerName:   "Transporters Ltd",
			FuelType:       "Diesel",
			QuantityLitres: 500.0,
			UnitPrice:      180.0,
			Amount:         90000.0,
		})

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Diesel #1",
					FuelType:       "Diesel",
					UnitPrice:      180.0,
					OpeningReading: 10000.0,
					ClosingReading: 10500.0, // 500 L = 90,000 Expected
				},
			},
			"collections": db.Collection{
				CashCollected:        0.0,
				MobileMoneyCollected: 0.0,
				CardCollected:        0.0,
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		var resp APIResponse
		_ = json.NewDecoder(rr.Body).Decode(&resp)
		respData, _ := resp.Data.(map[string]interface{})
		recon, _ := respData["reconciliation"].(map[string]interface{})

		status, _ := recon["variance_status"].(string)
		credit, _ := recon["total_credit_sales"].(float64)

		if credit != 90000.0 {
			t.Errorf("Expected total credit sales 90000.0, got %.2f", credit)
		}
		if status != "BALANCED" {
			t.Errorf("CRITICAL: Credit-only sale must NOT appear as cash shortage. Expected BALANCED, got %s", status)
		}
	})

	// ==========================================
	// 6. Edge Case: Invalid Meter Reading (Closing < Opening)
	// ==========================================
	t.Run("Invalid Meter Reading Prevention", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					PumpID:         "Pump 1",
					NozzleName:     "Diesel #1",
					FuelType:       "Diesel",
					UnitPrice:      180.0,
					OpeningReading: 50000.0,
					ClosingReading: 49000.0, // Invalid: Closing < Opening
				},
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusBadRequest {
			t.Errorf("Expected 400 Bad Request for closing reading < opening reading, got %d", rr.Code)
		}
	})

	// ==========================================
	// 7. Edge Case: Re-closing / Modifying Locked Shift
	// ==========================================
	t.Run("Locked Shift Re-closing Prevention", func(t *testing.T) {
		store := db.NewMemoryStore()
		router := NewRouter(cfg, store)

		activeShift, _ := store.GetActiveShift()
		shiftID := activeShift.ID

		// Lock the shift
		_ = store.UpdateShift(&db.Shift{
			ID:     shiftID,
			Status: "LOCKED",
		})

		closePayload := map[string]interface{}{
			"shift_id": shiftID,
			"closing_readings": []db.MeterReading{
				{
					ShiftID:        shiftID,
					OpeningReading: 50000.0,
					ClosingReading: 50500.0,
				},
			},
		}

		body, _ := json.Marshal(closePayload)
		req := httptest.NewRequest("POST", "/api/v1/shifts/close", bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)

		if rr.Code != http.StatusBadRequest {
			t.Errorf("Expected 400 Bad Request when attempting to modify a locked shift, got %d", rr.Code)
		}
	})
}
