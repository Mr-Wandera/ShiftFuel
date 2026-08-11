package api

import (
	"math"
	"net/http"
	"sort"
	"time"

	"shiftfuel/internal/db"
)

type VarianceHistoryItem struct {
	ShiftID        string  `json:"shift_id"`
	Date           string  `json:"date"`
	ShiftType      string  `json:"shift_type"`
	AttendantName  string  `json:"attendant_name"`
	SupervisorName string  `json:"supervisor_name"`
	Expected       float64 `json:"expected"`
	Accounted      float64 `json:"accounted"`
	Variance       float64 `json:"variance"`
	Status         string  `json:"status"`
	VarianceStatus string  `json:"variance_status"`
}

type CreditDashboardSummary struct {
	TotalOutstanding   float64                `json:"total_outstanding"`
	TopCompanies       []db.CompanyAccount    `json:"top_companies"`
	RecentTransactions []db.CreditTransaction `json:"recent_transactions"`
}

type DailySummaryData struct {
	Date                string  `json:"date"`
	TotalFuelSoldLitres float64 `json:"total_fuel_sold_litres"`
	TotalSalesAmount    float64 `json:"total_sales_amount"`
	TotalCollections    float64 `json:"total_collections"`
	TotalCredit         float64 `json:"total_credit"`
	TotalExpenses       float64 `json:"total_expenses"`
	FinalVariance       float64 `json:"final_variance"`
	ShiftCount          int     `json:"shift_count"`
	IsDailyComplete     bool    `json:"is_daily_complete"`
}

type ShiftStatusItem struct {
	ShiftID        string  `json:"shift_id"`
	ShiftType      string  `json:"shift_type"`
	Date           string  `json:"date"`
	Status         string  `json:"status"`          // OPEN, UNDER_REVIEW, APPROVED, LOCKED
	VarianceStatus string  `json:"variance_status"` // BALANCED, SHORT, OVER, UNDER_REVIEW, OPEN
	Variance       float64 `json:"variance"`
	Label          string  `json:"label"`           // e.g. "🟢 BALANCED", "🟡 UNDER REVIEW", "🔴 SHORT", "🔵 OVER", "⚪ OPEN"
}

type OwnerDashboardResponse struct {
	TodayDate           string                 `json:"today_date"`
	MorningShift        *db.Shift              `json:"morning_shift"`
	EveningShift        *db.Shift              `json:"evening_shift"`
	TotalFuelSoldLitres float64                `json:"total_fuel_sold_litres"`
	TotalSalesAmount    float64                `json:"total_sales_amount"`
	TotalCollections    float64                `json:"total_collections"`
	TotalCredit         float64                `json:"total_credit"`
	OutstandingCredit   float64                `json:"outstanding_credit"`
	ApprovedExpenses    float64                `json:"approved_expenses"`
	CurrentVariance     float64                `json:"current_variance"`
	CreditSummary       CreditDashboardSummary `json:"credit_summary"`
	VarianceHistory     []VarianceHistoryItem  `json:"variance_history"`
	DailySummary        DailySummaryData       `json:"daily_summary"`
	ShiftStatuses       []ShiftStatusItem      `json:"shift_statuses"`
}

type OwnerHandler struct {
	store db.Store
}

func NewOwnerHandler(store db.Store) *OwnerHandler {
	return &OwnerHandler{store: store}
}

func getShiftStatusLabel(status, varianceStatus string) string {
	if status == "OPEN" || status == "ACTIVE" {
		return "⚪ OPEN"
	}
	if status == "UNDER_REVIEW" {
		return "🟡 UNDER REVIEW"
	}
	switch varianceStatus {
	case "BALANCED":
		return "🟢 BALANCED"
	case "SHORT":
		return "🔴 SHORT"
	case "OVER":
		return "🔵 OVER"
	case "UNDER_REVIEW":
		return "🟡 UNDER REVIEW"
	default:
		return "⚪ " + status
	}
}

