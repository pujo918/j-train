'use client';

import { createClient, isSupabaseConfigured } from './client';

export const SUBMISSIONS_BUCKET = 'submissions';
export const STORAGE_PREFIX = 'storage://submissions/';

/**
 * Compress an image (File or data URL) into a crisp JPEG Blob (max 1280px, ~120-250KB)
 * so phone camera photos upload quickly and stay well under the 5MB bucket limit.
 */
export async function compressImageToJpeg(
  input: File | string,
  maxDim = 1280,
  quality = 0.82
): Promise<{ blob: Blob; dataUrl: string }> {
  const srcUrl = typeof input === 'string' ? input : await blobToDataUrl(input);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, dataUrl });
          } else {
            reject(new Error('Failed to encode JPEG blob'));
          }
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => reject(new Error('Failed to load image for compression'));
    img.src = srcUrl;
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Upload student photo or audio Blob to private Supabase Storage bucket `submissions`
 * under `{auth.uid()}/{category}-{timestamp}.{ext}`.
 * Returns a persistent `storage://submissions/...` reference for DB storage,
 * plus an immediate `previewUrl` (signed URL or data URL fallback).
 */
export async function uploadSubmissionMedia(params: {
  blob: Blob;
  category: 'shodou' | 'seiyu' | 'rodoku';
  ext: string;
  contentType: string;
}): Promise<{ persistedUrl: string; displayUrl: string }> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const cleanExt = params.ext.replace(/^\./, '').toLowerCase();
        const objectPath = `${user.id}/${params.category}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}.${cleanExt}`;

        const { error: uploadErr } = await supabase.storage
          .from(SUBMISSIONS_BUCKET)
          .upload(objectPath, params.blob, {
            contentType: params.contentType,
            upsert: true,
          });

        if (!uploadErr) {
          const { data: signed } = await supabase.storage
            .from(SUBMISSIONS_BUCKET)
            .createSignedUrl(objectPath, 3600);

          const persistedUrl = `${STORAGE_PREFIX}${objectPath}`;
          return {
            persistedUrl,
            displayUrl: signed?.signedUrl || persistedUrl,
          };
        } else {
          console.warn('Supabase storage upload failed, falling back to data URL:', uploadErr.message);
        }
      }
    } catch (err) {
      console.warn('Supabase storage upload error, falling back to data URL:', err);
    }
  }

  // Fallback for offline/demo mode or small files
  const dataUrl = await blobToDataUrl(params.blob);
  return { persistedUrl: dataUrl, displayUrl: dataUrl };
}

/**
 * Batch-resolve `storage://submissions/...` references into 1-hour signed HTTPS URLs
 * for authenticated Sensei or the owning student.
 */
export async function resolveSubmissionMediaUrls<
  T extends { image_data_url?: string | null; audio_data_url?: string | null }
>(items: T[]): Promise<T[]> {
  if (!isSupabaseConfigured() || items.length === 0) return items;

  const pathsSet = new Set<string>();
  for (const item of items) {
    if (item.image_data_url?.startsWith(STORAGE_PREFIX)) {
      pathsSet.add(item.image_data_url.slice(STORAGE_PREFIX.length));
    }
    if (item.audio_data_url?.startsWith(STORAGE_PREFIX)) {
      pathsSet.add(item.audio_data_url.slice(STORAGE_PREFIX.length));
    }
  }

  if (pathsSet.size === 0) return items;

  try {
    const supabase = createClient();
    const paths = Array.from(pathsSet);
    const { data, error } = await supabase.storage
      .from(SUBMISSIONS_BUCKET)
      .createSignedUrls(paths, 3600);

    if (error || !data) {
      console.warn('Failed to create signed URLs for submissions:', error?.message);
      return items;
    }

    const signedMap = new Map<string, string>();
    data.forEach((entry, idx) => {
      const p = entry.path || paths[idx];
      if (p && entry.signedUrl) {
        signedMap.set(`${STORAGE_PREFIX}${p}`, entry.signedUrl);
      }
    });

    return items.map((item) => ({
      ...item,
      image_data_url:
        item.image_data_url && signedMap.has(item.image_data_url)
          ? signedMap.get(item.image_data_url)!
          : item.image_data_url,
      audio_data_url:
        item.audio_data_url && signedMap.has(item.audio_data_url)
          ? signedMap.get(item.audio_data_url)!
          : item.audio_data_url,
    }));
  } catch (err) {
    console.warn('Error resolving signed submission URLs:', err);
    return items;
  }
}
