import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';

import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

function cropToFile(imageUrl: string, area: Area, rotation: number): Promise<File> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');

      const scale = Math.min(1, 512 / Math.max(area.width, area.height));

      canvas.width = Math.round(area.width * scale);
      canvas.height = Math.round(area.height * scale);
      const context = canvas.getContext('2d');

      if (!context) {
        reject(new Error('Your browser could not prepare the image.'));

        return;
      }

      // `area` is measured on the rotated image, whose sides swap at 90° and 270°.
      const sideways = rotation % 180 !== 0;

      context.scale(canvas.width / area.width, canvas.height / area.height);
      context.translate(-area.x, -area.y);
      context.translate(
        (sideways ? image.naturalHeight : image.naturalWidth) / 2,
        (sideways ? image.naturalWidth : image.naturalHeight) / 2,
      );
      context.rotate((rotation * Math.PI) / 180);
      context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Your browser could not prepare the image.'));

            return;
          }

          resolve(new File([blob], 'image.webp', { type: blob.type }));
        },
        'image/webp',
        0.9,
      );
    };
    image.onerror = () => reject(new Error('This image could not be opened.'));
    image.src = imageUrl;
  });
}

type ImageCropDialogProps = {
  image: string | null;
  title: string;
  /** Photos fill a circle; logos fit whole inside a square. */
  variant: 'avatar' | 'logo';
  isUploading: boolean;
  onOpenChange: (open: boolean) => void;
  /** Rejects when the upload fails; the dialog shows why and stays open. */
  onCrop: (file: File) => Promise<void>;
};

const MAX_ZOOM = 3;

/** Lets people pan, zoom and rotate their image before saving the exact visible crop. */
export function ImageCropDialog({
  image,
  title,
  variant,
  isUploading,
  onOpenChange,
  onCrop,
}: ImageCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });

  const [zoom, setZoom] = useState(1);

  const [fitZoom, setFitZoom] = useState(1);

  const [rotation, setRotation] = useState(0);

  const [area, setArea] = useState<Area | null>(null);

  const [cropError, setCropError] = useState<string | null>(null);

  const changeZoom = (next: number) => setZoom(Math.min(MAX_ZOOM, Math.max(fitZoom, next)));

  const rotate = (degrees: number) => setRotation((value) => (value + degrees + 360) % 360);

  const reset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(fitZoom);
    setRotation(0);
  };

  const save = async () => {
    if (!image || !area) {
      return;
    }

    setCropError(null);

    try {
      await onCrop(await cropToFile(image, area, rotation));
    } catch (cause) {
      setCropError(getErrorMessage(cause, "Couldn't upload this image. Try again."));
    }
  };

  return (
    <Dialog open={Boolean(image)} onOpenChange={onOpenChange}>
      <DialogContent showClose={!isUploading}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Drag to position the image, then zoom to fit.</DialogDescription>
        </DialogHeader>
        <div className="bg-muted relative h-64 overflow-hidden rounded-lg sm:h-80">
          {image && (
            <Cropper
              image={image}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              minZoom={fitZoom}
              maxZoom={MAX_ZOOM}
              aspect={1}
              cropShape={variant === 'avatar' ? 'round' : 'rect'}
              restrictPosition={variant === 'avatar'}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_area, croppedArea) => setArea(croppedArea)}
              onMediaLoaded={({ naturalWidth, naturalHeight }) => {
                if (variant === 'logo') {
                  const fit = Math.min(naturalWidth, naturalHeight) / Math.max(naturalWidth, naturalHeight);

                  setFitZoom(fit);
                  setZoom(fit);
                }
              }}
            />
          )}
        </div>
        {/* Moving a control is not typing, so closing shouldn't ask to discard it. */}
        <div className="flex items-center gap-1" onInput={(event) => event.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isUploading}
            aria-label="Zoom out"
            onClick={() => changeZoom(zoom - 0.1)}
          >
            <MagnifyingGlassMinusIcon aria-hidden="true" />
          </Button>
          <input
            type="range"
            min={fitZoom}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={isUploading}
            aria-label="Zoom"
            onChange={(event) => changeZoom(Number(event.target.value))}
            className="accent-primary min-w-0 flex-1"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isUploading}
            aria-label="Zoom in"
            onClick={() => changeZoom(zoom + 0.1)}
          >
            <MagnifyingGlassPlusIcon aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isUploading}
            aria-label="Rotate left"
            onClick={() => rotate(-90)}
          >
            <ArrowCounterClockwiseIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isUploading}
            aria-label="Rotate right"
            onClick={() => rotate(90)}
          >
            <ArrowClockwiseIcon aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={isUploading} onClick={reset}>
            Reset
          </Button>
        </div>
        {cropError && (
          <p role="alert" className="text-destructive text-sm">
            {cropError}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={isUploading} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!area} loading={isUploading} onClick={() => void save()}>
            Save image
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
