import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';

interface PlayerCardImageCropperProps {
  file: File;
  onCancel: () => void;
  onApply: (file: File) => Promise<void>;
}

interface CropOffset {
  x: number;
  y: number;
}

interface CropMetrics {
  frameWidth: number;
  frameHeight: number;
  imageWidth: number;
  imageHeight: number;
  scale: number;
}

function clampOffset(offset: CropOffset, metrics: CropMetrics): CropOffset {
  return {
    x: Math.max(
      -(metrics.imageWidth - metrics.frameWidth) / 2,
      Math.min((metrics.imageWidth - metrics.frameWidth) / 2, offset.x)
    ),
    y: Math.max(
      -(metrics.imageHeight - metrics.frameHeight) / 2,
      Math.min((metrics.imageHeight - metrics.frameHeight) / 2, offset.y)
    ),
  };
}

function createCroppedFile(
  image: HTMLImageElement,
  file: File,
  metrics: CropMetrics,
  offset: CropOffset
): Promise<File> {
  const sourceX =
    (metrics.frameWidth / 2 - offset.x - metrics.imageWidth / 2) / metrics.scale;
  const sourceY =
    (metrics.frameHeight / 2 - offset.y - metrics.imageHeight / 2) / metrics.scale;
  const sourceWidth = metrics.frameWidth / metrics.scale;
  const sourceHeight = metrics.frameHeight / metrics.scale;
  const outputScale = Math.min(1, 1200 / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * outputScale));
  canvas.height = Math.max(1, Math.round(sourceHeight * outputScale));

  const context = canvas.getContext('2d');
  if (!context) {
    return Promise.reject(new Error('Could not prepare the cropped image.'));
  }

  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    canvas.width,
    canvas.height
  );

  const requestedMimeType = file.type || 'image/png';
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not create the cropped image.'));
          return;
        }
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'player-card';
        const mimeType = blob.type || requestedMimeType;
        const extension = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        resolve(new File([blob], `${baseName}-cropped.${extension}`, { type: mimeType }));
      },
      requestedMimeType,
      0.92
    );
  });
}

export function PlayerCardImageCropper({
  file,
  onCancel,
  onApply,
}: PlayerCardImageCropperProps) {
  const imageUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offset: CropOffset;
  } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(
    null
  );
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => URL.revokeObjectURL(imageUrl), [imageUrl]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const observer = new ResizeObserver(([entry]) => {
      setFrameSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const baseScale =
    naturalSize && frameSize.width > 0 && frameSize.height > 0
      ? Math.max(
          frameSize.width / naturalSize.width,
          frameSize.height / naturalSize.height
        )
      : 0;
  const metrics =
    naturalSize && baseScale > 0
      ? {
          frameWidth: frameSize.width,
          frameHeight: frameSize.height,
          imageWidth: naturalSize.width * baseScale * zoom,
          imageHeight: naturalSize.height * baseScale * zoom,
          scale: baseScale * zoom,
        }
      : null;
  const boundedOffset = metrics ? clampOffset(offset, metrics) : offset;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!metrics || processing) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: boundedOffset,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !metrics) return;
    setOffset(
      clampOffset(
        {
          x: drag.offset.x + event.clientX - drag.startX,
          y: drag.offset.y + event.clientY - drag.startY,
        },
        metrics
      )
    );
  };

  const handleApply = async () => {
    if (!imageRef.current || !metrics) return;
    setError(null);
    setProcessing(true);
    try {
      const croppedFile = await createCroppedFile(
        imageRef.current,
        file,
        metrics,
        boundedOffset
      );
      await onApply(croppedFile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not crop the image.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-card-crop-title"
    >
      <div className="apple-sheet w-full max-w-md p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="player-card-crop-title"
              className="font-display text-lg tracking-tight text-[#1D1D1F]"
            >
              Crop Card Image
            </h2>
            <p className="mt-1 text-xs text-[#6E6E73]">
              Drag to reposition, then adjust the zoom.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            aria-label="Close crop dialog"
            className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#6E6E73] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 flex justify-center">
          <div
            ref={frameRef}
            className="relative w-full max-w-[320px] aspect-[6/7] sm:aspect-[7/8] overflow-hidden rounded-xl bg-black touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
          >
            <img
              ref={imageRef}
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(event) =>
                setNaturalSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              onError={() => setError('Could not read this image file.')}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
              style={
                metrics
                  ? {
                      width: metrics.imageWidth,
                      height: metrics.imageHeight,
                      transform: `translate(calc(-50% + ${boundedOffset.x}px), calc(-50% + ${boundedOffset.y}px))`,
                    }
                  : { visibility: 'hidden' }
              }
            />
            <div className="pointer-events-none absolute inset-0 border border-white/80" />
          </div>
        </div>

        <label className="mt-5 block text-xs font-medium text-[#1D1D1F]">
          Zoom
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            disabled={!metrics || processing}
            className="mt-2 block w-full accent-[#007AFF]"
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 text-xs text-[#B42318]">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="apple-btn-secondary px-4 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!metrics || processing}
            className="apple-btn-primary px-4 py-2 text-xs"
          >
            {processing ? 'Uploading…' : 'Crop & Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
