import { isTauri } from "./tauri";

export type LabelOrientation = "portrait" | "landscape";
export type MediaLengthDots = number | "dynamic";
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
  /** Optional custom media width in printer dots. */
  mediaWidthDots?: number;
  /** Optional custom media length in printer dots, or dynamic from the PDF. */
  mediaLengthDots?: MediaLengthDots;
  /** CUPS option format used for custom media dimensions. */
  customMediaSizeMode?: CustomMediaSizeMode;
  /** Printer dots per inch used for media dimension conversion. */
  dpi?: number;
}

const PRINTERS_KEY = "printers";
const SELECTED_KEY = "printerId";

function isLabelOrientation(value: unknown): value is LabelOrientation {
  return value === "portrait" || value === "landscape";
}

function normalizePositiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function normalizeMediaLength(value: unknown): MediaLengthDots | undefined {
  if (value === "dynamic") return "dynamic";
  return normalizePositiveNumber(value);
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

  const mediaWidthDots = normalizePositiveNumber(printer.mediaWidthDots);
  const mediaLengthDots = normalizeMediaLength(printer.mediaLengthDots);
  const customMediaSizeMode = normalizeCustomMediaSizeMode(
    printer.customMediaSizeMode
  );
  const dpi = normalizePositiveNumber(printer.dpi);

  return {
    id: printer.id,
    name: printer.name,
    command: printer.command,
    orientation,
    ...(mediaWidthDots !== undefined ? { mediaWidthDots } : {}),
    ...(mediaLengthDots !== undefined ? { mediaLengthDots } : {}),
    ...(customMediaSizeMode !== undefined ? { customMediaSizeMode } : {}),
    ...(dpi !== undefined ? { dpi } : {}),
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
