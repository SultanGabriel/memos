-- data_sheet
CREATE TABLE data_sheet (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT COLLATE BINARY NOT NULL UNIQUE,
  creator_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  created_ts BIGINT NOT NULL DEFAULT (strftime('%s', 'now')),
  updated_ts BIGINT NOT NULL DEFAULT (strftime('%s', 'now')),
  row_status TEXT NOT NULL DEFAULT 'NORMAL' CHECK (row_status IN ('NORMAL', 'ARCHIVED')),
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  document TEXT NOT NULL DEFAULT '{"version":1,"rowCount":100,"columnCount":26,"data":[]}' CHECK (typeof(document) = 'text' AND json_valid(document)),
  revision BIGINT NOT NULL DEFAULT 1
);

CREATE INDEX idx_data_sheet_creator_state_updated ON data_sheet(creator_id, row_status, updated_ts DESC, id DESC);
