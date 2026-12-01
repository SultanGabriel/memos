package postgres

import (
	"context"
	"database/sql"

	"github.com/pkg/errors"

	"github.com/usememos/memos/store"
)

var _ store.DataSheetDriver = (*DB)(nil)

const dataSheetMetadata = "uid, creator_id, created_ts, updated_ts, row_status, title, description, revision"

func scanDataSheet(scan func(...any) error, includeDocument bool) (*store.DataSheet, error) {
	sheet := &store.DataSheet{}
	var document []byte
	fields := []any{
		&sheet.UID, &sheet.CreatorID, &sheet.CreatedTs, &sheet.UpdatedTs, &sheet.RowStatus,
		&sheet.Title, &sheet.Description, &sheet.Revision,
	}
	if includeDocument {
		fields = append(fields, &document)
	}
	if err := scan(fields...); err != nil {
		return nil, err
	}
	sheet.Document = document
	return sheet, nil
}

// ListDataSheets returns the requested owner's table metadata.
func (d *DB) ListDataSheets(ctx context.Context, creatorID int32, state store.RowStatus, limit, offset int) ([]*store.DataSheet, error) {
	rows, err := d.db.QueryContext(ctx, "SELECT "+dataSheetMetadata+`
		FROM data_sheet WHERE creator_id = $1 AND row_status = $2
		ORDER BY updated_ts DESC, id DESC LIMIT $3 OFFSET $4`, creatorID, state, limit, offset)
	if err != nil {
		return nil, errors.Wrap(err, "list data sheets")
	}
	defer rows.Close()

	var sheets []*store.DataSheet
	for rows.Next() {
		sheet, err := scanDataSheet(rows.Scan, false)
		if err != nil {
			return nil, errors.Wrap(err, "read data sheet metadata")
		}
		sheets = append(sheets, sheet)
	}
	return sheets, errors.Wrap(rows.Err(), "list data sheets")
}

// GetDataSheet returns a table and its document by UID.
func (d *DB) GetDataSheet(ctx context.Context, uid string) (*store.DataSheet, error) {
	row := d.db.QueryRowContext(ctx, "SELECT "+dataSheetMetadata+", document FROM data_sheet WHERE uid = $1", uid)
	sheet, err := scanDataSheet(row.Scan, true)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return sheet, errors.Wrap(err, "get data sheet")
}

// CreateDataSheet inserts a table and returns the stored row.
func (d *DB) CreateDataSheet(ctx context.Context, sheet *store.DataSheet) (*store.DataSheet, error) {
	query := "INSERT INTO data_sheet (uid, creator_id, title, description) VALUES ($1, $2, $3, $4)"
	args := []any{sheet.UID, sheet.CreatorID, sheet.Title, sheet.Description}
	if sheet.Document != nil {
		query = "INSERT INTO data_sheet (uid, creator_id, title, description, document) VALUES ($1, $2, $3, $4, $5::jsonb)"
		args = append(args, string(sheet.Document))
	}
	row := d.db.QueryRowContext(ctx, query+" RETURNING "+dataSheetMetadata+", document", args...)
	created, err := scanDataSheet(row.Scan, true)
	return created, errors.Wrap(err, "create data sheet")
}

// UpdateDataSheet compares and increments the revision in the same SQL statement.
func (d *DB) UpdateDataSheet(ctx context.Context, update *store.UpdateDataSheet) (*store.DataSheet, error) {
	var document *string
	if update.Document != nil {
		value := string(*update.Document)
		document = &value
	}
	row := d.db.QueryRowContext(ctx, `UPDATE data_sheet SET
		title = COALESCE($3, title), description = COALESCE($4, description),
		row_status = COALESCE($5, row_status), document = COALESCE($6::jsonb, document),
		updated_ts = EXTRACT(EPOCH FROM NOW()), revision = revision + 1
		WHERE uid = $1 AND revision = $2 RETURNING `+dataSheetMetadata+", document",
		update.UID, update.ExpectedRevision, update.Title, update.Description, update.RowStatus, document)
	sheet, err := scanDataSheet(row.Scan, true)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, store.ErrDataSheetRevision
	}
	return sheet, errors.Wrap(err, "update data sheet")
}

// DeleteDataSheet removes a table by UID.
func (d *DB) DeleteDataSheet(ctx context.Context, uid string) error {
	_, err := d.db.ExecContext(ctx, "DELETE FROM data_sheet WHERE uid = $1", uid)
	return errors.Wrap(err, "delete data sheet")
}
