package api

import (
	"fmt"
	"math"
	"strconv"
	"shiftfuel/internal/currency"
	"shiftfuel/internal/db"
)

type PumpSummary struct {
	PumpID           string  `json:"pump_id"`
	PumpNumber       string  `json:"pump_number"`
	AttendantName    string  `json:"attendant_name,omitempty"`
	VolumeSold       float64 `json:"volume_sold"`
	TotalSalesAmount float64 `json:"total_sales_amount"`
	HasDiscrepancy   bool    `json:"has_discrepancy"`
}

type ReconciliationResult struct {
	ShiftID                string        `json:"shift_id"`
	TotalExpectedFuelSales float64       `json:"total_expected_fuel_sales"`
	TotalVolumeSold        float64       `json:"total_volume_sold"`
	TotalOtherSales        float64       `json:"total_other_sales"`
	TotalCreditSales       float64       `json:"total_credit_sales"`
	TotalExpenses          float64       `json:"total_expenses"`
	NetExpectedCash        float64       `json:"net_expected_cash"`
	ActualCashCollected    float64       `json:"actual_cash_collected"`
	ActualCardCollected    float64       `json:"actual_card_collected"`
	ActualMobileCollected  float64       `json:"actual_mobile_collected"`
	TotalActualCollection  float64       `json:"total_actual_collection"`
	TotalAccounted         float64       `json:"total_accounted"`
	Variance               float64       `json:"variance"`
	VarianceAmount         float64       `json:"variance_amount"`
	VarianceStatus         string        `json:"variance_status"` // BALANCED, SHORT, OVER, UNDER_REVIEW
	Explanation            string        `json:"explanation"`
	NozzlesProcessed       int           `json:"nozzles_processed"`
	PumpSummaries          []PumpSummary `json:"pump_summaries"`
	HasMeterDiscrepancy    bool          `json:"has_meter_discrepancy"`
	CurrencySymbol         string        `json:"currency_symbol,omitempty"`
}

