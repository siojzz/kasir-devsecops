package logger

import "go.uber.org/zap/zapcore"

// Level leaves filtering to the underlying Grafana logger, which has no
// minimum-level accessor on its public interface.
func (l *ZanzanaLogger) Level() zapcore.Level {
	return zapcore.DebugLevel
}
