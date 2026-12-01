package api

import (
	"context"
	"encoding/json"
	"math"
	"strings"

	"github.com/pkg/errors"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/emptypb"

	apipb "github.com/usememos/memos/proto/gen/api"
	"github.com/usememos/memos/store"
)

const (
	restDataSheetNamePrefix = "data-sheets/"
	maxDataSheetPageSize    = 100
)

// ListDataSheets returns the caller's table metadata.
func (s *APIService) ListDataSheets(ctx context.Context, request *apipb.ListDataSheetsRequest) (*apipb.ListDataSheetsResponse, error) {
	user, driver, err := s.dataSheetAccess(ctx)
	if err != nil {
		return nil, err
	}
	state := request.GetState()
	if state != apipb.State_STATE_UNSPECIFIED && state != apipb.State_NORMAL && state != apipb.State_ARCHIVED {
		return nil, status.Error(codes.InvalidArgument, "invalid state")
	}

	limit, offset := int(request.GetPageSize()), 0
	if request.GetPageToken() != "" {
		var token apipb.PageToken
		if err := unmarshalPageToken(request.GetPageToken(), &token); err != nil || token.GetOffset() < 0 ||
			token.GetOffset() > math.MaxInt32-maxDataSheetPageSize || token.GetLimit() < 1 || token.GetLimit() > maxDataSheetPageSize {
			return nil, status.Error(codes.InvalidArgument, "invalid page token")
		}
		limit, offset = int(token.GetLimit()), int(token.GetOffset())
	}
	if limit < 0 {
		return nil, status.Error(codes.InvalidArgument, "invalid page size")
	}
	if limit == 0 {
		limit = DefaultPageSize
	}
	limit = min(limit, maxDataSheetPageSize)
	sheets, err := driver.ListDataSheets(ctx, user.ID, convertStateToStore(state), limit+1, offset)
	if err != nil {
		return nil, statusDataSheetReadError(err)
	}
	response := &apipb.ListDataSheetsResponse{DataSheets: make([]*apipb.DataSheet, 0, min(len(sheets), limit))}
	if len(sheets) > limit {
		response.NextPageToken, err = getPageToken(limit, offset+limit)
		if err != nil {
			return nil, statusDataSheetReadError(err)
		}
		sheets = sheets[:limit]
	}
	for _, sheet := range sheets {
		result, err := convertDataSheet(sheet)
		if err != nil {
			return nil, err
		}
		response.DataSheets = append(response.DataSheets, result)
	}
	return response, nil
}

// GetDataSheet returns a table visible to its owner or an administrator.
func (s *APIService) GetDataSheet(ctx context.Context, request *apipb.GetDataSheetRequest) (*apipb.DataSheet, error) {
	_, sheet, err := s.getManagedDataSheet(ctx, request.GetName())
	if err != nil {
		return nil, err
	}
	return convertDataSheet(sheet)
}

// CreateDataSheet creates a table owned by the caller.
func (s *APIService) CreateDataSheet(ctx context.Context, request *apipb.CreateDataSheetRequest) (*apipb.DataSheet, error) {
	user, driver, err := s.dataSheetAccess(ctx)
	if err != nil {
		return nil, err
	}
	input := request.GetDataSheet()
	if input == nil {
		return nil, status.Error(codes.InvalidArgument, "data sheet is required")
	}
	uid, err := ValidateAndGenerateUID("")
	if err != nil {
		return nil, status.Error(codes.Internal, "failed to generate table ID")
	}
	sheet := &store.DataSheet{UID: uid, CreatorID: user.ID, Title: input.GetTitle(), Description: input.GetDescription()}
	if err := validateDataSheetText(sheet.Title, sheet.Description); err != nil {
		return nil, err
	}
	sheet.Document = json.RawMessage(store.DefaultDataSheetDocument)
	if len(input.GetDocument().GetFields()) > 0 {
		sheet.Document, err = normalizeDataSheetDocument(input.GetDocument())
		if err != nil {
			return nil, status.Error(codes.InvalidArgument, err.Error())
		}
	}
	created, err := driver.CreateDataSheet(ctx, sheet)
	if err != nil {
		return nil, status.Errorf(codes.Internal, "failed to create table: %v", err)
	}
	return convertDataSheet(created)
}

