import { isTauri } from "./tauri";

export type LabelOrientation = "portrait" | "landscape";
export type MediaLengthPoints = number | "dynamic";
export type CustomMediaSizeMode = "media" | "pageSize";

export interface PrinterProfile {
  id: string;
  name: string;
  /**
   * Raw shell command executed via `sh -c`. `$FILE` is replaced with the path
   * of the temporary PDF file. Example:
   * `lp -d BP730_ZPL -o PageSize=Custom.292x564 "$FILE"`
   */
  command: string;
  /** Orientation of the label as loaded by this printer. */
  orientation: LabelOrientation;
  /** Optional custom media width in CUPS points. */
  mediaWidthPoints?: number;
  /** Optional custom media length in CUPS points, or dynamic from the PDF. */
  mediaLengthPoints?: MediaLengthPoints;
  /** CUPS option format used for custom media dimensions. */
  customMediaSizeMode?: CustomMediaSizeMode;
}

const PRINTERS_KEY = "printers";
const SELECTED_KEY = "printerId";
const POINTS_PER_INCH = 72;
const LEGACY_DEFAULT_DPI = 300;

function isLabelOrientation(value: unknown): value is LabelOrientation {
  return value === "portrait" || value === "landscape";
}

function normalizePositiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function normalizeMediaLength(value: unknown): MediaLengthPoints | undefined {
  if (value === "dynamic") return "dynamic";
  return normalizePositiveNumber(value);
}

function legacyDotsToPoints(value: unknown, dpi: number): number | undefined {
  const dots = normalizePositiveNumber(value);
  if (dots === undefined) return undefined;
  return Number(((dots / dpi) * POINTS_PER_INCH).toFixed(3));
}

function normalizeCustomMediaSizeMode(
  value: unknown
): CustomMediaSizeMode | undefined {
  return value === "media" || value === "pageSize" ? value : undefined;
}

function normalizePrinter(value: unknown): PrinterProfile | null {
  if (!value || typeof value !== "object") return null;
  const printer = value as Record<string, unknown>;
  if (
    typeof printer.id !== "string" ||
    typeof printer.name !== "string" ||
    typeof printer.command !== "string"
  ) {
    return null;
  }

  let orientation: LabelOrientation;
  if (isLabelOrientation(printer.orientation)) {
    orientation = printer.orientation;
  } else if (printer.rotate === 90 || printer.rotate === 270) {
    // Migrate profiles saved with the old fixed-rotation setting. A quarter
    // turn was used to make a portrait label fit a landscape printer.
    orientation = "landscape";
  } else if (printer.rotate === 0 || printer.rotate === 180) {
    orientation = "portrait";
  } else {
    return null;
  }

  // Older profiles stored printer dots and DPI. Convert those values once to
  // CUPS points so their physical dimensions remain unchanged.
  const legacyDpi = normalizePositiveNumber(printer.dpi) ?? LEGACY_DEFAULT_DPI;
  const mediaWidthPoints =
    normalizePositiveNumber(printer.mediaWidthPoints) ??
    legacyDotsToPoints(printer.mediaWidthDots, legacyDpi);
  const mediaLengthPoints =
    normalizeMediaLength(printer.mediaLengthPoints) ??
    (printer.mediaLengthDots === "dynamic"
      ? "dynamic"
      : legacyDotsToPoints(printer.mediaLengthDots, legacyDpi));
  const customMediaSizeMode = normalizeCustomMediaSizeMode(
    printer.customMediaSizeMode
  );

  return {
    id: printer.id,
    name: printer.name,
    command: printer.command,
    orientation,
    ...(mediaWidthPoints !== undefined ? { mediaWidthPoints } : {}),
    ...(mediaLengthPoints !== undefined ? { mediaLengthPoints } : {}),
    ...(customMediaSizeMode !== undefined ? { customMediaSizeMode } : {}),
  };
}

function filterValid(list: unknown): PrinterProfile[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(normalizePrinter)
    .filter((printer): printer is PrinterProfile => printer !== null);
}

// In the desktop app, printer profiles live in a plain JSON file in the app
// config directory (printers.json), shared between dev and release builds.

type StoreInstance = import("@tauri-apps/plugin-store").LazyStore;

let storePromise: Promise<StoreInstance> | null = null;

function getStore(): Promise<StoreInstance> {
  if (!storePromise) {
    storePromise = import("@tauri-apps/plugin-store").then(
      ({ LazyStore }) => new LazyStore("printers.json", { autoSave: 500 })
    );
  }
  return storePromise;
}

// Fallback for the plain web app, where printer settings are never shown
// but the code paths must not throw.

function loadPrintersLocal(): PrinterProfile[] {
  try {
    return filterValid(JSON.parse(localStorage.getItem(PRINTERS_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export async function loadPrinters(): Promise<PrinterProfile[]> {
  if (!isTauri()) return loadPrintersLocal();

  const store = await getStore();
  const stored = await store.get<unknown>(PRINTERS_KEY);
  const printers = filterValid(stored);
  if (printers.length > 0) {
    // Persist profiles migrated from the old fixed-rotation format.
    if (JSON.stringify(stored) !== JSON.stringify(printers)) {
      await store.set(PRINTERS_KEY, printers);
      await store.save();
    }
    return printers;
  }

  // One-time migration from the old localStorage location.
  const legacy = loadPrintersLocal();
  if (legacy.length > 0) {
    await store.set(PRINTERS_KEY, legacy);
    await store.save();
  }
  return legacy;
}

export async function savePrinters(printers: PrinterProfile[]): Promise<void> {
  if (!isTauri()) {
    localStorage.setItem(PRINTERS_KEY, JSON.stringify(printers));
    return;
  }
  const store = await getStore();
  await store.set(PRINTERS_KEY, printers);
  await store.save();
}

export async function loadSelectedPrinterId(): Promise<string> {
  if (!isTauri()) return localStorage.getItem(SELECTED_KEY) ?? "";
  const store = await getStore();
  return (await store.get<string>(SELECTED_KEY)) ?? "";
}

export async function saveSelectedPrinterId(id: string): Promise<void> {
  if (!isTauri()) {
    localStorage.setItem(SELECTED_KEY, id);
    return;
  }
  const store = await getStore();
  await store.set(SELECTED_KEY, id);
  await store.save();
}
