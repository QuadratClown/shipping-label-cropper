export const NATIVE_FORMAT = "native";

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CustomFormat {
  id: string;
  name: string;
  cropArea: CropArea;
  /** Zero-based page of the reference PDF the crop was designed on. */
  sourcePageIndex?: number;
}

export const BUILTIN_FORMATS: Record<string, CropArea> = {
  "4x6": { x: 56, y: 53, width: 339, height: 508 },
  "103x199": { x: 0, y: 475, width: 595, height: 308 },
};

export const BUILTIN_FORMAT_OPTIONS = [
  { id: "4x6", name: 'DHL A4 (4" × 6")' },
  { id: "103x199", name: "DHL A4 (103mm × 199mm)" },
] as const;
