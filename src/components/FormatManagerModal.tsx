import React from "react";
import { Pencil, Trash2, X } from "lucide-react";
import {
  BUILTIN_FORMAT_OPTIONS,
  BUILTIN_FORMATS,
  type CropArea,
  type CustomFormat,
} from "@/lib/formats";

interface FormatManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customFormats: CustomFormat[];
  onSave: (formats: CustomFormat[]) => void;
  onAdd: () => void;
  onEdit: (format: CustomFormat) => void;
}

function formatCropSummary(cropArea: CropArea): string {
  return `Crop ${Math.round(cropArea.width)} × ${Math.round(cropArea.height)} pt`;
}

const FormatManagerModal: React.FC<FormatManagerModalProps> = ({
  isOpen,
  onClose,
  customFormats,
  onSave,
  onAdd,
  onEdit,
}) => {
  const handleDelete = (id: string) => {
    onSave(customFormats.filter((format) => format.id !== id));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-neutral-200 dark:border-neutral-700">
          <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
            Label Formats
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            title="Close"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <p className="font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
              Built-in formats
            </p>
            <div className="space-y-2">
              {BUILTIN_FORMAT_OPTIONS.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center gap-3 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-700/50 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-neutral-800 dark:text-neutral-200">
                      {option.name}
                      <span className="ml-2 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-2 py-0.5 text-xs font-medium">
                        Built in
                      </span>
                    </p>
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
                      {formatCropSummary(BUILTIN_FORMATS[option.id])}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="font-semibold text-sm text-neutral-700 dark:text-neutral-300 mb-2">
              Custom formats
            </p>
            {customFormats.length === 0 ? (
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                No custom formats yet.
              </p>
            ) : (
              <div className="space-y-2">
                {customFormats.map((format) => (
                  <div
                    key={format.id}
                    className="flex items-center gap-3 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-700/50 p-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-neutral-800 dark:text-neutral-200">
                        {format.name}
                        <span className="ml-2 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-2 py-0.5 text-xs font-medium">
                          Custom
                        </span>
                      </p>
                      <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
                        {formatCropSummary(format.cropArea)}
                        {typeof format.sourcePageIndex === "number"
                          ? ` · page ${format.sourcePageIndex + 1}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEdit(format)}
                      title="Edit format"
                      className="rounded-lg border border-neutral-300 dark:border-neutral-600 p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(format.id)}
                      title="Delete format"
                      className="rounded-lg border border-red-300 dark:border-red-800 p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm px-4 py-2 transition-colors"
          >
            {customFormats.length === 0
              ? "Add Custom Format"
              : "Add Another Custom Format"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FormatManagerModal;
