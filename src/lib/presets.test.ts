import { afterEach, describe, expect, it, vi } from "vitest";
import {
  findMatchingPresets,
  loadPresets,
  matchesFileName,
  normalizePresets,
  resolvePresetMatch,
  savePresets,
  type Preset,
} from "./presets";

const dhlPreset: Preset = {
  id: "dhl",
  name: "DHL labels",
  formatId: "4x6",
  printerId: "zebra",
  fileNamePattern: "DHL-*.pdf",
};

const otherPreset: Preset = {
  id: "other",
  name: "Other labels",
  formatId: "103x199",
  printerId: "Brother",
  fileNamePattern: "*.pdf",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("matchesFileName", () => {
  it("matches complete file names case-insensitively with glob wildcards", () => {
    expect(matchesFileName("dhl-123.PDF", "DHL-*.pdf")).toBe(true);
    expect(matchesFileName("DHL-1.pdf", "DHL-?.pdf")).toBe(true);
    expect(matchesFileName("DHL-12.pdf", "DHL-?.pdf")).toBe(false);
    expect(matchesFileName("prefix-DHL-1.pdf", "DHL-*.pdf")).toBe(false);
  });

  it("treats regular expression characters literally", () => {
    expect(matchesFileName("label+[1].pdf", "label+[1].pdf")).toBe(true);
    expect(matchesFileName("labelX1.pdf", "label+[1].pdf")).toBe(false);
  });

  it("does not match manual-only or blank patterns", () => {
    expect(matchesFileName("DHL-1.pdf")).toBe(false);
    expect(matchesFileName("DHL-1.pdf", "  ")).toBe(false);
  });
});

describe("preset matching", () => {
  it("finds a preset when any file in a batch matches", () => {
    expect(findMatchingPresets(["other.pdf", "DHL-2.pdf"], [dhlPreset])).toEqual([
      dhlPreset,
    ]);
  });

  it("resolves one preset even when several files match it", () => {
    expect(
      resolvePresetMatch(["DHL-1.pdf", "DHL-2.pdf"], [dhlPreset])
    ).toEqual({ status: "unique", preset: dhlPreset });
  });

  it("reports ambiguity when different presets match", () => {
    expect(resolvePresetMatch(["DHL-1.pdf"], [dhlPreset, otherPreset])).toEqual({
      status: "ambiguous",
      matches: [dhlPreset, otherPreset],
    });
  });

  it("ignores presets without patterns and returns none without a match", () => {
    const manualPreset = { ...dhlPreset, fileNamePattern: undefined };
    expect(resolvePresetMatch(["DHL-1.pdf"], [manualPreset])).toEqual({
      status: "none",
    });
    expect(resolvePresetMatch(["other.pdf"], [dhlPreset])).toEqual({
      status: "none",
    });
  });
});

describe("preset persistence", () => {
  it("normalizes valid presets and filters invalid entries", () => {
    expect(
      normalizePresets([
        { ...dhlPreset, name: "  DHL labels  ", fileNamePattern: " DHL-*.pdf " },
        { ...dhlPreset, id: "" },
        { ...dhlPreset, printerId: 42 },
        null,
      ])
    ).toEqual([
      { ...dhlPreset, name: "DHL labels", fileNamePattern: "DHL-*.pdf" },
    ]);
  });

  it("saves and loads presets through the local fallback", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    });

    await savePresets([dhlPreset]);
    await expect(loadPresets()).resolves.toEqual([dhlPreset]);
  });
});
