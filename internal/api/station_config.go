package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"shiftfuel/internal/currency"
	"shiftfuel/internal/db"
)

type StationHandler struct {
	store db.Store
}

func NewStationHandler(store db.Store) *StationHandler {
	return &StationHandler{store: store}
}

// ----------------------------------------------------
// STATION ENDPOINTS
// ----------------------------------------------------

func (h *StationHandler) HandleGetSupportedCurrencies(w http.ResponseWriter, r *http.Request) {
	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"currencies": currency.SupportedCurrenciesList(),
	})
}

func (h *StationHandler) HandleGetStation(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	st, err := h.store.GetStation(stationID)
	if err != nil {
		SendError(w, http.StatusNotFound, "STATION_NOT_FOUND", err.Error())
		return
	}
	if st.Country == "" {
		st.Country = "Kenya"
	}
	if st.CurrencyCode == "" {
		st.CurrencyCode = "KES"
	}
	if st.CurrencySymbol == "" {
		st.CurrencySymbol = "KSh"
	}
	if st.CurrencyDecimals == 0 {
		st.CurrencyDecimals = 2
	}
	SendSuccess(w, http.StatusOK, st)
}

func (h *StationHandler) HandleSaveStation(w http.ResponseWriter, r *http.Request) {
	var req db.Station
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if req.ID == "" {
		req.ID = "STATION-01"
	}
	if strings.TrimSpace(req.Name) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Station name is required")
		return
	}
	if strings.TrimSpace(req.Location) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Station location is required")
		return
	}

	// Resolve currency settings
	curr, ok := currency.GetCurrency(req.CurrencyCode)
	if !ok {
		curr, ok = currency.GetCurrency(req.Country)
	}
	if ok {
		if req.Country == "" {
			req.Country = curr.Country
		}
		if req.CurrencyCode == "" {
			req.CurrencyCode = curr.Code
		}
		if req.CurrencySymbol == "" {
			req.CurrencySymbol = curr.Symbol
		}
		if req.CurrencyDecimals == 0 {
			req.CurrencyDecimals = curr.DefaultDecimals
		}
	} else {
		if req.Country == "" {
			req.Country = "Kenya"
		}
		if req.CurrencyCode == "" {
			req.CurrencyCode = "KES"
		}
		if req.CurrencySymbol == "" {
			req.CurrencySymbol = "KSh"
		}
		if req.CurrencyDecimals == 0 {
			req.CurrencyDecimals = 2
		}
	}

	existing, _ := h.store.GetStation(req.ID)

	if err := h.store.SaveStation(&req); err != nil {
		SendError(w, http.StatusBadRequest, "SAVE_FAILED", err.Error())
		return
	}

	userCtx, _ := GetUserContext(r.Context())
	username := "System Owner"
	if userCtx != nil {
		username = userCtx.Username
	}

	if existing != nil && (existing.CurrencyCode != req.CurrencyCode || existing.Country != req.Country) {
		auditLog := &db.AuditLog{
			ID:             fmt.Sprintf("AUD-CURR-%d", time.Now().UnixNano()),
			ShiftID:        "STATION_CONFIG",
			EntityType:     "STATION_CURRENCY",
			EntityID:       req.ID,
			FieldName:      "currency_code",
			OriginalValue:  fmt.Sprintf("%s (%s - %s)", existing.Country, existing.CurrencyCode, existing.CurrencySymbol),
			CorrectedValue: fmt.Sprintf("%s (%s - %s)", req.Country, req.CurrencyCode, req.CurrencySymbol),
			Reason:         fmt.Sprintf("Station currency updated by %s", username),
			User:           username,
			Timestamp:      time.Now(),
		}
		_ = h.store.AddAuditLog(auditLog)
	}

	SendSuccess(w, http.StatusOK, req)
}

// ----------------------------------------------------
// USERS ENDPOINTS
// ----------------------------------------------------

