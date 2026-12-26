import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';

interface PlayerCardImageCropperProps {
  file: File;
  cropType?: 'card' | 'banner';
  onCancel: () => void;
  onApply: (file: File) => Promise<void>;
}

interface CropOffset {
  x: number;
  y: number;
}

type AdjustmentMode = 'image' | 'crop';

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

function clampCropOffset(offset: CropOffset, limit: CropOffset): CropOffset {
  return {
    x: Math.max(-limit.x, Math.min(limit.x, offset.x)),
    y: Math.max(-limit.y, Math.min(limit.y, offset.y)),
  };
}

function createCroppedFile(
  image: HTMLImageElement,
  file: File,
  frame: HTMLDivElement
): Promise<File> {
  const imageBounds = image.getBoundingClientRect();
  const frameBounds = frame.getBoundingClientRect();
  const frameLeft = frameBounds.left + frame.clientLeft;
  const frameTop = frameBounds.top + frame.clientTop;
  const sourceScaleX = image.naturalWidth / imageBounds.width;
  const sourceScaleY = image.naturalHeight / imageBounds.height;
  const sourceWidth = Math.min(frame.clientWidth * sourceScaleX, image.naturalWidth);
  const sourceHeight = Math.min(frame.clientHeight * sourceScaleY, image.naturalHeight);
  const sourceX = Math.max(
    0,
    Math.min(
      image.naturalWidth - sourceWidth,
      (frameLeft - imageBounds.left) * sourceScaleX
    )
  );
  const sourceY = Math.max(
    0,
    Math.min(
      image.naturalHeight - sourceHeight,
      (frameTop - imageBounds.top) * sourceScaleY
    )
  );
  const maxSourceDimension = Math.max(sourceWidth, sourceHeight);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not prepare the cropped image.');
  }

  const encodeCanvas = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, type, quality);
    });

  return (async () => {
    let outputMaxDimension = Math.min(1200, maxSourceDimension);
    let blob: Blob | null = null;
    const maxOutputBytes = 1.9 * 1024 * 1024;
    const createFile = (output: Blob) => {
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'player-card';
      const extension = output.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      return new File([output], `${baseName}-cropped.${extension}`, {
        type: output.type || 'image/png',
      });
    };

    while (outputMaxDimension > 0) {
      const outputScale = outputMaxDimension / maxSourceDimension;
      canvas.width = Math.max(1, Math.round(sourceWidth * outputScale));
      canvas.height = Math.max(1, Math.round(sourceHeight * outputScale));
      context.clearRect(0, 0, canvas.width, canvas.height);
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

      for (const type of ['image/webp', 'image/jpeg']) {
        for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5]) {
          blob = await encodeCanvas(type, quality);
          if (!blob) continue;
          if (blob.type !== type) {
            if (blob.type === 'image/png' && blob.size <= maxOutputBytes) {
              return createFile(blob);
            }
            break;
          }
          if (blob.size <= maxOutputBytes) return createFile(blob);
        }
      }

      if (outputMaxDimension <= 64) break;
      blob = null;
      outputMaxDimension = Math.max(64, Math.floor(outputMaxDimension * 0.75));
    }

    throw new Error('Could not reduce the cropped image below the 2 MB upload limit.');
  })();
}

