declare module "tabulator-tables" {
  export interface SheetDefinition {
    rows: number;
    columns: number;
    data: unknown[][];
  }

  export interface CellComponent {
    getField(): string;
    getRow(): RowComponent;
    setValue(value: null): void;
  }

  export interface RowComponent {
    getIndex(): number;
    getPosition(): number | false;
    _getSelf(): { height: number; setHeight(height: number): void };
  }

  export interface ColumnComponent {
    getField(): string;
    getWidth(): number;
    setWidth(width: number): void;
  }

  export interface RangeComponent {
    getRows(): RowComponent[];
    getColumns(): ColumnComponent[];
    clearValues(): void;
  }

  interface MenuItem {
    label: string;
    disabled?: boolean;
    action: () => void;
  }

  interface Options {
    height: string;
    renderHorizontal: "virtual";
    popupContainer: HTMLElement;
    spreadsheet: boolean;
    spreadsheetSheets: SheetDefinition[];
    spreadsheetColumnDefinition: {
      editor: "input";
      formatter: "plaintext";
      formatterPrint: "plaintext";
      resizable: boolean;
      minWidth: number;
      maxWidth: number;
      accessorDownload: (value: unknown) => unknown;
      contextMenu: (event: MouseEvent, cell: CellComponent) => MenuItem[];
      headerContextMenu: (event: MouseEvent, column: ColumnComponent) => MenuItem[];
    };
    rowHeader: {
      formatter: "rownum";
      headerSort: boolean;
      frozen: boolean;
      width: number;
      resizable: boolean;
      download: boolean;
      print: boolean;
      contextMenu: (event: MouseEvent, cell: CellComponent) => MenuItem[];
    };
    resizableRows: boolean;
    rowFormatter: (row: RowComponent) => void;
    selectableRange: number;
    selectableRangeRows: boolean;
    selectableRangeColumns: boolean;
    selectableRangeClearCells: boolean;
    selectableRangeClearCellsValue: null;
    selectableRangeCommitEditOnNavigate: boolean;
    selectableRangeFill: boolean;
    history: boolean;
    editTriggerEvent: "click";
    clipboard: boolean;
    clipboardCopyStyled: boolean;
    clipboardCopyRowRange: "range";
    clipboardCopyConfig: { rowHeaders: boolean; columnHeaders: boolean };
    clipboardPasteParser: "range";
    clipboardPasteAction: "range";
    printAsHtml: boolean;
    printHeader: () => HTMLElement;
    printStyled: boolean;
    printRowRange: "active";
    printConfig: { rowHeaders: boolean };
    downloadConfig: { rowHeaders: boolean };
  }

  export class TabulatorFull {
    constructor(element: HTMLElement, options: Options);
    on(
      event: "tableBuilt" | "dataChanged" | "rangeEdited" | "clipboardPasted" | "historyUndo" | "historyRedo",
      handler: () => void,
    ): void;
    on(event: "columnResized", handler: (column: ColumnComponent) => void): void;
    on(event: "rowResizing" | "rowResized", handler: (row: RowComponent) => void): void;
    getSheetData(): unknown[][] | false;
    getColumns(): ColumnComponent[];
    getRanges(): RangeComponent[];
    getRows(): RowComponent[];
    getHistoryUndoSize(): number;
    getHistoryRedoSize(): number;
    undo(): boolean;
    redo(): boolean;
    print(): void;
    download(type: "csv" | "json", filename: string, options: object, range: () => RowComponent[]): void;
    destroy(): void;
  }
}
