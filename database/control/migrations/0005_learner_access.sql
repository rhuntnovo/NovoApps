CREATE TABLE learner_course (
 id TEXT PRIMARY KEY NOT NULL, provider_id TEXT NOT NULL, course_id TEXT NOT NULL,
 title TEXT NOT NULL, release_hash TEXT NOT NULL,
 policy TEXT NOT NULL DEFAULT 'approval' CHECK(policy IN ('approval','invitation','registered')),
 offline_days INTEGER NOT NULL DEFAULT 90 CHECK(offline_days BETWEEN 1 AND 365),
 UNIQUE(provider_id,course_id)
);
CREATE TABLE learner_access (
 id TEXT PRIMARY KEY NOT NULL, course TEXT NOT NULL REFERENCES learner_course(id),
 email TEXT NOT NULL COLLATE NOCASE, user_id TEXT REFERENCES auth_user(id),
 state TEXT NOT NULL CHECK(state IN ('requested','invited','active','revoked')),
 changed_at INTEGER NOT NULL, expires_at INTEGER, UNIQUE(course,email)
);
CREATE INDEX learner_recipient ON learner_access(email,course);
CREATE TABLE learner_event (
 id TEXT PRIMARY KEY NOT NULL, actor TEXT NOT NULL REFERENCES auth_user(id),
 course TEXT NOT NULL REFERENCES learner_course(id), action TEXT NOT NULL,
 occurred_at INTEGER NOT NULL, access_id TEXT
);
CREATE INDEX learner_history ON learner_event(course,occurred_at);
