import { describe, expect, it } from "vitest";
import type { PrinterProfile } from "./printers";
import {
  buildPrintCommand,
  dotsToMillimeters,
  dotsToPoints,
  millimetersToDots,
  pointsToDots,
} from "./print";

const printer: PrinterProfile = {
  id: "printer",
  name: "Printer",
  command: "lp -d TD \"$FILE\"",
  orientation: "landscape",
  mediaWidthDots: 600,
  mediaLengthDots: 1200,
  dpi: 300,
};

describe("unit conversion", () => {
  it("converts between printer dots and PDF points using DPI", () => {
    expect(dotsToPoints(300, 300)).toBe(72);
    expect(pointsToDots(72, 300)).toBe(300);
  });

  it("converts millimetres to dots and back using DPI", () => {
    expect(millimetersToDots(25.4, 300)).toBe(300);
    expect(millimetersToDots(103, 300)).toBe(1217);
    expect(dotsToMillimeters(300, 300)).toBe(25.4);
    expect(dotsToMillimeters(600, 300)).toBe(50.8);
    expect(
      millimetersToDots(
        Number(dotsToMillimeters(1217, 300).toFixed(4)),
        300
      )
    ).toBe(1217);
  });
});

describe("buildPrintCommand", () => {
  it("adds a custom media size before a quoted file argument", () => {
    expect(buildPrintCommand(printer)).toBe(
      "lp -d TD -o PageSize=Custom.600x1200 \"$FILE\""
    );
  });

  it("supports dynamic length and an unquoted file argument", () => {
    const dynamicPrinter: PrinterProfile = {
      ...printer,
      command: "lp -d TD $FILE",
      mediaLengthDots: "dynamic",
    };

    expect(buildPrintCommand(dynamicPrinter, 900)).toBe(
      "lp -d TD -o PageSize=Custom.600x900 $FILE"
    );
  });

  it("uses PDF points for media mode", () => {
    expect(
      buildPrintCommand({ ...printer, customMediaSizeMode: "media" })
    ).toBe("lp -d TD -o media=Custom.144x288 \"$FILE\"");
  });

  it("supports dynamic length in media mode", () => {
    expect(
      buildPrintCommand(
        {
          ...printer,
          customMediaSizeMode: "media",
          mediaLengthDots: "dynamic",
        },
        900
      )
    ).toBe("lp -d TD -o media=Custom.144x216 \"$FILE\"");
  });

  it("uses dot dimensions for PageSize", () => {
    expect(
      buildPrintCommand({
        ...printer,
        mediaWidthDots: 673,
        mediaLengthDots: 673,
      })
    ).toBe("lp -d TD -o PageSize=Custom.673x673 \"$FILE\"");
  });

  it("preserves existing print options", () => {
    expect(
      buildPrintCommand({ ...printer, command: "lp -d TD -o copies=2 \"$FILE\"" })
    ).toBe(
      "lp -d TD -o copies=2 -o PageSize=Custom.600x1200 \"$FILE\""
    );
  });

  it("leaves commands without custom media unchanged", () => {
    const plainPrinter: PrinterProfile = {
      id: "plain",
      name: "Plain",
      command: "lp -d TD \"$FILE\"",
      orientation: "portrait",
    };

    expect(buildPrintCommand(plainPrinter)).toBe(plainPrinter.command);
  });

  it("requires a value when dynamic length is used", () => {
    const dynamicPrinter: PrinterProfile = {
      ...printer,
      mediaLengthDots: "dynamic",
    };

    expect(() => buildPrintCommand(dynamicPrinter)).toThrow(
      "Dynamic media length could not be determined."
    );
  });
});
