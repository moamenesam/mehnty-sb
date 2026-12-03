/* Mehnty app - photos in Supabase Storage (private bucket) + signed URLs for display */

import { sb, BUCKET } from './lib/sb';

export interface Photo {
  id: string;
  dataUrl: string;
  w?: number;
  h?: number;
  bytes?: number;
}

const paths: Record<string, string> = {};
const signed: Record<string, { url: string; at: number }> = {};

export function setPhotoPaths(map: Record<string, string>) {
  Object.keys(map).forEach((k) => {
    paths[k] = map[k];
  });
}

export function pathOf(id: string): string | undefined {
  return paths[id];
}

export function newPhotoId(): string {
  return 'ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* Compress in the browser before upload: max 1280px, JPEG. */
export function compressImage(file: File): Promise<{ dataUrl: string; w: number; h: number; bytes: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const max = 1280;
        let w = img.width;
        let h = img.height;
        if (w > max || h > max) {
          const r = Math.min(max / w, max / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const bytes = Math.round((dataUrl.length - 'data:image/jpeg;base64,'.length) * 0.75);
        resolve({ dataUrl, w, h, bytes });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/* Upload one photo and return its storage path. */
export async function uploadPhoto(dataUrl: string, folder: string, kind: string): Promise<string> {
  const blob = dataUrlToBlob(dataUrl);
  const path = `${folder}/${kind}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function signedUrl(path: string): Promise<string> {
  const now = Date.now();
  const hit = signed[path];
  if (hit && now - hit.at < 3000 * 1000) return hit.url;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data) return '';
  signed[path] = { url: data.signedUrl, at: now };
  return data.signedUrl;
}

export async function getPhotos(ids: string[]): Promise<Photo[]> {
  const out: Photo[] = [];
  for (const id of ids) {
    const path = paths[id];
    if (!path) continue;
    try {
      const url = await signedUrl(path);
      if (url) out.push({ id, dataUrl: url });
    } catch (e) {
      /* skip a missing photo */
    }
  }
  return out;
}
