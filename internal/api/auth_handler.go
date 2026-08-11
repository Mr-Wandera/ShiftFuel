package api

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"shiftfuel/internal/db"
)

type AuthHandler struct {
	store   db.Store
	authMgr *AuthManager
}

func NewAuthHandler(store db.Store, authMgr *AuthManager) *AuthHandler {
	return &AuthHandler{
		store:   store,
		authMgr: authMgr,
	}
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type ChangePasswordRequest struct {
	OldPassword string `json:"old_password"`
	NewPassword string `json:"new_password"`
}

type CreateUserRequest struct {
	Username  string `json:"username"`
	FullName  string `json:"full_name"`
	Role      string `json:"role"`
	Password  string `json:"password"`
	StationID string `json:"station_id,omitempty"`
}

type DisableUserRequest struct {
	UserID string `json:"user_id"`
	Reason string `json:"reason,omitempty"`
}

func (h *AuthHandler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	username := strings.TrimSpace(req.Username)
	if username == "" || req.Password == "" {
		SendError(w, http.StatusBadRequest, "MISSING_FIELDS", "Username and password are required")
		return
	}

	ip := r.RemoteAddr
	rateLimitKey := ip + "_" + strings.ToLower(username)
	if !h.authMgr.CheckRateLimit(rateLimitKey) {
		SendError(w, http.StatusTooManyRequests, "RATE_LIMITED", "Too many failed login attempts. Please wait a minute before trying again.")
		return
	}

	user, err := h.store.GetUserByUsername(username)
	if err != nil || user == nil || !db.CheckPasswordHash(req.Password, user.PasswordHash) {
		h.authMgr.RecordFailedAttempt(rateLimitKey)
		SendError(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Invalid username or password")
		return
	}

	if !user.Active {
		SendError(w, http.StatusUnauthorized, "ACCOUNT_DISABLED", "User account is disabled. Contact system supervisor or owner.")
		return
	}

	h.authMgr.ClearRateLimit(rateLimitKey)
	sess := h.authMgr.CreateSession(user)

	// Set session cookie
	http.SetCookie(w, &http.Cookie{
		Name:     "shiftfuel_session",
		Value:    sess.Token,
		Path:     "/",
		Expires:  sess.ExpiresAt,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})

	// Record audit log
	_ = h.store.AddAuditLog(&db.AuditLog{
		ShiftID:        "",
		EntityType:     "USER_LOGIN",
		EntityID:       user.ID,
		User:           user.FullName + " (" + user.Role + ")",
		OriginalValue:  "",
		CorrectedValue: "LOGGED_IN",
		Reason:         "User authentication successful",
		Timestamp:      time.Now(),
	})

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"token": sess.Token,
		"user": map[string]interface{}{
			"id":         user.ID,
			"username":   user.Username,
			"full_name":  user.FullName,
			"role":       user.Role,
			"station_id": user.StationID,
			"active":     user.Active,
		},
		"expires_at": sess.ExpiresAt,
	})
}

func (h *AuthHandler) HandleLogout(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if ok && userCtx != nil {
		h.authMgr.RevokeSession(userCtx.Token)

		_ = h.store.AddAuditLog(&db.AuditLog{
			EntityType:     "USER_LOGOUT",
			EntityID:       userCtx.UserID,
			User:           userCtx.FullName + " (" + userCtx.Role + ")",
			OriginalValue:  "ACTIVE",
			CorrectedValue: "LOGGED_OUT",
			Reason:         "User logged out",
			Timestamp:      time.Now(),
		})
	}

	http.SetCookie(w, &http.Cookie{
		Name:     "shiftfuel_session",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
	})

	SendSuccess(w, http.StatusOK, map[string]string{"message": "Logged out successfully"})
}

func (h *AuthHandler) HandleGetMe(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if !ok || userCtx == nil {
		SendError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated")
		return
	}

	user, err := h.store.GetUserByID(userCtx.UserID)
	if err != nil || user == nil {
		SendError(w, http.StatusNotFound, "USER_NOT_FOUND", "Authenticated user record not found")
		return
	}

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"id":         user.ID,
		"username":   user.Username,
		"full_name":  user.FullName,
		"role":       user.Role,
		"station_id": user.StationID,
		"active":     user.Active,
	})
}

func (h *AuthHandler) HandleChangePassword(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if !ok || userCtx == nil {
		SendError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated")
		return
	}

	var req ChangePasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if req.OldPassword == "" || req.NewPassword == "" {
		SendError(w, http.StatusBadRequest, "MISSING_FIELDS", "Old password and new password are required")
		return
	}

	if len(req.NewPassword) < 6 {
		SendError(w, http.StatusBadRequest, "WEAK_PASSWORD", "New password must be at least 6 characters long")
		return
	}

	user, err := h.store.GetUserByID(userCtx.UserID)
	if err != nil || user == nil {
		SendError(w, http.StatusNotFound, "USER_NOT_FOUND", "User not found")
		return
	}

	if !db.CheckPasswordHash(req.OldPassword, user.PasswordHash) {
		SendError(w, http.StatusBadRequest, "INVALID_OLD_PASSWORD", "Current password is incorrect")
		return
	}

	user.PasswordHash = db.HashPassword(req.NewPassword)
	if err := h.store.UpdateUser(user); err != nil {
		SendError(w, http.StatusInternalServerError, "UPDATE_FAILED", "Failed to update password")
		return
	}

	_ = h.store.AddAuditLog(&db.AuditLog{
		EntityType:     "PASSWORD_CHANGE",
		EntityID:       user.ID,
		User:           user.FullName + " (" + user.Role + ")",
		OriginalValue:  "OLD_PASSWORD",
		CorrectedValue: "NEW_PASSWORD_SET",
		Reason:         "User self-service password update",
		Timestamp:      time.Now(),
	})

	SendSuccess(w, http.StatusOK, map[string]string{"message": "Password changed successfully"})
}