func (h *OwnerHandler) HandleGetOwnerDashboard(w http.ResponseWriter, r *http.Request) {
	shifts, err := h.store.GetShifts()
	if err != nil {
		SendError(w, http.StatusInternalServerError, "DB_ERROR", err.Error())
		return
	}

	todayDate := time.Now().Format("2006-01-02")
	if len(shifts) > 0 {
		// If no shift today, default todayDate to the latest shift's date for display
		hasToday := false
		for _, s := range shifts {
			if s.ShiftDate == todayDate {
				hasToday = true
				break
			}
		}
		if !hasToday {
			todayDate = shifts[len(shifts)-1].ShiftDate
		}
	}

	var morningShift *db.Shift
	var eveningShift *db.Shift
	var todayShifts []db.Shift

	for i := range shifts {
		s := shifts[i]
		if s.ShiftDate == todayDate {
			todayShifts = append(todayShifts, s)
			if s.ShiftType == "MORNING" {
				morningShift = &s
			} else if s.ShiftType == "EVENING" || s.ShiftType == "NIGHT" {
				eveningShift = &s
			}
		}
	}

	var totalFuelSoldToday float64
	var totalSalesToday float64
	var totalCollectionsToday float64
	var totalCreditToday float64
	var totalExpensesToday float64
	var currentVarianceToday float64

	for _, s := range todayShifts {
		readings, _ := h.store.GetMeterReadings(s.ID)
		for _, r := range readings {
			totalFuelSoldToday += r.VolumeSold
		}
		totalSalesToday += (s.ExpectedFuelSales + s.OtherSales)
		totalCollectionsToday += s.ActualCollections
		totalCreditToday += s.CreditSales
		totalExpensesToday += s.ExpensesTotal
		currentVarianceToday += s.Variance
	}

	// Company Accounts & Outstanding Credit
	companies, _ := h.store.GetCompanyAccounts()
	var totalOutstandingCredit float64
	for _, c := range companies {
		totalOutstandingCredit += c.OutstandingBalance
	}

	// Sort top companies by balance descending
	topCompanies := make([]db.CompanyAccount, len(companies))
	copy(topCompanies, companies)
	sort.Slice(topCompanies, func(i, j int) bool {
		return topCompanies[i].OutstandingBalance > topCompanies[j].OutstandingBalance
	})

	// Credit Transactions
	allCreditTxs, _ := h.store.GetAllCreditTransactions()
	sort.Slice(allCreditTxs, func(i, j int) bool {
		return allCreditTxs[i].CreatedAt.After(allCreditTxs[j].CreatedAt)
	})

	// Variance History
	var varianceHistory []VarianceHistoryItem
	var shiftStatuses []ShiftStatusItem

	for _, s := range shifts {
		accounted := s.ActualCollections + s.CreditSales + s.ExpensesTotal
		vItem := VarianceHistoryItem{
			ShiftID:        s.ID,
			Date:           s.ShiftDate,
			ShiftType:      s.ShiftType,
			AttendantName:  s.AttendantName,
			SupervisorName: s.SupervisorName,
			Expected:       s.ExpectedFuelSales + s.OtherSales,
			Accounted:      accounted,
			Variance:       s.Variance,
			Status:         s.Status,
			VarianceStatus: s.VarianceStatus,
		}
		varianceHistory = append(varianceHistory, vItem)

		sStatusItem := ShiftStatusItem{
			ShiftID:        s.ID,
			ShiftType:      s.ShiftType,
			Date:           s.ShiftDate,
			Status:         s.Status,
			VarianceStatus: s.VarianceStatus,
			Variance:       s.Variance,
			Label:          getShiftStatusLabel(s.Status, s.VarianceStatus),
		}
		shiftStatuses = append(shiftStatuses, sStatusItem)
	}

	isDailyComplete := len(todayShifts) >= 2
	for _, s := range todayShifts {
		if s.Status == "OPEN" || s.Status == "ACTIVE" {
			isDailyComplete = false
		}
	}

	dailySummary := DailySummaryData{
		Date:                todayDate,
		TotalFuelSoldLitres: math.Round(totalFuelSoldToday*100) / 100,
		TotalSalesAmount:    math.Round(totalSalesToday*100) / 100,
		TotalCollections:    math.Round(totalCollectionsToday*100) / 100,
		TotalCredit:         math.Round(totalCreditToday*100) / 100,
		TotalExpenses:       math.Round(totalExpensesToday*100) / 100,
		FinalVariance:       math.Round(currentVarianceToday*100) / 100,
		ShiftCount:          len(todayShifts),
		IsDailyComplete:     isDailyComplete,
	}

	resp := OwnerDashboardResponse{
		TodayDate:           todayDate,
		MorningShift:        morningShift,
		EveningShift:        eveningShift,
		TotalFuelSoldLitres: math.Round(totalFuelSoldToday*100) / 100,
		TotalSalesAmount:    math.Round(totalSalesToday*100) / 100,
		TotalCollections:    math.Round(totalCollectionsToday*100) / 100,
		TotalCredit:         math.Round(totalCreditToday*100) / 100,
		OutstandingCredit:   math.Round(totalOutstandingCredit*100) / 100,
		ApprovedExpenses:    math.Round(totalExpensesToday*100) / 100,
		CurrentVariance:     math.Round(currentVarianceToday*100) / 100,
		CreditSummary: CreditDashboardSummary{
			TotalOutstanding:   math.Round(totalOutstandingCredit*100) / 100,
			TopCompanies:       topCompanies,
			RecentTransactions: allCreditTxs,
		},
		VarianceHistory: varianceHistory,
		DailySummary:    dailySummary,
		ShiftStatuses:   shiftStatuses,
	}

	SendSuccess(w, http.StatusOK, resp)
}
