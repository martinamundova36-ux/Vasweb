CREATE TABLE IF NOT EXISTS reviews (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
 project TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 consent INTEGER NOT NULL CHECK(consent IN (0,1)),
 language TEXT NOT NULL CHECK(language IN ('sk','en')),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','hidden')),
 public_name TEXT, public_message TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 approved_at TEXT,
 CHECK(status <> 'approved' OR consent=1)
);
CREATE INDEX IF NOT EXISTS reviews_public ON reviews(status,consent,approved_at);
