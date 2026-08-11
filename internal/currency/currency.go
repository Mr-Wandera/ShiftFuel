package currency

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

type EACCurrency struct {
	Country          string `json:"country"`
	CurrencyName     string `json:"currency_name"`
	Code             string `json:"code"`
	Symbol           string `json:"symbol"`
	DefaultDecimals   int    `json:"default_decimals"`
}

var SupportedCurrencies = map[string]EACCurrency{
	"BIF": {Country: "Burundi", CurrencyName: "Burundian Franc", Code: "BIF", Symbol: "FBu", DefaultDecimals: 0},
	"CDF": {Country: "Democratic Republic of Congo", CurrencyName: "Congolese Franc", Code: "CDF", Symbol: "FC", DefaultDecimals: 2},
	"KES": {Country: "Kenya", CurrencyName: "Kenyan Shilling", Code: "KES", Symbol: "KSh", DefaultDecimals: 2},
	"RWF": {Country: "Rwanda", CurrencyName: "Rwandan Franc", Code: "RWF", Symbol: "FRw", DefaultDecimals: 0},
	"SOS": {Country: "Somalia", CurrencyName: "Somali Shilling", Code: "SOS", Symbol: "So.Sh.", DefaultDecimals: 0},
	"SSP": {Country: "South Sudan", CurrencyName: "South Sudanese Pound", Code: "SSP", Symbol: "SSP", DefaultDecimals: 2},
	"TZS": {Country: "Tanzania", CurrencyName: "Tanzanian Shilling", Code: "TZS", Symbol: "TSh", DefaultDecimals: 2},
	"UGX": {Country: "Uganda", CurrencyName: "Ugandan Shilling", Code: "UGX", Symbol: "USh", DefaultDecimals: 0},
}

func SupportedCurrenciesList() []EACCurrency {
	var list []EACCurrency
	for _, c := range SupportedCurrencies {
		list = append(list, c)
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].Country < list[j].Country
	})
	return list
}

func GetCurrency(codeOrCountry string) (EACCurrency, bool) {
	upper := strings.ToUpper(strings.TrimSpace(codeOrCountry))
	if curr, ok := SupportedCurrencies[upper]; ok {
		return curr, true
	}
	for _, curr := range SupportedCurrencies {
		if strings.EqualFold(curr.Country, codeOrCountry) || strings.EqualFold(curr.Code, codeOrCountry) {
			return curr, true
		}
	}
	// Default to Kenya/KES
	return SupportedCurrencies["KES"], false
}

// ToMinorUnits converts monetary amount to integer minor units based on decimal precision
func ToMinorUnits(amount float64, decimals int) int64 {
	factor := math.Pow(10, float64(decimals))
	return int64(math.Round(amount * factor))
}

// FromMinorUnits converts integer minor units back to floating amount with exact precision
func FromMinorUnits(minor int64, decimals int) float64 {
	factor := math.Pow(10, float64(decimals))
	return float64(minor) / factor
}

// RoundMoney performs safe financial rounding according to decimal places
func RoundMoney(amount float64, decimals int) float64 {
	factor := math.Pow(10, float64(decimals))
	return math.Round(amount*factor) / factor
}

// FormatMoney formats money amount safely with symbol and decimals
func FormatMoney(amount float64, symbol string, decimals int) string {
	if symbol == "" {
		symbol = "KSh"
	}
	rounded := RoundMoney(amount, decimals)
	if decimals <= 0 {
		return fmt.Sprintf("%s %s", symbol, formatWithCommas(int64(math.Round(rounded))))
	}
	
	absVal := math.Abs(rounded)
	intPart := int64(math.Floor(absVal))
	factor := math.Pow(10, float64(decimals))
	fracPart := int64(math.Round((absVal - float64(intPart)) * factor))
	
	// Handle rollover if fracPart rounded up to factor
	if float64(fracPart) >= factor {
		intPart += 1
		fracPart = 0
	}

	sign := ""
	if rounded < 0 {
		sign = "-"
	}
	return fmt.Sprintf("%s%s %s.%0*d", sign, symbol, formatWithCommas(intPart), decimals, fracPart)
}

func formatWithCommas(n int64) string {
	in := fmt.Sprintf("%d", n)
	out := ""
	for i, c := range in {
		if i > 0 && (len(in)-i)%3 == 0 {
			out += ","
		}
		out += string(c)
	}
	return out
}

// FormatLitres explicitly formats fuel quantity with L suffix to distinguish from currency
func FormatLitres(litres float64) string {
	return fmt.Sprintf("%.2f L", litres)
}
