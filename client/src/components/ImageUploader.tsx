import { useRef, useState } from "react";
import {
  Upload,
  X,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useImageUpload } from "@/lib/imageUpload";
import { imgProxy } from "@/lib/currency";
import { toast } from "sonner";
import { reorderImages } from "@shared/reorderImages";

interface ImageUploaderProps {
  value: string[];
  onChange: (urls: string[]) => void;
  maxImages?: number;
  label?: string;
}

function fmtSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function ImageUploader({
  value,
  onChange,
  maxImages = 5,
  label = "Photos",
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [draggedPhoto, setDraggedPhoto] = useState<number | null>(null);
  const [dragOverPhoto, setDragOverPhoto] = useState<number | null>(null);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerDrag = useRef({
    from: -1,
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
  });
  const [lastSaving, setLastSaving] = useState<{
    from: number;
    to: number;
  } | null>(null);
  const { upload, progress, reset, isPending } = useImageUpload();

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const remaining = maxImages - value.length;
    const toUpload = Array.from(files).slice(0, remaining);
    if (toUpload.length === 0) {
      toast.error(`Max ${maxImages} images allowed`);
      return;
    }

    // Accumulate URLs locally so each onChange reflects all uploads in this batch,
    // not just the stale 'value' snapshot captured when handleFiles was called.
    const newUrls: string[] = [];
    for (const file of toUpload) {
      if (file.size > 30 * 1024 * 1024) {
        toast.error(`${file.name} is too large (max 30MB)`);
        continue;
      }
      try {
        const result = await upload(file);
        setLastSaving({ from: result.originalSize, to: result.optimizedSize });
        newUrls.push(result.url);
        onChange([...value, ...newUrls]);
      } catch (err: any) {
        const msg =
          err?.message ||
          (err?.toString ? err.toString() : null) ||
          `Failed to upload ${file.name}`;
        console.error("[upload error]", file.name, err);
        toast.error(msg);
      }
    }
    reset();
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const moveImageTo = (from: number, to: number) => {
    const next = reorderImages(value, from, to);
    if (next !== value) onChange(next);
  };

  const finishPointerDrag = (element?: HTMLDivElement) => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    const state = pointerDrag.current;
    if (state.active && dragOverPhoto != null) moveImageTo(state.from, dragOverPhoto);
    if (element?.hasPointerCapture(state.pointerId)) element.releasePointerCapture(state.pointerId);
    pointerDrag.current = { from: -1, active: false, pointerId: -1, startX: 0, startY: 0 };
    setDraggedPhoto(null);
    setDragOverPhoto(null);
  };

  const statusLabel =
    progress.status === "optimizing"
      ? "Optimizing…"
      : progress.status === "uploading"
        ? "Uploading…"
        : progress.status === "retrying"
          ? `Connection interrupted — retrying (${progress.attempt}/3)…`
        : null;

  return (
    <div>
      <p className="text-sm font-medium mb-2">
        {label} ({value.length}/{maxImages})
      </p>

      {/* Existing images */}
      {value.length > 0 && (
        <>
        {selectedPhotos.size > 0 && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
            <span>{selectedPhotos.size} selected</span>
            <button type="button" className="font-semibold text-destructive" onClick={() => { onChange(value.filter(url => !selectedPhotos.has(url))); setSelectedPhotos(new Set()); }}>Delete selected</button>
            <button type="button" className="ml-auto text-muted-foreground" onClick={() => setSelectedPhotos(new Set())}>Clear</button>
          </div>
        )}
        <div className="flex flex-wrap gap-3 mb-3">
          {value.map((url, i) => (
            <div
              key={`${url}-${i}`}
              data-photo-index={i}
              draggable
              onDragStart={e => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("application/x-affix-photo", String(i));
                setDraggedPhoto(i);
                setDragOverPhoto(i);
              }}
              onDragOver={e => {
                if (!e.dataTransfer.types.includes("application/x-affix-photo")) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setDragOverPhoto(i);
              }}
              onDrop={e => {
                if (!e.dataTransfer.types.includes("application/x-affix-photo")) return;
                e.preventDefault();
                moveImageTo(Number(e.dataTransfer.getData("application/x-affix-photo")), i);
                setDraggedPhoto(null);
                setDragOverPhoto(null);
              }}
              onDragEnd={() => {
                setDraggedPhoto(null);
                setDragOverPhoto(null);
              }}
              onPointerDown={e => {
                if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button,input")) return;
                pointerDrag.current = {
                  from: i,
                  active: false,
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                longPressTimer.current = setTimeout(() => {
                  pointerDrag.current.active = true;
                  setDraggedPhoto(i);
                  setDragOverPhoto(i);
                }, 300);
              }}
              onPointerMove={e => {
                const state = pointerDrag.current;
                if (state.pointerId !== e.pointerId) return;
                if (!state.active) {
                  if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > 10 && longPressTimer.current) {
                    clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                  return;
                }
                e.preventDefault();
                const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-photo-index]");
                if (target) setDragOverPhoto(Number(target.dataset.photoIndex));
              }}
              onPointerUp={e => finishPointerDrag(e.currentTarget)}
              onPointerCancel={e => finishPointerDrag(e.currentTarget)}
              className={`relative w-24 h-24 rounded-xl overflow-hidden border-2 shadow-sm group select-none cursor-grab active:cursor-grabbing transition-all ${
                draggedPhoto === i ? "opacity-60 scale-95 border-accent" : dragOverPhoto === i ? "border-accent ring-2 ring-accent/30" : "border-border"
              }`}
            >
              <img
                src={imgProxy(url)}
                alt={`Photo ${i + 1}`}
                className="w-full h-full object-cover"
              />
              <input
                type="checkbox"
                checked={selectedPhotos.has(url)}
                onChange={e => setSelectedPhotos(current => {
                  const next = new Set(current);
                  e.target.checked ? next.add(url) : next.delete(url);
                  return next;
                })}
                aria-label={`Select photo ${i + 1}`}
                className="absolute left-1 top-1 h-4 w-4 accent-orange-600"
              />
              <button
                type="button"
                onClick={() => onChange(value.filter((_, idx) => idx !== i))}
                className="absolute top-1 right-1 bg-black/70 hover:bg-red-600 rounded-full w-6 h-6 flex items-center justify-center shadow transition-colors"
                title="Remove photo"
              >
                <X className="w-3.5 h-3.5 text-white" />
              </button>
              {value.length > 1 && (
                <>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => moveImage(i, -1)}
                      className="absolute top-1/2 left-1 -translate-y-1/2 bg-black/60 hover:bg-black/80 rounded-full w-6 h-6 flex items-center justify-center shadow transition-colors opacity-0 group-hover:opacity-100"
                      title="Move earlier"
                    >
                      <ChevronLeft className="w-4 h-4 text-white" />
                    </button>
                  )}
                  {i < value.length - 1 && (
                    <button
                      type="button"
                      onClick={() => moveImage(i, 1)}
                      className="absolute top-1/2 right-1 -translate-y-1/2 bg-black/60 hover:bg-black/80 rounded-full w-6 h-6 flex items-center justify-center shadow transition-colors opacity-0 group-hover:opacity-100"
                      title="Move later"
                    >
                      <ChevronRight className="w-4 h-4 text-white" />
                    </button>
                  )}
                </>
              )}
              {i > 0 && (
                <button type="button" onClick={() => moveImageTo(i, 0)} className="absolute bottom-5 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white opacity-80 transition-opacity hover:opacity-100" title="Make this the cover photo">
                  Set cover
                </button>
              )}
              <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[10px] text-center py-0.5 font-medium">
                {i + 1}/{maxImages}
                {i === 0 && " · Cover"}
              </div>
            </div>
          ))}
        </div>
        </>
      )}
      {value.length > 1 && (
        <p className="-mt-1 mb-3 text-xs text-muted-foreground">
          Hold and drag photos to rearrange them. The first photo is the cover.
        </p>
      )}

      {/* Drop zone */}
      {value.length < maxImages && (
        <div
          onClick={() => !isPending && inputRef.current?.click()}
          onDragOver={e => {
            e.preventDefault();
            if (e.dataTransfer.types.includes("application/x-affix-photo")) return;
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => {
            e.preventDefault();
            if (e.dataTransfer.types.includes("application/x-affix-photo")) return;
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
            isPending
              ? "cursor-not-allowed border-accent/40 bg-accent/5"
              : dragging
                ? "border-accent bg-accent/5 cursor-copy"
                : "border-border hover:border-accent/50 hover:bg-muted/30 cursor-pointer"
          }`}
        >
          {isPending ? (
            <div className="flex flex-col items-center gap-2">
              <div className="relative w-10 h-10 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-accent animate-spin absolute" />
                {progress.status === "optimizing" && (
                  <Sparkles className="w-4 h-4 text-accent" />
                )}
              </div>
              <p className="text-sm font-medium text-foreground">
                {statusLabel}
              </p>
              {progress.fileName && (
                <p className="text-xs text-muted-foreground truncate max-w-[180px]">
                  {progress.fileName}
                </p>
              )}
              {progress.status === "optimizing" && progress.originalSize && (
                <p className="text-xs text-muted-foreground">
                  Resizing & compressing…
                </p>
              )}
              {progress.status === "uploading" &&
                progress.originalSize &&
                progress.optimizedSize && (
                  <p className="text-xs text-green-600 font-medium">
                    {fmtSize(progress.originalSize)} →{" "}
                    {fmtSize(progress.optimizedSize)}
                  </p>
                )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                {dragging ? (
                  <ImageIcon className="w-5 h-5 text-accent" />
                ) : (
                  <Upload className="w-5 h-5 text-muted-foreground" />
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">
                  Click to upload
                </span>{" "}
                or drag & drop
              </p>
              <p className="text-xs text-muted-foreground">
                Any image format · up to 30MB · auto-optimized
              </p>
              {lastSaving && (
                <div className="flex items-center gap-1 text-xs text-green-600 font-medium bg-green-50 border border-green-200 rounded-full px-3 py-1 mt-1">
                  <Sparkles className="w-3 h-3" />
                  Saved {fmtSize(lastSaving.from - lastSaving.to)} ·{" "}
                  {fmtSize(lastSaving.from)} → {fmtSize(lastSaving.to)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={e => handleFiles(e.target.files)}
      />
    </div>
  );
}
