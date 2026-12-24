import { ImageIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { ImageCropDialog } from '@/app/shared/components/media/image-crop-dialog';
import { Button } from '@/app/shared/components/ui/button';
import { api } from '@/app/shared/utils/api/api-request';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { cn } from '@/app/shared/utils/cn';
import type { UploadedImage } from '@vizibble/shared/media';
import { uploadedImageSchema } from '@vizibble/shared/media';

type ImageUploadProps = {
  label: string;
  description: string;
  imageUrl: string | null;
  uploadPath: string;
  variant: 'avatar' | 'logo';
  disabled?: boolean;
  onUploaded?: (image: UploadedImage) => Promise<void> | void;
  onRemove: () => Promise<void>;
};

const MAX_FILE_SIZE = 8 * 1024 * 1024;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Selects, crops and uploads one image; the server creates web and email-optimised variants. */
export function ImageUpload({
  label,
  description,
  imageUrl,
  uploadPath,
  variant,
  disabled = false,
  onUploaded,
  onRemove,
}: ImageUploadProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  const [source, setSource] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);

  const [isDragging, setIsDragging] = useState(false);

  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const [isRemoving, setIsRemoving] = useState(false);

  const shape = variant === 'avatar' ? 'rounded-full' : 'rounded-lg';

  const remove = async () => {
    setIsRemoving(true);
    setError(null);

    try {
      await onRemove();
    } catch (cause) {
      setError(getErrorMessage(cause, "Couldn't remove this image. Try again."));
    } finally {
      setIsRemoving(false);
      setConfirmingRemove(false);
    }
  };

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
    } finally {
      setIsUploading(false);
    }
  };

  // The dialogs sit outside the drop area, or a file dropped on them would reach it.
  return (
    <>
      <div
        className={cn(
          'flex flex-wrap items-center gap-4 rounded-xl outline-2 outline-offset-4 outline-transparent outline-dashed',
          isDragging && 'outline-primary',
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(!disabled);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setIsDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          if (!disabled) {
            selectImage(event.dataTransfer.files[0]);
          }
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`Current ${label.toLowerCase()}`}
            className={cn(
              'bg-muted size-20 shrink-0 border',
              shape,
              variant === 'logo' ? 'object-contain' : 'object-cover',
            )}
          />
        ) : (
          <span
            className={cn(
              'bg-muted text-muted-foreground flex size-20 shrink-0 items-center justify-center border',
              shape,
            )}
          >
            <ImageIcon aria-hidden="true" className="size-6" />
          </span>
        )}
        <div className="flex min-w-0 flex-col items-start gap-1">
          <div className="flex flex-wrap gap-2">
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
            {imageUrl && !disabled && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingRemove(true)}>
                Remove
              </Button>
            )}
          </div>
          <p className="text-muted-foreground text-xs">{description}</p>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            className="sr-only"
            tabIndex={-1}
            disabled={disabled}
            aria-label={`Choose ${label.toLowerCase()}`}
            onChange={(event) => {
              selectImage(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        </div>
      </div>
      <ImageCropDialog
        key={source}
        image={source}
        title={`Adjust ${label.toLowerCase()}`}
        variant={variant}
        isUploading={isUploading}
        onOpenChange={(open) => {
          if (!open && !isUploading) {
            setSource(null);
          }
        }}
        onCrop={uploadCrop}
      />
      <ConfirmDialog
        open={confirmingRemove}
        onClose={() => setConfirmingRemove(false)}
        onConfirm={() => void remove()}
        title={`Remove ${label.toLowerCase()}?`}
        description="The image is deleted."
        confirmLabel="Remove"
        destructive
        isPending={isRemoving}
      />
    </>
  );
}
