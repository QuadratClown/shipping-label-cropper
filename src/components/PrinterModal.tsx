import React from "react";
import { Pencil, Trash2, X } from "lucide-react";
import type { PrinterProfile } from "@/lib/printers";

interface PrinterModalProps {
  isOpen: boolean;
  onClose: () => void;
  printers: PrinterProfile[];
  onSave: (printers: PrinterProfile[]) => void;
  onAdd: () => void;
  onEdit: (printer: PrinterProfile) => void;
}

const PrinterModal: React.FC<PrinterModalProps> = ({
  isOpen,
  onClose,
  printers,
  onSave,
  onAdd,
  onEdit,
}) => {
  const handleDelete = (id: string) => {
    onSave(printers.filter((p) => p.id !== id));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-neutral-200 dark:border-neutral-700">
          <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
            Printers
          </h2>
          <button
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {printers.length === 0 && (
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
                    onClick={() => onEdit(printer)}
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

          <button
            onClick={onAdd}
            className="rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm px-4 py-2 transition-colors"
          >
            {printers.length === 0 ? "Add Printer" : "Add Another Printer"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrinterModal;
