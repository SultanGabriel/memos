import type { JsonObject } from "@bufbuild/protobuf";
import type { SheetDefinition } from "tabulator-tables";

export type DataSheetCell = string | number | boolean | null;

type DimensionOverrides = Record<string, number>;

export type DataSheetLayout = {
  columnWidths?: DimensionOverrides;
  rowHeights?: DimensionOverrides;
};

export interface DataSheetDocumentV1 {
  version: 1;
  rowCount: number;
  columnCount: number;
  data: DataSheetCell[][];
  layout?: DataSheetLayout;
}

export const MAX_DATA_SHEET_ROWS = 1000;
export const MAX_DATA_SHEET_COLUMNS = 100;
export const COLUMN_WIDTH_LIMITS = { min: 40, max: 1000 };
export const ROW_HEIGHT_LIMITS = { min: 20, max: 500 };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readDimensionOverrides(value: unknown, count: number, { min, max }: typeof COLUMN_WIDTH_LIMITS): DimensionOverrides | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw new Error("Invalid table size overrides.");
  const overrides: DimensionOverrides = {};
  for (const [key, size] of Object.entries(value)) {
    if (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= count || typeof size !== "number" || !Number.isInteger(size) || size < min || size > max) {
      throw new Error("Invalid table size override.");
    }
    overrides[key] = size;
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

export function shiftDimensionOverrides(overrides: DimensionOverrides | undefined, change: number | ReadonlySet<number>) {
  if (!overrides) return undefined;
  const shifted: DimensionOverrides = {};
  const removed = typeof change === "number" ? [] : [...change];
  for (const [key, size] of Object.entries(overrides)) {
    const index = Number(key);
    if (typeof change === "number") {
      shifted[index + Number(index >= change)] = size;
    } else if (!change.has(index)) {
      shifted[index - removed.filter((removedIndex) => removedIndex < index).length] = size;
    }
  }
  return Object.keys(shifted).length > 0 ? shifted : undefined;
}

export function compactDataSheetLayout(columnWidths?: DimensionOverrides, rowHeights?: DimensionOverrides): DataSheetLayout | undefined {
  if (columnWidths && Object.keys(columnWidths).length === 0) columnWidths = undefined;
  if (rowHeights && Object.keys(rowHeights).length === 0) rowHeights = undefined;
  if (!columnWidths && !rowHeights) return undefined;
  return { ...(columnWidths && { columnWidths }), ...(rowHeights && { rowHeights }) };
}

export const isBlankDataSheetCell = (value: DataSheetCell) => value === null || value === "";

function isScalar(value: unknown): value is DataSheetCell {
  return value === null || typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
}

export function readDataSheetDocument(document: unknown): DataSheetDocumentV1 {
  if (document == null || (typeof document === "string" && document.trim() === "") || (isObject(document) && Object.keys(document).length === 0)) {
    return { version: 1, rowCount: 100, columnCount: 26, data: [] };
  }
  if (!isObject(document)) throw new Error("Unsupported table document.");

  const { version, rowCount, columnCount, data, layout } = document;
  if (
    version !== 1 ||
    typeof rowCount !== "number" ||
    !Number.isInteger(rowCount) ||
    rowCount < 1 ||
    rowCount > MAX_DATA_SHEET_ROWS ||
    typeof columnCount !== "number" ||
    !Number.isInteger(columnCount) ||
    columnCount < 1 ||
    columnCount > MAX_DATA_SHEET_COLUMNS ||
    !Array.isArray(data) ||
    data.length > rowCount
  ) {
    throw new Error("Unsupported table document.");
  }
  const rows = data.map((row) => {
    if (!Array.isArray(row) || row.length > columnCount || !row.every(isScalar)) {
      throw new Error("Invalid table row.");
    }
    return row;
  });
  if (layout === undefined) return { version, rowCount, columnCount, data: rows };
  if (!isObject(layout) || Object.keys(layout).some((key) => key !== "columnWidths" && key !== "rowHeights")) {
    throw new Error("Invalid table layout.");
  }
  return {
    version,
    rowCount,
    columnCount,
    data: rows,
    layout: compactDataSheetLayout(
      readDimensionOverrides(layout.columnWidths, columnCount, COLUMN_WIDTH_LIMITS),
      readDimensionOverrides(layout.rowHeights, rowCount, ROW_HEIGHT_LIMITS),
    ),
  };
}

export function writeDataSheetDocument({ version, rowCount, columnCount, data, layout }: DataSheetDocumentV1): JsonObject {
  return { version, rowCount, columnCount, data, ...(layout && { layout }) };
}

export function toSpreadsheet(document: DataSheetDocumentV1): SheetDefinition {
  return {
    rows: document.rowCount,
    columns: document.columnCount,
    data: Array.from({ length: document.rowCount }, (_, row) =>
      Array.from({ length: document.columnCount }, (_, column) => document.data[row]?.[column] ?? null),
    ),
  };
}

export function fromSpreadsheet(data: unknown[][], rowCount: number, columnCount: number, layout?: DataSheetLayout): DataSheetDocumentV1 {
  const rows = data.slice(0, rowCount).map((row) => {
    const cells = row.slice(0, columnCount).map((cell) => (isScalar(cell) ? cell : null));
    return cells.slice(0, cells.findLastIndex((cell) => !isBlankDataSheetCell(cell)) + 1);
  });
  return { version: 1, rowCount, columnCount, data: rows.slice(0, rows.findLastIndex((row) => row.length > 0) + 1), layout };
}
