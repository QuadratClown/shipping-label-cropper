import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

const FADE_DURATION_MS = 200;

interface ToastProps {
  tone: "success" | "error";
  onClose: () => void;
  children: React.ReactNode;
  compact?: boolean;
  duration?: number;
}

const Toast: React.FC<ToastProps> = ({
  tone,
  onClose,
  children,
  compact = false,
  duration = 8000,
}) => {
  const [visible, setVisible] = useState(false);
  const onCloseRef = useRef(onClose);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const dismiss = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setVisible(false);
    closeTimerRef.current = setTimeout(() => {
      onCloseRef.current();
    }, FADE_DURATION_MS);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    const timer = setTimeout(dismiss, duration);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [dismiss, duration]);

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`pointer-events-auto relative min-w-0 flex-1 h-full rounded-lg border font-medium shadow-lg transition-opacity duration-200 ${
        compact ? "px-3 py-1 text-xs" : "px-4 py-3 text-sm"
      } ${
        tone === "success"
          ? "border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200"
          : "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-800 text-red-800 dark:text-red-200"
      } ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="flex h-full items-center justify-center">
        <div className="min-w-0 flex-1 line-clamp-3 px-6 text-center">
          {children}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss notification"
          className="absolute right-2 top-2 shrink-0 rounded p-1 opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-current"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};

export default Toast;
