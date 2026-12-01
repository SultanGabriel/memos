package api

import (
	"bytes"
	"encoding/json"
	"strings"

	"github.com/pkg/errors"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/types/known/structpb"
	"google.golang.org/protobuf/types/known/timestamppb"

	apipb "github.com/usememos/memos/proto/gen/api"
	"github.com/usememos/memos/store"
)

const (
	dataSheetNamePrefix = "dataSheets/"
	maxDataSheetBytes   = 1 << 20
	maxDataSheetRows    = 1000
	maxDataSheetColumns = 100
	maxDataSheetCells   = 10000
)

type dataSheetDocumentV1 struct {
	Version     int     `json:"version"`
	RowCount    int     `json:"rowCount"`
	ColumnCount int     `json:"columnCount"`
	Data        [][]any `json:"data"`
}

func normalizeDataSheetDocument(document *structpb.Struct) (json.RawMessage, error) {
	if document == nil {
		return nil, errors.New("document is required")
	}
	raw, err := protojson.Marshal(document)
	if err != nil {
		return nil, errors.Wrap(err, "encode document")
	}
	if len(raw) > maxDataSheetBytes {
		return nil, errors.New("document must be at most 1 MiB")
	}

	var doc dataSheetDocumentV1
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, errors.Wrap(err, "invalid document")
	}
	if doc.Version != 1 {
		return nil, errors.New("document version must be 1")
	}
	if doc.RowCount < 1 || doc.RowCount > maxDataSheetRows || doc.ColumnCount < 1 || doc.ColumnCount > maxDataSheetColumns {
		return nil, errors.New("grid must have 1–1000 rows and 1–100 columns")
	}
	if doc.Data == nil || len(doc.Data) > doc.RowCount {
		return nil, errors.New("data must be an array within the grid dimensions")
	}

	nonEmpty := 0
	lastRow := 0
	for i, row := range doc.Data {
		if row == nil || len(row) > doc.ColumnCount {
			return nil, errors.New("each row must be an array within the grid dimensions")
		}
		lastColumn := 0
		for j, cell := range row {
			switch value := cell.(type) {
			case nil:
				continue
			case string:
				if value == "" {
					continue
				}
				if strings.ContainsRune(value, 0) {
					return nil, errors.New("cell text cannot contain a NUL character")
				}
			case float64, bool:
			default:
				return nil, errors.New("cells must contain scalar JSON values")
			}
			nonEmpty++
			lastColumn = j + 1
		}
		doc.Data[i] = row[:lastColumn]
		if lastColumn > 0 {
			lastRow = i + 1
		}
	}
	if nonEmpty > maxDataSheetCells {
		return nil, errors.New("document must have at most 10,000 non-empty cells")
	}
	doc.Data = doc.Data[:lastRow]
	// The initial size check includes incoming padding. Check the stored representation too.
	raw, err = json.Marshal(doc)
	if err != nil {
		return nil, errors.Wrap(err, "encode normalized document")
	}
	if len(raw) > maxDataSheetBytes {
		return nil, errors.New("normalized document must be at most 1 MiB")
	}
	return raw, nil
}

func convertDataSheet(sheet *store.DataSheet) (*apipb.DataSheet, error) {
	result := &apipb.DataSheet{
		Name:        dataSheetNamePrefix + sheet.UID,
		CreateTime:  &timestamppb.Timestamp{Seconds: sheet.CreatedTs},
		UpdateTime:  &timestamppb.Timestamp{Seconds: sheet.UpdatedTs},
		State:       convertStateFromStore(sheet.RowStatus),
		Title:       sheet.Title,
		Description: sheet.Description,
		Revision:    sheet.Revision,
	}
	// Empty legacy values can travel as an absent document, like metadata-only reads.
	raw := bytes.TrimSpace(sheet.Document)
	if len(raw) != 0 && !bytes.Equal(raw, []byte("null")) && !bytes.Equal(raw, []byte(`""`)) {
		result.Document = &structpb.Struct{}
		if err := protojson.Unmarshal(raw, result.Document); err != nil {
			return nil, statusDataSheetReadError(err)
		}
	}
	return result, nil
}
