import type { PrinterProfile } from "./printers";

const POINTS_PER_INCH = 72;
const MILLIMETERS_PER_INCH = 25.4;

export function millimetersToPoints(millimeters: number): number {
  assertPositive(millimeters, "Millimetre dimensions");
  return Number(
    ((millimeters / MILLIMETERS_PER_INCH) * POINTS_PER_INCH).toFixed(3)
  );
}

export function pointsToMillimeters(points: number): number {
  assertPositive(points, "Point dimensions");
  return (points / POINTS_PER_INCH) * MILLIMETERS_PER_INCH;
}

function assertPositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
}

function formatPoints(value: number): string {
  assertPositive(value, "Point dimensions");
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
 * Add a custom page size to a print command using CUPS points. The selected
 * mode only changes whether the option is PageSize or media.
 */
export function buildPrintCommand(
  printer: Pick<
    PrinterProfile,
    "command" | "mediaWidthPoints" | "mediaLengthPoints" | "customMediaSizeMode"
  >,
  dynamicLengthPoints?: number
): string {
  const {
    command,
    mediaWidthPoints,
    mediaLengthPoints,
    customMediaSizeMode = "pageSize",
  } = printer;
  if (mediaWidthPoints === undefined && mediaLengthPoints === undefined) {
    return command;
  }
  if (mediaWidthPoints === undefined || mediaLengthPoints === undefined) {
    throw new Error("Both media width and length are required.");
  }

  const lengthPoints =
    mediaLengthPoints === "dynamic" ? dynamicLengthPoints : mediaLengthPoints;
  if (lengthPoints === undefined) {
    throw new Error("Dynamic media length could not be determined.");
  }

  const width = formatPoints(mediaWidthPoints);
  const length = formatPoints(lengthPoints);
  const sizeOption =
    customMediaSizeMode === "media"
      ? `-o media=Custom.${width}x${length}`
      : `-o PageSize=Custom.${width}x${length}`;

  const fileStart = getFileArgumentStart(command);
  const prefix = command.slice(0, fileStart);
  const separator = prefix.length > 0 && !/\s$/.test(prefix) ? " " : "";

  return `${prefix}${separator}${sizeOption} ${command.slice(fileStart)}`;
}
