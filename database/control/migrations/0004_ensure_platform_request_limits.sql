CREATE TABLE IF NOT EXISTS platform_request_limits (
 scope TEXT NOT NULL,
 key_hash TEXT NOT NULL,
 window_start INTEGER NOT NULL,
 count INTEGER NOT NULL,
 PRIMARY KEY(scope,key_hash,window_start)
);
CREATE INDEX IF NOT EXISTS platform_request_limits_window ON platform_request_limits(window_start);