// UpdateDataSheet changes only the masked fields and requires the expected revision.
func (s *APIService) UpdateDataSheet(ctx context.Context, request *apipb.UpdateDataSheetRequest) (*apipb.DataSheet, error) {
	input := request.GetDataSheet()
	paths := request.GetUpdateMask().GetPaths()
	if input == nil || len(paths) == 0 || request.GetExpectedRevision() < 1 {
		return nil, status.Error(codes.InvalidArgument, "data sheet, update mask, and expected revision are required")
	}
	driver, sheet, err := s.getManagedDataSheet(ctx, input.GetName())
	if err != nil {
		return nil, err
	}
	if sheet.Revision != request.GetExpectedRevision() {
		return nil, status.Error(codes.FailedPrecondition, "table has changed; reload it before saving")
	}

	update := &store.UpdateDataSheet{UID: sheet.UID, ExpectedRevision: request.GetExpectedRevision()}
	for _, field := range paths {
		switch field {
		case "title":
			if err := validateDataSheetText(input.GetTitle(), ""); err != nil {
				return nil, err
			}
			update.Title = &input.Title
		case "description":
			if err := validateDataSheetText("", input.GetDescription()); err != nil {
				return nil, err
			}
			update.Description = &input.Description
		case "document":
			document, err := normalizeDataSheetDocument(input.GetDocument())
			if err != nil {
				return nil, status.Error(codes.InvalidArgument, err.Error())
			}
			update.Document = &document
		case "state":
			if input.GetState() != apipb.State_NORMAL && input.GetState() != apipb.State_ARCHIVED {
				return nil, status.Error(codes.InvalidArgument, "invalid state")
			}
			state := convertStateToStore(input.GetState())
			update.RowStatus = &state
		default:
			return nil, status.Errorf(codes.InvalidArgument, "unsupported update field %q", field)
		}
	}

	updated, err := driver.UpdateDataSheet(ctx, update)
	if errors.Is(err, store.ErrDataSheetRevision) {
		return nil, status.Error(codes.FailedPrecondition, "table has changed; reload it before saving")
	}
	if err != nil {
		return nil, status.Errorf(codes.Internal, "failed to update table: %v", err)
	}
	return convertDataSheet(updated)
}

// DeleteDataSheet permanently deletes a table managed by the caller.
func (s *APIService) DeleteDataSheet(ctx context.Context, request *apipb.DeleteDataSheetRequest) (*emptypb.Empty, error) {
	driver, sheet, err := s.getManagedDataSheet(ctx, request.GetName())
	if err != nil {
		return nil, err
	}
	if err := driver.DeleteDataSheet(ctx, sheet.UID); err != nil {
		return nil, status.Errorf(codes.Internal, "failed to delete table: %v", err)
	}
	return &emptypb.Empty{}, nil
}

func (s *APIService) dataSheetAccess(ctx context.Context) (*store.User, store.DataSheetDriver, error) {
	user, err := s.fetchCurrentUser(ctx)
	if err != nil {
		return nil, nil, status.Error(codes.Internal, "failed to get current user")
	}
	if user == nil {
		return nil, nil, status.Error(codes.Unauthenticated, "user not authenticated")
	}
	return user, s.Store.DataSheets(), nil
}

func (s *APIService) getManagedDataSheet(ctx context.Context, name string) (store.DataSheetDriver, *store.DataSheet, error) {
	user, driver, err := s.dataSheetAccess(ctx)
	if err != nil {
		return nil, nil, err
	}
	if uid, ok := strings.CutPrefix(name, restDataSheetNamePrefix); ok {
		name = dataSheetNamePrefix + uid
	}
	tokens, err := GetNameParentTokens(name, dataSheetNamePrefix)
	if err != nil || strings.ContainsRune(name, 0) {
		return nil, nil, status.Error(codes.InvalidArgument, "invalid table name")
	}
	sheet, err := driver.GetDataSheet(ctx, tokens[0])
	if err != nil {
		return nil, nil, statusDataSheetReadError(err)
	}
	if sheet == nil {
		return nil, nil, status.Error(codes.NotFound, "table not found")
	}
	if sheet.CreatorID != user.ID && user.Role != store.RoleAdmin {
		return nil, nil, status.Error(codes.PermissionDenied, "permission denied")
	}
	return driver, sheet, nil
}

func validateDataSheetText(title, description string) error {
	if len(title) > 1024 || len(description) > 16384 || strings.ContainsRune(title, 0) || strings.ContainsRune(description, 0) {
		return status.Error(codes.InvalidArgument, "title or description is too long or contains a NUL character")
	}
	return nil
}

func statusDataSheetReadError(err error) error {
	return status.Errorf(codes.Internal, "failed to read table: %v", err)
}
