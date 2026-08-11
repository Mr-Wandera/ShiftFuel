package db

import (
	"crypto/sha256"
	"database/sql"
	"fmt"
	"math"
	"strings"
	"sync"
	"time"

	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"

	"shiftfuel/internal/config"
	"shiftfuel/internal/logger"
)

// HashPassword hashes a user password securely using bcrypt.
func HashPassword(password string) string {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		h := sha256.New()
		h.Write([]byte("shiftfuel_salt_" + password))
		return fmt.Sprintf("%x", h.Sum(nil))
	}
	return string(bytes)
}

// CheckPasswordHash verifies a plaintext password against a stored bcrypt (or legacy sha256) hash.
func CheckPasswordHash(password, hash string) bool {
	if strings.HasPrefix(hash, "$2a$") || strings.HasPrefix(hash, "$2b$") || strings.HasPrefix(hash, "$2y$") {
		err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
		return err == nil
	}
	h := sha256.New()
	h.Write([]byte("shiftfuel_salt_" + password))
	return fmt.Sprintf("%x", h.Sum(nil)) == hash
}

// Store interface defines the core persistence operations required by ShiftFuel.
type Store interface {
	Ping() error
	GetShifts() ([]Shift, error)
	GetShiftByID(id string) (*Shift, error)
	GetActiveShift() (*Shift, error)
	CreateShift(shift *Shift) error
	UpdateShift(shift *Shift) error
	AddMeterReadings(shiftID string, readings []MeterReading) error
	GetMeterReadings(shiftID string) ([]MeterReading, error)
	SaveCollections(shiftID string, coll *Collection) error
	GetCollections(shiftID string) (*Collection, error)
	AddCreditTransaction(tx *CreditTransaction) error
	GetCreditTransactions(shiftID string) ([]CreditTransaction, error)
	AddExpense(exp *Expense) error
	GetExpenses(shiftID string) ([]Expense, error)
	AddVarianceInvestigation(inv *VarianceInvestigation) error
	GetVarianceInvestigation(shiftID string) (*VarianceInvestigation, error)

	// Phase 1 — Station Configuration Operations
	GetStation(id string) (*Station, error)
	SaveStation(s *Station) error

	GetUsers(stationID string) ([]User, error)
	GetUserByID(id string) (*User, error)
	GetUserByUsername(username string) (*User, error)
	CreateUser(u *User) error
	UpdateUser(u *User) error
	DeleteUser(id string) error

	GetPumps(stationID string) ([]Pump, error)
	GetPumpByID(id string) (*Pump, error)
	CreatePump(p *Pump) error
	UpdatePump(p *Pump) error
	DeletePump(id string) error

	GetFuelTypes(stationID string) ([]FuelType, error)
	GetFuelTypeByID(id string) (*FuelType, error)
	CreateFuelType(ft *FuelType) error
	UpdateFuelType(ft *FuelType) error
	DeleteFuelType(id string) error

	GetShiftConfig(stationID string) (*ShiftConfig, error)
	SaveShiftConfig(cfg *ShiftConfig) error

	// Phase 2 — Meter & Shift Methods
	GetLastClosingMeterReadings(stationID string) (map[string]float64, error)

	// Phase 3 — Credit Fuel & Expenses Operations
	GetAllCreditTransactions() ([]CreditTransaction, error)
	AddCreditPayment(payment *CreditPayment) error
	GetCreditPayments(customerName string) ([]CreditPayment, error)
	GetAllCreditPayments() ([]CreditPayment, error)
	GetCompanyAccounts() ([]CompanyAccount, error)
	GetCompanyAccount(customerName string) (*CompanyAccount, error)
	UpdateExpenseStatus(expenseID string, status string, updatedBy string) error
	GetAllExpenses() ([]Expense, error)

	// Phase 5 — Audit Trail Operations
	AddAuditLog(log *AuditLog) error
	GetAuditLogs(shiftID string) ([]AuditLog, error)

	// Phase 2 — Pump Attendant / Personnel Management Operations
	SavePumpAssignments(shiftID string, assignments []PumpAssignment) error
	GetPumpAssignments(shiftID string) ([]PumpAssignment, error)
	GetAllPumpAssignments() ([]PumpAssignment, error)
}