// CalculateReconciliation executes backend reconciliation logic for a shift.
func CalculateReconciliation(
	readings []db.MeterReading,
	collections *db.Collection,
	creditTxs []db.CreditTransaction,
	expenses []db.Expense,
	otherSales float64,
	currSymbolOpt ...string,
) ReconciliationResult {
	currSymbol := "KSh"
	decimals := 2

	if len(currSymbolOpt) > 0 && currSymbolOpt[0] != "" {
		currSymbol = currSymbolOpt[0]
	}
	if len(currSymbolOpt) > 1 {
		if d, err := strconv.Atoi(currSymbolOpt[1]); err == nil {
			decimals = d
		}
	} else if curr, ok := currency.GetCurrency(currSymbol); ok {
		decimals = curr.DefaultDecimals
	}

	var fuelSales float64
	var totalVolume float64
	hasMeterDiscrepancy := false

	pumpMap := make(map[string]*PumpSummary)
	var pumpOrder []string

	for i := range readings {
		r := &readings[i]
		volume := r.ClosingReading - r.OpeningReading
		if volume < 0 {
			volume = 0
			if r.ClosingReading > 0 {
				hasMeterDiscrepancy = true
			}
		}
		if r.DiscrepancyFlag {
			hasMeterDiscrepancy = true
		}

		r.VolumeSold = currency.RoundMoney(volume, 2)
		r.TotalSalesAmount = currency.RoundMoney(volume*r.UnitPrice, decimals)

		totalVolume += r.VolumeSold
		fuelSales += r.TotalSalesAmount

		pID := r.PumpID
		if pID == "" {
			pID = "PUMP-UNKNOWN"
		}
		if _, exists := pumpMap[pID]; !exists {
			pumpMap[pID] = &PumpSummary{
				PumpID:     pID,
				PumpNumber: pID,
			}
			pumpOrder = append(pumpOrder, pID)
		}
		pumpMap[pID].VolumeSold = currency.RoundMoney(pumpMap[pID].VolumeSold+r.VolumeSold, 2)
		pumpMap[pID].TotalSalesAmount = currency.RoundMoney(pumpMap[pID].TotalSalesAmount+r.TotalSalesAmount, decimals)
		if r.DiscrepancyFlag || (r.ClosingReading > 0 && r.ClosingReading < r.OpeningReading) {
			pumpMap[pID].HasDiscrepancy = true
		}
	}

	pumpSummaries := make([]PumpSummary, 0, len(pumpOrder))
	for _, pid := range pumpOrder {
		pumpSummaries = append(pumpSummaries, *pumpMap[pid])
	}

	var totalCredit float64
	for _, tx := range creditTxs {
		if tx.Status != "REJECTED" {
			totalCredit += tx.Amount
		}
	}

	var totalExpenses float64
	for _, exp := range expenses {
		// Only APPROVED expenses participate in official shift reconciliation
		if exp.Status == "APPROVED" || exp.Status == "" {
			totalExpenses += exp.Amount
		}
	}

	fuelSales = currency.RoundMoney(fuelSales, decimals)
	totalVolume = currency.RoundMoney(totalVolume, 2)
	otherSales = currency.RoundMoney(otherSales, decimals)
	totalCredit = currency.RoundMoney(totalCredit, decimals)
	totalExpenses = currency.RoundMoney(totalExpenses, decimals)

	netExpectedCash := currency.RoundMoney((fuelSales+otherSales)-(totalCredit+totalExpenses), decimals)

	var cashCollected, cardCollected, mobileCollected, totalCollected float64
	if collections != nil {
		cashCollected = currency.RoundMoney(collections.CashCollected, decimals)
		cardCollected = currency.RoundMoney(collections.CardCollected, decimals)
		mobileCollected = currency.RoundMoney(collections.MobileMoneyCollected, decimals)
		totalCollected = currency.RoundMoney(cashCollected+cardCollected+mobileCollected, decimals)
	}

	totalAccounted := currency.RoundMoney(totalCollected+totalCredit+totalExpenses, decimals)
	totalExpected := currency.RoundMoney(fuelSales+otherSales, decimals)
	variance := currency.RoundMoney(totalAccounted-totalExpected, decimals)
	varAmt := math.Abs(variance)

	var varStatus string
	var explanation string

	fmtExpected := currency.FormatMoney(totalExpected, currSymbol, decimals)
	fmtAccounted := currency.FormatMoney(totalAccounted, currSymbol, decimals)
	fmtVarAmt := currency.FormatMoney(varAmt, currSymbol, decimals)

	if hasMeterDiscrepancy {
		varStatus = "UNDER_REVIEW"
		explanation = fmt.Sprintf("Shift is under review due to meter discrepancies (e.g., closing reading lower than opening reading or unverified meter rollover). Expected sales: %s, Total accounted: %s.", fmtExpected, fmtAccounted)
	} else if varAmt < 0.01 {
		variance = 0.00
		varAmt = 0.00
		varStatus = "BALANCED"
		explanation = fmt.Sprintf("Shift is balanced. Total accounted amount (%s) matches total expected sales (%s).", fmtAccounted, fmtExpected)
	} else if variance < 0 {
		varStatus = "SHORT"
		explanation = fmt.Sprintf("Shift has a shortage of %s. Total accounted amount (%s) is less than total expected sales (%s). Breakdown: Cash %s + M-Pesa %s + Card %s + Credit %s + Expenses %s.",
			fmtVarAmt, fmtAccounted, fmtExpected,
			currency.FormatMoney(cashCollected, currSymbol, decimals),
			currency.FormatMoney(mobileCollected, currSymbol, decimals),
			currency.FormatMoney(cardCollected, currSymbol, decimals),
			currency.FormatMoney(totalCredit, currSymbol, decimals),
			currency.FormatMoney(totalExpenses, currSymbol, decimals))
	} else {
		varStatus = "OVER"
		explanation = fmt.Sprintf("Shift has an overage of %s. Total accounted amount (%s) exceeds total expected sales (%s). Breakdown: Cash %s + M-Pesa %s + Card %s + Credit %s + Expenses %s.",
			fmtVarAmt, fmtAccounted, fmtExpected,
			currency.FormatMoney(cashCollected, currSymbol, decimals),
			currency.FormatMoney(mobileCollected, currSymbol, decimals),
			currency.FormatMoney(cardCollected, currSymbol, decimals),
			currency.FormatMoney(totalCredit, currSymbol, decimals),
			currency.FormatMoney(totalExpenses, currSymbol, decimals))
	}

	return ReconciliationResult{
		TotalExpectedFuelSales: fuelSales,
		TotalVolumeSold:        totalVolume,
		TotalOtherSales:        otherSales,
		TotalCreditSales:       totalCredit,
		TotalExpenses:          totalExpenses,
		NetExpectedCash:        netExpectedCash,
		ActualCashCollected:    cashCollected,
		ActualCardCollected:    cardCollected,
		ActualMobileCollected:  mobileCollected,
		TotalActualCollection:  totalCollected,
		TotalAccounted:         totalAccounted,
		Variance:               variance,
		VarianceAmount:         varAmt,
		VarianceStatus:         varStatus,
		Explanation:            explanation,
		NozzlesProcessed:       len(readings),
		PumpSummaries:          pumpSummaries,
		HasMeterDiscrepancy:    hasMeterDiscrepancy,
		CurrencySymbol:         currSymbol,
	}
}

func roundTwoDecimals(val float64) float64 {
	return math.Round(val*100) / 100
}

// CalculateReconciliationWithAssignments calculates reconciliation and maps attendant names to pump summaries.
func CalculateReconciliationWithAssignments(
	readings []db.MeterReading,
	collections *db.Collection,
	creditTxs []db.CreditTransaction,
	expenses []db.Expense,
	otherSales float64,
	assignments []db.PumpAssignment,
	currSymbolOpt ...string,
) ReconciliationResult {
	res := CalculateReconciliation(readings, collections, creditTxs, expenses, otherSales, currSymbolOpt...)
	if len(assignments) == 0 {
		return res
	}

	attendantByPump := make(map[string]string)
	for _, a := range assignments {
		if a.Status == "ACTIVE" || a.Status == "" {
			if a.PumpID != "" {
				attendantByPump[a.PumpID] = a.AttendantName
			}
			if a.PumpNumber != "" {
				attendantByPump[a.PumpNumber] = a.AttendantName
			}
		}
	}

	for i := range res.PumpSummaries {
		p := &res.PumpSummaries[i]
		if name, ok := attendantByPump[p.PumpID]; ok && name != "" {
			p.AttendantName = name
		} else if name, ok := attendantByPump[p.PumpNumber]; ok && name != "" {
			p.AttendantName = name
		}
	}
	return res
}
