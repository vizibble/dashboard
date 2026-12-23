import { ImageIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

import { ImageCropDialog } from '@/app/shared/components/media/image-crop-dialog';
import { Button } from '@/app/shared/components/ui/button';
import { api } from '@/app/shared/utils/api/api-request';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import type { UploadedImage } from '@vizibble/shared/media';
import { uploadedImageSchema } from '@vizibble/shared/media';

type ImageUploadProps = {
  label: string;
  description: string;
  imageUrl: string | null;
  uploadPath: string;
  aspect: number;
  disabled?: boolean;
  onUploaded?: (image: UploadedImage) => Promise<void> | void;
};

const MAX_FILE_SIZE = 8 * 1024 * 1024;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Selects, crops and uploads one image; the server creates web and email-optimised variants. */
export function ImageUpload({
  label,
  description,
  imageUrl,
  uploadPath,
  aspect,
  disabled = false,
  onUploaded,
}: ImageUploadProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  const [source, setSource] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!source) {
      return;
    }

    return () => URL.revokeObjectURL(source);
  }, [source]);

  const selectImage = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP image.');

      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('Images must be 8 MB or smaller.');

      return;
    }

    setError(null);
    setSource(URL.createObjectURL(file));
  };

  const uploadCrop = async (file: File) => {
    setIsUploading(true);
    setError(null);

    try {
      const formData = new FormData();

      formData.append('image', file);
      const uploaded = await api.post(uploadPath, formData, uploadedImageSchema);

      await onUploaded?.(uploaded);
      setSource(null);

      return true;
    } catch (cause) {
      setError(getErrorMessage(cause, "Couldn't upload this image. Try again."));

      return false;
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      {imageUrl ? (
        <img src={imageUrl} alt="" className="bg-muted size-16 shrink-0 rounded-lg border object-cover" />
      ) : (
        <span className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-lg border">
          <ImageIcon aria-hidden="true" className="size-6" />
        </span>
      )}
      <div className="flex min-w-0 flex-col items-start gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
        >
          <UploadSimpleIcon aria-hidden="true" />
          {imageUrl ? 'Change image' : `Upload ${label.toLowerCase()}`}
        </Button>
        <p className="text-muted-foreground text-xs">{description}</p>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          className="sr-only"
          disabled={disabled}
          aria-label={`Choose ${label.toLowerCase()}`}
          onChange={(event) => {
            selectImage(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <ImageCropDialog
        key={source}
        image={source}
        title={`Adjust ${label.toLowerCase()}`}
        aspect={aspect}
        isUploading={isUploading}
        onOpenChange={(open) => {
          if (!open && !isUploading) {
            setSource(null);
          }
        }}
        onCrop={uploadCrop}
      />
    </div>
  );
}
