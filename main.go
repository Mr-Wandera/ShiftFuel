package main

import (
	"fmt"
	"net/http"
	"os"
	"shiftfuel/internal/api"
	"shiftfuel/internal/config"
	"shiftfuel/internal/db"
	"shiftfuel/internal/logger"
)

func main() {
	cfg := config.LoadConfig()
	logger.Info("Starting ShiftFuel Go Backend Service...", map[string]interface{}{
		"env":  cfg.Env,
		"port": cfg.Port,
	})

	store, _, err := db.InitDatabase(cfg)
	if err != nil {
		logger.Error("Failed to initialize database", map[string]interface{}{"error": err.Error()})
		os.Exit(1)
	}

	router := api.NewRouter(cfg, store)

	addr := fmt.Sprintf("0.0.0.0:%d", cfg.Port)
	logger.Info(fmt.Sprintf("ShiftFuel API Server listening on %s", addr))

	if err := http.ListenAndServe(addr, router); err != nil {
		logger.Error("HTTP server exited with error", map[string]interface{}{"error": err.Error()})
		os.Exit(1)
	}
}
