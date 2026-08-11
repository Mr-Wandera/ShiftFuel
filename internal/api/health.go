package api

import (
	"net/http"
	"time"
	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
)

var startTime = time.Now()

type HealthResponse struct {
	Status      string    `json:"status"`
	ServiceName string    `json:"service_name"`
	Version     string    `json:"version"`
	Uptime      string    `json:"uptime"`
	Timestamp   time.Time `json:"timestamp"`
	Database    string    `json:"database"`
	StationName string    `json:"station_name"`
}

func HandleHealth(cfg *config.Config, store db.Store) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		dbStatus := "connected"
		if err := store.Ping(); err != nil {
			dbStatus = "disconnected"
		}

		health := HealthResponse{
			Status:      "ok",
			ServiceName: "ShiftFuel API",
			Version:     "1.0.0-phase0",
			Uptime:      time.Since(startTime).Round(time.Second).String(),
			Timestamp:   time.Now(),
			Database:    dbStatus,
			StationName: cfg.StationName,
		}

		SendSuccess(w, http.StatusOK, health)
	}
}
