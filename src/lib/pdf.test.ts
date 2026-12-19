import { inflateSync } from "node:zlib";
import { degrees, PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  getDynamicMediaLengthDots,
  preparePdfForPrinting,
  type PreparePdfForPrintingOptions,
} from "./pdf";

async function createSourcePdf(
  pages: { width: number; height: number; rotation?: number }[]
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (const { width, height, rotation } of pages) {
    const page = document.addPage([width, height]);
    if (rotation !== undefined) page.setRotation(degrees(rotation));
  }
  return document.save();
}

async function preparePdf(
  bytes: Uint8Array,
  options?: PreparePdfForPrintingOptions
): Promise<PDFDocument> {
  return PDFDocument.load(await preparePdfForPrinting(bytes, options));
}

function decodePageContent(document: PDFDocument): string {
  const contents = document.getPage(0).node.Contents();
  if (!contents || !("asArray" in contents)) {
    throw new Error("Expected a page content array");
  }
  const stream = document.context.lookup(contents.asArray()[0]);
  if (!stream || !("contents" in stream)) {
    throw new Error("Expected a raw page content stream");
  }
  return new TextDecoder().decode(inflateSync(stream.contents));
}

describe("preparePdfForPrinting", () => {
  it("prints copies of each label in order and rotates mismatched pages", async () => {
    const input = await createSourcePdf([
      { width: 100, height: 200 },
      { width: 300, height: 100 },
    ]);

    const output = await preparePdf(input, {
      copies: 2,
      printerOrientation: "landscape",
    });

    expect(output.getPageCount()).toBe(4);
    expect(output.getPages().map((page) => page.getRotation().angle)).toEqual([
      0, 0, 0, 0,
    ]);
    expect(output.getPages().map((page) => page.getSize())).toEqual([
      { width: 200, height: 100 },
      { width: 200, height: 100 },
      { width: 300, height: 100 },
      { width: 300, height: 100 },
    ]);
  });

  it("accounts for existing rotations and leaves square labels unchanged", async () => {
    const input = await createSourcePdf([
      { width: 100, height: 200, rotation: 90 },
      { width: 200, height: 100 },
      { width: 100, height: 100 },
    ]);

    const output = await preparePdf(input, {
      printerOrientation: "portrait",
    });

    expect(output.getPages().map((page) => page.getRotation().angle)).toEqual([
      0, 0, 0,
    ]);
    expect(output.getPages().map((page) => page.getSize())).toEqual([
      { width: 100, height: 200 },
      { width: 100, height: 200 },
      { width: 100, height: 100 },
    ]);
  });

  it("physically normalizes an existing rotation when orientation already matches", async () => {
    const input = await createSourcePdf([
      { width: 100, height: 200, rotation: 90 },
    ]);

    const output = await preparePdf(input, {
      printerOrientation: "landscape",
    });

    expect(output.getPage(0).getRotation().angle).toBe(0);
    expect(output.getPage(0).getSize()).toEqual({ width: 200, height: 100 });
  });

  it("writes the physical rotation into the page content stream", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([100, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 20, height: 20 });

    const output = await preparePdf(await source.save(), {
      printerOrientation: "landscape",
    });
    const content = decodePageContent(output);

    expect(content).toContain("/EmbeddedPdfPage");
    expect(content).toContain("1 0 0 1 200 0 cm");
    expect(content).toMatch(/[\d.]+ 1 -1 [\d.]+ 0 0 cm/);
  });

  it("preserves the PDF aspect ratio relative to the fixed media width", async () => {
    const input = await createSourcePdf([{ width: 100, height: 200 }]);
    const output = await preparePdfForPrinting(input, {
      printerOrientation: "portrait",
    });

    await expect(getDynamicMediaLengthDots(output, 600, 300)).resolves.toBe(
      1200
    );
  });

  it("uses equal width and length for a square PDF", async () => {
    const input = await createSourcePdf([{ width: 100, height: 100 }]);
    const output = await preparePdfForPrinting(input, {
      printerOrientation: "landscape",
    });

    await expect(getDynamicMediaLengthDots(output, 673, 300)).resolves.toBe(
      673
    );
  });

  it("preserves the source PDF when no copies or orientation changes are requested", async () => {
    const input = await createSourcePdf([
      { width: 100, height: 200, rotation: 270 },
    ]);

    const output = await preparePdf(input);

    expect(output.getPageCount()).toBe(1);
    expect(output.getPage(0).getRotation().angle).toBe(270);
    expect(output.getPage(0).getSize()).toEqual({ width: 100, height: 200 });
  });
});
