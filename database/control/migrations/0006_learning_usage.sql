CREATE TABLE learning_usage (
 installation_id TEXT NOT NULL,
 kind TEXT NOT NULL,
 event_day TEXT NOT NULL,
 provider_id TEXT,
 course_id TEXT,
 received_day TEXT NOT NULL,
 CHECK ((kind='first_seen' AND provider_id IS NULL AND course_id IS NULL)
     OR (kind='course_open' AND provider_id IS NOT NULL AND course_id IS NOT NULL))
);
CREATE UNIQUE INDEX usage_first ON learning_usage(installation_id) WHERE kind='first_seen';
CREATE UNIQUE INDEX usage_course ON learning_usage(installation_id,provider_id,course_id,event_day) WHERE kind='course_open';
CREATE INDEX usage_expiry ON learning_usage(received_day);
