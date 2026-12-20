import { describe, expect, it } from "vitest";
import type { PrinterProfile } from "./printers";
import {
  buildPrintCommand,
  millimetersToPoints,
  pointsToMillimeters,
} from "./print";

const printer: PrinterProfile = {
  id: "printer",
  name: "Printer",
  command: "lp -d TD \"$FILE\"",
  orientation: "landscape",
  mediaWidthPoints: 292,
  mediaLengthPoints: 564,
};

describe("unit conversion", () => {
  it("converts millimetres to CUPS points without DPI", () => {
    expect(millimetersToPoints(25.4)).toBe(72);
    expect(millimetersToPoints(103)).toBe(291.969);
    expect(millimetersToPoints(199)).toBe(564.094);
  });

  it("converts CUPS points to millimetres", () => {
    expect(pointsToMillimeters(292)).toBeCloseTo(103.011, 3);
    expect(pointsToMillimeters(564)).toBeCloseTo(198.967, 3);
  });
});

describe("buildPrintCommand", () => {
  it("adds a PageSize custom size before a quoted file argument", () => {
    expect(buildPrintCommand(printer)).toBe(
      "lp -d TD -o PageSize=Custom.292x564 \"$FILE\""
    );
  });

  it("supports dynamic length and an unquoted file argument", () => {
    const dynamicPrinter: PrinterProfile = {
      ...printer,
      command: "lp -d TD $FILE",
      mediaLengthPoints: "dynamic",
    };

    expect(buildPrintCommand(dynamicPrinter, 900)).toBe(
      "lp -d TD -o PageSize=Custom.292x900 $FILE"
    );
  });

  it("uses PDF points for media mode", () => {
    expect(
      buildPrintCommand({ ...printer, customMediaSizeMode: "media" })
    ).toBe("lp -d TD -o media=Custom.292x564 \"$FILE\"");
  });

  it("supports dynamic length in media mode", () => {
    expect(
      buildPrintCommand(
        {
          ...printer,
          customMediaSizeMode: "media",
          mediaLengthPoints: "dynamic",
        },
        900
      )
    ).toBe("lp -d TD -o media=Custom.292x900 \"$FILE\"");
  });

  it("uses the same point dimensions for a square custom size", () => {
    expect(
      buildPrintCommand({
        ...printer,
        mediaWidthPoints: 292,
        mediaLengthPoints: 292,
      })
    ).toBe("lp -d TD -o PageSize=Custom.292x292 \"$FILE\"");
  });

  it("preserves existing print options", () => {
    expect(
      buildPrintCommand({ ...printer, command: "lp -d TD -o copies=2 \"$FILE\"" })
    ).toBe(
      "lp -d TD -o copies=2 -o PageSize=Custom.292x564 \"$FILE\""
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
      mediaLengthPoints: "dynamic",
    };

    expect(() => buildPrintCommand(dynamicPrinter)).toThrow(
      "Dynamic media length could not be determined."
    );
  });
});
