import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import type { PhotoRecord } from "@/types/objects";
import { cn } from "@/lib/utils";

export interface UploadItem {
  id: string;
  name: string;
  progress: number;
}

interface OriginalImagePanelProps {
  photos: PhotoRecord[];
  selectedIndex: number;
  onSelectIndex: (i: number) => void;
  uploads: UploadItem[];
  onFilesReady: (files: FileList) => void;
  onDeletePhoto?: (photoId: string) => void;
  disabled?: boolean;
}

export default function OriginalImagePanel({
  photos,
  selectedIndex,
  onSelectIndex,
  uploads,
  onFilesReady,
  onDeletePhoto,
  disabled = false,
}: OriginalImagePanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const safeIndex = photos.length === 0 ? 0 : Math.min(selectedIndex, photos.length - 1);
  const currentPhoto = photos[safeIndex];
  const hasPhotos = photos.length > 0;

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    if (!disabled && e.dataTransfer.files.length > 0) {
      onFilesReady(e.dataTransfer.files);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      onFilesReady(e.target.files);
      e.target.value = "";
    }
  }

  return (
    <div
      className="editor-panel bg-ds-canvas relative"
      // inline so it wins over `.editor-panel { overflow-y: auto }` from editor.css
      style={{ overflow: "hidden" }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {!hasPhotos ? (
        /* Empty state */
        <div
          onClick={() => !disabled && inputRef.current?.click()}
          className={cn(
            "absolute inset-4 flex flex-col items-center justify-center gap-3 rounded-[var(--dt-radius-lg)] border-2 border-dashed transition-colors duration-150",
            isDragging ? "border-ds-primary bg-ds-primary-soft" : "border-ds-border-strong bg-transparent",
            disabled ? "cursor-wait" : "hover:bg-ds-surface cursor-pointer",
          )}
        >
          <Upload className={cn("size-9", isDragging ? "text-ds-primary" : "text-ds-subtle")} />
          {disabled ? (
            <p className="text-ds-subtle m-0 text-[13px]">Tworzenie obiektu…</p>
          ) : (
            <div className="text-center">
              <p className="text-ds-text m-0 text-sm font-medium">Przeciągnij zdjęcia lub kliknij</p>
              <p className="text-ds-subtle mt-1 mb-0 text-xs">JPEG, PNG, WebP · max 10 MB</p>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Main image */}
          <div
            className={cn(
              "absolute inset-x-0 top-0 bottom-[52px] flex items-center justify-center p-3",
              currentPhoto ? "cursor-zoom-in" : "cursor-default",
            )}
            onClick={() => {
              if (currentPhoto) setLightboxUrl(currentPhoto.originalUrl);
            }}
          >
            {currentPhoto && (
              <img src={currentPhoto.originalUrl} alt="Oryginał" className="max-h-full max-w-full object-contain" />
            )}
          </div>

          {/* Thumbnail strip */}
          <div className="border-ds-border bg-ds-surface absolute right-0 bottom-0 left-0 flex h-[52px] items-center gap-1 overflow-x-auto border-t px-2">
            {photos.map((p, i) => (
              <div key={p.id} className="relative size-10 shrink-0">
                <div
                  onClick={() => {
                    onSelectIndex(i);
                  }}
                  className={cn(
                    "size-10 cursor-pointer overflow-hidden rounded-[var(--dt-radius-sm)] border-2",
                    i === safeIndex ? "border-ds-primary" : "border-transparent",
                  )}
                >
                  <img
                    src={p.originalUrl}
                    alt={`Zdjęcie ${i + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                </div>
                {onDeletePhoto && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePhoto(p.id);
                    }}
                    title="Usuń zdjęcie"
                    className="bg-ds-danger text-ds-on-primary focus-visible:shadow-ds-focus absolute -top-1 -right-1 flex size-3.5 cursor-pointer items-center justify-center rounded-full p-0 text-[9px] leading-none font-bold"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() => inputRef.current?.click()}
              title="Dodaj kolejne zdjęcie"
              className="border-ds-border-strong text-ds-subtle hover:border-ds-primary hover:text-ds-primary focus-visible:shadow-ds-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--dt-radius-sm)] border-2 border-dashed bg-transparent text-lg transition-colors"
            >
              +
            </button>
          </div>

          {/* Drag overlay */}
          {isDragging && (
            <div className="border-ds-primary bg-ds-primary-soft/80 pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed">
              <p className="text-ds-primary text-sm font-semibold">Upuść zdjęcia</p>
            </div>
          )}
        </>
      )}

      {/* Upload progress overlay */}
      {uploads.length > 0 && (
        <div
          className={cn(
            "bg-ds-night/90 absolute right-0 left-0 px-3 py-2 backdrop-blur-[4px]",
            hasPhotos ? "bottom-[52px]" : "bottom-0",
          )}
        >
          {uploads.map((u) => (
            <div key={u.id} className="mb-1">
              <div className="text-ds-on-night mb-[3px] flex justify-between text-[11px]">
                <span className="max-w-[80%] truncate">{u.name}</span>
                <span>{u.progress}%</span>
              </div>
              <div className="bg-ds-on-night/20 h-0.5 rounded-[1px]">
                <div
                  className="bg-ds-accent h-full rounded-[1px] transition-[width] duration-100"
                  style={{ width: `${u.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl !== null && (
        <div
          onClick={() => {
            setLightboxUrl(null);
          }}
          className="bg-ds-ink/90 fixed inset-0 z-[9999] flex cursor-zoom-out items-center justify-center"
        >
          <img
            src={lightboxUrl}
            alt="Podgląd zdjęcia"
            className="shadow-ds-4 max-h-[90vh] max-w-[90vw] object-contain"
            onClick={(e) => {
              e.stopPropagation();
            }}
          />
          <button
            onClick={() => {
              setLightboxUrl(null);
            }}
            className="text-ds-on-night focus-visible:shadow-ds-focus absolute top-5 right-6 cursor-pointer bg-transparent text-[28px] leading-none"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
