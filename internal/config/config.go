package config

import (
	"os"
	"strconv"
)

// Config holds the application configuration parameters.
type Config struct {
	Env          string
	Port         int
	DatabaseURL  string
	LogLevel     string
	StationName  string
}

// LoadConfig initializes application configuration from environment variables with sensible defaults.
func LoadConfig() *Config {
	portStr := getEnv("GO_SERVER_PORT", "8085")
	port, err := strconv.Atoi(portStr)
	if err != nil {
		port = 8085
	}

	return &Config{
		Env:         getEnv("ENV", "development"),
		Port:        port,
		DatabaseURL: getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/shiftfuel?sslmode=disable"),
		LogLevel:    getEnv("LOG_LEVEL", "info"),
		StationName: getEnv("STATION_NAME", "ShiftFuel Central Station #101"),
	}
}

func getEnv(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return fallback
}
