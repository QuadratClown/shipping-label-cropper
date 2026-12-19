export interface PrintResult {
  ok: boolean;
  exitCode: number | null;
  output: string;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function printPdf(
  bytes: Uint8Array,
  command: string
): Promise<PrintResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<PrintResult>("print_pdf", {
    bytes: Array.from(bytes),
    command,
  });
}

export async function detectPrinters(): Promise<string[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string[]>("detect_printers");
}