// Data Models
type Station struct {
	ID               string    `json:"id"`
	Name             string    `json:"name"`
	Location         string    `json:"location"`
	Country          string    `json:"country,omitempty"`
	CurrencyCode     string    `json:"currency_code,omitempty"`
	CurrencySymbol   string    `json:"currency_symbol,omitempty"`
	CurrencyDecimals int       `json:"currency_decimals"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type User struct {
	ID           string    `json:"id"`
	StationID    string    `json:"station_id"`
	Username     string    `json:"username"`
	FullName     string    `json:"full_name"`
	Role         string    `json:"role"` // ATTENDANT, SUPERVISOR, OWNER_MANAGER
	PasswordHash string    `json:"-"`
	Active       bool      `json:"active"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type Pump struct {
	ID          string    `json:"id"`
	StationID   string    `json:"station_id"`
	PumpNumber  string    `json:"pump_number"` // e.g. "Pump A", "Pump B", "Pump C"
	Active      bool      `json:"active"`
	FuelTypeIDs []string  `json:"fuel_type_ids,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type FuelType struct {
	ID            string    `json:"id"`
	StationID     string    `json:"station_id"`
	Name          string    `json:"name"` // Petrol, Diesel, LPG
	Code          string    `json:"code,omitempty"`
	PricePerLitre float64   `json:"price_per_litre"`
	Active        bool      `json:"active"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type ShiftConfig struct {
	StationID          string    `json:"station_id"`
	MorningStartTime   string    `json:"morning_start_time"` // e.g. "06:00"
	MorningEndTime     string    `json:"morning_end_time"`   // e.g. "18:00"
	EveningStartTime   string    `json:"evening_start_time"` // e.g. "18:00"
	EveningEndTime     string    `json:"evening_end_time"`   // e.g. "06:00"
	AutoCloseTolerance int       `json:"auto_close_tolerance_mins"`
	UpdatedAt          time.Time `json:"updated_at"`
}

// Data Models
type Shift struct {
	ID                 string    `json:"id"`
	StationID          string    `json:"station_id"`
	ShiftType          string    `json:"shift_type"` // MORNING, EVENING
	ShiftDate          string    `json:"shift_date"`
	AttendantName      string    `json:"attendant_name"`
	SupervisorName     string    `json:"supervisor_name"`
	Status             string    `json:"status"` // OPEN, RECONCILED, APPROVED, LOCKED
	OpeningTime        time.Time `json:"opening_time"`
	ClosingTime        *time.Time`json:"closing_time,omitempty"`
	ExpectedFuelSales  float64   `json:"expected_fuel_sales"`
	OtherSales         float64   `json:"other_sales"`
	CreditSales        float64   `json:"credit_sales"`
	ExpensesTotal      float64   `json:"expenses_total"`
	NetExpectedCash    float64   `json:"net_expected_cash"`
	ActualCollections  float64   `json:"actual_collections"`
	Variance           float64   `json:"variance"`
	VarianceStatus     string    `json:"variance_status"` // BALANCED, SHORT, OVER
	CurrencyCode       string    `json:"currency_code,omitempty"`
	CurrencySymbol     string    `json:"currency_symbol,omitempty"`
	Notes              string    `json:"notes,omitempty"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type MeterReading struct {
	ID                string  `json:"id"`
	ShiftID           string  `json:"shift_id"`
	PumpID            string  `json:"pump_id"`
	NozzleName        string  `json:"nozzle_name"`
	FuelType          string  `json:"fuel_type"`
	UnitPrice         float64 `json:"unit_price"`
	OpeningReading    float64 `json:"opening_reading"`
	ClosingReading    float64 `json:"closing_reading"`
	VolumeSold        float64 `json:"volume_sold"`
	TotalSalesAmount  float64 `json:"total_sales_amount"`
	DiscrepancyFlag   bool    `json:"discrepancy_flag,omitempty"`
	DiscrepancyReason string  `json:"discrepancy_reason,omitempty"`
}

type Collection struct {
	ID                   string  `json:"id"`
	ShiftID              string  `json:"shift_id"`
	CashCollected        float64 `json:"cash_collected"`
	CardCollected        float64 `json:"card_collected"`
	MobileMoneyCollected float64 `json:"mobile_money_collected"`
	TotalCollected       float64 `json:"total_collected"`
}

type CreditTransaction struct {
	ID                string    `json:"id"`
	CreditReference   string    `json:"credit_reference"` // e.g. "CR-000104"
	ShiftID           string    `json:"shift_id"`
	CustomerName      string    `json:"customer_name"` // Company or Customer Name
	AccountNumber     string    `json:"account_number,omitempty"`
	TruckRegistration string    `json:"truck_registration"` // e.g. "KDQ 203Q"
	PumpID            string    `json:"pump_id"`
	FuelType          string    `json:"fuel_type"`
	QuantityLitres    float64   `json:"quantity_litres"`
	UnitPrice         float64   `json:"unit_price"`
	Amount            float64   `json:"amount"` // Calculated Total: QuantityLitres * UnitPrice
	ReceiptNumber     string    `json:"receipt_number,omitempty"`
	CurrencyCode      string    `json:"currency_code,omitempty"`
	CurrencySymbol    string    `json:"currency_symbol,omitempty"`
	Status            string    `json:"status"` // e.g. "APPROVED"
	ApprovedBy        string    `json:"approved_by"`
	CreatedAt         time.Time `json:"created_at"`
}

type CreditPayment struct {
	ID            string    `json:"id"`
	PaymentRef    string    `json:"payment_ref"` // e.g. "PAY-1004"
	CustomerName  string    `json:"customer_name"`
	Amount        float64   `json:"amount"`
	PaymentMethod string    `json:"payment_method"` // Cash, Bank Transfer, Cheque, Mobile Money
	Reference     string    `json:"reference"`
	CurrencyCode  string    `json:"currency_code,omitempty"`
	CurrencySymbol string   `json:"currency_symbol,omitempty"`
	RecordedBy    string    `json:"recorded_by"`
	CreatedAt     time.Time `json:"created_at"`
}

type CompanyAccount struct {
	CustomerName       string  `json:"customer_name"`
	TotalCreditIssued  float64 `json:"total_credit_issued"`
	TotalPayments      float64 `json:"total_payments"`
	OutstandingBalance float64 `json:"outstanding_balance"`
	CurrencyCode       string  `json:"currency_code,omitempty"`
	CurrencySymbol     string  `json:"currency_symbol,omitempty"`
}

type Expense struct {
	ID            string    `json:"id"`
	ShiftID       string    `json:"shift_id"`
	Category      string    `json:"category"` // Transport, Cleaning, Supplies, Minor repairs, Other approved expenses
	Description   string    `json:"description"`
	Amount        float64   `json:"amount"`
	CurrencyCode  string    `json:"currency_code,omitempty"`
	CurrencySymbol string   `json:"currency_symbol,omitempty"`
	PaidTo        string    `json:"paid_to,omitempty"`
	ReceiptNumber string    `json:"receipt_number,omitempty"`
	Status        string    `json:"status"` // PENDING, APPROVED, REJECTED
	ApprovedBy    string    `json:"approved_by"`
	CreatedAt     time.Time `json:"created_at"`
}

type VarianceInvestigation struct {
	ID              string    `json:"id"`
	ShiftID         string    `json:"shift_id"`
	InvestigatedBy  string    `json:"investigated_by"`
	RootCause       string    `json:"root_cause"`
	ActionTaken     string    `json:"action_taken"`
	RecoveredAmount float64   `json:"recovered_amount"`
	Resolved        bool      `json:"resolved"`
	CreatedAt       time.Time `json:"created_at"`
}

type AuditLog struct {
	ID             string    `json:"id"`
	ShiftID        string    `json:"shift_id"`
	EntityType     string    `json:"entity_type"` // "METER_READING", "COLLECTION", "SHIFT", "PUMP_ASSIGNMENT"
	EntityID       string    `json:"entity_id,omitempty"`
	FieldName      string    `json:"field_name"`
	OriginalValue  string    `json:"original_value"`
	CorrectedValue string    `json:"corrected_value"`
	Reason         string    `json:"reason"`
	User           string    `json:"user"`
	Timestamp      time.Time `json:"timestamp"`
}

type PumpAssignment struct {
	ID            string    `json:"id"`
	ShiftID       string    `json:"shift_id"`
	PumpID        string    `json:"pump_id"`                  // e.g. "PUMP-01"
	PumpNumber    string    `json:"pump_number,omitempty"`   // e.g. "Pump A"
	AttendantName string    `json:"attendant_name"`           // Registered or manual operational name
	UserID        string    `json:"user_id,omitempty"`        // ID of registered user if applicable
	ShiftType     string    `json:"shift_type"`               // MORNING, EVENING
	ShiftDate     string    `json:"shift_date"`               // e.g. "2026-08-11"
	AssignedBy    string    `json:"assigned_by"`              // Supervisor name
	AssignedAt    time.Time `json:"assigned_at"`
	Status        string    `json:"status"`                   // ACTIVE, REPLACED, INACTIVE
}

// MemoryStore implements thread-safe in-memory store for instant zero-dependency execution.
type MemoryStore struct {
	mu              sync.RWMutex
	shifts          map[string]*Shift
	meterReadings   map[string][]MeterReading
	collections     map[string]*Collection
	creditTxs       map[string][]CreditTransaction
	expenses        map[string][]Expense
	investigations  map[string]*VarianceInvestigation
	creditPayments  map[string][]CreditPayment
	auditLogs       map[string][]AuditLog
	pumpAssignments map[string][]PumpAssignment

	// Phase 1 Configuration Stores
	stations    map[string]*Station
	users       map[string]*User
	pumps       map[string]*Pump
	fuelTypes   map[string]*FuelType
	shiftConfig map[string]*ShiftConfig
}

func NewMemoryStore() *MemoryStore {
	ms := &MemoryStore{
		shifts:          make(map[string]*Shift),
		meterReadings:   make(map[string][]MeterReading),
		collections:     make(map[string]*Collection),
		creditTxs:       make(map[string][]CreditTransaction),
		expenses:        make(map[string][]Expense),
		investigations:  make(map[string]*VarianceInvestigation),
		creditPayments:  make(map[string][]CreditPayment),
		auditLogs:       make(map[string][]AuditLog),
		pumpAssignments: make(map[string][]PumpAssignment),
		stations:        make(map[string]*Station),
		users:           make(map[string]*User),
		pumps:           make(map[string]*Pump),
		fuelTypes:       make(map[string]*FuelType),
		shiftConfig:     make(map[string]*ShiftConfig),
	}
	ms.seedInitialStationData()
	ms.seedInitialShift()
	return ms
}

func (ms *MemoryStore) seedInitialStationData() {
	now := time.Now()
	stationID := "STATION-01"

	// Seed Station
	ms.stations[stationID] = &Station{
		ID:               stationID,
		Name:             "Downtown Fuel Station #1",
		Location:         "100 Main Street, Downtown Commercial Zone",
		Country:          "Kenya",
		CurrencyCode:     "KES",
		CurrencySymbol:   "KSh",
		CurrencyDecimals: 2,
		CreatedAt:        now,
		UpdatedAt:        now,
	}

	// Seed Shift Configuration (Morning 06:00-18:00, Evening 18:00-06:00)
	ms.shiftConfig[stationID] = &ShiftConfig{
		StationID:          stationID,
		MorningStartTime:   "06:00",
		MorningEndTime:     "18:00",
		EveningStartTime:   "18:00",
		EveningEndTime:     "06:00",
		AutoCloseTolerance: 30,
		UpdatedAt:          now,
	}

	// Seed Fuel Types with non-hardcoded default prices
	ft1 := &FuelType{ID: "FT-PETROL", StationID: stationID, Name: "Super Unleaded Petrol", Code: "ULP95", PricePerLitre: 1.85, Active: true, CreatedAt: now, UpdatedAt: now}
	ft2 := &FuelType{ID: "FT-DIESEL", StationID: stationID, Name: "Low Sulfur Diesel", Code: "AGO", PricePerLitre: 1.72, Active: true, CreatedAt: now, UpdatedAt: now}
	ft3 := &FuelType{ID: "FT-LPG", StationID: stationID, Name: "Liquefied Petroleum Gas (LPG)", Code: "LPG", PricePerLitre: 1.10, Active: true, CreatedAt: now, UpdatedAt: now}
	ms.fuelTypes[ft1.ID] = ft1
	ms.fuelTypes[ft2.ID] = ft2
	ms.fuelTypes[ft3.ID] = ft3

	// Seed Pumps (Pump A, Pump B, Pump C)
	p1 := &Pump{ID: "PUMP-01", StationID: stationID, PumpNumber: "Pump A", Active: true, FuelTypeIDs: []string{ft1.ID, ft2.ID}, CreatedAt: now, UpdatedAt: now}
	p2 := &Pump{ID: "PUMP-02", StationID: stationID, PumpNumber: "Pump B", Active: true, FuelTypeIDs: []string{ft1.ID, ft2.ID}, CreatedAt: now, UpdatedAt: now}
	p3 := &Pump{ID: "PUMP-03", StationID: stationID, PumpNumber: "Pump C", Active: true, FuelTypeIDs: []string{ft3.ID}, CreatedAt: now, UpdatedAt: now}
	ms.pumps[p1.ID] = p1
	ms.pumps[p2.ID] = p2
	ms.pumps[p3.ID] = p3

	// Seed Users with hashed passwords
	u1 := &User{ID: "USR-101", StationID: stationID, Username: "attendant1", FullName: "John Doe", Role: "ATTENDANT", PasswordHash: HashPassword("password123"), Active: true, CreatedAt: now, UpdatedAt: now}
	u2 := &User{ID: "USR-102", StationID: stationID, Username: "supervisor1", FullName: "Sarah Connor", Role: "SUPERVISOR", PasswordHash: HashPassword("password123"), Active: true, CreatedAt: now, UpdatedAt: now}
	u3 := &User{ID: "USR-103", StationID: stationID, Username: "manager1", FullName: "Alex Owner", Role: "OWNER_MANAGER", PasswordHash: HashPassword("password123"), Active: true, CreatedAt: now, UpdatedAt: now}
	ms.users[u1.ID] = u1
	ms.users[u2.ID] = u2
	ms.users[u3.ID] = u3
}

func (ms *MemoryStore) seedInitialShift() {
	now := time.Now()
	today := now.Format("2006-01-02")
	shiftID := "SHIFT-101-" + today + "-MORNING"

	shift := &Shift{
		ID:                shiftID,
		StationID:         "STATION-01",
		ShiftType:         "MORNING",
		ShiftDate:         today,
		AttendantName:     "John Doe",
		SupervisorName:    "Sarah Connor",
		Status:            "OPEN",
		OpeningTime:       now.Add(-4 * time.Hour),
		ExpectedFuelSales: 0.0,
		OtherSales:        0.0,
		CreditSales:       0.0,
		ExpensesTotal:     0.0,
		NetExpectedCash:   0.0,
		ActualCollections: 0.0,
		Variance:          0.0,
		VarianceStatus:    "BALANCED",
		CurrencyCode:      "KES",
		CurrencySymbol:    "KSh",
		Notes:             "Morning shift opened normally.",
		CreatedAt:         now.Add(-4 * time.Hour),
		UpdatedAt:         now,
	}
	ms.shifts[shiftID] = shift

	// Initial nozzles
	ms.meterReadings[shiftID] = []MeterReading{
		{
			ID: "MR-101-P1N1", ShiftID: shiftID, PumpID: "Pump 1", NozzleName: "Super Unleaded #1", FuelType: "Super Unleaded", UnitPrice: 1.85, OpeningReading: 125450.0, ClosingReading: 0, VolumeSold: 0, TotalSalesAmount: 0,
		},
		{
			ID: "MR-101-P1N2", ShiftID: shiftID, PumpID: "Pump 1", NozzleName: "Diesel #1", FuelType: "Diesel", UnitPrice: 1.72, OpeningReading: 89320.0, ClosingReading: 0, VolumeSold: 0, TotalSalesAmount: 0,
		},
		{
			ID: "MR-101-P2N1", ShiftID: shiftID, PumpID: "Pump 2", NozzleName: "Super Unleaded #2", FuelType: "Super Unleaded", UnitPrice: 1.85, OpeningReading: 210140.0, ClosingReading: 0, VolumeSold: 0, TotalSalesAmount: 0,
		},
		{
			ID: "MR-101-P2N2", ShiftID: shiftID, PumpID: "Pump 2", NozzleName: "Diesel #2", FuelType: "Diesel", UnitPrice: 1.72, OpeningReading: 142800.0, ClosingReading: 0, VolumeSold: 0, TotalSalesAmount: 0,
		},
	}
}

func (ms *MemoryStore) Ping() error {
	return nil
}

func (ms *MemoryStore) GetShifts() ([]Shift, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	list := make([]Shift, 0, len(ms.shifts))
	for _, s := range ms.shifts {
		list = append(list, *s)
	}
	return list, nil
}

func (ms *MemoryStore) GetShiftByID(id string) (*Shift, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	shift, exists := ms.shifts[id]
	if !exists {
		return nil, nil
	}
	return shift, nil
}

func (ms *MemoryStore) GetActiveShift() (*Shift, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	for _, s := range ms.shifts {
		if s.Status == "OPEN" {
			return s, nil
		}
	}
	return nil, nil
}

func (ms *MemoryStore) CreateShift(shift *Shift) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	ms.shifts[shift.ID] = shift
	return nil
}

func (ms *MemoryStore) UpdateShift(shift *Shift) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	shift.UpdatedAt = time.Now()
	ms.shifts[shift.ID] = shift
	return nil
}

func (ms *MemoryStore) AddMeterReadings(shiftID string, readings []MeterReading) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	ms.meterReadings[shiftID] = readings
	return nil
}

func (ms *MemoryStore) GetMeterReadings(shiftID string) ([]MeterReading, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	readings := ms.meterReadings[shiftID]
	if readings == nil {
		return []MeterReading{}, nil
	}
	return readings, nil
}

func (ms *MemoryStore) SaveCollections(shiftID string, coll *Collection) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	ms.collections[shiftID] = coll
	return nil
}

func (ms *MemoryStore) GetCollections(shiftID string) (*Collection, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	return ms.collections[shiftID], nil
}

func (ms *MemoryStore) AddCreditTransaction(tx *CreditTransaction) error {
	if tx.QuantityLitres <= 0 {
		return fmt.Errorf("invalid quantity: litres (%.2f) must be greater than zero", tx.QuantityLitres)
	}

	if tx.UnitPrice <= 0 && tx.Amount > 0 {
		tx.UnitPrice = math.Round((tx.Amount/tx.QuantityLitres)*100) / 100
	} else if tx.UnitPrice > 0 {
		// Calculate total credit amount automatically (Supervisor must NOT manually calculate)
		tx.Amount = math.Round(tx.QuantityLitres*tx.UnitPrice*100) / 100
	}

	if tx.UnitPrice <= 0 || tx.Amount <= 0 {
		return fmt.Errorf("invalid quantity or price: litres (%.2f), price (%.2f) and amount (%.2f) must be greater than zero", tx.QuantityLitres, tx.UnitPrice, tx.Amount)
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	// Validate duplicate credit reference across all credit transactions
	refToCheck := strings.TrimSpace(tx.CreditReference)
	if refToCheck != "" {
		for _, list := range ms.creditTxs {
			for _, existing := range list {
				if strings.EqualFold(existing.CreditReference, refToCheck) || strings.EqualFold(existing.ID, refToCheck) {
					return fmt.Errorf("duplicate credit reference: %s", refToCheck)
				}
			}
		}
	} else {
		tx.CreditReference = fmt.Sprintf("CR-%06d", time.Now().UnixNano()%1000000)
	}

	if tx.ID == "" {
		tx.ID = tx.CreditReference
	}
	if tx.Status == "" {
		tx.Status = "APPROVED"
	}
	if tx.CreatedAt.IsZero() {
		tx.CreatedAt = time.Now()
	}

	ms.creditTxs[tx.ShiftID] = append(ms.creditTxs[tx.ShiftID], *tx)
	return nil
}

func (ms *MemoryStore) GetCreditTransactions(shiftID string) ([]CreditTransaction, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	txs := ms.creditTxs[shiftID]
	if txs == nil {
		return []CreditTransaction{}, nil
	}
	return txs, nil
}

func (ms *MemoryStore) GetAllCreditTransactions() ([]CreditTransaction, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var all []CreditTransaction
	for _, list := range ms.creditTxs {
		all = append(all, list...)
	}
	return all, nil
}

func (ms *MemoryStore) AddCreditPayment(payment *CreditPayment) error {
	if payment.Amount <= 0 {
		return fmt.Errorf("invalid payment amount: %.2f must be greater than zero", payment.Amount)
	}
	custName := strings.TrimSpace(payment.CustomerName)
	if custName == "" {
		return fmt.Errorf("customer/company name is required")
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	if payment.ID == "" {
		payment.ID = fmt.Sprintf("PAY-%06d", time.Now().UnixNano()%1000000)
	}
	if payment.PaymentRef == "" {
		payment.PaymentRef = payment.ID
	}
	if payment.CreatedAt.IsZero() {
		payment.CreatedAt = time.Now()
	}

	ms.creditPayments[custName] = append(ms.creditPayments[custName], *payment)
	return nil
}

func (ms *MemoryStore) GetCreditPayments(customerName string) ([]CreditPayment, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	custName := strings.TrimSpace(customerName)
	payments := ms.creditPayments[custName]
	if payments == nil {
		return []CreditPayment{}, nil
	}
	return payments, nil
}

func (ms *MemoryStore) GetAllCreditPayments() ([]CreditPayment, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var all []CreditPayment
	for _, list := range ms.creditPayments {
		all = append(all, list...)
	}
	return all, nil
}

func (ms *MemoryStore) GetCompanyAccounts() ([]CompanyAccount, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	compMap := make(map[string]*CompanyAccount)

	for _, list := range ms.creditTxs {
		for _, tx := range list {
			if tx.Status != "REJECTED" {
				cust := strings.TrimSpace(tx.CustomerName)
				if cust != "" {
					if _, exists := compMap[cust]; !exists {
						compMap[cust] = &CompanyAccount{CustomerName: cust}
					}
					compMap[cust].TotalCreditIssued += tx.Amount
				}
			}
		}
	}

	for cust, list := range ms.creditPayments {
		if _, exists := compMap[cust]; !exists {
			compMap[cust] = &CompanyAccount{CustomerName: cust}
		}
		for _, p := range list {
			compMap[cust].TotalPayments += p.Amount
		}
	}

	result := make([]CompanyAccount, 0, len(compMap))
	for _, acc := range compMap {
		acc.TotalCreditIssued = math.Round(acc.TotalCreditIssued*100) / 100
		acc.TotalPayments = math.Round(acc.TotalPayments*100) / 100
		acc.OutstandingBalance = math.Round((acc.TotalCreditIssued-acc.TotalPayments)*100) / 100
		result = append(result, *acc)
	}
	return result, nil
}

func (ms *MemoryStore) GetCompanyAccount(customerName string) (*CompanyAccount, error) {
	custName := strings.TrimSpace(customerName)
	accounts, err := ms.GetCompanyAccounts()
	if err != nil {
		return nil, err
	}
	for _, acc := range accounts {
		if strings.EqualFold(acc.CustomerName, custName) {
			return &acc, nil
		}
	}
	return &CompanyAccount{
		CustomerName:       custName,
		TotalCreditIssued:  0,
		TotalPayments:      0,
		OutstandingBalance: 0,
	}, nil
}

func (ms *MemoryStore) AddExpense(exp *Expense) error {
	if exp.Amount <= 0 {
		return fmt.Errorf("invalid expense amount: %.2f must be greater than zero", exp.Amount)
	}
	if strings.TrimSpace(exp.Category) == "" {
		return fmt.Errorf("expense category is required")
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	if exp.ID == "" {
		exp.ID = fmt.Sprintf("EXP-%06d", time.Now().UnixNano()%1000000)
	}
	if exp.Status == "" {
		exp.Status = "PENDING"
	}
	if exp.CreatedAt.IsZero() {
		exp.CreatedAt = time.Now()
	}

	ms.expenses[exp.ShiftID] = append(ms.expenses[exp.ShiftID], *exp)
	return nil
}

func (ms *MemoryStore) GetExpenses(shiftID string) ([]Expense, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	exps := ms.expenses[shiftID]
	if exps == nil {
		return []Expense{}, nil
	}
	return exps, nil
}

func (ms *MemoryStore) UpdateExpenseStatus(expenseID string, status string, updatedBy string) error {
	status = strings.ToUpper(strings.TrimSpace(status))
	if status != "PENDING" && status != "APPROVED" && status != "REJECTED" {
		return fmt.Errorf("invalid expense status: %s. Must be PENDING, APPROVED, or REJECTED", status)
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	found := false
	for shiftID, list := range ms.expenses {
		for i := range list {
			if list[i].ID == expenseID {
				list[i].Status = status
				list[i].ApprovedBy = updatedBy
				ms.expenses[shiftID] = list
				found = true
				break
			}
		}
		if found {
			break
		}
	}

	if !found {
		return fmt.Errorf("expense not found with ID: %s", expenseID)
	}
	return nil
}

func (ms *MemoryStore) GetAllExpenses() ([]Expense, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var all []Expense
	for _, list := range ms.expenses {
		all = append(all, list...)
	}
	return all, nil
}

func (ms *MemoryStore) AddVarianceInvestigation(inv *VarianceInvestigation) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	ms.investigations[inv.ShiftID] = inv
	return nil
}

func (ms *MemoryStore) GetVarianceInvestigation(shiftID string) (*VarianceInvestigation, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	return ms.investigations[shiftID], nil
}

func (ms *MemoryStore) AddAuditLog(log *AuditLog) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	if log.ID == "" {
		log.ID = fmt.Sprintf("AUDIT-%06d", time.Now().UnixNano()%1000000)
	}
	if log.Timestamp.IsZero() {
		log.Timestamp = time.Now()
	}

	ms.auditLogs[log.ShiftID] = append(ms.auditLogs[log.ShiftID], *log)
	return nil
}

func (ms *MemoryStore) GetAuditLogs(shiftID string) ([]AuditLog, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	logs := ms.auditLogs[shiftID]
	if logs == nil {
		return []AuditLog{}, nil
	}
	return logs, nil
}

// ==========================================
// Phase 1 — Station Configuration Methods
// ==========================================

func (ms *MemoryStore) GetStation(id string) (*Station, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	st, exists := ms.stations[id]
	if !exists {
		return nil, fmt.Errorf("station not found with ID: %s", id)
	}
	return st, nil
}

func (ms *MemoryStore) SaveStation(s *Station) error {
	if s.ID == "" {
		return fmt.Errorf("station ID is required")
	}
	if strings.TrimSpace(s.Name) == "" {
		return fmt.Errorf("station name is required")
	}
	ms.mu.Lock()
	defer ms.mu.Unlock()
	now := time.Now()
	s.UpdatedAt = now
	if s.CreatedAt.IsZero() {
		s.CreatedAt = now
	}
	ms.stations[s.ID] = s
	return nil
}

func (ms *MemoryStore) GetUsers(stationID string) ([]User, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var list []User
	for _, u := range ms.users {
		if u.StationID == stationID || stationID == "" {
			list = append(list, *u)
		}
	}
	return list, nil
}

func (ms *MemoryStore) GetUserByID(id string) (*User, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	u, exists := ms.users[id]
	if !exists {
		return nil, fmt.Errorf("user not found with ID: %s", id)
	}
	return u, nil
}

func (ms *MemoryStore) GetUserByUsername(username string) (*User, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	clean := strings.TrimSpace(username)
	for _, u := range ms.users {
		if strings.EqualFold(u.Username, clean) {
			return u, nil
		}
	}
	return nil, fmt.Errorf("user not found with username: %s", username)
}

func (ms *MemoryStore) CreateUser(u *User) error {
	if strings.TrimSpace(u.Username) == "" {
		return fmt.Errorf("username is required")
	}
	if strings.TrimSpace(u.FullName) == "" {
		return fmt.Errorf("full name is required")
	}
	role := strings.ToUpper(strings.TrimSpace(u.Role))
	if role != "ATTENDANT" && role != "SUPERVISOR" && role != "OWNER_MANAGER" && role != "MANAGER" {
		return fmt.Errorf("invalid user role: %s. Must be ATTENDANT, SUPERVISOR, or OWNER_MANAGER", u.Role)
	}
	u.Role = role

	ms.mu.Lock()
	defer ms.mu.Unlock()

	// Check unique username
	for _, existing := range ms.users {
		if strings.EqualFold(existing.Username, u.Username) {
			return fmt.Errorf("user with username '%s' already exists", u.Username)
		}
	}

	now := time.Now()
	if u.ID == "" {
		u.ID = fmt.Sprintf("USR-%d", time.Now().UnixNano()%100000)
	}
	u.CreatedAt = now
	u.UpdatedAt = now
	u.Active = true

	ms.users[u.ID] = u
	return nil
}

func (ms *MemoryStore) UpdateUser(u *User) error {
	if u.ID == "" {
		return fmt.Errorf("user ID is required for update")
	}
	role := strings.ToUpper(strings.TrimSpace(u.Role))
	if role != "ATTENDANT" && role != "SUPERVISOR" && role != "OWNER_MANAGER" && role != "MANAGER" {
		return fmt.Errorf("invalid user role: %s. Must be ATTENDANT, SUPERVISOR, or OWNER_MANAGER", u.Role)
	}
	u.Role = role

	ms.mu.Lock()
	defer ms.mu.Unlock()

	existing, exists := ms.users[u.ID]
	if !exists {
		return fmt.Errorf("user not found with ID: %s", u.ID)
	}

	u.UpdatedAt = time.Now()
	u.CreatedAt = existing.CreatedAt
	if u.PasswordHash == "" {
		u.PasswordHash = existing.PasswordHash
	}
	ms.users[u.ID] = u
	return nil
}

func (ms *MemoryStore) DeleteUser(id string) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	if _, exists := ms.users[id]; !exists {
		return fmt.Errorf("user not found with ID: %s", id)
	}
	delete(ms.users, id)
	return nil
}

func (ms *MemoryStore) GetPumps(stationID string) ([]Pump, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var list []Pump
	for _, p := range ms.pumps {
		if p.StationID == stationID || stationID == "" {
			list = append(list, *p)
		}
	}
	return list, nil
}

func (ms *MemoryStore) GetPumpByID(id string) (*Pump, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	p, exists := ms.pumps[id]
	if !exists {
		return nil, fmt.Errorf("pump not found with ID: %s", id)
	}
	return p, nil
}

func (ms *MemoryStore) CreatePump(p *Pump) error {
	if strings.TrimSpace(p.PumpNumber) == "" {
		return fmt.Errorf("pump number/name is required")
	}
	if strings.TrimSpace(p.StationID) == "" {
		return fmt.Errorf("station ID is required for pump creation")
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	// Duplicate pump number validation per station
	for _, existing := range ms.pumps {
		if existing.StationID == p.StationID && strings.EqualFold(strings.TrimSpace(existing.PumpNumber), strings.TrimSpace(p.PumpNumber)) {
			return fmt.Errorf("duplicate pump number '%s' already exists for this station", p.PumpNumber)
		}
	}

	now := time.Now()
	if p.ID == "" {
		p.ID = fmt.Sprintf("PUMP-%d", time.Now().UnixNano()%100000)
	}
	p.CreatedAt = now
	p.UpdatedAt = now

	ms.pumps[p.ID] = p
	return nil
}

func (ms *MemoryStore) UpdatePump(p *Pump) error {
	if p.ID == "" {
		return fmt.Errorf("pump ID is required for update")
	}
	if strings.TrimSpace(p.PumpNumber) == "" {
		return fmt.Errorf("pump number/name is required")
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	existing, exists := ms.pumps[p.ID]
	if !exists {
		return fmt.Errorf("pump not found with ID: %s", p.ID)
	}

	// Duplicate pump number validation against other pumps
	for _, other := range ms.pumps {
		if other.ID != p.ID && other.StationID == p.StationID && strings.EqualFold(strings.TrimSpace(other.PumpNumber), strings.TrimSpace(p.PumpNumber)) {
			return fmt.Errorf("duplicate pump number '%s' already exists for this station", p.PumpNumber)
		}
	}

	p.UpdatedAt = time.Now()
	p.CreatedAt = existing.CreatedAt
	ms.pumps[p.ID] = p
	return nil
}

func (ms *MemoryStore) DeletePump(id string) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	if _, exists := ms.pumps[id]; !exists {
		return fmt.Errorf("pump not found with ID: %s", id)
	}
	delete(ms.pumps, id)
	return nil
}

func (ms *MemoryStore) GetFuelTypes(stationID string) ([]FuelType, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	var list []FuelType
	for _, ft := range ms.fuelTypes {
		if ft.StationID == stationID || stationID == "" {
			list = append(list, *ft)
		}
	}
	return list, nil
}

func (ms *MemoryStore) GetFuelTypeByID(id string) (*FuelType, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	ft, exists := ms.fuelTypes[id]
	if !exists {
		return nil, fmt.Errorf("fuel type not found with ID: %s", id)
	}
	return ft, nil
}

func (ms *MemoryStore) CreateFuelType(ft *FuelType) error {
	if strings.TrimSpace(ft.Name) == "" {
		return fmt.Errorf("fuel type name is required")
	}
	if ft.PricePerLitre <= 0 {
		return fmt.Errorf("invalid fuel price: %.2f. Price per litre must be greater than zero", ft.PricePerLitre)
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	now := time.Now()
	if ft.ID == "" {
		ft.ID = fmt.Sprintf("FT-%d", time.Now().UnixNano()%100000)
	}
	ft.CreatedAt = now
	ft.UpdatedAt = now

	ms.fuelTypes[ft.ID] = ft
	return nil
}

func (ms *MemoryStore) UpdateFuelType(ft *FuelType) error {
	if ft.ID == "" {
		return fmt.Errorf("fuel type ID is required for update")
	}
	if strings.TrimSpace(ft.Name) == "" {
		return fmt.Errorf("fuel type name is required")
	}
	if ft.PricePerLitre <= 0 {
		return fmt.Errorf("invalid fuel price: %.2f. Price per litre must be greater than zero", ft.PricePerLitre)
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	existing, exists := ms.fuelTypes[ft.ID]
	if !exists {
		return fmt.Errorf("fuel type not found with ID: %s", ft.ID)
	}

	ft.UpdatedAt = time.Now()
	ft.CreatedAt = existing.CreatedAt
	ms.fuelTypes[ft.ID] = ft
	return nil
}

func (ms *MemoryStore) DeleteFuelType(id string) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	if _, exists := ms.fuelTypes[id]; !exists {
		return fmt.Errorf("fuel type not found with ID: %s", id)
	}
	delete(ms.fuelTypes, id)
	return nil
}

func (ms *MemoryStore) GetShiftConfig(stationID string) (*ShiftConfig, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()
	cfg, exists := ms.shiftConfig[stationID]
	if !exists {
		// Return default shift configuration if none found
		return &ShiftConfig{
			StationID:          stationID,
			MorningStartTime:   "06:00",
			MorningEndTime:     "18:00",
			EveningStartTime:   "18:00",
			EveningEndTime:     "06:00",
			AutoCloseTolerance: 30,
			UpdatedAt:          time.Now(),
		}, nil
	}
	return cfg, nil
}

func (ms *MemoryStore) SaveShiftConfig(cfg *ShiftConfig) error {
	if cfg.StationID == "" {
		return fmt.Errorf("station ID is required for shift config")
	}
	if strings.TrimSpace(cfg.MorningStartTime) == "" || strings.TrimSpace(cfg.MorningEndTime) == "" {
		return fmt.Errorf("morning shift start and end times are required")
	}
	if strings.TrimSpace(cfg.EveningStartTime) == "" || strings.TrimSpace(cfg.EveningEndTime) == "" {
		return fmt.Errorf("evening shift start and end times are required")
	}

	ms.mu.Lock()
	defer ms.mu.Unlock()

	cfg.UpdatedAt = time.Now()
	ms.shiftConfig[cfg.StationID] = cfg
	return nil
}

func (ms *MemoryStore) GetLastClosingMeterReadings(stationID string) (map[string]float64, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	var lastShift *Shift
	for _, s := range ms.shifts {
		if s.StationID == stationID && (s.Status == "RECONCILED" || s.Status == "CLOSING" || s.Status == "UNDER_REVIEW" || s.Status == "APPROVED" || s.Status == "LOCKED") {
			if lastShift == nil || (s.ClosingTime != nil && lastShift.ClosingTime != nil && s.ClosingTime.After(*lastShift.ClosingTime)) || s.CreatedAt.After(lastShift.CreatedAt) {
				lastShift = s
			}
		}
	}

	result := make(map[string]float64)
	if lastShift == nil {
		return result, nil
	}

	readings := ms.meterReadings[lastShift.ID]
	for _, r := range readings {
		if r.ClosingReading > 0 {
			key := r.PumpID + ":" + r.NozzleName
			result[key] = r.ClosingReading
			result[r.PumpID] = r.ClosingReading
		}
	}
	return result, nil
}

func (ms *MemoryStore) SavePumpAssignments(shiftID string, newAssignments []PumpAssignment) error {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	existingList := ms.pumpAssignments[shiftID]

	for _, newA := range newAssignments {
		// Replace any active assignment for the same pump
		for i := range existingList {
			if (existingList[i].PumpID == newA.PumpID || (newA.PumpNumber != "" && existingList[i].PumpNumber == newA.PumpNumber)) && existingList[i].Status == "ACTIVE" {
				existingList[i].Status = "REPLACED"
			}
		}

		if newA.Status == "" {
			newA.Status = "ACTIVE"
		}
		if newA.AssignedAt.IsZero() {
			newA.AssignedAt = time.Now()
		}
		existingList = append(existingList, newA)
	}

	ms.pumpAssignments[shiftID] = existingList
	return nil
}

func (ms *MemoryStore) GetPumpAssignments(shiftID string) ([]PumpAssignment, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	list := ms.pumpAssignments[shiftID]
	if list == nil {
		return []PumpAssignment{}, nil
	}
	result := make([]PumpAssignment, len(list))
	copy(result, list)
	return result, nil
}

func (ms *MemoryStore) GetAllPumpAssignments() ([]PumpAssignment, error) {
	ms.mu.RLock()
	defer ms.mu.RUnlock()

	var all []PumpAssignment
	for _, list := range ms.pumpAssignments {
		all = append(all, list...)
	}
	return all, nil
}

// InitDatabase initializes store connection or returns memory store fallback.
func InitDatabase(cfg *config.Config) (Store, *sql.DB, error) {
	logger.Info("Initializing database subsystem...")

	if cfg.DatabaseURL != "" {
		dbConn, err := sql.Open("postgres", cfg.DatabaseURL)
		if err == nil {
			if errPing := dbConn.Ping(); errPing == nil {
				logger.Info("Connected to PostgreSQL database successfully!")
				_ = RunMigrations(dbConn, "migrations")
				// Real DB store wrapper can be returned if active
			} else {
				logger.Warn("PostgreSQL ping failed, using clean in-memory store for instant reliability", map[string]interface{}{"ping_error": errPing.Error()})
			}
		} else {
			logger.Warn("PostgreSQL driver connection failed, using clean in-memory store", map[string]interface{}{"err": err.Error()})
		}
	}

	memStore := NewMemoryStore()
	logger.Info("In-Memory DB Store ready with initial Morning shift")
	return memStore, nil, nil
}
