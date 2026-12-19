import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPrinters } from "./printers";

function stubStoredPrinters(value: unknown): void {
  vi.stubGlobal("localStorage", {
    getItem: vi.fn((key: string) =>
      key === "printers" ? JSON.stringify(value) : null
    ),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadPrinters", () => {
  it("migrates legacy fixed rotations to printer orientations", async () => {
    stubStoredPrinters([
      {
        id: "quarter-turn",
        name: "Quarter turn",
        command: "lp \"$FILE\"",
        rotate: 90,
      },
      {
        id: "no-turn",
        name: "No turn",
        command: "lp \"$FILE\"",
        rotate: 0,
      },
      {
        id: "three-quarter-turn",
        name: "Three quarter turn",
        command: "lp \"$FILE\"",
        rotate: 270,
      },
      {
        id: "half-turn",
        name: "Half turn",
        command: "lp \"$FILE\"",
        rotate: 180,
      },
    ]);

    await expect(loadPrinters()).resolves.toEqual([
      {
        id: "quarter-turn",
        name: "Quarter turn",
        command: "lp \"$FILE\"",
        orientation: "landscape",
      },
      {
        id: "no-turn",
        name: "No turn",
        command: "lp \"$FILE\"",
        orientation: "portrait",
      },
      {
        id: "three-quarter-turn",
        name: "Three quarter turn",
        command: "lp \"$FILE\"",
        orientation: "landscape",
      },
      {
        id: "half-turn",
        name: "Half turn",
        command: "lp \"$FILE\"",
        orientation: "portrait",
      },
    ]);
  });

  it("keeps explicit orientations and filters invalid profiles", async () => {
    stubStoredPrinters([
      {
        id: "valid",
        name: "Valid printer",
        command: "lp \"$FILE\"",
        orientation: "landscape",
      },
      {
        id: "invalid",
        name: 42,
        command: "lp \"$FILE\"",
        orientation: "portrait",
      },
      {
        id: "missing-orientation",
        name: "Missing orientation",
        command: "lp \"$FILE\"",
      },
    ]);

    await expect(loadPrinters()).resolves.toEqual([
      {
        id: "valid",
        name: "Valid printer",
        command: "lp \"$FILE\"",
        orientation: "landscape",
      },
    ]);
  });

  it("preserves custom media dimensions and size mode", async () => {
    const profile = {
      id: "media",
      name: "Media printer",
      command: "lp -d TD \"$FILE\"",
      orientation: "landscape" as const,
      mediaWidthPoints: 600,
      mediaLengthPoints: "dynamic" as const,
      customMediaSizeMode: "media" as const,
    };
    stubStoredPrinters([profile]);

    await expect(loadPrinters()).resolves.toEqual([profile]);
  });

  it("migrates legacy dot dimensions to CUPS points", async () => {
    stubStoredPrinters([
      {
        id: "legacy",
        name: "Legacy printer",
        command: "lp \"$FILE\"",
        orientation: "portrait",
        mediaWidthDots: 300,
        mediaLengthDots: 600,
        dpi: 300,
      },
    ]);

    await expect(loadPrinters()).resolves.toEqual([
      {
        id: "legacy",
        name: "Legacy printer",
        command: "lp \"$FILE\"",
        orientation: "portrait",
        mediaWidthPoints: 72,
        mediaLengthPoints: 144,
      },
    ]);
  });
});
