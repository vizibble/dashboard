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

function cropToFile(imageUrl: string, area: Area): Promise<File> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');

      const scale = Math.min(1, 1600 / Math.max(area.width, area.height));

      canvas.width = Math.round(area.width * scale);
      canvas.height = Math.round(area.height * scale);
      const context = canvas.getContext('2d');

      if (!context) {
        reject(new Error('Your browser could not prepare the image.'));

        return;
      }

      context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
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
  aspect: number;
  isUploading: boolean;
  onOpenChange: (open: boolean) => void;
  onCrop: (file: File) => Promise<boolean>;
};

/** Lets people pan and zoom their photo before saving the exact visible crop. */
export function ImageCropDialog({
  image,
  title,
  aspect,
  isUploading,
  onOpenChange,
  onCrop,
}: ImageCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });

  const [zoom, setZoom] = useState(1);

  const [area, setArea] = useState<Area | null>(null);

  const [cropError, setCropError] = useState<string | null>(null);

  const save = async () => {
    if (!image || !area) {
      return;
    }

    setCropError(null);

    try {
      const file = await cropToFile(image, area);

      if (await onCrop(file)) {
        onOpenChange(false);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      }
    } catch (cause) {
      setCropError(getErrorMessage(cause, 'The image could not be prepared.'));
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
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_area, croppedArea) => setArea(croppedArea)}
            />
          )}
        </div>
        <label className="text-muted-foreground flex items-center gap-3 text-sm">
          <span>Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            disabled={isUploading}
            aria-label="Zoom image"
            onChange={(event) => setZoom(Number(event.target.value))}
            className="accent-primary min-w-0 flex-1"
          />
        </label>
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
