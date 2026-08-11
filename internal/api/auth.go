package api

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"

	"shiftfuel/internal/db"
)

type Session struct {
	Token     string    `json:"token"`
	UserID    string    `json:"user_id"`
	Username  string    `json:"username"`
	FullName  string    `json:"full_name"`
	Role      string    `json:"role"`
	StationID string    `json:"station_id"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
}

type rateLimitEntry struct {
	attempts    int
	lastAttempt time.Time
}

type AuthManager struct {
	mu           sync.RWMutex
	sessions     map[string]*Session  // token -> Session
	userSessions map[string][]string // userID -> slice of tokens
	rateLimiter  map[string]*rateLimitEntry
	sessionTTL   time.Duration
}

func NewAuthManager() *AuthManager {
	am := &AuthManager{
		sessions:     make(map[string]*Session),
		userSessions: make(map[string][]string),
		rateLimiter:  make(map[string]*rateLimitEntry),
		sessionTTL:   12 * time.Hour,
	}

	// Periodic cleanup of expired sessions and old rate limiter entries
	go func() {
		ticker := time.NewTicker(15 * time.Minute)
		for range ticker.C {
			am.cleanup()
		}
	}()

	return am
}

func (am *AuthManager) CreateSession(user *db.User) *Session {
	am.mu.Lock()
	defer am.mu.Unlock()

	b := make([]byte, 24)
	_, _ = rand.Read(b)
	token := "sf_sess_" + hex.EncodeToString(b)

	now := time.Now()
	sess := &Session{
		Token:     token,
		UserID:    user.ID,
		Username:  user.Username,
		FullName:  user.FullName,
		Role:      user.Role,
		StationID: user.StationID,
		CreatedAt: now,
		ExpiresAt: now.Add(am.sessionTTL),
	}

	am.sessions[token] = sess
	am.userSessions[user.ID] = append(am.userSessions[user.ID], token)

	return sess
}

func (am *AuthManager) GetSession(token string) (*Session, bool) {
	if token == "" {
		return nil, false
	}
	am.mu.RLock()
	defer am.mu.RUnlock()

	sess, exists := am.sessions[token]
	if !exists {
		return nil, false
	}

	if time.Now().After(sess.ExpiresAt) {
		return nil, false
	}

	return sess, true
}

func (am *AuthManager) RevokeSession(token string) {
	am.mu.Lock()
	defer am.mu.Unlock()

	if sess, exists := am.sessions[token]; exists {
		delete(am.sessions, token)

		// Remove from userSessions slice
		tokens := am.userSessions[sess.UserID]
		filtered := make([]string, 0, len(tokens))
		for _, t := range tokens {
			if t != token {
				filtered = append(filtered, t)
			}
		}
		am.userSessions[sess.UserID] = filtered
	}
}

func (am *AuthManager) RevokeUserSessions(userID string) {
	am.mu.Lock()
	defer am.mu.Unlock()

	tokens := am.userSessions[userID]
	for _, t := range tokens {
		delete(am.sessions, t)
	}
	delete(am.userSessions, userID)
}

func (am *AuthManager) CheckRateLimit(key string) bool {
	am.mu.Lock()
	defer am.mu.Unlock()

	now := time.Now()
	entry, exists := am.rateLimiter[key]
	if !exists {
		return true
	}

	// Reset window after 1 minute
	if now.Sub(entry.lastAttempt) > time.Minute {
		delete(am.rateLimiter, key)
		return true
	}

	// Limit to max 5 failed attempts per minute
	if entry.attempts >= 5 {
		return false
	}

	return true
}

func (am *AuthManager) RecordFailedAttempt(key string) {
	am.mu.Lock()
	defer am.mu.Unlock()

	now := time.Now()
	entry, exists := am.rateLimiter[key]
	if !exists || now.Sub(entry.lastAttempt) > time.Minute {
		am.rateLimiter[key] = &rateLimitEntry{
			attempts:    1,
			lastAttempt: now,
		}
	} else {
		entry.attempts++
		entry.lastAttempt = now
	}
}

func (am *AuthManager) ClearRateLimit(key string) {
	am.mu.Lock()
	defer am.mu.Unlock()
	delete(am.rateLimiter, key)
}

func (am *AuthManager) cleanup() {
	am.mu.Lock()
	defer am.mu.Unlock()

	now := time.Now()
	for token, sess := range am.sessions {
		if now.After(sess.ExpiresAt) {
			delete(am.sessions, token)
		}
	}

	for key, entry := range am.rateLimiter {
		if now.Sub(entry.lastAttempt) > 5*time.Minute {
			delete(am.rateLimiter, key)
		}
	}
}