func (h *StationHandler) HandleGetUsers(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("station_id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	users, err := h.store.GetUsers(stationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "FETCH_ERROR", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, users)
}

func (h *StationHandler) HandleCreateUser(w http.ResponseWriter, r *http.Request) {
	var req struct {
		StationID string `json:"station_id"`
		Username  string `json:"username"`
		FullName  string `json:"full_name"`
		Role      string `json:"role"`
		Password  string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}

	if strings.TrimSpace(req.Username) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Username is required")
		return
	}
	if strings.TrimSpace(req.FullName) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Full name is required")
		return
	}
	role := strings.ToUpper(strings.TrimSpace(req.Role))
	if role != "ATTENDANT" && role != "SUPERVISOR" && role != "OWNER_MANAGER" && role != "MANAGER" {
		SendError(w, http.StatusBadRequest, "INVALID_ROLE", "Invalid user role. Must be ATTENDANT, SUPERVISOR, or OWNER_MANAGER")
		return
	}

	if req.StationID == "" {
		req.StationID = "STATION-01"
	}
	pass := req.Password
	if pass == "" {
		pass = "password123"
	}

	u := &db.User{
		StationID:    req.StationID,
		Username:     req.Username,
		FullName:     req.FullName,
		Role:         role,
		PasswordHash: db.HashPassword(pass),
	}

	if err := h.store.CreateUser(u); err != nil {
		SendError(w, http.StatusBadRequest, "CREATE_USER_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, u)
}

func (h *StationHandler) HandleUpdateUser(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ID        string `json:"id"`
		StationID string `json:"station_id"`
		Username  string `json:"username"`
		FullName  string `json:"full_name"`
		Role      string `json:"role"`
		Password  string `json:"password,omitempty"`
		Active    bool   `json:"active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if req.ID == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "User ID is required for update")
		return
	}
	role := strings.ToUpper(strings.TrimSpace(req.Role))
	if role != "ATTENDANT" && role != "SUPERVISOR" && role != "OWNER_MANAGER" && role != "MANAGER" {
		SendError(w, http.StatusBadRequest, "INVALID_ROLE", "Invalid user role. Must be ATTENDANT, SUPERVISOR, or OWNER_MANAGER")
		return
	}

	u := &db.User{
		ID:        req.ID,
		StationID: req.StationID,
		Username:  req.Username,
		FullName:  req.FullName,
		Role:      role,
		Active:    req.Active,
	}
	if req.Password != "" {
		u.PasswordHash = db.HashPassword(req.Password)
	}

	if err := h.store.UpdateUser(u); err != nil {
		SendError(w, http.StatusBadRequest, "UPDATE_USER_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, u)
}

func (h *StationHandler) HandleDeleteUser(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("id")
	if id == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "User ID query parameter is required")
		return
	}
	if err := h.store.DeleteUser(id); err != nil {
		SendError(w, http.StatusNotFound, "NOT_FOUND", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, map[string]string{"message": "User deleted successfully", "id": id})
}

// ----------------------------------------------------
// PUMPS ENDPOINTS
// ----------------------------------------------------

func (h *StationHandler) HandleGetPumps(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("station_id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	pumps, err := h.store.GetPumps(stationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "FETCH_ERROR", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, pumps)
}

func (h *StationHandler) HandleCreatePump(w http.ResponseWriter, r *http.Request) {
	var req db.Pump
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if strings.TrimSpace(req.PumpNumber) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Pump number/name is required")
		return
	}
	if req.StationID == "" {
		req.StationID = "STATION-01"
	}

	if err := h.store.CreatePump(&req); err != nil {
		SendError(w, http.StatusBadRequest, "CREATE_PUMP_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, req)
}

func (h *StationHandler) HandleUpdatePump(w http.ResponseWriter, r *http.Request) {
	var req db.Pump
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if req.ID == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Pump ID is required for update")
		return
	}
	if strings.TrimSpace(req.PumpNumber) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Pump number/name is required")
		return
	}

	if err := h.store.UpdatePump(&req); err != nil {
		SendError(w, http.StatusBadRequest, "UPDATE_PUMP_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, req)
}

func (h *StationHandler) HandleDeletePump(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("id")
	if id == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Pump ID query parameter is required")
		return
	}
	if err := h.store.DeletePump(id); err != nil {
		SendError(w, http.StatusNotFound, "NOT_FOUND", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, map[string]string{"message": "Pump deleted successfully", "id": id})
}

// ----------------------------------------------------
// FUEL TYPES & PRICES ENDPOINTS
// ----------------------------------------------------

func (h *StationHandler) HandleGetFuelTypes(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("station_id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	fuelTypes, err := h.store.GetFuelTypes(stationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "FETCH_ERROR", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, fuelTypes)
}

func (h *StationHandler) HandleCreateFuelType(w http.ResponseWriter, r *http.Request) {
	var req db.FuelType
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Fuel type name is required")
		return
	}
	if req.PricePerLitre <= 0 {
		SendError(w, http.StatusBadRequest, "INVALID_PRICE", "Price per litre must be greater than zero")
		return
	}
	if req.StationID == "" {
		req.StationID = "STATION-01"
	}

	if err := h.store.CreateFuelType(&req); err != nil {
		SendError(w, http.StatusBadRequest, "CREATE_FUEL_TYPE_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, req)
}

func (h *StationHandler) HandleUpdateFuelType(w http.ResponseWriter, r *http.Request) {
	var req db.FuelType
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if req.ID == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Fuel type ID is required for update")
		return
	}
	if req.PricePerLitre <= 0 {
		SendError(w, http.StatusBadRequest, "INVALID_PRICE", "Price per litre must be greater than zero")
		return
	}

	if err := h.store.UpdateFuelType(&req); err != nil {
		SendError(w, http.StatusBadRequest, "UPDATE_FUEL_TYPE_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, req)
}

func (h *StationHandler) HandleDeleteFuelType(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("id")
	if id == "" {
		SendError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Fuel type ID query parameter is required")
		return
	}
	if err := h.store.DeleteFuelType(id); err != nil {
		SendError(w, http.StatusNotFound, "NOT_FOUND", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, map[string]string{"message": "Fuel type deleted successfully", "id": id})
}

// ----------------------------------------------------
// SHIFT CONFIGURATION ENDPOINTS
// ----------------------------------------------------

func (h *StationHandler) HandleGetShiftConfig(w http.ResponseWriter, r *http.Request) {
	stationID := r.URL.Query().Get("station_id")
	if stationID == "" {
		stationID = "STATION-01"
	}
	cfg, err := h.store.GetShiftConfig(stationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "FETCH_ERROR", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, cfg)
}

func (h *StationHandler) HandleSaveShiftConfig(w http.ResponseWriter, r *http.Request) {
	var req db.ShiftConfig
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	if req.StationID == "" {
		req.StationID = "STATION-01"
	}
	if strings.TrimSpace(req.MorningStartTime) == "" || strings.TrimSpace(req.MorningEndTime) == "" {
		SendError(w, http.StatusBadRequest, "INVALID_SHIFT_CONFIG", "Morning shift start and end times are required")
		return
	}
	if strings.TrimSpace(req.EveningStartTime) == "" || strings.TrimSpace(req.EveningEndTime) == "" {
		SendError(w, http.StatusBadRequest, "INVALID_SHIFT_CONFIG", "Evening shift start and end times are required")
		return
	}

	if err := h.store.SaveShiftConfig(&req); err != nil {
		SendError(w, http.StatusBadRequest, "SAVE_SHIFT_CONFIG_FAILED", err.Error())
		return
	}
	SendSuccess(w, http.StatusOK, req)
}
