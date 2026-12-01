package store

import (
	"context"
	"encoding/json"

	"github.com/pkg/errors"
)

// DefaultDataSheetDocument is the persisted document for a blank table.
const DefaultDataSheetDocument = `{"version":1,"rowCount":100,"columnCount":26,"data":[]}`

// ErrDataSheetRevision indicates that an update lost its revision check.
var ErrDataSheetRevision = errors.New("DataSheet revision changed")

// DataSheet is a standalone spreadsheet and its metadata. Document is nil on list reads.
type DataSheet struct {
	UID         string
	CreatorID   int32
	CreatedTs   int64
	UpdatedTs   int64
	RowStatus   RowStatus
	Title       string
	Description string
	Document    json.RawMessage
	Revision    int64
}

// UpdateDataSheet holds the fields to change and the required current revision.
type UpdateDataSheet struct {
	UID              string
	ExpectedRevision int64
	RowStatus        *RowStatus
	Title            *string
	Description      *string
	Document         *json.RawMessage
}

// DataSheetDriver is the shared spreadsheet persistence contract.
type DataSheetDriver interface {
	ListDataSheets(context.Context, int32, RowStatus, int, int) ([]*DataSheet, error)
	GetDataSheet(context.Context, string) (*DataSheet, error)
	CreateDataSheet(context.Context, *DataSheet) (*DataSheet, error)
	UpdateDataSheet(context.Context, *UpdateDataSheet) (*DataSheet, error)
	DeleteDataSheet(context.Context, string) error
}

// DataSheets returns the database's spreadsheet driver.
func (s *Store) DataSheets() DataSheetDriver {
	return s.driver
}
