// Package datasheet implements DataSheet queries shared by the database drivers.
package datasheet

import (
	"context"
	"database/sql"
	"strconv"
	"strings"
	"time"

	"github.com/pkg/errors"

	"github.com/usememos/memos/store"
)

// Queries implements DataSheet persistence on a database connection.
type Queries struct {
	db       *sql.DB
	postgres bool
}

// NewQueries uses question-mark parameters unless PostgreSQL numbering is required.
func NewQueries(db *sql.DB, postgres bool) Queries {
	return Queries{db: db, postgres: postgres}
}

func (q Queries) bind(query string) string {
	if !q.postgres {
		return query
	}
	var result strings.Builder
	for i, part := range strings.Split(query, "?") {
		if i > 0 {
			result.WriteByte('$')
			result.WriteString(strconv.Itoa(i))
		}
		result.WriteString(part)
	}
	return result.String()
}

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
func (q Queries) ListDataSheets(ctx context.Context, creatorID int32, state store.RowStatus, limit, offset int) ([]*store.DataSheet, error) {
	rows, err := q.db.QueryContext(ctx, q.bind("SELECT "+dataSheetMetadata+`
		FROM data_sheet WHERE creator_id = ? AND row_status = ?
		ORDER BY updated_ts DESC, id DESC LIMIT ? OFFSET ?`), creatorID, state, limit, offset)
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
func (q Queries) GetDataSheet(ctx context.Context, uid string) (*store.DataSheet, error) {
	sheet, err := q.read(ctx, q.db, uid)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return sheet, errors.Wrap(err, "get data sheet")
}

func (q Queries) read(ctx context.Context, db interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, uid string) (*store.DataSheet, error) {
	row := db.QueryRowContext(ctx, q.bind("SELECT "+dataSheetMetadata+", document FROM data_sheet WHERE uid = ?"), uid)
	return scanDataSheet(row.Scan, true)
}

// CreateDataSheet inserts a table and returns the stored row.
func (q Queries) CreateDataSheet(ctx context.Context, sheet *store.DataSheet) (*store.DataSheet, error) {
	now := time.Now().Unix()
	document := string(sheet.Document)
	if document == "" {
		document = store.DefaultDataSheetDocument
	}
	const query = `INSERT INTO data_sheet (uid, creator_id, title, description, created_ts, updated_ts, document)
		VALUES (?, ?, ?, ?, ?, ?, ?)`
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, errors.Wrap(err, "begin data sheet creation")
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, q.bind(query), sheet.UID, sheet.CreatorID, sheet.Title, sheet.Description, now, now, document); err != nil {
		return nil, errors.Wrap(err, "create data sheet")
	}
	return q.readAndCommit(ctx, tx, sheet.UID)
}

// UpdateDataSheet compares and increments the revision in the same SQL statement.
func (q Queries) UpdateDataSheet(ctx context.Context, update *store.UpdateDataSheet) (*store.DataSheet, error) {
	query := `UPDATE data_sheet SET title = COALESCE(?, title), description = COALESCE(?, description),
		row_status = COALESCE(?, row_status), updated_ts = ?, revision = revision + 1`
	args := []any{update.Title, update.Description, update.RowStatus, time.Now().Unix()}
	if update.Document != nil {
		query += ", document = ?"
		args = append(args, string(*update.Document))
	}
	query += " WHERE uid = ? AND revision = ?"
	args = append(args, update.UID, update.ExpectedRevision)

	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, errors.Wrap(err, "begin data sheet update")
	}
	defer func() { _ = tx.Rollback() }()

	result, err := tx.ExecContext(ctx, q.bind(query), args...)
	if err != nil {
		return nil, errors.Wrap(err, "update data sheet")
	}
	count, err := result.RowsAffected()
	if err != nil {
		return nil, errors.Wrap(err, "count updated data sheets")
	}
	if count == 0 {
		return nil, store.ErrDataSheetRevision
	}
	return q.readAndCommit(ctx, tx, update.UID)
}

// Read back within the write transaction so a concurrent update cannot change the returned revision.
func (q Queries) readAndCommit(ctx context.Context, tx *sql.Tx, uid string) (*store.DataSheet, error) {
	sheet, err := q.read(ctx, tx, uid)
	if err != nil {
		return nil, errors.Wrap(err, "read written data sheet")
	}
	if err := tx.Commit(); err != nil {
		return nil, errors.Wrap(err, "commit data sheet")
	}
	return sheet, nil
}

// DeleteDataSheet removes a table by UID.
func (q Queries) DeleteDataSheet(ctx context.Context, uid string) error {
	_, err := q.db.ExecContext(ctx, q.bind("DELETE FROM data_sheet WHERE uid = ?"), uid)
	return errors.Wrap(err, "delete data sheet")
}
