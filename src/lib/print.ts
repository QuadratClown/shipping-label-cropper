import type { PrinterProfile } from "./printers";

export const DEFAULT_PRINTER_DPI = 300;
const POINTS_PER_INCH = 72;
const MILLIMETERS_PER_INCH = 25.4;

export function millimetersToDots(millimeters: number, dpi: number): number {
  assertPositive(millimeters, "Millimetre dimensions");
  assertPositive(dpi, "DPI");
  return Math.round((millimeters / MILLIMETERS_PER_INCH) * dpi);
}

export function dotsToMillimeters(dots: number, dpi: number): number {
  assertPositive(dots, "Dot dimensions");
  assertPositive(dpi, "DPI");
  return (dots / dpi) * MILLIMETERS_PER_INCH;
}

export function dotsToPoints(dots: number, dpi: number): number {
  assertPositive(dots, "Dot dimensions");
  assertPositive(dpi, "DPI");
  return (dots / dpi) * POINTS_PER_INCH;
}

export function pointsToDots(points: number, dpi: number): number {
  assertPositive(points, "PDF dimensions");
  assertPositive(dpi, "DPI");
  return (points / POINTS_PER_INCH) * dpi;
}

function assertPositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
}

function formatDots(value: number): string {
  assertPositive(value, "Dot dimensions");
  return String(Math.round(value));
}

function formatPoints(value: number): string {
  return String(Number(value.toFixed(3)));
}

function getFileArgumentStart(command: string): number {
  const fileIndex = command.indexOf("$FILE");
  if (fileIndex === -1) {
    throw new Error("The print command must contain the $FILE placeholder.");
  }

  let start = fileIndex;
  while (start > 0 && !/\s/.test(command[start - 1])) {
    start--;
  }
  return start;
}

/**
 * Add a custom page size to a print command. PageSize uses printer dots;
 * media=Custom uses PDF points converted with the printer DPI.
 */
export function buildPrintCommand(
  printer: Pick<
    PrinterProfile,
    | "command"
    | "mediaWidthDots"
    | "mediaLengthDots"
    | "customMediaSizeMode"
    | "dpi"
  >,
  dynamicLengthDots?: number
): string {
  const {
    command,
    mediaWidthDots,
    mediaLengthDots,
    customMediaSizeMode = "pageSize",
  } = printer;
  if (mediaWidthDots === undefined && mediaLengthDots === undefined) {
    return command;
  }
  if (mediaWidthDots === undefined || mediaLengthDots === undefined) {
    throw new Error("Both media width and length are required.");
  }

  const lengthDots =
    mediaLengthDots === "dynamic" ? dynamicLengthDots : mediaLengthDots;
  if (lengthDots === undefined) {
    throw new Error("Dynamic media length could not be determined.");
  }

  let sizeOption: string;
  if (customMediaSizeMode === "media") {
    const dpi = printer.dpi ?? DEFAULT_PRINTER_DPI;
    const widthPoints = dotsToPoints(mediaWidthDots, dpi);
    const lengthPoints = dotsToPoints(lengthDots, dpi);
    sizeOption = `-o media=Custom.${formatPoints(widthPoints)}x${formatPoints(lengthPoints)}`;
  } else {
    sizeOption = `-o PageSize=Custom.${formatDots(mediaWidthDots)}x${formatDots(lengthDots)}`;
  }

  const fileStart = getFileArgumentStart(command);
  const prefix = command.slice(0, fileStart);
  const separator = prefix.length > 0 && !/\s$/.test(prefix) ? " " : "";

  return `${prefix}${separator}${sizeOption} ${command.slice(fileStart)}`;
}
