import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { env } from '@/lib/config/env';
import { ApiError } from '@/lib/core/http';

const MAX_IMAGE_PIXELS = 40_000_000;

export const LOCAL_IMAGE_STORAGE_DIR = fileURLToPath(new URL('../../../uploads/', import.meta.url));

let client: S3Client | undefined;

function storageConfig() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL } = env;

  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME || !R2_PUBLIC_URL) {
    throw new ApiError(503, 'Image storage is not configured. Contact your administrator.');
  }

  let publicUrl: URL;

  try {
    publicUrl = new URL(R2_PUBLIC_URL);
  } catch {
    throw new ApiError(503, 'Image storage must use a valid HTTPS public URL.');
  }

  if (
    publicUrl.protocol !== 'https:' ||
    publicUrl.username ||
    publicUrl.password ||
    publicUrl.search ||
    publicUrl.hash
  ) {
    throw new ApiError(503, 'Image storage must use a valid HTTPS public URL.');
  }

  return {
    accountId: R2_ACCOUNT_ID,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    bucket: R2_BUCKET_NAME,
    publicUrl: publicUrl.toString().replace(/\/+$/, ''),
  };
}

function s3Client(config: ReturnType<typeof storageConfig>) {
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  return client;
}

function publicObjectUrl(baseUrl: string, key: string) {
  return `${baseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

async function storeLocally(key: string, webp: Buffer, jpeg: Buffer) {
  const webpPath = join(LOCAL_IMAGE_STORAGE_DIR, `${key}.webp`);

  const jpegPath = join(LOCAL_IMAGE_STORAGE_DIR, `${key}.jpg`);

  await mkdir(dirname(webpPath), { recursive: true });

  await Promise.all([writeFile(webpPath, webp), writeFile(jpegPath, jpeg)]).catch(async (error: unknown) => {
    await Promise.allSettled([unlink(webpPath), unlink(jpegPath)]);
    throw error;
  });

  const publicUrl = `${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/uploads`;

  return {
    url: publicObjectUrl(publicUrl, `${key}.webp`),
    emailUrl: publicObjectUrl(publicUrl, `${key}.jpg`),
  };
}

export async function uploadImage(
  buffer: Buffer,
  prefix: 'avatars' | 'organisation-logos' | 'report-images',
) {
  const config = env.IMAGE_STORAGE_DRIVER === 'r2' ? storageConfig() : undefined;

  const source = sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false }).rotate();

  let metadata: sharp.Metadata;

  try {
    metadata = await source.metadata();
  } catch {
    throw new ApiError(400, 'This image could not be decoded or is too large.');
  }

  if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format)) {
    throw new ApiError(400, 'Choose a JPEG, PNG or WebP image.');
  }
  if (!metadata.width || !metadata.height) {
    throw new ApiError(400, 'The image could not be decoded.');
  }

  const resized = sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false })
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });

  let webp: Buffer;

  let jpeg: Buffer;

  try {
    [webp, jpeg] = await Promise.all([
      resized.clone().webp({ quality: 82, effort: 4 }).toBuffer(),
      resized.clone().flatten({ background: '#ffffff' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer(),
    ]);
  } catch {
    throw new ApiError(400, 'This image could not be processed. Try another image.');
  }

  const key = `${prefix}/${crypto.randomUUID()}`;

  if (env.IMAGE_STORAGE_DRIVER === 'local') {
    return storeLocally(key, webp, jpeg);
  }

  if (!config) {
    throw new Error('R2 image storage configuration is unavailable.');
  }

  const store = s3Client(config);

  await Promise.all([
    store.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: `${key}.webp`,
        Body: webp,
        ContentLength: webp.length,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    ),
    store.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: `${key}.jpg`,
        Body: jpeg,
        ContentLength: jpeg.length,
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    ),
  ]).catch(async (error: unknown) => {
    await Promise.allSettled(
      [`${key}.webp`, `${key}.jpg`].map((objectKey) =>
        store.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: objectKey })),
      ),
    );
    throw error;
  });

  return {
    url: publicObjectUrl(config.publicUrl, `${key}.webp`),
    emailUrl: publicObjectUrl(config.publicUrl, `${key}.jpg`),
  };
}
