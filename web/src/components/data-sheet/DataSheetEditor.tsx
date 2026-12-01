import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import { type CellComponent, type RangeComponent, type RowComponent, TabulatorFull } from "tabulator-tables";
import "tabulator-tables/dist/css/tabulator.min.css";
import { useAppSidebar } from "@/contexts/AppSidebarContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  COLUMN_WIDTH_LIMITS,
  compactDataSheetLayout,
  type DataSheetCell,
  type DataSheetDocumentV1,
  fromSpreadsheet,
  MAX_DATA_SHEET_COLUMNS,
  MAX_DATA_SHEET_ROWS,
  ROW_HEIGHT_LIMITS,
  shiftDimensionOverrides,
  toSpreadsheet,
} from "./data-sheet-model";
import { DataSheetActions, type DataSheetDownload, type DataSheetTheme, DataSheetToolbar } from "./DataSheetToolbar";
import "./data-sheet.css";

const THEME_KEY = "memos-data-sheet-theme";

type ResizeAxis = "row" | "column";

type GridCommand =
  | { type: "insertRow" | "insertColumn"; at: number }
  | { type: "deleteRows" | "deleteColumns"; indices: number[] }
  | { type: "clear"; range?: RangeComponent; cell: CellComponent };

interface EditorActions {
  undo: () => void;
  redo: () => void;
  download: (format: DataSheetDownload) => Promise<void>;
  print: () => void;
}

interface ResizeRequest {
  label: string;
  value: string;
  min: number;
  max: number;
  apply: (size: number) => void;
}

interface Props {
  initialDocument: DataSheetDocumentV1;
  title: string;
  metadata: ReactNode;
  management: ReactNode;
  onChange: (document: DataSheetDocumentV1) => void;
}

function readTheme(): DataSheetTheme {
  try {
    const theme = localStorage.getItem(THEME_KEY);
    if (theme === "paper" || theme === "slate") return theme;
  } catch {
    // The editor can still use the app theme when storage is unavailable.
  }
  return "system";
}

