package api

import (
	"context"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	apipb "github.com/usememos/memos/proto/gen/api"
)

// ListDataSheets delegates the Connect request to the DataSheet service.
func (s *ConnectServiceHandler) ListDataSheets(ctx context.Context, req *connect.Request[apipb.ListDataSheetsRequest]) (*connect.Response[apipb.ListDataSheetsResponse], error) {
	resp, err := s.APIService.ListDataSheets(ctx, req.Msg)
	if err != nil {
		return nil, convertGRPCError(err)
	}
	return connect.NewResponse(resp), nil
}

// GetDataSheet delegates the Connect request to the DataSheet service.
func (s *ConnectServiceHandler) GetDataSheet(ctx context.Context, req *connect.Request[apipb.GetDataSheetRequest]) (*connect.Response[apipb.DataSheet], error) {
	resp, err := s.APIService.GetDataSheet(ctx, req.Msg)
	if err != nil {
		return nil, convertGRPCError(err)
	}
	return connect.NewResponse(resp), nil
}

// CreateDataSheet delegates the Connect request to the DataSheet service.
func (s *ConnectServiceHandler) CreateDataSheet(ctx context.Context, req *connect.Request[apipb.CreateDataSheetRequest]) (*connect.Response[apipb.DataSheet], error) {
	resp, err := s.APIService.CreateDataSheet(ctx, req.Msg)
	if err != nil {
		return nil, convertGRPCError(err)
	}
	return connect.NewResponse(resp), nil
}

// UpdateDataSheet delegates the Connect request to the DataSheet service.
func (s *ConnectServiceHandler) UpdateDataSheet(ctx context.Context, req *connect.Request[apipb.UpdateDataSheetRequest]) (*connect.Response[apipb.DataSheet], error) {
	resp, err := s.APIService.UpdateDataSheet(ctx, req.Msg)
	if err != nil {
		return nil, convertGRPCError(err)
	}
	return connect.NewResponse(resp), nil
}

// DeleteDataSheet delegates the Connect request to the DataSheet service.
func (s *ConnectServiceHandler) DeleteDataSheet(ctx context.Context, req *connect.Request[apipb.DeleteDataSheetRequest]) (*connect.Response[emptypb.Empty], error) {
	resp, err := s.APIService.DeleteDataSheet(ctx, req.Msg)
	if err != nil {
		return nil, convertGRPCError(err)
	}
	return connect.NewResponse(resp), nil
}
