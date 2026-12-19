import { degrees, PDFDocument } from "pdf-lib";
import type { PDFPage } from "pdf-lib";
import type { LabelOrientation } from "./printers";

export interface PreparePdfForPrintingOptions {
  /** Number of copies of each source page. */
  copies?: number;
  /** Rotate pages when their rendered orientation differs from this value. */
  printerOrientation?: LabelOrientation;
}

function normalizeRotation(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

function getCanonicalRotation(
  sourceOrientation: LabelOrientation,
  targetOrientation: LabelOrientation
): number {
  if (sourceOrientation === targetOrientation) return 0;
  // IPP landscape is a counterclockwise quarter-turn from portrait.
  // The inverse transform is clockwise when returning to portrait.
  return sourceOrientation === "portrait" ? 270 : 90;
}

/**
 * Draw a page with its content physically rotated clockwise. pdf-lib's drawPage
 * rotation is counterclockwise in PDF coordinates, so the drawing angle is the
 * opposite of the requested PDF page rotation.
 */
async function addPhysicallyRotatedPage(
  output: PDFDocument,
  sourcePage: PDFPage,
  clockwiseRotation: number
): Promise<void> {
  const { width, height } = sourcePage.getSize();
  const quarterTurn = clockwiseRotation === 90 || clockwiseRotation === 270;
  const page = output.addPage([
    quarterTurn ? height : width,
    quarterTurn ? width : height,
  ]);

  // pdf-lib cannot embed a page with no content stream. A blank page only
  // needs the correctly rotated dimensions.
  if (!sourcePage.node.Contents()) return;

  const mediaBox = sourcePage.getMediaBox();
  const embedded = await output.embedPage(sourcePage, {
    left: mediaBox.x,
    bottom: mediaBox.y,
    right: mediaBox.x + width,
    top: mediaBox.y + height,
  });

  let x = 0;
  let y = 0;
  switch (clockwiseRotation) {
    case 90:
      // Clockwise 90°: translate the rotated content down by the source width.
      y = width;
      break;
    case 180:
      x = width;
      y = height;
      break;
    case 270:
      // Clockwise 270° (counterclockwise 90°): translate right by source height.
      x = height;
      break;
  }

  page.drawPage(embedded, {
    rotate: degrees(normalizeRotation(-clockwiseRotation)),
    x,
    y,
  });
}

/**
 * Prepare a PDF for printing without changing the PDF used for preview/download.
 * Pages are copied individually so repeated pages have independent rotation
 * settings and remain in label-by-label order. When a printer orientation is
 * supplied, rotation is applied to the actual page content and dimensions so
 * printers that ignore PDF /Rotate metadata still produce the correct output.
 */
export async function preparePdfForPrinting(
  bytes: Uint8Array,
  {
    copies = 1,
    printerOrientation,
  }: PreparePdfForPrintingOptions = {}
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
  const output = await PDFDocument.create();
  const copyCount = Number.isFinite(copies)
    ? Math.max(1, Math.floor(copies))
    : 1;

  for (let pageIndex = 0; pageIndex < source.getPageCount(); pageIndex++) {
    const sourcePage = source.getPage(pageIndex);
    const { width, height } = sourcePage.getSize();
    const existingRotation = normalizeRotation(sourcePage.getRotation().angle);
    const quarterTurn = existingRotation === 90 || existingRotation === 270;
    const renderedWidth = quarterTurn ? height : width;
    const renderedHeight = quarterTurn ? width : height;
    const sourceOrientation: LabelOrientation =
      width > height ? "landscape" : "portrait";
    const renderedOrientation: LabelOrientation =
      renderedWidth > renderedHeight ? "landscape" : "portrait";

    let additionalRotation = 0;
    if (
      printerOrientation &&
      renderedWidth !== renderedHeight &&
      renderedOrientation !== printerOrientation
    ) {
      // A square label has no orientation to mismatch. Calculate the turn
      // relative to the unrotated source so existing PDF rotations are not
      // accidentally applied twice.
      const canonicalRotation = getCanonicalRotation(
        sourceOrientation,
        printerOrientation
      );
      additionalRotation = normalizeRotation(canonicalRotation - existingRotation);
    }

    const totalRotation = normalizeRotation(existingRotation + additionalRotation);
    const shouldRotatePhysically = Boolean(
      printerOrientation && (existingRotation !== 0 || additionalRotation !== 0)
    );

    for (let copy = 0; copy < copyCount; copy++) {
      if (shouldRotatePhysically && totalRotation % 90 === 0) {
        await addPhysicallyRotatedPage(output, sourcePage, totalRotation);
      } else {
        const [page] = await output.copyPages(source, [pageIndex]);
        // Preserve the previous behavior for unusual non-right-angle rotations.
        if (shouldRotatePhysically) {
          page.setRotation(degrees(totalRotation));
        }
        output.addPage(page);
      }
    }
  }

  return output.save();
}

/**
 * Calculate continuous-roll length in CUPS points while preserving the printed
 * PDF's aspect ratio relative to the fixed media width. PDF dimensions already
 * use points, so no DPI conversion is needed. For mixed-size PDFs, use the
 * largest required length to avoid clipping any label.
 */
export async function getDynamicMediaLengthPoints(
  bytes: Uint8Array,
  mediaWidthPoints: number
): Promise<number> {
  if (!Number.isFinite(mediaWidthPoints) || mediaWidthPoints <= 0) {
    throw new Error("Media width must be a positive number.");
  }

  const document = await PDFDocument.load(bytes);
  const pages = document.getPages();
  if (pages.length === 0) {
    throw new Error("Cannot determine media length from an empty PDF.");
  }

  const lengthRatios = pages.map((page) => {
    const { width, height } = page.getSize();
    if (width <= 0 || height <= 0) {
      throw new Error("PDF page dimensions must be positive.");
    }
    return height / width;
  });

  return mediaWidthPoints * Math.max(...lengthRatios);
}
