import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import { type CellComponent, type RangeComponent, TabulatorFull } from "tabulator-tables";
import "tabulator-tables/dist/css/tabulator.min.css";
import { useAppSidebar } from "@/contexts/AppSidebarContext";
import {
  type DataSheetCell,
  type DataSheetDocumentV1,
  fromSpreadsheet,
  MAX_DATA_SHEET_COLUMNS,
  MAX_DATA_SHEET_ROWS,
  toSpreadsheet,
} from "./data-sheet-model";
import { DataSheetActions, type DataSheetDownload, type DataSheetTheme, DataSheetToolbar } from "./DataSheetToolbar";
import "./data-sheet.css";

const THEME_KEY = "memos-data-sheet-theme";
const HISTORY_LIMIT = 25;

type GridCommand =
  | { type: "insertRow" | "insertColumn"; at: number }
  | { type: "deleteRows" | "deleteColumns"; indices: number[] }
  | { type: "clear"; range?: RangeComponent; cell: CellComponent };

interface HistoryEntry {
  before: DataSheetDocumentV1;
  after: DataSheetDocumentV1;
  generation: number;
  nativeBefore: number;
  nativeAfter: number;
}

interface EditorActions {
  undo: () => void;
  redo: () => void;
  download: (format: DataSheetDownload) => Promise<void>;
  print: () => void;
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

export function DataSheetEditor({ initialDocument, title, metadata, management, onChange }: Props) {
  const { tableSidebarHost } = useAppSidebar();
  const wrapper = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const initial = useRef(initialDocument);
  const actions = useRef<EditorActions>(null);
  const latest = useRef({ title, onChange });
  const [theme, setTheme] = useState(readTheme);
  const [controls, setControls] = useState({ ready: false, canUndo: false, canRedo: false });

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
    let applyingHistory = false;
    let generation = 0;
    let nativePosition = 0;
    let csvExport = false;
    let current = initial.current;
    const undoStack: HistoryEntry[] = [];
    const redoStack: HistoryEntry[] = [];

    function updateControls() {
      setControls({
        ready: built,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
      });
    }

    function snapshot() {
      const data = table.getSheetData();
      return data ? fromSpreadsheet(data, current.rowCount, current.columnCount) : current;
    }

    function publish() {
      updateControls();
      latest.current.onChange(current);
    }

    function record(next: DataSheetDocumentV1, nativeAfter: number) {
      if (JSON.stringify(next) === JSON.stringify(current)) {
        nativePosition = nativeAfter;
        return;
      }
      undoStack.push({ before: current, after: next, generation, nativeBefore: nativePosition, nativeAfter });
      if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
      redoStack.length = 0;
      nativePosition = nativeAfter;
      current = next;
      publish();
    }

    function collectChanges() {
      changeScheduled = false;
      if (!disposed && built && !applyingHistory) record(snapshot(), table.getHistoryUndoSize());
    }

    function onGridChange() {
      if (!built || disposed || applyingHistory || changeScheduled) return;
      changeScheduled = true;
      queueMicrotask(() => {
        if (changeScheduled) collectChanges();
      });
    }

    function rebuildGrid(focusGrid = host?.contains(document.activeElement) ?? false) {
      generation++;
      nativePosition = 0;
      built = false;
      actions.current = null;
      releaseGrid?.();
      createGrid(focusGrid);
    }

    function runHistory(direction: "undo" | "redo") {
      if (!built) return;
      if (changeScheduled) collectChanges();
      const source = direction === "undo" ? undoStack : redoStack;
      const destination = direction === "undo" ? redoStack : undoStack;
      const entry = source.pop();
      if (!entry) return;

      const target = direction === "undo" ? entry.before : entry.after;
      const start = direction === "undo" ? entry.nativeAfter : entry.nativeBefore;
      const end = direction === "undo" ? entry.nativeBefore : entry.nativeAfter;
      let restored = false;
      // Use Tabulator history while its cells are still mounted. A resize
      // replaces those components, so older steps restore their document snapshots.
      if (entry.generation === generation && nativePosition === start && end !== start) {
        applyingHistory = true;
        try {
          for (let step = 0; step < Math.abs(end - start); step++) {
            if (!table[direction]()) break;
          }
          restored = table.getHistoryUndoSize() === end && JSON.stringify(snapshot()) === JSON.stringify(target);
        } catch {
          // A native range can lose its component after the selection changes.
        } finally {
          applyingHistory = false;
        }
      }
      current = target;
      destination.push(entry);
      if (restored) nativePosition = end;
      else rebuildGrid();
      publish();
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

      const { data } = toSpreadsheet(current);
      let { rowCount, columnCount } = current;
      switch (command.type) {
        case "insertRow":
          if (rowCount >= MAX_DATA_SHEET_ROWS || !validIndex(command.at, rowCount + 1)) return;
          data.splice(command.at, 0, Array<DataSheetCell>(columnCount).fill(null));
          rowCount++;
          break;
        case "insertColumn":
          if (columnCount >= MAX_DATA_SHEET_COLUMNS || !validIndex(command.at, columnCount + 1)) return;
          for (const row of data) row.splice(command.at, 0, null);
          columnCount++;
          break;
        case "deleteRows": {
          const selected = new Set(command.indices);
          if (selected.size === 0 || selected.size >= rowCount || command.indices.some((index) => !validIndex(index, rowCount))) return;
          for (let index = data.length - 1; index >= 0; index--) {
            if (selected.has(index)) data.splice(index, 1);
          }
          rowCount -= selected.size;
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
          break;
        }
      }
      const next = fromSpreadsheet(data, rowCount, columnCount);
      record(next, nativePosition);
      rebuildGrid(true);
      updateControls();
    }

    function validIndex(index: number, size: number) {
      return Number.isInteger(index) && index >= 0 && index < size;
    }

    function contextMenu(_event: MouseEvent, cell?: CellComponent) {
      if (!built || !cell) return [];
      const menuGeneration = generation;
      const apply = (command: GridCommand) => {
        // Let Tabulator close its popup before replacing its grid.
        queueMicrotask(() => {
          if (!disposed && generation === menuGeneration) run(command);
        });
      };
      const fields = table.getColumns().map((column) => column.getField()).filter(Boolean);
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
      const instance = new TabulatorFull(element, {
        height: "100%",
        renderHorizontal: "virtual",
        popupContainer: popup,
        spreadsheet: true,
        spreadsheetSheets: [toSpreadsheet(current)],
        spreadsheetColumnDefinition: {
          editor: "input",
          formatter: "plaintext",
          formatterPrint: "plaintext",
          contextMenu,
          accessorDownload: (value) => {
            // Keep CSV text inert when an external spreadsheet opens the file.
            if (csvExport && typeof value === "string" && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value)) return `'${value}`;
            return value;
          },
        },
        rowHeader: { formatter: "rownum", headerSort: false, frozen: true, width: 42, download: false, print: false },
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
        downloadConfig: { rowHeaders: false },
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
        built = true;
        nativePosition = instance.getHistoryUndoSize();
        actions.current = {
          undo: () => runHistory("undo"),
          redo: () => runHistory("redo"),
          async download(format) {
            if (changeScheduled) collectChanges();
            const name = latest.current.title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || "table";
            if (format === "xlsx") {
              const data = current.data;
              const { utils, writeFile } = await import("xlsx");
              const workbook = utils.book_new();
              utils.book_append_sheet(workbook, utils.aoa_to_sheet(data), "Table");
              writeFile(workbook, `${name}.xlsx`);
              return;
            }
            csvExport = format === "csv";
            try {
              table.download(format, `${name}.${format}`, { bom: csvExport }, () => table.getRows().slice(0, current.data.length));
            } finally {
              csvExport = false;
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
          onUndo={() => actions.current?.undo()}
          onRedo={() => actions.current?.redo()}
        />
      </div>
      <div ref={container} className="h-[max(24rem,calc(100dvh-5.5rem))] min-w-0 md:h-[max(24rem,calc(100dvh-2.5rem))]" />
    </div>
  );
}
