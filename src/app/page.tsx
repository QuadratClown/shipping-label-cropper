"use client";
import React, { useState, useEffect } from "react";
import iconUrl from "./icon.png";
import { useDropzone } from "react-dropzone";
import { PDFDocument } from "pdf-lib";
import { CloudUpload, Pencil, Save } from "lucide-react";
import Cookies from "js-cookie";
import Footer from "@/components/Footer";
import Toast from "@/components/Toast";
import CustomFormatModal from "@/components/CustomFormatModal";
import FormatManagerModal from "@/components/FormatManagerModal";
import PrinterModal from "@/components/PrinterModal";
import PrinterFormModal from "@/components/PrinterFormModal";
import PresetManagerModal from "@/components/PresetManagerModal";
import PresetFormModal, {
  type PresetFormMode,
} from "@/components/PresetFormModal";
import {
  type PrinterProfile,
  loadPrinters,
  savePrinters,
  loadSelectedPrinterId,
  saveSelectedPrinterId,
} from "@/lib/printers";
import { isTauri, printPdf } from "@/lib/tauri";
import { getDynamicMediaLengthPoints, preparePdfForPrinting } from "@/lib/pdf";
import { buildPrintCommand } from "@/lib/print";
import {
  BUILTIN_FORMATS,
  BUILTIN_FORMAT_OPTIONS,
  NATIVE_FORMAT,
  type CropArea,
  type CustomFormat,
} from "@/lib/formats";
import {
  loadPresets,
  resolvePresetMatch,
  savePresets,
  type Preset,
} from "@/lib/presets";

interface SelectedPage {
  fileIndex: number;
  pageIndex: number;
  fileName: string;
}

const TOAST_DURATION_MS = 8000;
const LAYOUT_GAP = "1.25rem";
const PRINT_COUNTER_GAP = "0.5rem";

const ICON_BUTTON_CLASSES =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 p-0 text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 disabled:border-neutral-200 disabled:bg-neutral-100 disabled:text-neutral-400 dark:disabled:border-neutral-700 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500 shadow-md transition-colors duration-200 disabled:cursor-not-allowed";

