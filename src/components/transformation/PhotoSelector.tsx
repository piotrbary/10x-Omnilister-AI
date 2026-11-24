import type { PhotoRecord } from "@/types/objects";

interface PhotoSelectorProps {
  photos: PhotoRecord[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

export function PhotoSelector({ photos, selectedIds, onToggle }: PhotoSelectorProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-ds-muted text-sm">
        {selectedIds.length} of {photos.length} selected
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {photos.map((photo) => {
          const selected = selectedIds.includes(photo.id);
          return (
            <button
              key={photo.id}
              type="button"
              onClick={() => {
                onToggle(photo.id);
              }}
              className={`group bg-ds-surface focus-visible:shadow-ds-focus relative aspect-square overflow-hidden rounded-xl border-2 transition-all focus-visible:outline-none ${
                selected
                  ? "border-ds-primary ring-ds-primary/30 ring-2"
                  : "border-ds-border hover:border-ds-border-strong"
              }`}
            >
              <img src={photo.originalUrl} alt="" className="h-full w-full object-cover" />
              <div
                className={`absolute inset-0 transition-colors ${
                  selected ? "bg-ds-primary/15" : "group-hover:bg-ds-ink/5 bg-transparent"
                }`}
              />
              <div
                className={`absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-all ${
                  selected ? "border-ds-primary bg-ds-primary" : "border-ds-canvas bg-ds-ink/30"
                }`}
              >
                {selected && (
                  <svg className="text-ds-on-primary h-3 w-3" viewBox="0 0 12 12" fill="currentColor">
                    <path
                      d="M2 6l3 3 5-5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {photos.length === 0 && (
        <p className="text-ds-muted py-8 text-center text-sm">No photos uploaded for this object yet.</p>
      )}
    </div>
  );
}
