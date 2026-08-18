export function TelegramPreview({
  title,
  text,
  imageUrl,
  mediaItems,
}: {
  title?: string | null;
  text: string;
  imageUrl?: string | null;
  mediaItems?: Array<{ kind: "photo" | "video"; url: string }>;
}) {
  const photos = (mediaItems ?? []).filter((item) => item.kind === "photo");
  const hasVideo = (mediaItems ?? []).some((item) => item.kind === "video");
  const previewImage = photos[0]?.url ?? imageUrl;
  const countLabel = albumLabel(photos.length, hasVideo);

  return (
    <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#182533] shadow-xl">
      {previewImage ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewImage} alt="" className="h-40 w-full object-cover" />
          {countLabel ? (
            <div className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-white">
              {countLabel}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex h-28 items-center justify-center bg-white/5 text-xs text-slate-500">
          {hasVideo ? "Video reel" : "No image"}
        </div>
      )}
      <div className="space-y-2 whitespace-pre-wrap p-4 text-sm leading-relaxed text-slate-100">
        {title ? <div className="font-semibold">{title}</div> : null}
        <div className="text-slate-200">{text}</div>
      </div>
    </div>
  );
}

function albumLabel(photoCount: number, hasVideo: boolean): string | undefined {
  if (hasVideo && photoCount === 0) {
    return "Video";
  }
  if (hasVideo && photoCount > 0) {
    return `Album · ${photoCount + 1}`;
  }
  if (photoCount > 1) {
    return `1 / ${photoCount}`;
  }
  return undefined;
}
