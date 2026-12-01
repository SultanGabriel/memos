import type { JsonObject } from "@bufbuild/protobuf";
import type { SheetDefinition } from "tabulator-tables";

export type DataSheetCell = string | number | boolean | null;

export interface DataSheetDocumentV1 {
  version: 1;
  rowCount: number;
  columnCount: number;
  data: DataSheetCell[][];
}

export const MAX_DATA_SHEET_ROWS = 1000;
export const MAX_DATA_SHEET_COLUMNS = 100;

export const isBlankDataSheetCell = (value: DataSheetCell) => value === null || value === "";

function isScalar(value: unknown): value is DataSheetCell {
  return value === null || typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
}

export function readDataSheetDocument(document: unknown): DataSheetDocumentV1 {
  const isObject = document !== null && typeof document === "object" && !Array.isArray(document);
  if (document == null || (typeof document === "string" && document.trim() === "") || (isObject && Object.keys(document).length === 0)) {
    return { version: 1, rowCount: 100, columnCount: 26, data: [] };
  }
  if (!isObject) throw new Error("Unsupported table document.");

  const { version, rowCount, columnCount, data } = document as Record<string, unknown>;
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
  return { version, rowCount, columnCount, data: rows };
}

export function writeDataSheetDocument({ version, rowCount, columnCount, data }: DataSheetDocumentV1): JsonObject {
  return { version, rowCount, columnCount, data };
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

export function fromSpreadsheet(data: unknown[][], rowCount: number, columnCount: number): DataSheetDocumentV1 {
  const rows = data.slice(0, rowCount).map((row) => {
    const cells = row.slice(0, columnCount).map((cell) => (isScalar(cell) ? cell : null));
    return cells.slice(0, cells.findLastIndex((cell) => !isBlankDataSheetCell(cell)) + 1);
  });
  return { version: 1, rowCount, columnCount, data: rows.slice(0, rows.findLastIndex((row) => row.length > 0) + 1) };
}