function downloadTableData(content: string, mimeType: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function tableDataToCSV(data: DataSheetCell[][]): string {
  return data
    .map((row) => row.map((cell) => (typeof cell === "string" ? `"${cell.replaceAll('"', '""')}"` : String(cell ?? ""))).join(","))
    .join("\r\n");
}

export function DataSheetEditor({ initialDocument, title, metadata, management, onChange }: Props) {
  const { tableSidebarHost } = useAppSidebar();
  const wrapper = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const currentDocument = useRef(initialDocument);
  const actions = useRef<EditorActions>(null);
  const latest = useRef({ title, onChange });
  const [theme, setTheme] = useState(readTheme);
  const [controls, setControls] = useState({ ready: false, canUndo: false, canRedo: false });
  const [resizeRequest, setResizeRequest] = useState<ResizeRequest>();
  const resizeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    latest.current = { title, onChange };
  }, [title, onChange]);

  useEffect(() => {
    const host = container.current;
    const popupHost = wrapper.current;
    if (!host || !popupHost) return;
    const createGrid = (focusGrid = false) => mountGrid(host, popupHost, focusGrid);

    let disposed = false;
    let built = false;
    let table: TabulatorFull;
    let releaseGrid: (() => void) | undefined;
    let changeScheduled = false;
    let generation = 0;
    const defaultColumnWidths = new Map<string, number>();
    const defaultRowHeights = new Map<number, number>();

    function updateControls() {
      setControls({
        ready: built,
        canUndo: built && table.getHistoryUndoSize() > 0,
        canRedo: built && table.getHistoryRedoSize() > 0,
      });
    }

    function publish(next: DataSheetDocumentV1) {
      currentDocument.current = next;
      latest.current.onChange(next);
    }

    function collectChanges() {
      changeScheduled = false;
      if (disposed || !built) return;
      const data = table.getSheetData();
      if (data) {
        const current = currentDocument.current;
        const next = fromSpreadsheet(data, current.rowCount, current.columnCount, current.layout);
        if (JSON.stringify(next) !== JSON.stringify(current)) publish(next);
      }
      updateControls();
    }

    function onGridChange() {
      if (!built || disposed || changeScheduled) return;
      changeScheduled = true;
      queueMicrotask(() => {
        if (changeScheduled) collectChanges();
      });
    }

    function rebuildGrid() {
      generation++;
      built = false;
      actions.current = null;
      releaseGrid?.();
      createGrid(true);
    }

    function runHistory(direction: "undo" | "redo") {
      if (!built) return;
      if (direction === "undo") {
        if (table.getHistoryUndoSize() > 0) table.undo();
      } else if (table.getHistoryRedoSize() > 0) {
        table.redo();
      }
    }

    function run(command: GridCommand) {
      if (!built) return;
      const focused = document.activeElement;
      if (focused instanceof HTMLInputElement && host?.contains(focused)) focused.blur();
      if (changeScheduled) collectChanges();
      if (command.type === "clear") {
        command.range?.clearValues();
        if (!command.range) command.cell.setValue(null);
        return;
      }

      const current = currentDocument.current;
      const { data } = toSpreadsheet(current);
      let { rowCount, columnCount } = current;
      let { columnWidths, rowHeights } = current.layout ?? {};
      switch (command.type) {
        case "insertRow":
          if (rowCount >= MAX_DATA_SHEET_ROWS || !validIndex(command.at, rowCount + 1)) return;
          data.splice(command.at, 0, Array<DataSheetCell>(columnCount).fill(null));
          rowCount++;
          rowHeights = shiftDimensionOverrides(rowHeights, command.at);
          break;
        case "insertColumn":
          if (columnCount >= MAX_DATA_SHEET_COLUMNS || !validIndex(command.at, columnCount + 1)) return;
          for (const row of data) row.splice(command.at, 0, null);
          columnCount++;
          columnWidths = shiftDimensionOverrides(columnWidths, command.at);
          break;
        case "deleteRows": {
          const selected = new Set(command.indices);
          if (selected.size === 0 || selected.size >= rowCount || command.indices.some((index) => !validIndex(index, rowCount))) return;
          for (let index = data.length - 1; index >= 0; index--) {
            if (selected.has(index)) data.splice(index, 1);
          }
          rowCount -= selected.size;
          rowHeights = shiftDimensionOverrides(rowHeights, selected);
          break;
        }
        case "deleteColumns": {
          const selected = new Set(command.indices);
          if (selected.size === 0 || selected.size >= columnCount || command.indices.some((index) => !validIndex(index, columnCount))) return;
          for (const row of data) {
            for (let index = row.length - 1; index >= 0; index--) {
              if (selected.has(index)) row.splice(index, 1);
            }
          }
          columnCount -= selected.size;
          columnWidths = shiftDimensionOverrides(columnWidths, selected);
          break;
        }
      }
      const next = fromSpreadsheet(data, rowCount, columnCount, compactDataSheetLayout(columnWidths, rowHeights));
      publish(next);
      rebuildGrid();
      updateControls();
    }

    function validIndex(index: number, size: number) {
      return Number.isInteger(index) && index >= 0 && index < size;
    }

    function dataColumns() {
      return table.getColumns().filter((column) => column.getField());
    }

    function rowIndex(row: RowComponent) {
      // Spreadsheet assigns each row a one-based _id, even before its first render.
      return Number(row.getIndex()) - 1;
    }

    function resizeTargets(axis: ResizeAxis, index: number): number[] {
      const current = currentDocument.current;
      const range = table.getRanges().at(-1);
      if (!range) return [index];
      const fields = dataColumns().map((column) => column.getField());
      const selected = axis === "row" ? range.getRows().map(rowIndex) : range.getColumns().map((column) => fields.indexOf(column.getField()));
      const limit = axis === "row" ? current.rowCount : current.columnCount;
      const indices = [...new Set(selected.filter((target) => validIndex(target, limit)))];
      return indices.includes(index) ? indices : [index];
    }

    function applyResize(axis: ResizeAxis, indices: number[], pixels: number) {
      if (changeScheduled) collectChanges();
      const current = currentDocument.current;
      const layout = current.layout ?? {};
      const field = axis === "row" ? "rowHeights" : "columnWidths";
      const overrides = { ...layout[field] };
      const rows = axis === "row" ? table.getRows() : [];
      const columns = axis === "column" ? dataColumns() : [];
      let changed = false;
      for (const index of indices) {
        const row = rows[index]?._getSelf();
        const column = columns[index];
        let defaultSize: number | undefined;
        if (row) {
          if (layout.rowHeights?.[index] === undefined && !defaultRowHeights.has(index) && row.height > 0) {
            defaultRowHeights.set(index, row.height);
          }
          defaultSize = defaultRowHeights.get(index);
          if (pixels !== row.height) row.setHeight(pixels);
        } else if (column) {
          defaultSize = defaultColumnWidths.get(column.getField());
          if (pixels !== column.getWidth()) column.setWidth(pixels);
        } else {
          continue;
        }
        const override = pixels === defaultSize ? undefined : pixels;
        if (overrides[index] === override) continue;
        if (override === undefined) delete overrides[index];
        else overrides[index] = override;
        changed = true;
      }
      if (!changed) return;
      const nextLayout = { ...layout, [field]: overrides };
      publish({ ...current, layout: compactDataSheetLayout(nextLayout.columnWidths, nextLayout.rowHeights) });
    }

    function openResize(axis: ResizeAxis, index: number) {
      if (!built || disposed) return;
      const current = currentDocument.current;
      const isRow = axis === "row";
      if (!validIndex(index, isRow ? current.rowCount : current.columnCount)) return;
      const targetGeneration = generation;
      const row = isRow ? table.getRows()[index] : undefined;
      const column = isRow ? undefined : dataColumns()[index];
      if (!row && !column) return;
      const targets = resizeTargets(axis, index);
      const { min, max } = isRow ? ROW_HEIGHT_LIMITS : COLUMN_WIDTH_LIMITS;
      const size = row?._getSelf().height ?? column?.getWidth() ?? min;
      setResizeRequest({
        label: targets.length === 1 ? `Resize ${axis}` : `Resize ${targets.length} ${axis}s`,
        value: String(Math.max(min, Math.min(max, Math.round(size)))),
        min,
        max,
        apply(pixels) {
          if (disposed || generation !== targetGeneration) return;
          applyResize(axis, targets, pixels);
        },
      });
    }

    function contextMenu(_event: MouseEvent, cell?: CellComponent) {
      if (!built || !cell) return [];
      const current = currentDocument.current;
      const menuGeneration = generation;
      const apply = (command: GridCommand) => {
        // Let Tabulator close its popup before replacing its grid.
        queueMicrotask(() => {
          if (!disposed && generation === menuGeneration) run(command);
        });
      };
      const fields = dataColumns().map((column) => column.getField());
      const row = Number(cell.getRow()?.getPosition()) - 1;
      const column = fields.indexOf(cell.getField());
      if (!validIndex(row, current.rowCount) || !validIndex(column, current.columnCount)) return [];

      const range = table.getRanges().at(-1);
      const selectedRows =
        range?.getRows()
          .map((item) => Number(item.getPosition()) - 1)
          .filter((index) => validIndex(index, current.rowCount)) ?? [];
      const selectedColumns =
        range?.getColumns()
          .map((item) => fields.indexOf(item.getField()))
          .filter((index) => validIndex(index, current.columnCount)) ?? [];
      const withinSelection = selectedRows.includes(row) && selectedColumns.includes(column);
      const rows = withinSelection ? selectedRows : [row];
      const columns = withinSelection ? selectedColumns : [column];

      return [
        { label: "Resize row…", action: () => openResize("row", row) },
        { label: "Resize column…", action: () => openResize("column", column) },
        { label: "Add row above", disabled: current.rowCount >= MAX_DATA_SHEET_ROWS, action: () => apply({ type: "insertRow", at: row }) },
        { label: "Add row below", disabled: current.rowCount >= MAX_DATA_SHEET_ROWS, action: () => apply({ type: "insertRow", at: row + 1 }) },
        { label: "Delete selected row(s)", disabled: rows.length >= current.rowCount, action: () => apply({ type: "deleteRows", indices: rows }) },
        {
          label: "Add column left",
          disabled: current.columnCount >= MAX_DATA_SHEET_COLUMNS,
          action: () => apply({ type: "insertColumn", at: column }),
        },
        {
          label: "Add column right",
          disabled: current.columnCount >= MAX_DATA_SHEET_COLUMNS,
          action: () => apply({ type: "insertColumn", at: column + 1 }),
        },
        {
          label: "Delete selected column(s)",
          disabled: columns.length >= current.columnCount,
          action: () => apply({ type: "deleteColumns", indices: columns }),
        },
        { label: "Clear selected cells", action: () => apply({ type: "clear", range: withinSelection ? range : undefined, cell }) },
      ];
    }

    function onShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || !(event.target instanceof HTMLElement)) return;
      if (event.target.closest("input, textarea, [contenteditable=true]")) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      event.stopPropagation();
      runHistory(key === "y" || event.shiftKey ? "redo" : "undo");
    }

    function mountGrid(mount: HTMLDivElement, popup: HTMLDivElement, focusGrid: boolean) {
      const element = document.createElement("div");
      element.setAttribute("aria-label", "Table spreadsheet");
      mount.appendChild(element);
      let instanceBuilt = false;
      let released = false;
      defaultColumnWidths.clear();
      defaultRowHeights.clear();
      let rowResizeStart: { index: number; height: number; targets: number[] } | undefined;
      const instance = new TabulatorFull(element, {
        height: "100%",
        renderHorizontal: "virtual",
        popupContainer: popup,
        spreadsheet: true,
        spreadsheetSheets: [toSpreadsheet(currentDocument.current)],
        spreadsheetColumnDefinition: {
          editor: "input",
          formatter: "plaintext",
          formatterPrint: "plaintext",
          contextMenu,
          headerContextMenu: (_event, column) => [
            {
              label: "Resize column…",
              action: () => openResize("column", dataColumns().findIndex((item) => item.getField() === column.getField())),
            },
          ],
          resizable: true,
          minWidth: COLUMN_WIDTH_LIMITS.min,
          maxWidth: COLUMN_WIDTH_LIMITS.max,
        },
        rowHeader: {
          formatter: "rownum",
          headerSort: false,
          frozen: true,
          width: 42,
          resizable: false,
          download: false,
          print: false,
          contextMenu: (_event, cell) => [
            { label: "Resize row…", action: () => openResize("row", rowIndex(cell.getRow())) },
          ],
        },
        resizableRows: true,
        rowFormatter: (row) => {
          const height = currentDocument.current.layout?.rowHeights?.[rowIndex(row)];
          // Tabulator 6.7 exposes row formatting but has no public row height setter.
          if (height !== undefined) row._getSelf().setHeight(height);
        },
        selectableRange: 1,
        selectableRangeRows: true,
        selectableRangeColumns: true,
        selectableRangeClearCells: true,
        selectableRangeClearCellsValue: null,
        selectableRangeCommitEditOnNavigate: true,
        selectableRangeFill: true,
        history: true,
        editTriggerEvent: "click",
        clipboard: true,
        clipboardCopyStyled: false,
        clipboardCopyRowRange: "range",
        clipboardCopyConfig: { rowHeaders: false, columnHeaders: false },
        clipboardPasteParser: "range",
        clipboardPasteAction: "range",
        printAsHtml: true,
        printStyled: false,
        printHeader: () => {
          const heading = document.createElement("h1");
          heading.textContent = latest.current.title.trim() || "Untitled table";
          return heading;
        },
        printRowRange: "active",
        printConfig: { rowHeaders: false },
      });

      table = instance;
      instance.on("tableBuilt", () => {
        if (disposed || released) {
          instance.destroy();
          return;
        }
        instanceBuilt = true;
        const widths = currentDocument.current.layout?.columnWidths;
        dataColumns().forEach((column, index) => {
          defaultColumnWidths.set(column.getField(), column.getWidth());
          const width = widths?.[index];
          if (width !== undefined) column.setWidth(width);
        });
        built = true;
        actions.current = {
          undo: () => runHistory("undo"),
          redo: () => runHistory("redo"),
          async download(format) {
            if (changeScheduled) collectChanges();
            const name = latest.current.title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || "table";
            const data = currentDocument.current.data;
            const filename = `${name}.${format}`;
            if (format === "xlsx") {
              const { utils, writeFile } = await import("xlsx");
              const workbook = utils.book_new();
              const sheet = utils.aoa_to_sheet(data, { sheetStubs: true });
              if (sheet["!ref"]) {
                const range = utils.decode_range(sheet["!ref"]);
                range.s = { r: 0, c: 0 };
                sheet["!ref"] = utils.encode_range(range);
              }
              utils.book_append_sheet(workbook, sheet, "Table");
              writeFile(workbook, filename);
            } else if (format === "csv") {
              downloadTableData(tableDataToCSV(data), "text/csv;charset=utf-8", filename);
            } else {
              downloadTableData(JSON.stringify(data), "application/json", filename);
            }
          },
          print: () => table.print(),
        };
        updateControls();
        if (focusGrid) element.querySelector<HTMLElement>(".tabulator-tableholder")?.focus({ preventScroll: true });
      });
      const handleGridChange = () => {
        if (!released) onGridChange();
      };
      instance.on("dataChanged", handleGridChange);
      instance.on("rangeEdited", handleGridChange);
      instance.on("clipboardPasted", handleGridChange);
      instance.on("historyUndo", handleGridChange);
      instance.on("historyRedo", handleGridChange);
      instance.on("columnResized", (column) => {
        if (released || !built) return;
        const field = column.getField();
        const index = dataColumns().findIndex((item) => item.getField() === field);
        if (!validIndex(index, currentDocument.current.columnCount)) return;
        const width = column.getWidth();
        if (!Number.isFinite(width)) return;
        const pixels = Math.max(COLUMN_WIDTH_LIMITS.min, Math.min(COLUMN_WIDTH_LIMITS.max, Math.round(width)));
        applyResize("column", resizeTargets("column", index), pixels);
      });
      instance.on("rowResizing", (row) => {
        if (released || !built) return;
        const index = rowIndex(row);
        const height = row._getSelf().height;
        rowResizeStart = { index, height, targets: resizeTargets("row", index) };
        if (currentDocument.current.layout?.rowHeights?.[index] === undefined && !defaultRowHeights.has(index)) {
          defaultRowHeights.set(index, height);
        }
      });
      instance.on("rowResized", (row) => {
        if (released || !built) return;
        const index = rowIndex(row);
        if (rowResizeStart?.index !== index || !validIndex(index, currentDocument.current.rowCount)) return;
        const { height: startHeight, targets } = rowResizeStart;
        rowResizeStart = undefined;
        const nativeRow = row._getSelf();
        if (!Number.isFinite(nativeRow.height) || nativeRow.height === startHeight) return;
        const pixels = Math.max(ROW_HEIGHT_LIMITS.min, Math.min(ROW_HEIGHT_LIMITS.max, Math.round(nativeRow.height)));
        applyResize("row", targets, pixels);
      });
      element.addEventListener("keydown", onShortcut, true);

      releaseGrid = () => {
        released = true;
        element.removeEventListener("keydown", onShortcut, true);
        if (instanceBuilt) instance.destroy();
        element.remove();
      };
    }

    createGrid();
    return () => {
      disposed = true;
      actions.current = null;
      releaseGrid?.();
    };
  }, []);

  function changeTheme(value: DataSheetTheme) {
    setTheme(value);
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {
      // The selected theme remains active in this editor.
    }
  }

  return (
    <div ref={wrapper} data-theme={theme} className="data-sheet-editor relative flex min-w-0 flex-col">
      <Dialog
        open={resizeRequest !== undefined}
        onOpenChange={(open) => {
          if (!open) setResizeRequest(undefined);
        }}
      >
        <DialogContent
          size="sm"
          initialFocus={resizeInput}
          finalFocus={() => container.current?.querySelector<HTMLElement>(".tabulator-tableholder") ?? false}
        >
          {resizeRequest && (
            <>
              <DialogHeader>
                <DialogTitle>{resizeRequest.label}</DialogTitle>
                <DialogDescription>Enter a size from {resizeRequest.min} to {resizeRequest.max} pixels.</DialogDescription>
              </DialogHeader>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const pixels = Number(resizeRequest.value);
                  if (!Number.isInteger(pixels) || pixels < resizeRequest.min || pixels > resizeRequest.max) return;
                  resizeRequest.apply(pixels);
                  setResizeRequest(undefined);
                }}
              >
                <Input
                  ref={resizeInput}
                  aria-label="Size in pixels"
                  type="number"
                  min={resizeRequest.min}
                  max={resizeRequest.max}
                  step={1}
                  required
                  value={resizeRequest.value}
                  onChange={(event) => setResizeRequest({ ...resizeRequest, value: event.target.value })}
                />
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
                  <Button type="submit">Apply</Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      {tableSidebarHost &&
        createPortal(
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <div className="flex flex-col gap-2 select-text">{metadata}</div>
            <div className="mt-3 border-t border-border/70 pt-2">
              <DataSheetActions
                ready={controls.ready}
                theme={theme}
                onThemeChange={changeTheme}
                onDownload={(format) => void actions.current?.download(format).catch(() => toast.error("Table download failed."))}
                onPrint={() => actions.current?.print()}
              >
                {management}
              </DataSheetActions>
            </div>
          </div>,
          tableSidebarHost,
        )}
      <div className="border-b border-border/70 px-2 py-1">
        <DataSheetToolbar
          canUndo={controls.ready && controls.canUndo}
          canRedo={controls.ready && controls.canRedo}
          onActionMouseDown={(event) => {
            const focused = document.activeElement;
            if (!(focused instanceof HTMLInputElement) && container.current?.contains(focused)) event.preventDefault();
          }}
          onUndo={() => actions.current?.undo()}
          onRedo={() => actions.current?.redo()}
        />
      </div>
      <div ref={container} className="h-[max(24rem,calc(100dvh-5.5rem))] min-w-0 md:h-[max(24rem,calc(100dvh-2.5rem))]" />
    </div>
  );
}