export default function Page() {
  const [labelFormat, setLabelFormat] = useState<string>("4x6");
  const [selectedFiles, setFiles] = useState<File[] | null>(null);
  const [selectedPages, setSelectedPages] = useState<SelectedPage[]>([]);
  const [croppedPdf, setCroppedPdf] = useState<Uint8Array | null>(null);
  const [croppedPdfUrl, setCroppedPdfUrl] = useState<string | null>(null);
  const [customFormats, setCustomFormats] = useState<CustomFormat[]>([]);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [editingFormat, setEditingFormat] = useState<CustomFormat | null>(null);
  const [customModalNonce, setCustomModalNonce] = useState(0);
  const [isFormatManagerOpen, setIsFormatManagerOpen] = useState(false);
  const [hoveredPageIndex, setHoveredPageIndex] = useState<number | null>(null);
  const [tauriMode, setTauriMode] = useState(false);
  const [printers, setPrinters] = useState<PrinterProfile[]>([]);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>("");
  const [isPrinterModalOpen, setIsPrinterModalOpen] = useState(false);
  const [isPrinterFormOpen, setIsPrinterFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<PrinterProfile | null>(
    null
  );
  const [printerFormNonce, setPrinterFormNonce] = useState(0);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [isPresetManagerOpen, setIsPresetManagerOpen] = useState(false);
  const [isPresetFormOpen, setIsPresetFormOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);
  const [presetFormMode, setPresetFormMode] = useState<PresetFormMode>("create");
  const [presetFormNonce, setPresetFormNonce] = useState(0);
  const [presetStatus, setPresetStatus] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [printStatus, setPrintStatus] = useState<{
    tone: "success" | "error";
    text: string;
    command?: string;
  } | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printCopies, setPrintCopies] = useState(1);

  useEffect(() => {
    const tauri = isTauri();
    setTauriMode(tauri);
    if (!tauri) return;

    void (async () => {
      const storedPrinters = await loadPrinters();
      setPrinters(storedPrinters);
      const storedPresets = await loadPresets();
      setPresets(storedPresets);
      const storedPrinterId = await loadSelectedPrinterId();
      if (
        storedPrinterId &&
        storedPrinters.some((p) => p.id === storedPrinterId)
      ) {
        setSelectedPrinterId(storedPrinterId);
      } else if (storedPrinters.length > 0) {
        setSelectedPrinterId(storedPrinters[0].id);
      }
    })();
  }, []);

  useEffect(() => {
    let savedFormat = Cookies.get("labelFormat") as string | undefined;
    // Migrate the old preset id
    if (savedFormat === "103x109") {
      savedFormat = "103x199";
      Cookies.set("labelFormat", savedFormat, { expires: 365 });
    }
    if (savedFormat === NATIVE_FORMAT && !isTauri()) {
      savedFormat = "4x6";
      Cookies.set("labelFormat", savedFormat, { expires: 365 });
    }
    if (savedFormat) {
      setLabelFormat(savedFormat);
    }

    const savedCustomFormats = Cookies.get("customFormats");
    if (savedCustomFormats) {
      try {
        setCustomFormats(JSON.parse(savedCustomFormats));
      } catch (e) {
        console.error("Failed to parse custom formats", e);
      }
    }
  }, []);

  const getCropAreaForFormat = (
    format: string,
    formats: CustomFormat[] = customFormats
  ): CropArea | null => {
    if (BUILTIN_FORMATS[format]) return BUILTIN_FORMATS[format];
    return formats.find((f) => f.id === format)?.cropArea ?? null;
  };

  const isFormatAvailable = (
    format: string,
    formats: CustomFormat[] = customFormats
  ): boolean =>
    format === NATIVE_FORMAT || getCropAreaForFormat(format, formats) !== null;

  const applyPresetSelections = (preset: Preset): boolean => {
    const printer = printers.find((candidate) => candidate.id === preset.printerId);
    if (!printer || !isFormatAvailable(preset.formatId)) {
      setPresetStatus({
        tone: "error",
        text: `Preset “${preset.name}” cannot be applied because its format or printer is missing.`,
      });
      return false;
    }

    setLabelFormat(preset.formatId);
    Cookies.set("labelFormat", preset.formatId, { expires: 365 });
    setSelectedPrinterId(preset.printerId);
    void saveSelectedPrinterId(preset.printerId);
    setSelectedPresetId(preset.id);
    setPresetStatus(null);
    return true;
  };

  const buildPdfFromPages = async (
    files: File[],
    pages: SelectedPage[],
    format: string,
    formats: CustomFormat[] = customFormats
  ) => {
    const isNative = format === NATIVE_FORMAT;
    if (isNative && !tauriMode) {
      alert("Native size is only available in the desktop app.");
      return;
    }

    const cropArea = isNative ? null : getCropAreaForFormat(format, formats);
    if (!isNative && !cropArea) {
      alert("Invalid format selected");
      return;
    }
    const mergedPdf = await PDFDocument.create();

    for (const pageInfo of pages) {
      const file = files[pageInfo.fileIndex];
      const src = await PDFDocument.load(await file.arrayBuffer());

      if (isNative) {
        // Copy the complete page, including its original size and rotation,
        // rather than embedding a cropped region.
        const [nativePage] = await mergedPdf.copyPages(src, [
          pageInfo.pageIndex,
        ]);
        mergedPdf.addPage(nativePage);
        continue;
      }

      if (!cropArea) return;
      const srcPage = src.getPage(pageInfo.pageIndex);
      const { width: pw, height: ph } = srcPage.getSize();

      // The output page is the full crop area, even where it extends past the
      // source page; those regions are simply left blank.
      const outW = cropArea.width;
      const outH = cropArea.height;
      if (outW <= 0 || outH <= 0) {
        alert("The crop area has no size.");
        return;
      }
      const page = mergedPdf.addPage([outW, outH]);

      // Embed only the part of the crop area that actually overlaps the page,
      // then place it at the matching offset inside the output page.
      const ix0 = Math.max(0, cropArea.x);
      const iy0 = Math.max(0, cropArea.y);
      const ix1 = Math.min(pw, cropArea.x + outW);
      const iy1 = Math.min(ph, cropArea.y + outH);
      if (ix1 > ix0 && iy1 > iy0) {
        const embedded = await mergedPdf.embedPage(srcPage, {
          left: ix0,
          bottom: iy0,
          right: ix1,
          top: iy1,
        });
        page.drawPage(embedded, { x: ix0 - cropArea.x, y: iy0 - cropArea.y });
      }
    }

    const bytes = await mergedPdf.save();
    setCroppedPdf(bytes);
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    setCroppedPdfUrl(URL.createObjectURL(blob));
  };

  const applyPreset = async (preset: Preset) => {
    if (!applyPresetSelections(preset)) return;
    if (selectedFiles && selectedFiles.length > 0 && selectedPages.length > 0) {
      await buildPdfFromPages(selectedFiles, selectedPages, preset.formatId);
    }
  };

  const cropPdf = async (files: File[], format: string = labelFormat) => {
    // Collect all pages of all files
    const allPages: SelectedPage[] = [];
    for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
      const file = files[fileIdx];
      const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
      const pageCount = pdfDoc.getPageCount();
      for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
        allPages.push({
          fileIndex: fileIdx,
          pageIndex: pageIdx,
          fileName: file.name,
        });
      }
    }
    setSelectedPages(allPages);
    await buildPdfFromPages(files, allPages, format);
  };

  const handleFormatSaved = (
    formatName: string,
    cropArea: CropArea,
    sourcePageIndex: number
  ) => {
    let updatedFormats: CustomFormat[];
    let savedFormatId: string;

    if (editingFormat) {
      savedFormatId = editingFormat.id;
      updatedFormats = customFormats.map((format) =>
        format.id === editingFormat.id
          ? { ...format, name: formatName, cropArea, sourcePageIndex }
          : format
      );
    } else {
      const newFormat: CustomFormat = {
        id: `custom-${Date.now()}`,
        name: formatName,
        cropArea,
        sourcePageIndex,
      };
      savedFormatId = newFormat.id;
      updatedFormats = [...customFormats, newFormat];
    }

    setCustomFormats(updatedFormats);
    Cookies.set("customFormats", JSON.stringify(updatedFormats), { expires: 365 });
    setLabelFormat(savedFormatId);
    setSelectedPresetId("");
    setPresetStatus(null);
    Cookies.set("labelFormat", savedFormatId, { expires: 365 });
    setIsCustomModalOpen(false);
    setEditingFormat(null);

    // Rebuild with the saved format (pass the updated list, state is not updated yet)
    if (selectedFiles && selectedFiles.length > 0 && selectedPages.length > 0) {
      buildPdfFromPages(selectedFiles, selectedPages, savedFormatId, updatedFormats);
    }
  };

  const handleFormatsSaved = (updatedFormats: CustomFormat[]) => {
    setCustomFormats(updatedFormats);
    Cookies.set("customFormats", JSON.stringify(updatedFormats), { expires: 365 });

    const selectedFormatMissing =
      labelFormat.startsWith("custom-") &&
      !updatedFormats.some((format) => format.id === labelFormat);
    const nextFormat = selectedFormatMissing ? "4x6" : labelFormat;
    if (nextFormat !== labelFormat) {
      setLabelFormat(nextFormat);
      setSelectedPresetId("");
      setPresetStatus(null);
      Cookies.set("labelFormat", nextFormat, { expires: 365 });
    }

    if (
      selectedFiles &&
      selectedFiles.length > 0 &&
      selectedPages.length > 0 &&
      labelFormat.startsWith("custom-")
    ) {
      void buildPdfFromPages(
        selectedFiles,
        selectedPages,
        nextFormat,
        updatedFormats
      );
    }
  };

  const onDrop = async (acceptedFiles: File[]) => {
    const files: File[] = [];
    for (const file of acceptedFiles) {
      if (file.type === "application/pdf") {
        files.push(file);
      } else {
        alert("Please upload a PDF file.");
      }
    }

    if (files.length > 0) {
      let effectiveFormat = labelFormat;
      setSelectedPresetId("");
      setPresetStatus(null);

      if (tauriMode) {
        const match = resolvePresetMatch(
          files.map((file) => file.name),
          presets
        );
        if (match.status === "unique") {
          if (applyPresetSelections(match.preset)) {
            effectiveFormat = match.preset.formatId;
            setPresetStatus({
              tone: "success",
              text: `Applied preset “${match.preset.name}”.`,
            });
          }
        } else if (match.status === "ambiguous") {
          const names = match.matches.map((preset) => preset.name).join(", ");
          setPresetStatus({
            tone: "error",
            text: `Multiple presets match this file batch (${names}). No preset was auto-applied.`,
          });
        }
      }

      setFiles(files);
      await cropPdf(files, effectiveFormat);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });

  const downloadCroppedPdf = () => {
    if (croppedPdf) {
      const blob = new Blob([croppedPdf as BlobPart], { type: "application/pdf" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);

      const uniqueFiles = new Set(selectedPages.map((p) => p.fileName));

      link.download = `${
        uniqueFiles.size === 1
          ? Array.from(uniqueFiles)[0].replace(".pdf", "")
          : `${new Date().toISOString().split("T")[0]}`
      }_Shipping-labels_cropped.pdf`;
      link.click();
    }
  };

  const handlePrintersSaved = (updated: PrinterProfile[]) => {
    setPrinters(updated);
    void savePrinters(updated);
    if (!updated.some((p) => p.id === selectedPrinterId)) {
      const next = updated.length > 0 ? updated[0].id : "";
      setSelectedPrinterId(next);
      setSelectedPresetId("");
      setPresetStatus(null);
      void saveSelectedPrinterId(next);
    }
  };

  const handlePrinterSaved = (printer: PrinterProfile) => {
    const exists = printers.some((p) => p.id === printer.id);
    const updated = exists
      ? printers.map((p) => (p.id === printer.id ? printer : p))
      : [...printers, printer];
    handlePrintersSaved(updated);
    setIsPrinterFormOpen(false);
    setEditingPrinter(null);
  };

  const handlePresetsSaved = (updated: Preset[]) => {
    setPresets(updated);
    void savePresets(updated);
    if (selectedPresetId && !updated.some((preset) => preset.id === selectedPresetId)) {
      setSelectedPresetId("");
    }
  };

  const handlePresetSaved = (preset: Preset) => {
    const exists = presets.some((candidate) => candidate.id === preset.id);
    const updated = exists
      ? presets.map((candidate) => (candidate.id === preset.id ? preset : candidate))
      : [...presets, preset];
    handlePresetsSaved(updated);
    if (presetFormMode === "save") {
      setSelectedPresetId(preset.id);
      setPresetStatus({
        tone: "success",
        text: `Saved preset “${preset.name}”.`,
      });
    } else if (
      presetFormMode === "edit" &&
      editingPreset?.id === selectedPresetId
    ) {
      setSelectedPresetId("");
      setPresetStatus(null);
    }
    setIsPresetFormOpen(false);
    setEditingPreset(null);
    setPresetFormMode("create");
  };

  const handleSaveAsPreset = () => {
    const printer = printers.find(
      (candidate) => candidate.id === selectedPrinterId
    );
    if (!printer || !isFormatAvailable(labelFormat)) {
      setPresetStatus({
        tone: "error",
        text: "Select a valid label format and printer before saving a preset.",
      });
      return;
    }

    const formatName =
      labelFormat === NATIVE_FORMAT
        ? "Native size (no cropping)"
        : BUILTIN_FORMAT_OPTIONS.find((format) => format.id === labelFormat)
            ?.name ??
          customFormats.find((format) => format.id === labelFormat)?.name ??
          labelFormat;
    const fileName = selectedFiles?.[0]?.name;

    setEditingPreset({
      id: `preset-${Date.now()}`,
      name: `${formatName} -> ${printer.name}`,
      formatId: labelFormat,
      printerId: selectedPrinterId,
      ...(fileName ? { fileNamePattern: fileName } : {}),
    });
    setPresetFormMode("save");
    setPresetFormNonce((nonce) => nonce + 1);
    setPresetStatus(null);
    setIsPresetFormOpen(true);
  };

  const printCroppedPdf = async () => {
    if (!croppedPdf || printing) return;
    const copies = Number.isFinite(printCopies)
      ? Math.min(100, Math.max(1, Math.floor(printCopies)))
      : 1;

    if (tauriMode) {
      const printer = printers.find((p) => p.id === selectedPrinterId);
      if (!printer) {
        setPrintStatus({
          tone: "error",
          text: "No printer selected. Add one under “Manage printers…” first.",
        });
        return;
      }
      setPrinting(true);
      setPrintStatus(null);
      let command: string | null = null;
      try {
        const bytes = await preparePdfForPrinting(croppedPdf, {
          copies,
          printerOrientation: printer.orientation,
        });
        const dynamicLengthPoints =
          printer.mediaLengthPoints === "dynamic" &&
          printer.mediaWidthPoints !== undefined
            ? await getDynamicMediaLengthPoints(
                bytes,
                printer.mediaWidthPoints
              )
            : undefined;
        const generatedCommand = buildPrintCommand(printer, dynamicLengthPoints);
        command = generatedCommand;
        const result = await printPdf(bytes, generatedCommand);
        if (result.ok) {
          setPrintStatus({
            tone: "success",
            text: `Print job sent to ${printer.name}${
              copies > 1 ? ` — ${copies} copies of each label` : ""
            }${result.output ? ` — ${result.output}` : ""}`,
            command: generatedCommand,
          });
        } else {
          setPrintStatus({
            tone: "error",
            text: `Printing failed (exit code ${result.exitCode}): ${
              result.output || "the print command produced no output"
            }`,
            command: generatedCommand,
          });
        }
      } catch (e) {
        setPrintStatus({
          tone: "error",
          text: `Printing failed: ${e}`,
          command: command ?? undefined,
        });
      } finally {
        setPrinting(false);
      }
      return;
    }

    setPrinting(true);
    setPrintStatus(null);
    try {
      const bytes = await preparePdfForPrinting(croppedPdf, { copies });
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";

      await new Promise<void>((resolve, reject) => {
        iframe.onload = () => {
          try {
            iframe.contentWindow?.print();
            resolve();
          } catch (error) {
            reject(error);
          } finally {
            URL.revokeObjectURL(url);
            iframe.remove();
          }
        };
        iframe.onerror = () =>
          reject(new Error("Could not open the print preview"));
        iframe.src = url;
        document.body.appendChild(iframe);
      });
    } catch (e) {
      setPrintStatus({ tone: "error", text: `Printing failed: ${e}` });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div
      className="flex h-screen flex-col items-center bg-neutral-100 dark:bg-neutral-900 p-4 overflow-hidden"
      style={{ gap: LAYOUT_GAP }}
    >
      <div
        className="w-full max-w-4xl flex min-h-0 flex-1 flex-col items-center"
        style={{ gap: LAYOUT_GAP }}
      >
        <div className="flex shrink-0 flex-col items-center justify-center gap-2">
          <div className="flex items-center justify-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={iconUrl.src}
              alt=""
              aria-hidden="true"
              className="h-10 w-10 shrink-0 sm:h-12 sm:w-12"
            />
            <h1 className="text-4xl font-bold text-neutral-800 dark:text-neutral-200">
              Shipping Label Cropper
            </h1>
          </div>
          <p className="text-neutral-600 dark:text-neutral-400">
            Crop shipping transport labels into a PDF for printing
          </p>
        </div>
        {tauriMode && (
          <div className="w-full shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="preset-select"
                className="w-32 shrink-0 whitespace-nowrap font-semibold text-sm text-neutral-700 dark:text-neutral-300 uppercase tracking-wide"
              >
                Preset
              </label>
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                <select
                  id="preset-select"
                  value={selectedPresetId}
                  onChange={(event) => {
                    const preset = presets.find(
                      (candidate) => candidate.id === event.target.value
                    );
                    if (preset) {
                      void applyPreset(preset);
                    } else {
                      setSelectedPresetId("");
                      setPresetStatus(null);
                    }
                  }}
                  className={`min-w-0 flex-1 rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 h-10 px-3 py-0 text-sm font-medium ${
                    selectedPresetId
                      ? "text-neutral-900 dark:text-neutral-100"
                      : "text-neutral-400 dark:text-neutral-500"
                  } shadow-sm transition-all duration-200 cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 focus:border-blue-500`}
                >
                  <option
                    value=""
                    disabled
                    className="text-neutral-400 dark:text-neutral-500"
                  >
                    none
                  </option>
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSaveAsPreset}
                  disabled={!selectedPrinterId || !isFormatAvailable(labelFormat)}
                  title="Save as preset"
                  aria-label="Save as preset"
                  className={ICON_BUTTON_CLASSES}
                >
                  <Save size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPresetManagerOpen(true)}
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 h-10 px-3 py-0"
                >
                  Manage presets…
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="w-full shrink-0 flex flex-wrap items-center gap-2">
          <label className="w-32 shrink-0 whitespace-nowrap font-semibold text-sm text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
            Label Format
          </label>

          <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            <select
              value={labelFormat}
              onChange={async (e) => {
                const newFormat = e.target.value;
                setLabelFormat(newFormat);
                setSelectedPresetId("");
                setPresetStatus(null);
                Cookies.set("labelFormat", newFormat, { expires: 365 });
                if (selectedFiles && selectedFiles.length > 0 && selectedPages.length > 0) {
                  await buildPdfFromPages(selectedFiles, selectedPages, newFormat);
                }
              }}
              className="min-w-0 flex-1 rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 h-10 px-3 py-0 text-sm font-medium text-neutral-900 dark:text-neutral-100 shadow-sm transition-all duration-200 cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 focus:border-blue-500"
            >
              <option value="4x6">DHL A4 (4&quot; × 6&quot;)</option>
              <option value="103x199">DHL A4 (103mm × 199mm)</option>
              {tauriMode && (
                <option value={NATIVE_FORMAT}>Native size (no cropping)</option>
              )}
              {customFormats.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const format = customFormats.find((f) => f.id === labelFormat);
                if (!format) return;
                setEditingFormat(format);
                setCustomModalNonce((n) => n + 1);
                setIsCustomModalOpen(true);
              }}
              disabled={!customFormats.some((format) => format.id === labelFormat)}
              title="Edit format"
              aria-label="Edit format"
              className={ICON_BUTTON_CLASSES}
            >
              <Pencil size={16} />
            </button>
            <button
              onClick={() => setIsFormatManagerOpen(true)}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 h-10 px-3 py-0"
            >
              Manage formats…
            </button>
          </div>
          {labelFormat === NATIVE_FORMAT && tauriMode && (
            <p className="w-full text-xs text-neutral-500 dark:text-neutral-400">
              Uses each source PDF page at its native size without cropping.
            </p>
          )}
        </div>

        {tauriMode && (
          <div className="w-full shrink-0 flex flex-wrap items-center gap-2">
            <label className="w-32 shrink-0 whitespace-nowrap font-semibold text-sm text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
              Printer
            </label>
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              <select
                value={selectedPrinterId}
                onChange={(e) => {
                  setSelectedPrinterId(e.target.value);
                  setSelectedPresetId("");
                  setPresetStatus(null);
                  void saveSelectedPrinterId(e.target.value);
                }}
                className="min-w-0 flex-1 rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 h-10 px-3 py-0 text-sm font-medium text-neutral-900 dark:text-neutral-100 shadow-sm transition-all duration-200 cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 focus:border-blue-500"
              >
                {printers.length === 0 && (
                  <option value="">No printers configured</option>
                )}
                {printers.map((printer) => (
                  <option key={printer.id} value={printer.id}>
                    {printer.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const printer = printers.find(
                    (p) => p.id === selectedPrinterId
                  );
                  if (!printer) return;
                  setEditingPrinter(printer);
                  setPrinterFormNonce((n) => n + 1);
                  setIsPrinterFormOpen(true);
                }}
                disabled={!printers.some((printer) => printer.id === selectedPrinterId)}
                title="Edit printer"
                aria-label="Edit printer"
                className={ICON_BUTTON_CLASSES}
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={() => setIsPrinterModalOpen(true)}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 h-10 px-3 py-0"
              >
                Manage printers…
              </button>
            </div>
          </div>
        )}

        <FormatManagerModal
          isOpen={isFormatManagerOpen}
          onClose={() => setIsFormatManagerOpen(false)}
          customFormats={customFormats}
          onSave={handleFormatsSaved}
          onAdd={() => {
            setEditingFormat(null);
            setCustomModalNonce((n) => n + 1);
            setIsFormatManagerOpen(false);
            setIsCustomModalOpen(true);
          }}
          onEdit={(format) => {
            setEditingFormat(format);
            setCustomModalNonce((n) => n + 1);
            setIsFormatManagerOpen(false);
            setIsCustomModalOpen(true);
          }}
        />

        <CustomFormatModal
          key={`custom-format-${customModalNonce}`}
          isOpen={isCustomModalOpen}
          onClose={() => {
            setIsCustomModalOpen(false);
            setEditingFormat(null);
          }}
          editingFormat={editingFormat}
          onFormatSaved={handleFormatSaved}
        />

        <PrinterModal
          isOpen={isPrinterModalOpen}
          onClose={() => setIsPrinterModalOpen(false)}
          printers={printers}
          onSave={handlePrintersSaved}
          onAdd={() => {
            setEditingPrinter(null);
            setPrinterFormNonce((n) => n + 1);
            setIsPrinterModalOpen(false);
            setIsPrinterFormOpen(true);
          }}
          onEdit={(printer) => {
            setEditingPrinter(printer);
            setPrinterFormNonce((n) => n + 1);
            setIsPrinterModalOpen(false);
            setIsPrinterFormOpen(true);
          }}
        />

        <PrinterFormModal
          key={`printer-form-${printerFormNonce}`}
          isOpen={isPrinterFormOpen}
          onClose={() => {
            setIsPrinterFormOpen(false);
            setEditingPrinter(null);
          }}
          editingPrinter={editingPrinter}
          onSave={handlePrinterSaved}
        />

        <PresetManagerModal
          isOpen={isPresetManagerOpen}
          onClose={() => setIsPresetManagerOpen(false)}
          presets={presets}
          customFormats={customFormats}
          printers={printers}
          onSave={handlePresetsSaved}
          onAdd={() => {
            setEditingPreset(null);
            setPresetFormMode("create");
            setPresetFormNonce((nonce) => nonce + 1);
            setIsPresetManagerOpen(false);
            setIsPresetFormOpen(true);
          }}
          onEdit={(preset) => {
            setEditingPreset(preset);
            setPresetFormMode("edit");
            setPresetFormNonce((nonce) => nonce + 1);
            setIsPresetManagerOpen(false);
            setIsPresetFormOpen(true);
          }}
        />

        <PresetFormModal
          key={`preset-form-${presetFormNonce}`}
          isOpen={isPresetFormOpen}
          onClose={() => {
            setIsPresetFormOpen(false);
            setEditingPreset(null);
            setPresetFormMode("create");
          }}
          editingPreset={editingPreset}
          mode={presetFormMode}
          customFormats={customFormats}
          printers={printers}
          onSave={handlePresetSaved}
        />

        <div
          className="flex min-h-0 w-full flex-1 flex-col"
          style={{ gap: LAYOUT_GAP }}
        >
          <div
            className="flex min-h-0 w-full flex-1 flex-col md:flex-row"
            style={{ gap: LAYOUT_GAP }}
          >
          {selectedFiles && selectedFiles.length > 0 && (
            <aside className="flex w-full shrink-0 flex-col rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 p-3 md:w-64">
              <p className="shrink-0 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                Selected Pages:
              </p>
              <div className="mt-2 flex max-h-32 min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 md:max-h-none">
                {selectedPages.map((page, i) => (
                  <div
                    key={i}
                    className="relative group min-w-0 shrink-0"
                    onMouseEnter={() => setHoveredPageIndex(i)}
                    onMouseLeave={() => setHoveredPageIndex(null)}
                  >
                    <div
                      className={`rounded-lg px-3 pr-8 py-2 text-sm font-medium shadow-sm w-full min-w-0 whitespace-normal break-words transition-colors ${
                        hoveredPageIndex === i
                          ? "bg-blue-200 dark:bg-blue-700 text-blue-900 dark:text-blue-100"
                          : "bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200"
                      }`}
                    >
                      {page.fileName} - Page {page.pageIndex + 1}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${page.fileName} page ${page.pageIndex + 1}`}
                      onClick={() => {
                        const newPages = selectedPages.filter((_, index) => index !== i);
                        setSelectedPages(newPages);
                        if (newPages.length === 0) {
                          setCroppedPdf(null);
                          setCroppedPdfUrl(null);
                        } else {
                          buildPdfFromPages(selectedFiles, newPages, labelFormat);
                        }
                      }}
                      className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:scale-110"
                    >
                      <div className="bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold hover:bg-red-600">
                        ×
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </aside>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {!croppedPdf && (
              <div
                {...getRootProps()}
                className={`flex min-h-0 flex-1 flex-col items-center justify-center w-full border-2 border-dashed rounded-lg text-center text-sm cursor-pointer backdrop-blur-sm gap-4 p-6 transition-colors duration-200 ${
                  isDragActive
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 dark:border-blue-400"
                    : "border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-500"
                }`}
              >
                <input {...getInputProps({ accept: "application/pdf" })} />
                <CloudUpload className="text-5xl text-neutral-500 w-10 h-10" />
                <p>Drag & Drop PDF files here</p>
                <span>or</span>
                <button
                  type="button"
                  className="rounded-lg bg-blue-500 font-semibold text-sm text-white dark:bg-blue-600 dark:text-neutral-200 hover:bg-blue-600 dark:hover:bg-blue-700 shadow-md transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-opacity-75 px-4 py-2"
                >
                  Open PDFs
                </button>
              </div>
            )}
            {croppedPdfUrl && (
              <iframe
                src={`${croppedPdfUrl}#page=${(hoveredPageIndex ?? 0) + 1}`}
                className="min-h-0 w-full flex-1 border border-neutral-300 dark:border-neutral-600 rounded"
                title="Cropped PDF Preview"
              ></iframe>
            )}
          </div>
        </div>
        <div
          className="flex shrink-0 flex-col items-stretch w-full md:flex-row md:items-center"
          style={{ gap: LAYOUT_GAP }}
        >
          <button
            disabled={!croppedPdfUrl}
            onClick={() => {
              setFiles(null);
              setSelectedPages([]);
              setCroppedPdf(null);
              setCroppedPdfUrl(null);
            }}
            className="w-full rounded-lg bg-neutral-500 hover:bg-neutral-600 text-white font-semibold text-sm h-11 px-4 py-0 transition-colors shadow-md disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500 dark:disabled:bg-neutral-700 dark:disabled:text-neutral-400 md:w-64 md:flex-none"
          >
            Reset
          </button>
          <div
            className="flex min-w-0 flex-1 flex-row flex-wrap items-center md:flex-nowrap"
            style={{ gap: PRINT_COUNTER_GAP }}
          >
            <button
              disabled={!croppedPdfUrl}
              onClick={downloadCroppedPdf}
              className="w-full min-w-0 mb-3 md:mb-0 md:mr-3 md:flex-1 rounded-lg bg-green-500 hover:bg-green-600 text-white font-semibold text-sm h-11 px-4 py-0 transition-colors flex items-center justify-center gap-2 shadow-md disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500 dark:disabled:bg-neutral-700 dark:disabled:text-neutral-400"
            >
              Download
            </button>
            <button
              onClick={printCroppedPdf}
              disabled={!croppedPdfUrl || printing}
              className="min-w-0 flex-1 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:bg-neutral-300 dark:disabled:bg-neutral-700 disabled:text-neutral-500 dark:disabled:text-neutral-400 disabled:cursor-not-allowed text-white font-semibold text-sm h-11 px-4 py-0 transition-colors flex items-center justify-center gap-2 shadow-md"
            >
              {printing ? "Printing…" : "Print"}
            </button>
            <div
              className="flex items-center"
              style={{ gap: PRINT_COUNTER_GAP }}
            >
              <span
                aria-hidden="true"
                className="shrink-0 text-sm font-semibold text-neutral-500 dark:text-neutral-400"
              >
                x
              </span>
              <input
                id="print-copies"
                disabled={!croppedPdfUrl}
                title="Copies of each label"
                aria-label="Copies of each label"
                type="number"
                min={1}
                max={100}
                step={1}
                value={printCopies}
                onChange={(e) =>
                  setPrintCopies(
                    Math.min(100, Math.max(1, Number(e.target.value) || 1))
                  )
                }
                className="h-11 w-16 shrink-0 rounded-lg border-blue-500 dark:border-blue-400 bg-blue-100 dark:bg-blue-900 px-3 py-0 text-sm font-medium text-blue-900 dark:text-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:border-neutral-300 disabled:bg-neutral-100 disabled:text-neutral-400 dark:disabled:border-neutral-700 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500"
              />
            </div>
          </div>
        </div>
        </div>
      </div>
      <Footer
        toast={
          <div
            aria-live="polite"
            className="flex h-full w-full flex-nowrap items-stretch justify-center gap-2"
          >
            {presetStatus && (
              <Toast
                compact
                duration={TOAST_DURATION_MS}
                tone={presetStatus.tone}
                onClose={() => setPresetStatus(null)}
              >
                <p>{presetStatus.text}</p>
              </Toast>
            )}
            {printStatus && (
              <Toast
                compact
                duration={TOAST_DURATION_MS}
                tone={printStatus.tone}
                onClose={() => setPrintStatus(null)}
              >
                <p>{printStatus.text}</p>
                {printStatus.command && (
                  <div className="mt-2 border-t border-neutral-300 pt-2 text-left dark:border-neutral-700">
                    <p className="text-xs font-semibold">Command used:</p>
                    <code className="mt-1 block whitespace-pre-wrap break-all font-mono text-xs">
                      {printStatus.command}
                    </code>
                  </div>
                )}
              </Toast>
            )}
          </div>
        }
      />
    </div>
  );
}