func (h *AuthHandler) HandleCreateUser(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if !ok || userCtx == nil {
		SendError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated")
		return
	}

	var req CreateUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if strings.TrimSpace(req.Username) == "" || strings.TrimSpace(req.FullName) == "" || strings.TrimSpace(req.Password) == "" {
		SendError(w, http.StatusBadRequest, "MISSING_FIELDS", "Username, full_name, and password are required")
		return
	}

	if len(req.Password) < 6 {
		SendError(w, http.StatusBadRequest, "WEAK_PASSWORD", "Password must be at least 6 characters long")
		return
	}

	stationID := userCtx.StationID
	if stationID == "" {
		stationID = req.StationID
	}
	if stationID == "" {
		stationID = "STATION-01"
	}

	newUser := &db.User{
		StationID:    stationID,
		Username:     strings.TrimSpace(req.Username),
		FullName:     strings.TrimSpace(req.FullName),
		Role:         req.Role,
		PasswordHash: db.HashPassword(req.Password),
		Active:       true,
	}

	if err := h.store.CreateUser(newUser); err != nil {
		SendError(w, http.StatusBadRequest, "USER_CREATION_FAILED", err.Error())
		return
	}

	_ = h.store.AddAuditLog(&db.AuditLog{
		EntityType:     "USER_CREATION",
		EntityID:       newUser.ID,
		User:           userCtx.FullName + " (" + userCtx.Role + ")",
		OriginalValue:  "",
		CorrectedValue: newUser.Username + " (" + newUser.Role + ")",
		Reason:         "New user account created by supervisor/owner",
		Timestamp:      time.Now(),
	})

	SendSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":         newUser.ID,
		"username":   newUser.Username,
		"full_name":  newUser.FullName,
		"role":       newUser.Role,
		"station_id": newUser.StationID,
		"active":     newUser.Active,
	})
}

func (h *AuthHandler) HandleDisableUser(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if !ok || userCtx == nil {
		SendError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated")
		return
	}

	var req DisableUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		SendError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	if req.UserID == "" {
		SendError(w, http.StatusBadRequest, "MISSING_USER_ID", "Target user_id is required")
		return
	}

	// Prevent self-disablement
	if req.UserID == userCtx.UserID {
		SendError(w, http.StatusBadRequest, "CANNOT_DISABLE_SELF", "You cannot disable your own user account")
		return
	}

	targetUser, err := h.store.GetUserByID(req.UserID)
	if err != nil || targetUser == nil {
		SendError(w, http.StatusNotFound, "USER_NOT_FOUND", "Target user not found")
		return
	}

	// Multi-station isolation check
	if targetUser.StationID != userCtx.StationID && userCtx.Role != "OWNER_MANAGER" {
		SendError(w, http.StatusForbidden, "STATION_MISMATCH", "Cannot modify users belonging to another station")
		return
	}

	targetUser.Active = false
	if err := h.store.UpdateUser(targetUser); err != nil {
		SendError(w, http.StatusInternalServerError, "UPDATE_FAILED", "Failed to disable user account")
		return
	}

	// Revoke active sessions
	h.authMgr.RevokeUserSessions(targetUser.ID)

	reason := req.Reason
	if reason == "" {
		reason = "Account disabled by administrative action"
	}

	_ = h.store.AddAuditLog(&db.AuditLog{
		EntityType:     "USER_DISABLED",
		EntityID:       targetUser.ID,
		User:           userCtx.FullName + " (" + userCtx.Role + ")",
		OriginalValue:  "ACTIVE",
		CorrectedValue: "DISABLED",
		Reason:         reason,
		Timestamp:      time.Now(),
	})

	SendSuccess(w, http.StatusOK, map[string]interface{}{
		"message": "User account disabled successfully",
		"user_id": targetUser.ID,
		"active":  targetUser.Active,
	})
}

func (h *AuthHandler) HandleGetUsers(w http.ResponseWriter, r *http.Request) {
	userCtx, ok := GetUserContext(r.Context())
	if !ok || userCtx == nil {
		SendError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Not authenticated")
		return
	}

	users, err := h.store.GetUsers(userCtx.StationID)
	if err != nil {
		SendError(w, http.StatusInternalServerError, "FETCH_FAILED", "Failed to retrieve user list")
		return
	}

	// Sanitize output (omit PasswordHash)
	sanitized := make([]map[string]interface{}, 0, len(users))
	for _, u := range users {
		sanitized = append(sanitized, map[string]interface{}{
			"id":         u.ID,
			"username":   u.Username,
			"full_name":  u.FullName,
			"role":       u.Role,
			"station_id": u.StationID,
			"active":     u.Active,
			"created_at": u.CreatedAt,
		})
	}

	SendSuccess(w, http.StatusOK, map[string]interface{}{"users": sanitized})
}
