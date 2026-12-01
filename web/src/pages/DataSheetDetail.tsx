import { Code, ConnectError } from "@connectrpc/connect";
import { ArchiveIcon, ArchiveRestoreIcon, SaveIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { useBlocker, useNavigate, useParams } from "react-router-dom";
import ConfirmDialog from "@/components/ConfirmDialog";
import { DataSheetEditor } from "@/components/data-sheet/DataSheetEditor";
import type { DataSheetDocumentV1 } from "@/components/data-sheet/data-sheet-model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDataSheet, useDeleteDataSheet } from "@/hooks/useDataSheetQueries";
import { useDataSheetSave } from "@/hooks/useDataSheetSave";
import { ROUTES } from "@/router/routes";
import { State } from "@/types/proto/api/common_pb";
import type { DataSheet } from "@/types/proto/api/data_sheet_service_pb";

function TableDetail({ sheet, document }: { sheet: DataSheet; document: DataSheetDocumentV1 }) {
  const navigate = useNavigate();
  const { values, status, error, change, hasPending, flush, discard } = useDataSheetSave(sheet.name, sheet.revision, {
    title: sheet.title,
    description: sheet.description,
    state: sheet.state,
    document,
  });
  const blocker = useBlocker(hasPending);
  const [leavingFailed, setLeavingFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteTable = useDeleteDataSheet(sheet.name);
  const archived = values.state === State.ARCHIVED;
  const listPath = archived ? `${ROUTES.TABLES}?state=archived` : ROUTES.TABLES;

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    let active = true;
    void flush().then((saved) => {
      if (!active) return;
      if (saved) blocker.proceed();
      else setLeavingFailed(true);
    });
    return () => {
      active = false;
    };
  }, [blocker, flush]);

  async function handleDelete() {
    try {
      await deleteTable.mutateAsync();
      discard();
      await navigate(listPath, { replace: true });
    } catch (reason) {
      toast.error(ConnectError.from(reason).rawMessage);
      throw reason;
    }
  }

  return (
    <section className="w-full min-w-0">
      <DataSheetEditor
        key={sheet.name}
        initialDocument={document}
        title={values.title}
        onChange={(next) => change({ document: next })}
        management={
          <>
            <Button
              variant="quiet"
              size="sm"
              className="w-full justify-start"
              disabled={status === "Save conflict" || deleteTable.isPending}
              onClick={() => change({ state: archived ? State.NORMAL : State.ARCHIVED })}
            >
              {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
              {archived ? "Restore table" : "Archive table"}
            </Button>
            <Button variant="quiet" size="sm" className="w-full justify-start text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2Icon /> Delete table
            </Button>
          </>
        }
        metadata={
          <>
            <Input
              aria-label="Table title"
              value={values.title}
              onChange={(event) => change({ title: event.target.value })}
              placeholder="Untitled table"
              maxLength={1024}
              className="h-8 font-semibold"
            />
            <Textarea
              aria-label="Table description"
              value={values.description}
              onChange={(event) => change({ description: event.target.value })}
              placeholder="Description"
              maxLength={16384}
              rows={2}
              className="min-h-12 text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <span role="status" aria-live="polite" className="text-xs text-muted-foreground">{status}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={status !== "Unsaved changes" && status !== "Save failed"}
                onClick={() => void flush()}
              >
                <SaveIcon /> {status === "Save failed" ? "Retry save" : "Save"}
              </Button>
            </div>
            {error && (
              <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
                <span>{error}</span>
                {status === "Save conflict" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      discard();
                      window.location.reload();
                    }}
                  >
                    Reload table
                  </Button>
                )}
              </div>
            )}
          </>
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete table?"
        description="This permanently deletes the table and all its cells."
        confirmLabel="Delete table"
        cancelLabel="Cancel"
        confirmVariant="destructive"
        onConfirm={handleDelete}
      />
      <ConfirmDialog
        open={leavingFailed && blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) {
            setLeavingFailed(false);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
        title="Leave with unsaved changes?"
        description="Your latest changes could not be saved."
        confirmLabel="Leave table"
        cancelLabel="Keep editing"
        confirmVariant="destructive"
        onConfirm={() => {
          discard();
          blocker.proceed?.();
        }}
      />
    </section>
  );
}

export default function DataSheetDetail() {
  const { uid } = useParams();
  const table = useDataSheet(`dataSheets/${uid}`);

  if (table.isPending) return <p role="status" className="self-start px-3 py-2 text-sm text-muted-foreground">Loading table…</p>;
  if (table.isSuccess) {
    const { sheet, document } = table.data;
    return <TableDetail key={sheet.name} sheet={sheet} document={document} />;
  }
  const reason = ConnectError.from(table.error);
  const error = reason.code === Code.NotFound ? "Table not found." : reason.rawMessage;
  return (
    <div role="alert" className="w-full space-y-2 px-3 py-2 text-sm">
      <p>{error}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => void table.refetch()}>Retry</Button>
      </div>
    </div>
  );
}
