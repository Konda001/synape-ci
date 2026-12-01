import { MAX_FIRESTORE_PHOTO_LENGTH } from './memberFirebaseHelpers';

const MAX_SIG_WIDTH = 420;
const MAX_SIG_HEIGHT = 160;
const SAFE_DATA_URL_MAX_LEN = Math.min(MAX_FIRESTORE_PHOTO_LENGTH - 2000, 115000);

function loadFileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire le fichier image sélectionné."));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(new Error("Le fichier sélectionné n'est pas une image valide (PNG, JPG ou WebP)."));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function fitDimensions(srcW: number, srcH: number, maxW: number, maxH: number) {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const ratio = Math.min(maxW / safeW, maxH / safeH, 1);
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

function encodeCanvasBounded(canvas: HTMLCanvasElement): string {
  let current = canvas;
  for (let attempt = 0; attempt < 4; attempt++) {
    const pngUrl = current.toDataURL('image/png');
    if (pngUrl.length <= SAFE_DATA_URL_MAX_LEN) {
      return pngUrl;
    }
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = Math.max(80, Math.round(current.width * 0.78));
    nextCanvas.height = Math.max(36, Math.round(current.height * 0.78));
    const nctx = nextCanvas.getContext('2d');
    if (!nctx) break;
    nctx.drawImage(current, 0, 0, nextCanvas.width, nextCanvas.height);
    current = nextCanvas;
  }
  return current.toDataURL('image/png').slice(0, MAX_FIRESTORE_PHOTO_LENGTH);
}

/**
 * Crops the tight bounding box around non-transparent strokes on a signature canvas
 * and returns a clean transparent PNG Data URL bounded for Firestore.
 */
export function trimCanvasSignature(sourceCanvas: HTMLCanvasElement): string {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w === 0 || h === 0) return '';

  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.getImageData(0, 0, w, h);
  const { data } = imgData;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 14) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return '';
  }

  const pad = 10;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

  const fitted = fitDimensions(cropW, cropH, MAX_SIG_WIDTH, MAX_SIG_HEIGHT);
  const out = document.createElement('canvas');
  out.width = fitted.width;
  out.height = fitted.height;

  const outCtx = out.getContext('2d');
  if (!outCtx) return '';
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, fitted.width, fitted.height);

  return encodeCanvasBounded(out);
}

/**
 * Processes an uploaded signature photo/scan:
 * - Removes bright/neutral paper backgrounds so the signature sits cleanly on the card
 * - Boosts ink stroke contrast
 * - Crops tightly around the signature and exports a compact transparent PNG Data URL
 */
export async function processUploadedSignatureImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image (PNG, JPG ou WebP).');
  }

  const img = await loadFileToImage(file);
  const workFit = fitDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, 720, 320);

  const work = document.createElement('canvas');
  work.width = workFit.width;
  work.height = workFit.height;
  const ctx = work.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible d'initialiser le traitement graphique de la signature.");
  }

  ctx.drawImage(img, 0, 0, work.width, work.height);
  const imgData = ctx.getImageData(0, 0, work.width, work.height);
  const px = imgData.data;

  // Estimate average paper luminance from outer corners/borders to adapt to slightly shaded photos
  let borderSum = 0;
  let borderCount = 0;
  let transparentCount = 0;
  const totalPixels = work.width * work.height;

  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 40) transparentCount++;
  }
  const alreadyHasAlpha = transparentCount > totalPixels * 0.15;

  if (!alreadyHasAlpha) {
    for (let x = 0; x < work.width; x += Math.max(1, Math.floor(work.width / 24))) {
      for (const y of [2, Math.max(2, work.height - 3)]) {
        const idx = (y * work.width + x) * 4;
        const lum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        borderSum += lum;
        borderCount++;
      }
    }
    const avgPaperLum = borderCount > 0 ? borderSum / borderCount : 230;
    const whiteThreshold = Math.max(150, Math.min(228, avgPaperLum - 26));
    const softStart = whiteThreshold - 28;

    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const a = px[i + 3];
      if (a < 20) {
        px[i + 3] = 0;
        continue;
      }

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Remove bright/neutral paper background while keeping colored ink (e.g. blue ballpoint pen)
      if (lum >= whiteThreshold && chroma < 55) {
        px[i + 3] = 0;
      } else if (lum > softStart && chroma < 42) {
        const t = (whiteThreshold - lum) / Math.max(1, whiteThreshold - softStart);
        px[i + 3] = Math.round(Math.max(0, Math.min(1, t)) * a);
      } else {
        // Deepen ink strokes slightly for crisp printing on CR80 card
        px[i] = Math.max(0, Math.round(r * 0.82));
        px[i + 1] = Math.max(0, Math.round(g * 0.82));
        px[i + 2] = Math.max(0, Math.round(b * 0.88));
        px[i + 3] = Math.min(255, Math.round(a * 1.15));
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const trimmed = trimCanvasSignature(work);
  if (!trimmed) {
    throw new Error(
      "Aucune signature lisible détectée sur l'image. Essayez une signature nette sur fond blanc ou tracez-la directement à l'écran.",
    );
  }
  return trimmed;
}
