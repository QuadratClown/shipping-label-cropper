import React from "react";
import { Pencil, Trash2, X } from "lucide-react";
import {
  BUILTIN_FORMAT_OPTIONS,
  NATIVE_FORMAT,
  type CustomFormat,
} from "@/lib/formats";
import type { PrinterProfile } from "@/lib/printers";
import type { Preset } from "@/lib/presets";

interface PresetManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  presets: Preset[];
  customFormats: CustomFormat[];
  printers: PrinterProfile[];
  onSave: (presets: Preset[]) => void;
  onAdd: () => void;
  onEdit: (preset: Preset) => void;
}

function getFormatName(preset: Preset, customFormats: CustomFormat[]): string {
  if (preset.formatId === NATIVE_FORMAT) return "Native size (no cropping)";
  const builtin = BUILTIN_FORMAT_OPTIONS.find(
    (format) => format.id === preset.formatId
  );
  if (builtin) return builtin.name;
  return (
    customFormats.find((format) => format.id === preset.formatId)?.name ??
    `Missing format (${preset.formatId})`
  );
}

const PresetManagerModal: React.FC<PresetManagerModalProps> = ({
  isOpen,
  onClose,
  presets,
  customFormats,
  printers,
  onSave,
  onAdd,
  onEdit,
}) => {
  const handleDelete = (id: string) => {
    onSave(presets.filter((preset) => preset.id !== id));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-neutral-200 dark:border-neutral-700">
          <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
            Presets
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            title="Close"
            aria-label="Close presets"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            A preset applies a label format and printer together. Add a file
            name pattern to apply it automatically when a matching PDF is opened.
          </p>
          {presets.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No presets yet.
            </p>
          ) : (
            <div className="space-y-2">
              {presets.map((preset) => {
                const printer = printers.find(
                  (candidate) => candidate.id === preset.printerId
                );
                const formatExists =
                  preset.formatId === NATIVE_FORMAT ||
                  BUILTIN_FORMAT_OPTIONS.some(
                    (format) => format.id === preset.formatId
                  ) ||
                  customFormats.some(
                    (format) => format.id === preset.formatId
                  );
                const valid = formatExists && printer !== undefined;

                return (
                  <div
                    key={preset.id}
                    className="flex items-center gap-3 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-700/50 p-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-neutral-800 dark:text-neutral-200">
                        {preset.name}
                        <span
                          className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${
                            valid
                              ? "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300"
                              : "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300"
                          }`}
                        >
                          {valid ? "Ready" : "Incomplete"}
                        </span>
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {getFormatName(preset, customFormats)} ·{" "}
                        {printer?.name ?? `Missing printer (${preset.printerId})`}
                      </p>
                      <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">
                        {preset.fileNamePattern
                          ? `Auto-apply: ${preset.fileNamePattern}`
                          : "Manual only"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEdit(preset)}
                      title="Edit preset"
                      aria-label={`Edit preset ${preset.name}`}
                      className="rounded-lg border border-neutral-300 dark:border-neutral-600 p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(preset.id)}
                      title="Delete preset"
                      aria-label={`Delete preset ${preset.name}`}
                      className="rounded-lg border border-red-300 dark:border-red-800 p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm px-4 py-2 transition-colors"
          >
            {presets.length === 0 ? "Add Preset" : "Add Another Preset"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PresetManagerModal;
