-- data_sheet
CREATE TABLE data_sheet (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  creator_id INTEGER NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_ts BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()),
  updated_ts BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()),
  row_status TEXT NOT NULL DEFAULT 'NORMAL' CHECK (row_status IN ('NORMAL', 'ARCHIVED')),
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  document JSONB NOT NULL DEFAULT '{"version":1,"rowCount":100,"columnCount":26,"data":[]}',
  revision BIGINT NOT NULL DEFAULT 1
);

CREATE INDEX idx_data_sheet_creator_state_updated ON data_sheet(creator_id, row_status, updated_ts DESC, id DESC);
