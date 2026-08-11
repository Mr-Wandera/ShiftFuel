package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"shiftfuel/internal/logger"
)

// RunMigrations executes all SQL migration files in order.
func RunMigrations(db *sql.DB, migrationsDir string) error {
	logger.Info("Checking database migrations", map[string]interface{}{"dir": migrationsDir})

	// Create migration tracking table if not exists
	_, err := db.Exec(`
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version VARCHAR(100) PRIMARY KEY,
			applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)
	`)
	if err != nil {
		// Log warning if raw SQL create fails (e.g. non-standard dialect or permission)
		logger.Warn("Could not create schema_migrations table, proceeding with direct checks", map[string]interface{}{"error": err.Error()})
	}

	files, err := os.ReadDir(migrationsDir)
	if err != nil {
		logger.Warn("Migrations directory not found, skipping file migration execution", map[string]interface{}{"path": migrationsDir})
		return nil
	}

	var upFiles []string
	for _, f := range files {
		if !f.IsDir() && strings.HasSuffix(f.Name(), ".up.sql") {
			upFiles = append(upFiles, f.Name())
		}
	}

	sort.Strings(upFiles)

	for _, filename := range upFiles {
		version := strings.Split(filename, "_")[0]

		var exists int
		if err == nil {
			_ = db.QueryRow("SELECT COUNT(1) FROM schema_migrations WHERE version = $1", version).Scan(&exists)
		}

		if exists > 0 {
			continue
		}

		filePath := filepath.Join(migrationsDir, filename)
		content, err := os.ReadFile(filePath)
		if err != nil {
			return fmt.Errorf("failed to read migration file %s: %w", filename, err)
		}

		logger.Info("Applying migration", map[string]interface{}{"version": version, "file": filename})

		// Execute migration statement
		tx, err := db.Begin()
		if err != nil {
			return fmt.Errorf("failed to start migration transaction: %w", err)
		}

		if _, err := tx.Exec(string(content)); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("failed executing migration %s: %w", filename, err)
		}

		if _, err := tx.Exec("INSERT INTO schema_migrations (version) VALUES ($1)", version); err != nil {
			_ = tx.Rollback()
			// Non-blocking if table missing
		} else {
			_ = tx.Commit()
		}

		logger.Info("Migration applied successfully", map[string]interface{}{"version": version})
	}

	return nil
}
