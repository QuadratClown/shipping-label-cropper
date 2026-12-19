import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Pencil,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  CustomMediaSizeMode,
  LabelOrientation,
  PrinterProfile,
} from "@/lib/printers";
import {
  DEFAULT_PRINTER_DPI,
  dotsToMillimeters,
  millimetersToDots,
} from "@/lib/print";
import { detectPrinters } from "@/lib/tauri";

const ORIENTATION_OPTIONS = [
  { value: "portrait", label: "Portrait", Icon: RectangleVertical },
  { value: "landscape", label: "Landscape", Icon: RectangleHorizontal },
] as const;

function isPositiveInput(value: string): boolean {
  const number = Number(value);
  return Number.isFinite(number) && number > 0;
}

interface PrinterModalProps {
  isOpen: boolean;
  onClose: () => void;
  printers: PrinterProfile[];
  onSave: (printers: PrinterProfile[]) => void;
}

const PrinterModal: React.FC<PrinterModalProps> = ({
  isOpen,
  onClose,
  printers,
  onSave,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [orientation, setOrientation] = useState<LabelOrientation>("portrait");
  const [orientationOpen, setOrientationOpen] = useState(false);
  const [customMedia, setCustomMedia] = useState(false);
  const [customMediaSizeMode, setCustomMediaSizeMode] =
    useState<CustomMediaSizeMode>("pageSize");
  const [mediaWidthMm, setMediaWidthMm] = useState("");
  const [mediaLengthMm, setMediaLengthMm] = useState("");
  const [mediaLengthMode, setMediaLengthMode] = useState<"fixed" | "dynamic">(
    "fixed"
  );
  const [dpi, setDpi] = useState("300");
  const [detected, setDetected] = useState<string[] | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const orientationContainerRef = useRef<HTMLDivElement>(null);
  const orientationButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!orientationOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!orientationContainerRef.current?.contains(event.target as Node)) {
        setOrientationOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOrientationOpen(false);
        orientationButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [orientationOpen]);

  useEffect(() => {
    if (!orientationOpen) return;
    const selectedOption =
      orientationContainerRef.current?.querySelector<HTMLButtonElement>(
        '[role="option"][aria-selected="true"]'
      );
    selectedOption?.focus();
  }, [orientationOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCommand("");
    setOrientation("portrait");
    setOrientationOpen(false);
    setCustomMedia(false);
    setCustomMediaSizeMode("pageSize");
    setMediaWidthMm("");
    setMediaLengthMm("");
    setMediaLengthMode("fixed");
    setDpi("300");
    setDetected(null);
    setDetectError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const startAdd = () => {
    setName("");
    setCommand("");
    setOrientation("portrait");
    setOrientationOpen(false);
    setCustomMedia(false);
    setCustomMediaSizeMode("pageSize");
    setMediaWidthMm("");
    setMediaLengthMm("");
    setMediaLengthMode("fixed");
    setDpi("300");
    setDetected(null);
    setDetectError(null);
    setEditingId("new");
  };

  const startEdit = (printer: PrinterProfile) => {
    const printerDpi = printer.dpi ?? DEFAULT_PRINTER_DPI;
    setName(printer.name);
    setCommand(printer.command);
    setOrientation(printer.orientation);
    setOrientationOpen(false);
    setCustomMedia(
      printer.mediaWidthDots !== undefined ||
        printer.mediaLengthDots !== undefined
    );
    setCustomMediaSizeMode(printer.customMediaSizeMode ?? "pageSize");
    setMediaWidthMm(
      printer.mediaWidthDots === undefined
        ? ""
        : String(
            Number(
              dotsToMillimeters(printer.mediaWidthDots, printerDpi).toFixed(4)
            )
          )
    );
    setMediaLengthMm(
      typeof printer.mediaLengthDots === "number"
        ? String(
            Number(
              dotsToMillimeters(printer.mediaLengthDots, printerDpi).toFixed(4)
            )
          )
        : ""
    );
    setMediaLengthMode(
      printer.mediaLengthDots === "dynamic" ? "dynamic" : "fixed"
    );
    setDpi(printerDpi.toString());
    setDetected(null);
    setDetectError(null);
    setEditingId(printer.id);
  };

  const getDots = (millimeters: string): number | null => {
    if (!isPositiveInput(millimeters) || !isPositiveInput(dpi)) return null;
    return millimetersToDots(Number(millimeters), Number(dpi));
  };
  const mediaWidthDotsValue = getDots(mediaWidthMm);
  const mediaLengthDotsValue =
    mediaLengthMode === "fixed" ? getDots(mediaLengthMm) : null;

  const mediaValid =
    !customMedia ||
    (mediaWidthDotsValue !== null &&
      mediaWidthDotsValue > 0 &&
      isPositiveInput(dpi) &&
      (mediaLengthMode === "dynamic" ||
        (mediaLengthDotsValue !== null && mediaLengthDotsValue > 0)));

  const handleSave = () => {
    const trimmedName = name.trim();
    const trimmedCommand = command.trim();
    if (
      !trimmedName ||
      !trimmedCommand ||
      !trimmedCommand.includes("$FILE") ||
      !mediaValid
    ) {
      return;
    }

    const mediaFields = {
      mediaWidthDots: customMedia ? mediaWidthDotsValue ?? undefined : undefined,
      mediaLengthDots: customMedia
        ? mediaLengthMode === "dynamic"
          ? ("dynamic" as const)
          : mediaLengthDotsValue ?? undefined
        : undefined,
      customMediaSizeMode: customMedia ? customMediaSizeMode : undefined,
      dpi: customMedia ? Number(dpi) : undefined,
    };

    if (editingId === "new") {
      const printer: PrinterProfile = {
        id: `printer-${Date.now()}`,
        name: trimmedName,
        command: trimmedCommand,
        orientation,
        ...mediaFields,
      };
      onSave([...printers, printer]);
    } else {
      onSave(
        printers.map((p) =>
          p.id === editingId
            ? {
                ...p,
                name: trimmedName,
                command: trimmedCommand,
                orientation,
                ...mediaFields,
              }
            : p
        )
      );
    }
    resetForm();
  };

  const handleDelete = (id: string) => {
    onSave(printers.filter((p) => p.id !== id));
    if (editingId === id) {
      resetForm();
    }
  };

  const handleDetect = async () => {
    setDetecting(true);
    setDetectError(null);
    try {
      setDetected(await detectPrinters());
    } catch (e) {
      setDetected(null);
      setDetectError(String(e));
    } finally {
      setDetecting(false);
    }
  };

  const insertPrinterName = (printerName: string) => {
    setCommand((cmd) => {
      const trimmed = cmd.trim();
      // Empty command: generate a complete, valid lp command template.
      if (!trimmed) {
        return `lp -d ${printerName} "$FILE"`;
      }
      const match = trimmed.match(/(-[dp])\s+\S+/i);
      if (match) {
        return trimmed.replace(match[0], `${match[1]} ${printerName}`);
      }
      return `${trimmed} -d ${printerName}`;
    });
  };

  const selectOrientation = (nextOrientation: LabelOrientation) => {
    setOrientation(nextOrientation);
    setOrientationOpen(false);
    orientationButtonRef.current?.focus();
  };

  const handleOrientationKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (!orientationOpen) return;

    const options = Array.from(
      orientationContainerRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="option"]'
      ) ?? []
    );
    if (options.length === 0) return;

    const currentIndex = options.indexOf(
      document.activeElement as HTMLButtonElement
    );
    let nextIndex: number;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    options[nextIndex]?.focus();
  };

  const commandValid = command.trim().includes("$FILE");

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-neutral-200 dark:border-neutral-700">
          <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
            Printers
          </h2>
          <button
            onClick={handleClose}
            className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {printers.length === 0 && editingId === null && (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No printers configured yet. Add a printer to print via CUPS.
            </p>
          )}

          {printers.length > 0 && (
            <div className="space-y-2">
              {printers.map((printer) => (
                <div
                  key={printer.id}
                  className="flex items-center gap-3 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-700/50 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-neutral-800 dark:text-neutral-200">
                      {printer.name}
                      <span className="ml-2 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-2 py-0.5 text-xs font-medium">
                        {printer.orientation === "portrait"
                          ? "Portrait"
                          : "Landscape"}
                      </span>
                    </p>
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">
                      {printer.command}
                    </p>
                  </div>
                  <button
                    onClick={() => startEdit(printer)}
                    title="Edit printer"
                    className="rounded-lg border border-neutral-300 dark:border-neutral-600 p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => handleDelete(printer.id)}
                    title="Delete printer"
                    className="rounded-lg border border-red-300 dark:border-red-800 p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {editingId === null ? (
            <button
              onClick={startAdd}
              className="rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm px-4 py-2 transition-colors"
            >
              {printers.length === 0 ? "Add Printer" : "Add Another Printer"}
            </button>
          ) : (
            <div className="space-y-4 rounded-lg border border-blue-200 dark:border-blue-800 p-4">
              <div>
                <label className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
                  Printer Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., BP730 ZPL"
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
                  Print Command
                </label>
                <textarea
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder={'lp -d BP730_ZPL -o PageSize=Custom.292x564 "$FILE"'}
                  rows={3}
                  spellCheck={false}
                  className={`w-full rounded-lg border bg-white dark:bg-neutral-700 px-4 py-2 text-sm font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    command.trim() && !commandValid
                      ? "border-red-400 dark:border-red-700"
                      : "border-neutral-300 dark:border-neutral-600"
                  }`}
                />
                <p
                  className={`mt-1 text-xs ${
                    commandValid
                      ? "text-neutral-500 dark:text-neutral-400"
                      : "text-red-500 dark:text-red-400"
                  }`}
                >
                  {commandValid
                    ? "$FILE is replaced with the path of the PDF to print. The command runs via sh -c."
                    : "The command must contain the $FILE placeholder."}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
                  Detect CUPS Printers
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDetect}
                    disabled={detecting}
                    className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 dark:border-neutral-600 px-3 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw size={14} className={detecting ? "animate-spin" : ""} />
                    {detecting ? "Detecting…" : "Detect Printers"}
                  </button>
                  {detectError && (
                    <span className="text-xs text-red-500 dark:text-red-400">
                      {detectError}
                    </span>
                  )}
                  {detected && detected.length === 0 && (
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      No printers found.
                    </span>
                  )}
                  {detected?.map((printerName) => (
                    <button
                      key={printerName}
                      type="button"
                      onClick={() => insertPrinterName(printerName)}
                      title={`Insert "${printerName}" (creates an lp command if the field is empty)`}
                      className="rounded-full border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors"
                    >
                      {printerName}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  id="label-orientation"
                  className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
                >
                  Label Orientation
                </label>
                <div
                  ref={orientationContainerRef}
                  className="relative"
                  onKeyDown={handleOrientationKeyDown}
                >
                  <button
                    ref={orientationButtonRef}
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={orientationOpen}
                    aria-controls="orientation-options"
                    aria-labelledby="label-orientation"
                    onClick={() => setOrientationOpen((open) => !open)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        setOrientationOpen(true);
                      }
                    }}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {orientation === "portrait" ? (
                        <RectangleVertical size={16} aria-hidden="true" />
                      ) : (
                        <RectangleHorizontal size={16} aria-hidden="true" />
                      )}
                      {orientation === "portrait" ? "Portrait" : "Landscape"}
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={orientationOpen ? "rotate-180" : ""}
                    />
                  </button>
                  {orientationOpen && (
                    <div
                      id="orientation-options"
                      role="listbox"
                      aria-labelledby="label-orientation"
                      className="absolute bottom-full z-20 mb-1 w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 shadow-lg overflow-hidden"
                    >
                      {ORIENTATION_OPTIONS.map(({ value, label, Icon }) => (
                        <button
                          key={value}
                          type="button"
                          role="option"
                          aria-selected={orientation === value}
                          tabIndex={orientation === value ? 0 : -1}
                          onClick={() => selectOrientation(value)}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                            orientation === value
                              ? "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"
                              : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-600"
                          }`}
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span className="flex-1">{label}</span>
                          {orientation === value && (
                            <Check size={16} aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  The app rotates each label automatically when its orientation
                  differs from this printer setting.
                </p>
              </div>

              <div className="space-y-3 rounded-lg border border-neutral-200 dark:border-neutral-700 p-3">
                <label className="flex items-center gap-2 font-semibold text-sm text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={customMedia}
                    onChange={(event) => setCustomMedia(event.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
                  />
                  Use custom media size
                </label>
                {customMedia && (
                  <div className="space-y-3">
                    <fieldset>
                      <legend className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
                        Custom size format
                      </legend>
                      <div className="flex flex-wrap gap-4">
                        <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                          <input
                            type="radio"
                            name="custom-media-size-mode"
                            value="pageSize"
                            checked={customMediaSizeMode === "pageSize"}
                            onChange={() => setCustomMediaSizeMode("pageSize")}
                            className="h-4 w-4 border-neutral-300 text-blue-600 focus:ring-blue-500"
                          />
                          PageSize (dots)
                        </label>
                        <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                          <input
                            type="radio"
                            name="custom-media-size-mode"
                            value="media"
                            checked={customMediaSizeMode === "media"}
                            onChange={() => setCustomMediaSizeMode("media")}
                            className="h-4 w-4 border-neutral-300 text-blue-600 focus:ring-blue-500"
                          />
                          media (PDF points)
                        </label>
                      </div>
                    </fieldset>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="media-width"
                          className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
                        >
                          Width (mm)
                        </label>
                        <input
                          id="media-width"
                          type="number"
                          min={0.1}
                          step={0.1}
                          value={mediaWidthMm}
                          onChange={(event) => setMediaWidthMm(event.target.value)}
                          className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                          {mediaWidthDotsValue !== null && mediaWidthDotsValue > 0
                            ? `≈ ${mediaWidthDotsValue} dots at ${dpi} DPI`
                            : "Enter a positive width and DPI"}
                        </p>
                      </div>
                      <div>
                        <label
                          htmlFor="media-dpi"
                          className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
                        >
                          DPI
                        </label>
                        <input
                          id="media-dpi"
                          type="number"
                          min={1}
                          step={1}
                          value={dpi}
                          onChange={(event) => setDpi(event.target.value)}
                          className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="media-length-mode"
                          className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
                        >
                          Length
                        </label>
                        <select
                          id="media-length-mode"
                          value={mediaLengthMode}
                          onChange={(event) =>
                            setMediaLengthMode(
                              event.target.value as "fixed" | "dynamic"
                            )
                          }
                          className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="fixed">Fixed</option>
                          <option value="dynamic">Dynamic</option>
                        </select>
                      </div>
                      {mediaLengthMode === "fixed" ? (
                        <div>
                          <label
                            htmlFor="media-length"
                            className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
                          >
                            Length (mm)
                          </label>
                          <input
                            id="media-length"
                            type="number"
                            min={0.1}
                            step={0.1}
                            value={mediaLengthMm}
                            onChange={(event) =>
                              setMediaLengthMm(event.target.value)
                            }
                            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                            {mediaLengthDotsValue !== null && mediaLengthDotsValue > 0
                              ? `≈ ${mediaLengthDotsValue} dots at ${dpi} DPI`
                              : "Enter a positive length and DPI"}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 self-end pb-2">
                          Preserves the PDF aspect ratio using the fixed width.
                        </p>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Width and length are entered in millimetres and converted
                      to printer dots using DPI.{" "}
                      {customMediaSizeMode === "pageSize" ? (
                        <>
                          Adds <code>-o PageSize=Custom.WIDTHxLENGTH</code> in
                          printer dots to the print command.
                        </>
                      ) : (
                        <>
                          Adds <code>-o media=Custom.WIDTHxLENGTH</code> in PDF
                          points to the print command.
                        </>
                      )}{" "}
                      Dynamic PDF dimensions also use DPI.
                    </p>
                    {!mediaValid && (
                      <p className="text-xs text-red-500 dark:text-red-400">
                        Enter positive dimensions in millimetres and a positive DPI.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <button
                  onClick={resetForm}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-600 px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={
                    !name.trim() || !command.trim() || !commandValid || !mediaValid
                  }
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-semibold text-sm text-white px-4 py-2 transition-colors"
                >
                  {editingId === "new" ? "Add Printer" : "Save Changes"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PrinterModal;
