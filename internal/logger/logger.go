package logger

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"time"
)

type Level string

const (
	LevelInfo  Level = "INFO"
	LevelWarn  Level = "WARN"
	LevelError Level = "ERROR"
	LevelDebug Level = "DEBUG"
)

type Logger struct {
	out io.Writer
}

type LogEntry struct {
	Timestamp string                 `json:"timestamp"`
	Level     Level                  `json:"level"`
	Message   string                 `json:"message"`
	Fields    map[string]interface{} `json:"fields,omitempty"`
}

var DefaultLogger = New(os.Stdout)

func New(out io.Writer) *Logger {
	return &Logger{out: out}
}

func (l *Logger) log(level Level, msg string, fields map[string]interface{}) {
	entry := LogEntry{
		Timestamp: time.Now().Format(time.RFC3339),
		Level:     level,
		Message:   msg,
		Fields:    fields,
	}

	bytes, err := json.Marshal(entry)
	if err != nil {
		fmt.Fprintf(l.out, "[%s] %s: %s\n", level, time.Now().Format(time.RFC3339), msg)
		return
	}
	fmt.Fprintln(l.out, string(bytes))
}

func Info(msg string, fields ...map[string]interface{}) {
	var f map[string]interface{}
	if len(fields) > 0 {
		f = fields[0]
	}
	DefaultLogger.log(LevelInfo, msg, f)
}

func Warn(msg string, fields ...map[string]interface{}) {
	var f map[string]interface{}
	if len(fields) > 0 {
		f = fields[0]
	}
	DefaultLogger.log(LevelWarn, msg, f)
}

func Error(msg string, fields ...map[string]interface{}) {
	var f map[string]interface{}
	if len(fields) > 0 {
		f = fields[0]
	}
	DefaultLogger.log(LevelError, msg, f)
}

func Debug(msg string, fields ...map[string]interface{}) {
	var f map[string]interface{}
	if len(fields) > 0 {
		f = fields[0]
	}
	DefaultLogger.log(LevelDebug, msg, f)
}