export function PlayerCardImageCropper({
  file,
  cropType = 'card',
  onCancel,
  onApply,
}: PlayerCardImageCropperProps) {
  const imageUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const frameRef = useRef<HTMLDivElement>(null);
  const cropFrameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offset: CropOffset;
  } | null>(null);
  const cropDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offset: CropOffset;
  } | null>(null);
  const resizeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    size: number;
  } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(
    null
  );
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [cropSize, setCropSize] = useState(0.9);
  const [cropOffset, setCropOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [adjustmentMode, setAdjustmentMode] = useState<AdjustmentMode>('image');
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
  const cropAspectRatio = cropType === 'banner' ? 16 / 9 : 1;
  const cropFrameHeight =
    Math.min(frameSize.height, frameSize.width / cropAspectRatio) * cropSize;
  const cropFrameWidth = cropFrameHeight * cropAspectRatio;
  const cropLimits = {
    x: (frameSize.width - cropFrameWidth) / 2,
    y: (frameSize.height - cropFrameHeight) / 2,
  };
  const boundedCropOffset = clampCropOffset(cropOffset, cropLimits);
  const cropFrameLeft = cropLimits.x + boundedCropOffset.x;
  const cropFrameTop = cropLimits.y + boundedCropOffset.y;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!metrics || processing || adjustmentMode !== 'image') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: boundedOffset,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const resize = resizeDragRef.current;
    if (resize && resize.pointerId === event.pointerId) {
      if (frameSize.width === 0 || frameSize.height === 0) return;
      const change =
        (event.clientX - resize.startX + event.clientY - resize.startY) /
        Math.min(frameSize.width, frameSize.height);
      setCropSize(Math.max(0.45, Math.min(1, resize.size + change)));
      return;
    }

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

  const handleCropPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (adjustmentMode !== 'crop' || processing) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: boundedCropOffset,
    };
  };

  const handleCropPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = cropDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setCropOffset(
      clampCropOffset(
        {
          x: drag.offset.x + event.clientX - drag.startX,
          y: drag.offset.y + event.clientY - drag.startY,
        },
        cropLimits
      )
    );
  };

  const handleResizePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (processing) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      size: cropSize,
    };
  };

  const handleApply = async () => {
    if (!imageRef.current || !cropFrameRef.current || !metrics) return;
    setError(null);
    setProcessing(true);
    try {
      const croppedFile = await createCroppedFile(
        imageRef.current,
        file,
        cropFrameRef.current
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
      aria-labelledby="player-image-crop-title"
    >
      <div className="apple-sheet w-full max-w-md p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="player-image-crop-title"
              className="font-display text-lg tracking-tight text-[#1D1D1F]"
            >
              {cropType === 'banner' ? 'Crop Player Banner' : 'Crop Card Image'}
            </h2>
            <p className="mt-1 text-xs text-[#6E6E73]">
              {cropType === 'banner'
                ? 'Adjust the image inside the 16:9 frame, then crop and upload.'
                : 'Adjust the image or crop frame, then crop and upload.'}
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
            className="relative w-full max-w-[320px] max-h-[360px] touch-none cursor-grab active:cursor-grabbing"
            style={{
              aspectRatio: naturalSize
                ? `${naturalSize.width} / ${naturalSize.height}`
                : cropType === 'banner'
                  ? '16 / 9'
                  : '6 / 7',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              dragRef.current = null;
              resizeDragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
              resizeDragRef.current = null;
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
            <div
              ref={cropFrameRef}
              className={`absolute outline outline-2 outline-white shadow-[0_0_0_999px_rgba(0,0,0,0.48)] ${
                adjustmentMode === 'crop' ? 'cursor-move' : 'pointer-events-none'
              }`}
              style={{
                left: cropFrameLeft,
                top: cropFrameTop,
                width: cropFrameWidth,
                height: cropFrameHeight,
              }}
              onPointerDown={handleCropPointerDown}
              onPointerMove={handleCropPointerMove}
              onPointerUp={() => {
                cropDragRef.current = null;
              }}
              onPointerCancel={() => {
                cropDragRef.current = null;
              }}
            >
              <button
                type="button"
                aria-label="Resize crop frame"
                onPointerDown={handleResizePointerDown}
                className="pointer-events-auto absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full border-2 border-[#007AFF] bg-white cursor-nwse-resize"
              />
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label="Crop adjustment mode"
          className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] p-1"
        >
          {(
            [
              { id: 'image', label: 'Move image' },
              { id: 'crop', label: 'Move crop frame' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={adjustmentMode === mode.id}
              onClick={() => setAdjustmentMode(mode.id)}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                adjustmentMode === mode.id
                  ? 'apple-segment-active'
                  : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <label className="mt-4 block text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
          Image zoom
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

        <label className="mt-3 block text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
          Crop frame size
          <input
            type="range"
            min="0.45"
            max="1"
            step="0.01"
            value={cropSize}
            onChange={(event) => setCropSize(Number(event.target.value))}
            disabled={processing}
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
