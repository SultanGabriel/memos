package test

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/usememos/memos/store"
)

func TestDataSheetPersistence(t *testing.T) {
	for _, schema := range []string{"fresh", "upgraded"} {
		t.Run(schema, func(t *testing.T) {
			ctx := context.Background()
			ts := NewTestingStore(ctx, t)
			t.Cleanup(func() { _ = ts.Close() })
			owner, err := ts.CreateUser(ctx, &store.User{Username: "table-owner", Role: store.RoleUser, PasswordHash: "hash"})
			require.NoError(t, err)

			if schema == "upgraded" {
				// Reconstruct the preceding schema, which lacked only data_sheet.
				_, err := ts.GetDriver().GetDB().ExecContext(ctx, "DROP TABLE data_sheet")
				require.NoError(t, err)
				setSchemaVersion(ctx, t, ts, "26.10.1")
				require.NoError(t, ts.Migrate(ctx))
			}

			driver := ts.DataSheets()
			created, err := driver.CreateDataSheet(ctx, &store.DataSheet{UID: "test-table", CreatorID: owner.ID})
			require.NoError(t, err)
			require.EqualValues(t, 1, created.Revision)
			require.JSONEq(t, `{"version":1,"rowCount":100,"columnCount":26,"data":[]}`, string(created.Document))

			document := json.RawMessage(`{"version":1,"rowCount":100,"columnCount":26,"data":[["Hosting",12,true,null,"✓"]]}`)
			update := &store.UpdateDataSheet{UID: created.UID, ExpectedRevision: created.Revision, Document: &document}
			saved, err := driver.UpdateDataSheet(ctx, update)
			require.NoError(t, err)
			require.EqualValues(t, 2, saved.Revision)
			require.JSONEq(t, string(document), string(saved.Document))

			staleTitle := "stale"
			_, err = driver.UpdateDataSheet(ctx, &store.UpdateDataSheet{
				UID: saved.UID, ExpectedRevision: created.Revision, Title: &staleTitle,
			})
			require.ErrorIs(t, err, store.ErrDataSheetRevision)
			reloaded, err := driver.GetDataSheet(ctx, saved.UID)
			require.NoError(t, err)
			require.Equal(t, saved, reloaded)

			archived := store.Archived
			saved, err = driver.UpdateDataSheet(ctx, &store.UpdateDataSheet{
				UID: reloaded.UID, ExpectedRevision: reloaded.Revision, RowStatus: &archived,
			})
			require.NoError(t, err)
			require.EqualValues(t, 3, saved.Revision)
			require.JSONEq(t, string(document), string(saved.Document))

			active, err := driver.ListDataSheets(ctx, owner.ID, store.Normal, 10, 0)
			require.NoError(t, err)
			require.Empty(t, active)
			listed, err := driver.ListDataSheets(ctx, owner.ID, store.Archived, 10, 0)
			require.NoError(t, err)
			require.Len(t, listed, 1)
			require.Equal(t, saved.UID, listed[0].UID)
			require.Nil(t, listed[0].Document)

			require.NoError(t, driver.DeleteDataSheet(ctx, saved.UID))
			deleted, err := driver.GetDataSheet(ctx, saved.UID)
			require.NoError(t, err)
			require.Nil(t, deleted)
		})
	}
}
