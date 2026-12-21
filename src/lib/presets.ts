import { isTauri } from "./tauri";

export interface Preset {
  id: string;
  name: string;
  formatId: string;
  printerId: string;
  /** Optional case-insensitive glob matched against the complete PDF file name. */
  fileNamePattern?: string;
}

export type PresetMatchResult =
  | { status: "none" }
  | { status: "unique"; preset: Preset }
  | { status: "ambiguous"; matches: Preset[] };

const PRESETS_KEY = "presets";

type StoreInstance = import("@tauri-apps/plugin-store").LazyStore;

let storePromise: Promise<StoreInstance> | null = null;

function getStore(): Promise<StoreInstance> {
  if (!storePromise) {
    storePromise = import("@tauri-apps/plugin-store").then(
      ({ LazyStore }) => new LazyStore("presets.json", { autoSave: 500 })
    );
  }
  return storePromise;
}

function normalizePreset(value: unknown): Preset | null {
  if (!value || typeof value !== "object") return null;
  const preset = value as Record<string, unknown>;
  if (
    typeof preset.id !== "string" ||
    preset.id.length === 0 ||
    typeof preset.name !== "string" ||
    preset.name.trim().length === 0 ||
    typeof preset.formatId !== "string" ||
    preset.formatId.length === 0 ||
    typeof preset.printerId !== "string" ||
    preset.printerId.length === 0
  ) {
    return null;
  }

  const fileNamePattern =
    typeof preset.fileNamePattern === "string"
      ? preset.fileNamePattern.trim()
      : "";

  return {
    id: preset.id,
    name: preset.name.trim(),
    formatId: preset.formatId,
    printerId: preset.printerId,
    ...(fileNamePattern ? { fileNamePattern } : {}),
  };
}

export function normalizePresets(value: unknown): Preset[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(normalizePreset)
    .filter((preset): preset is Preset => preset !== null);
}

/**
 * Match a complete file name using a small, predictable glob dialect:
 * `*` matches any number of characters and `?` matches one character.
 * All other characters are literal, and matching is case-insensitive.
 */
export function matchesFileName(fileName: string, pattern?: string): boolean {
  const normalizedPattern = pattern?.trim();
  if (!normalizedPattern) return false;

  let source = "^";
  for (const character of normalizedPattern) {
    if (character === "*") {
      source += "[\\s\\S]*";
    } else if (character === "?") {
      source += "[\\s\\S]";
    } else {
      source += character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  source += "$";

  return new RegExp(source, "i").test(fileName);
}

export function findMatchingPresets(
  fileNames: string[],
  presets: Preset[]
): Preset[] {
  return presets.filter(
    (preset) =>
      preset.fileNamePattern !== undefined &&
      fileNames.some((fileName) =>
        matchesFileName(fileName, preset.fileNamePattern)
      )
  );
}

/**
 * Resolve all matches across a batch. A preset is auto-applied only when every
 * match refers to that same preset; multiple different presets are ambiguous.
 */
export function resolvePresetMatch(
  fileNames: string[],
  presets: Preset[]
): PresetMatchResult {
  const matches = findMatchingPresets(fileNames, presets);
  if (matches.length === 0) return { status: "none" };

  const uniqueMatches = matches.filter(
    (preset, index) =>
      matches.findIndex((candidate) => candidate.id === preset.id) === index
  );
  if (uniqueMatches.length === 1) {
    return { status: "unique", preset: uniqueMatches[0] };
  }
  return { status: "ambiguous", matches: uniqueMatches };
}

function loadPresetsLocal(): Preset[] {
  try {
    return normalizePresets(
      JSON.parse(localStorage.getItem(PRESETS_KEY) ?? "[]")
    );
  } catch {
    return [];
  }
}

export async function loadPresets(): Promise<Preset[]> {
  if (!isTauri()) return loadPresetsLocal();

  const store = await getStore();
  const stored = await store.get<unknown>(PRESETS_KEY);
  const presets = normalizePresets(stored);
  if (
    stored !== undefined &&
    stored !== null &&
    JSON.stringify(stored) !== JSON.stringify(presets)
  ) {
    await store.set(PRESETS_KEY, presets);
    await store.save();
  }
  return presets;
}

export async function savePresets(presets: Preset[]): Promise<void> {
  const normalized = normalizePresets(presets);
  if (!isTauri()) {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(normalized));
    return;
  }

  const store = await getStore();
  await store.set(PRESETS_KEY, normalized);
  await store.save();
}
