import { trpc } from "@/lib/trpc";
import { useState } from "react";
import { toast } from "sonner";

export type UploadResult = {
  url: string;
  thumb: string;
  medium: string;
  originalSize: number;
  optimizedSize: number;
};

function canvasResize(img: HTMLImageElement, targetWidth: number, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (w > targetWidth) {
      h = Math.round(h * targetWidth / w);
      w = targetWidth;
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { reject(new Error("Canvas unavailable")); return; }
    ctx.drawImage(img, 0, 0, w, h);
    canvas.toBlob(
      (blob) => { blob ? resolve(blob) : reject(new Error("toBlob failed")); },
      "image/jpeg",
      quality,
    );
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("decode failed"));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export type UploadStatus = "idle" | "optimizing" | "uploading" | "retrying" | "done" | "error";

export type UploadProgress = {
  status: UploadStatus;
  fileName?: string;
  originalSize?: number;
  optimizedSize?: number;
  attempt?: number;
};

export function useImageUpload() {
  const mutation = trpc.upload.image.useMutation();
  const [progress, setProgress] = useState<UploadProgress>({ status: "idle" });

  const upload = async (file: File): Promise<UploadResult> => {
    setProgress({ status: "optimizing", fileName: file.name, originalSize: file.size });

    let fullDataUrl: string;
    let mediumDataUrl: string | undefined;
    let thumbDataUrl: string | undefined;
    let optimizedSize: number;

    // Try canvas optimization (works for JPEG, PNG, WEBP, GIF, AVIF, BMP).
    // If the browser can't decode the format (e.g. HEIC on Chrome, unusual PNG
    // profiles, corrupt headers), fall back to sending the raw file unchanged.
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImage(objectUrl);
      if (img.naturalWidth < 800 || img.naturalHeight < 600) {
        console.warn(`[upload] ${file.name} is low resolution (${img.naturalWidth}×${img.naturalHeight})`);
        toast.warning(`${file.name} is low resolution and may look blurry on the listing.`);
      }
      const quality = file.size > 8 * 1024 * 1024 ? 0.72 : file.size > 4 * 1024 * 1024 ? 0.78 : 0.82;
      const [fullBlob, mediumBlob, thumbBlob] = await Promise.all([
        canvasResize(img, 1600, quality),
        canvasResize(img, 800, quality),
        canvasResize(img, 300, 0.75),
      ]);
      [fullDataUrl, mediumDataUrl, thumbDataUrl] = await Promise.all([
        blobToDataUrl(fullBlob),
        blobToDataUrl(mediumBlob),
        blobToDataUrl(thumbBlob),
      ]);
      optimizedSize = fullBlob.size;
    } catch {
      // Canvas can't handle this file — send it as-is (server will save it directly)
      if (file.size > 30 * 1024 * 1024) {
        throw new Error(`File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Please convert to JPG first.`);
      }
      fullDataUrl = await fileToDataUrl(file);
      optimizedSize = file.size;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    setProgress({
      status: "uploading",
      fileName: file.name,
      originalSize: file.size,
      optimizedSize,
    });

    let result: Awaited<ReturnType<typeof mutation.mutateAsync>> | undefined;
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        result = await mutation.mutateAsync({
          base64: fullDataUrl,
          filename: file.name,
          medium: mediumDataUrl,
          thumb: thumbDataUrl,
        });
        break;
      } catch (error) {
        lastError = error;
        if (attempt === 3) break;
        setProgress({ status: "retrying", fileName: file.name, originalSize: file.size, optimizedSize, attempt: attempt + 1 });
        await new Promise(resolve => setTimeout(resolve, attempt * 750));
      }
    }
    if (!result) {
      setProgress({ status: "error", fileName: file.name, originalSize: file.size, optimizedSize });
      throw lastError instanceof Error ? lastError : new Error("Upload failed after 3 attempts");
    }

    setProgress({ status: "done", fileName: file.name, originalSize: file.size, optimizedSize });

    return {
      url: result.url,
      thumb: result.thumb ?? result.url,
      medium: result.medium ?? result.url,
      originalSize: file.size,
      optimizedSize,
    };
  };

  const reset = () => setProgress({ status: "idle" });

  return { upload, progress, reset, isPending: mutation.isPending || progress.status === "optimizing" };
}
