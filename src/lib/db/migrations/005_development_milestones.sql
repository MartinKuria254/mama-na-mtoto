-- 005_development_milestones.sql
-- Parent-entered milestone observations and checkpoint flags.

CREATE TABLE IF NOT EXISTS milestone_observations (
  id TEXT PRIMARY KEY NOT NULL,
  child_id TEXT NOT NULL,
  milestone_code TEXT NOT NULL,
  answer TEXT NOT NULL CHECK(answer IN ('yes', 'not_yet', 'not_sure')),
  observed_date TEXT,
  note TEXT CHECK(note IS NULL OR length(note) <= 280),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  UNIQUE(child_id, milestone_code)
);

CREATE INDEX IF NOT EXISTS idx_milestone_observations_child
  ON milestone_observations(child_id, milestone_code);

CREATE TABLE IF NOT EXISTS milestone_checkpoints (
  child_id TEXT NOT NULL,
  checkpoint_months INTEGER NOT NULL
    CHECK(checkpoint_months IN (2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60)),
  lost_skill INTEGER NOT NULL CHECK(lost_skill IN (0, 1)),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  PRIMARY KEY(child_id, checkpoint_months)
);
