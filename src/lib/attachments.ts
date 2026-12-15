import { ChatAttachment, LanguageCode } from "../types/farm";

export const MAX_ATTACHMENTS_PER_MESSAGE = 3;
export const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_FILE_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
]);

function inferMimeType(file: File): string {
  if (file.type) {
    const normalized = file.type.split(";")[0].trim().toLowerCase();
    if (normalized === "image/jpg") return "image/jpeg";
    if (normalized === "application/vnd.ms-excel" && file.name.toLowerCase().endsWith(".csv")) {
      return "text/csv";
    }
    return normalized;
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt")) return "text/plain";
  return "";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("READ_FAILED"));
      }
    };
    reader.onerror = () => reject(new Error("READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

function optimizeImageDataUrl(
  dataUrl: string,
  mimeType: string,
  originalSize: number,
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  // Keep animated GIFs or already-compact images as-is
  if (mimeType === "image/gif" || originalSize <= 900 * 1024) {
    return Promise.resolve({ dataUrl, mimeType, sizeBytes: originalSize });
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (width <= maxDim && height <= maxDim && originalSize <= 1.5 * 1024 * 1024) {
        resolve({ dataUrl, mimeType, sizeBytes: originalSize });
        return;
      }

      if (width > height && width > maxDim) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else if (height >= width && height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }

      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl, mimeType, sizeBytes: originalSize });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.82);
        const base64Part = compressedUrl.split(",")[1] || "";
        const estimatedBytes = Math.round((base64Part.length * 3) / 4);
        resolve({
          dataUrl: compressedUrl,
          mimeType: "image/jpeg",
          sizeBytes: estimatedBytes,
        });
      } catch {
        resolve({ dataUrl, mimeType, sizeBytes: originalSize });
      }
    };
    img.onerror = () => resolve({ dataUrl, mimeType, sizeBytes: originalSize });
    img.src = dataUrl;
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function processSelectedFiles(
  fileList: File[],
  existingCount: number,
  language: LanguageCode,
): Promise<{ added: ChatAttachment[]; error: string | null }> {
  const isTelugu = language === "te";
  const remainingSlots = MAX_ATTACHMENTS_PER_MESSAGE - existingCount;

  if (remainingSlots <= 0) {
    return {
      added: [],
      error: isTelugu
        ? "ఒక్కో సందేశానికి గరిష్టంగా 3 ఫోటోలు లేదా ఫైళ్లను మాత్రమే జత చేయవచ్చు."
        : "You can attach up to 3 photos or files per message.",
    };
  }

  let error: string | null = null;
  const toProcess = fileList.slice(0, remainingSlots);
  if (fileList.length > remainingSlots) {
    error = isTelugu
      ? "ఒక్కో సందేశానికి గరిష్టంగా 3 ఫోటోలు లేదా ఫైళ్లు మాత్రమే జత చేయవచ్చు."
      : "Only up to 3 photos or files can be attached per message.";
  }

  const added: ChatAttachment[] = [];

  for (const file of toProcess) {
    const mimeType = inferMimeType(file);
    const isImage = ALLOWED_IMAGE_TYPES.has(mimeType);
    const isFile = ALLOWED_FILE_TYPES.has(mimeType);

    if (!isImage && !isFile) {
      error = isTelugu
        ? "ఈ ఫైల్ రకానికి మద్దతు లేదు. దయచేసి JPG, PNG, WebP ఫోటోలు లేదా PDF, TXT, CSV ఫైళ్లను ఎంచుకోండి."
        : "Unsupported file type. Please choose JPG, PNG, WebP, or GIF photos, or PDF, TXT, or CSV files.";
      continue;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      error = isTelugu
        ? `"${file.name}" ఫైల్ చాలా పెద్దదిగా ఉంది (గరిష్టంగా 8 MB).`
        : `"${file.name}" is too large. Please keep each file under 8 MB.`;
      continue;
    }

    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      let finalDataUrl = rawDataUrl;
      let finalMime = mimeType;
      let finalSize = file.size;

      if (isImage) {
        const optimized = await optimizeImageDataUrl(rawDataUrl, mimeType, file.size);
        finalDataUrl = optimized.dataUrl;
        finalMime = optimized.mimeType;
        finalSize = optimized.sizeBytes;
      }

      const base64 = finalDataUrl.split(",")[1] ?? "";
      if (!base64) {
        error = isTelugu
          ? `"${file.name}" ఫైల్‌ను చదవలేకపోయాము.`
          : `Could not read "${file.name}". Please try another file.`;
        continue;
      }

      added.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name.slice(0, 120) || (isImage ? "photo.jpg" : "document"),
        mimeType: finalMime,
        kind: isImage ? "image" : "file",
        sizeBytes: finalSize,
        base64,
        previewUrl: isImage ? finalDataUrl : undefined,
      });
    } catch {
      error = isTelugu
        ? `"${file.name}" ఫైల్‌ను లోడ్ చేయడంలో సమస్య వచ్చింది.`
        : `Failed to load "${file.name}". Please try again.`;
    }
  }

  return { added, error };
}

export function stripAttachmentsForStorage(
  attachments?: ChatAttachment[],
): ChatAttachment[] | undefined {
  if (!attachments || attachments.length === 0) return undefined;
  return attachments.map(({ id, name, mimeType, kind, sizeBytes }) => ({
    id,
    name,
    mimeType,
    kind,
    sizeBytes,
  }));
}
