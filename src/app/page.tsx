"use client";
import React, { useState, useEffect } from "react";
import iconUrl from "./icon.png";
import { useDropzone } from "react-dropzone";
import { PDFDocument } from "pdf-lib";
import { CloudUpload, Pencil } from "lucide-react";
import Cookies from "js-cookie";
import Footer from "@/components/Footer";
import CustomFormatModal from "@/components/CustomFormatModal";
import FormatManagerModal from "@/components/FormatManagerModal";
import PrinterModal from "@/components/PrinterModal";
import PrinterFormModal from "@/components/PrinterFormModal";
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
  type CropArea,
  type CustomFormat,
} from "@/lib/formats";

interface SelectedPage {
  fileIndex: number;
  pageIndex: number;
  fileName: string;
}

const NATIVE_FORMAT = "native";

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
    if (!printStatus) return;
    const timer = setTimeout(() => setPrintStatus(null), 8000);
    return () => clearTimeout(timer);
  }, [printStatus]);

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

  const cropPdf = async (files: File[]) => {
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
    await buildPdfFromPages(files, allPages, labelFormat);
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
      setFiles(files);
      await cropPdf(files);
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
    <div className="flex flex-col items-center justify-between min-h-screen bg-neutral-100 dark:bg-neutral-900 gap-2 p-8">
      <div className="w-full max-w-2xl flex flex-col items-center justify-center gap-6">
        <div className="flex flex-col items-center justify-center gap-2">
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
        <div className="w-full flex flex-col gap-3">
          <label className="font-semibold text-sm text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
            Label Format
          </label>

          <div className="flex gap-2">
            <select
              value={labelFormat}
              onChange={async (e) => {
                const newFormat = e.target.value;
                setLabelFormat(newFormat);
                Cookies.set("labelFormat", newFormat, { expires: 365 });
                if (selectedFiles && selectedFiles.length > 0 && selectedPages.length > 0) {
                  await buildPdfFromPages(selectedFiles, selectedPages, newFormat);
                }
              }}
              className="flex-1 rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-900 dark:text-neutral-100 shadow-sm transition-all duration-200 cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 focus:border-blue-500"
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
            {customFormats.some((format) => format.id === labelFormat) && (
              <button
                onClick={() => {
                  const format = customFormats.find((f) => f.id === labelFormat);
                  if (!format) return;
                  setEditingFormat(format);
                  setCustomModalNonce((n) => n + 1);
                  setIsCustomModalOpen(true);
                }}
                title="Edit format"
                aria-label="Edit format"
                className="inline-flex items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 p-2"
              >
                <Pencil size={16} />
              </button>
            )}
            <button
              onClick={() => setIsFormatManagerOpen(true)}
              className="rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 px-4 py-2"
            >
              Manage formats…
            </button>
          </div>
          {labelFormat === NATIVE_FORMAT && tauriMode && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Uses each source PDF page at its native size without cropping.
            </p>
          )}
        </div>

        {tauriMode && (
          <div className="w-full flex flex-col gap-3">
            <label className="font-semibold text-sm text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
              Printer
            </label>
            <div className="flex gap-2">
              <select
                value={selectedPrinterId}
                onChange={(e) => {
                  setSelectedPrinterId(e.target.value);
                  void saveSelectedPrinterId(e.target.value);
                }}
                className="flex-1 rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-900 dark:text-neutral-100 shadow-sm transition-all duration-200 cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 focus:border-blue-500"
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
              {printers.some((printer) => printer.id === selectedPrinterId) && (
                <button
                  onClick={() => {
                    const printer = printers.find(
                      (p) => p.id === selectedPrinterId
                    );
                    if (!printer) return;
                    setEditingPrinter(printer);
                    setPrinterFormNonce((n) => n + 1);
                    setIsPrinterFormOpen(true);
                  }}
                  title="Edit printer"
                  aria-label="Edit printer"
                  className="inline-flex items-center justify-center rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 p-2"
                >
                  <Pencil size={16} />
                </button>
              )}
              <button
                onClick={() => setIsPrinterModalOpen(true)}
                className="rounded-lg border-2 border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 font-semibold text-sm text-neutral-700 dark:text-neutral-300 hover:border-blue-400 dark:hover:border-blue-500 shadow-md transition-colors duration-200 px-4 py-2"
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
          key={customModalNonce}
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
          key={printerFormNonce}
          isOpen={isPrinterFormOpen}
          onClose={() => {
            setIsPrinterFormOpen(false);
            setEditingPrinter(null);
          }}
          editingPrinter={editingPrinter}
          onSave={handlePrinterSaved}
        />

        {!croppedPdf && (
          <div
            {...getRootProps()}
            className={`flex flex-col items-center justify-center w-full border-2 border-dashed rounded-lg text-center text-sm cursor-pointer backdrop-blur-sm gap-4 mt-12 p-6 transition-colors duration-200 ${
              isDragActive
                ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 dark:border-blue-400"
                : "border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-500"
            }`}
          >
            <input {...getInputProps({ accept: "application/pdf" })} />
            <CloudUpload className="text-5xl text-neutral-500 w-10 h-10" />
            <p>Drag & Drop PDF files here</p>
            <span>or</span>
            <button className="rounded-lg bg-blue-500 font-semibold text-sm text-white dark:bg-blue-600 dark:text-neutral-200 hover:bg-blue-600 dark:hover:bg-blue-700 shadow-md transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-opacity-75 px-4 py-2">
              Open PDFs
            </button>
          </div>
        )}
        {selectedFiles && selectedFiles.length > 0 && (
          <div className="text-center text-neutral-700 dark:text-neutral-300 mt-4 w-full">
            <p>Selected Pages:</p>
            <div className="flex flex-wrap justify-center gap-2 mt-2">
              {selectedPages.map((page, i) => (
                <div
                  key={i}
                  className="relative group"
                  onMouseEnter={() => setHoveredPageIndex(i)}
                  onMouseLeave={() => setHoveredPageIndex(null)}
                >
                  <div
                    className={`rounded-lg px-4 pr-8 py-2 text-sm font-medium shadow-sm w-full transition-colors ${
                      hoveredPageIndex === i
                        ? "bg-blue-200 dark:bg-blue-700 text-blue-900 dark:text-blue-100"
                        : "bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200"
                    }`}
                  >
                    {page.fileName} - Page {page.pageIndex + 1}
                  </div>
                  <button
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
          </div>
        )}
        {croppedPdfUrl && (
          <div className="mt-6 w-full flex flex-col items-center gap-4">
            <p className="text-center text-neutral-700 dark:text-neutral-300 font-semibold">
              Preview:
            </p>
            <iframe
              src={`${croppedPdfUrl}#page=${(hoveredPageIndex ?? 0) + 1}`}
              className="w-full h-[600px] border border-neutral-300 dark:border-neutral-600 rounded"
              title="Cropped PDF Preview"
            ></iframe>
            <div className="flex items-center justify-between gap-4 w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-4 py-3">
              <label
                htmlFor="print-copies"
                className="font-semibold text-sm text-neutral-700 dark:text-neutral-300"
              >
                Copies of each label
              </label>
              <input
                id="print-copies"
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
                className="w-20 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex gap-2 w-full">
              <button
                onClick={() => {
                  setFiles(null);
                  setSelectedPages([]);
                  setCroppedPdf(null);
                  setCroppedPdfUrl(null);
                }}
                className="flex-1 rounded-lg bg-neutral-500 hover:bg-neutral-600 text-white font-semibold text-sm px-4 py-3 transition-colors shadow-md"
              >
                Reset
              </button>
              <button
                onClick={downloadCroppedPdf}
                className="flex-1 rounded-lg bg-green-500 hover:bg-green-600 text-white font-semibold text-sm px-4 py-3 transition-colors flex items-center justify-center gap-2 shadow-md"
              >
                Download
              </button>
              <button
                onClick={printCroppedPdf}
                disabled={printing}
                className="flex-1 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold text-sm px-4 py-3 transition-colors flex items-center justify-center gap-2 shadow-md"
              >
                {printing ? "Printing…" : "Print"}
              </button>
            </div>
            {printStatus && (
              <div
                className={`w-full rounded-lg border px-4 py-3 text-sm font-medium ${
                  printStatus.tone === "success"
                    ? "border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-200"
                    : "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-200"
                }`}
              >
                {printStatus.text}
                {printStatus.command && (
                  <div className="mt-2 border-t border-neutral-300 pt-2 text-left dark:border-neutral-700">
                    <p className="text-xs font-semibold">Command used:</p>
                    <code className="mt-1 block whitespace-pre-wrap break-all font-mono text-xs">
                      {printStatus.command}
                    </code>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
}