import { timestampDate } from "@bufbuild/protobuf/wkt";
import { ConnectError } from "@connectrpc/connect";
import { PlusIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { DataSheetManagementMenu } from "@/components/data-sheet/DataSheetManagementMenu";
import { MEMO_CARD_BASE_CLASSES, MEMO_TIME_CONTROL_CLASSES } from "@/components/MemoView/constants";
import { Button } from "@/components/ui/button";
import { useCreateDataSheet, useDataSheets, useDeleteDataSheet, useUpdateDataSheet } from "@/hooks/useDataSheetQueries";
import { ROUTES } from "@/router/routes";
import { State } from "@/types/proto/api/common_pb";
import type { DataSheet } from "@/types/proto/api/data_sheet_service_pb";

function TableCard({ sheet }: { sheet: DataSheet }) {
  const archived = sheet.state === State.ARCHIVED;
  const update = useUpdateDataSheet();
  const remove = useDeleteDataSheet(sheet.name);
  const updatedAt = sheet.updateTime ? timestampDate(sheet.updateTime) : undefined;

  async function changeArchiveState() {
    try {
      await update.mutateAsync({
        dataSheet: { name: sheet.name, state: archived ? State.NORMAL : State.ARCHIVED },
        updateMask: { paths: ["state"] },
        expectedRevision: sheet.revision,
      });
    } catch (error) {
      toast.error(ConnectError.from(error).rawMessage);
    }
  }

  async function deleteTable() {
    try {
      await remove.mutateAsync();
    } catch (error) {
      toast.error(ConnectError.from(error).rawMessage);
      throw error;
    }
  }

  return (
    <li className={MEMO_CARD_BASE_CLASSES}>
      <div className="flex w-full min-w-0 items-start justify-between gap-2">
        <Link
          to={`${ROUTES.TABLES}/${encodeURIComponent(sheet.name.slice("dataSheets/".length))}`}
          className="min-w-0 flex-1 space-y-1 rounded-sm"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="break-all font-medium">{sheet.title || "Untitled table"}</span>
            {updatedAt && <time dateTime={updatedAt.toISOString()} className={MEMO_TIME_CONTROL_CLASSES}>{updatedAt.toLocaleString()}</time>}
          </div>
          {sheet.description && <p className="line-clamp-2 break-words text-sm text-muted-foreground">{sheet.description}</p>}
        </Link>
        <DataSheetManagementMenu
          title={sheet.title}
          archived={archived}
          archiveDisabled={update.isPending || remove.isPending}
          onArchive={() => void changeArchiveState()}
          onDelete={deleteTable}
        />
      </div>
    </li>
  );
}

export default function DataSheets() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const archived = params.get("state") === "archived";
  const tables = useDataSheets(archived ? State.ARCHIVED : State.NORMAL);
  const createTable = useCreateDataSheet();
  const sheets = tables.data?.pages.flatMap((page) => page.dataSheets) ?? [];

  async function handleCreate() {
    try {
      const sheet = await createTable.mutateAsync();
      await navigate(`${ROUTES.TABLES}/${encodeURIComponent(sheet.name.slice("dataSheets/".length))}`);
    } catch (error) {
      toast.error(ConnectError.from(error).rawMessage);
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Tables</h1>
        <Button size="sm" onClick={() => void handleCreate()} disabled={createTable.isPending || tables.isPending}>
          <PlusIcon /> New table
        </Button>
      </header>
      <div role="group" aria-label="Table status" className="flex gap-2">
        <Button size="sm" variant={!archived ? "secondary" : "ghost"} aria-pressed={!archived} onClick={() => setParams({})}>
          Active
        </Button>
        <Button
          size="sm"
          variant={archived ? "secondary" : "ghost"}
          aria-pressed={archived}
          onClick={() => setParams({ state: "archived" })}
        >
          Archived
        </Button>
      </div>
      {tables.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading tables…</p>
      ) : tables.isError && !tables.data ? (
        <div role="alert" className="space-y-2 text-sm text-muted-foreground">
          <p>Could not load tables.</p>
          <Button size="sm" variant="outline" onClick={() => void tables.refetch()}>
            Retry
          </Button>
        </div>
      ) : sheets.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
          {archived ? "There are no archived tables." : "There are no tables yet."}
        </p>
      ) : (
        <ul>
          {sheets.map((sheet) => <TableCard key={sheet.name} sheet={sheet} />)}
        </ul>
      )}
      {tables.isFetchNextPageError && <p role="alert" className="text-sm text-destructive">Could not load more tables.</p>}
      {tables.hasNextPage && (
        <Button
          size="sm"
          variant="outline"
          className="self-start"
          disabled={tables.isFetchingNextPage}
          onClick={() => void tables.fetchNextPage()}
        >
          Load more
        </Button>
      )}
    </section>
  );
}
