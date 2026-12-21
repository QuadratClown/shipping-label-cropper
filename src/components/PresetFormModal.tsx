import React, { useState } from "react";
import { X } from "lucide-react";
import {
  BUILTIN_FORMAT_OPTIONS,
  NATIVE_FORMAT,
  type CustomFormat,
} from "@/lib/formats";
import type { PrinterProfile } from "@/lib/printers";
import type { Preset } from "@/lib/presets";

export type PresetFormMode = "create" | "edit" | "save";

interface PresetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPreset?: Preset | null;
  mode?: PresetFormMode;
  customFormats: CustomFormat[];
  printers: PrinterProfile[];
  onSave: (preset: Preset) => void;
}

const PresetFormModal: React.FC<PresetFormModalProps> = ({
  isOpen,
  onClose,
  editingPreset = null,
  mode = editingPreset ? "edit" : "create",
  customFormats,
  printers,
  onSave,
}) => {
  const [name, setName] = useState(editingPreset?.name ?? "");
  const [formatId, setFormatId] = useState(
    editingPreset?.formatId ?? "4x6"
  );
  const [printerId, setPrinterId] = useState(
    editingPreset?.printerId ?? printers[0]?.id ?? ""
  );
  const [fileNamePattern, setFileNamePattern] = useState(
    editingPreset?.fileNamePattern ?? ""
  );

  const isEditing = mode === "edit";
  const isSaving = mode === "save";
  const formatExists =
    formatId === NATIVE_FORMAT ||
    BUILTIN_FORMAT_OPTIONS.some((format) => format.id === formatId) ||
    customFormats.some((format) => format.id === formatId);
  const printerExists = printers.some((printer) => printer.id === printerId);
  const canSave =
    name.trim().length > 0 &&
    formatId !== "" &&
    printerId !== "" &&
    formatExists &&
    printerExists;

  const resetModal = () => {
    setName("");
    setFormatId("4x6");
    setPrinterId(printers[0]?.id ?? "");
    setFileNamePattern("");
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const handleConfirm = () => {
    if (!canSave) return;
    const pattern = fileNamePattern.trim();
    onSave({
      id: editingPreset?.id ?? `preset-${Date.now()}`,
      name: name.trim(),
      formatId,
      printerId,
      ...(pattern ? { fileNamePattern: pattern } : {}),
    });
    resetModal();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-neutral-200 dark:border-neutral-700">
          <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
            {isEditing ? "Edit Preset" : isSaving ? "Save Preset" : "Create Preset"}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            title="Close"
            aria-label="Close preset editor"
          >
            <X size={24} />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleConfirm();
          }}
          className="p-6 space-y-4"
        >
          <div>
            <label
              htmlFor="preset-name"
              className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
            >
              Preset Name
            </label>
            <input
              id="preset-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., DHL to Zebra"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="preset-format"
              className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
            >
              Label Format
            </label>
            <select
              id="preset-format"
              value={formatId}
              onChange={(event) => setFormatId(event.target.value)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select a format</option>
              {BUILTIN_FORMAT_OPTIONS.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.name}
                </option>
              ))}
              <option value={NATIVE_FORMAT}>Native size (no cropping)</option>
              {customFormats.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.name}
                </option>
              ))}
              {!formatExists && formatId !== "" && (
                <option value={formatId}>Missing format ({formatId})</option>
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="preset-printer"
              className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
            >
              Printer
            </label>
            <select
              id="preset-printer"
              value={printerId}
              onChange={(event) => setPrinterId(event.target.value)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select a printer</option>
              {printers.map((printer) => (
                <option key={printer.id} value={printer.id}>
                  {printer.name}
                </option>
              ))}
              {!printerExists && printerId !== "" && (
                <option value={printerId}>Missing printer ({printerId})</option>
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="preset-pattern"
              className="block font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2"
            >
              File Name Pattern (optional)
            </label>
            <input
              id="preset-pattern"
              type="text"
              value={fileNamePattern}
              onChange={(event) => setFileNamePattern(event.target.value)}
              placeholder="e.g., DHL-*.pdf"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              Matches the complete file name, including .pdf. Use * for any
              characters and ? for one character. Leave blank for manual-only
              presets.
            </p>
          </div>

          <div className="flex gap-2 justify-end pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-neutral-300 dark:border-neutral-600 px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-semibold text-sm text-white px-4 py-2 transition-colors"
            >
              {isEditing
                ? "Save Changes"
                : isSaving
                  ? "Save Preset"
                  : "Create Preset"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PresetFormModal;
