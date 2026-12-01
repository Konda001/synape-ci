import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { resolveAssetUrl } from './assetUrl';

export interface ProcessedPortraitResult {
  dataUrl: string;
  usedAiSegmentation: boolean;
  personCoveragePct: number;
}

const TARGET_WIDTH = 300;
const TARGET_HEIGHT = 360;
const MAX_DATA_URL_LENGTH = 95000;

let segmenterPromise: Promise<ImageSegmenter> | null = null;
let activeInfoFilterCount = 0;
let originalConsoleError: typeof console.error | null = null;

function enterTfliteInfoFilter() {
  if (activeInfoFilterCount === 0) {
    originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      const first = typeof args[0] === 'string' ? args[0] : '';
      if (
        first.startsWith('INFO: Created TensorFlow Lite') ||
        first.includes('TensorFlow Lite XNNPACK delegate')
      ) {
        return;
      }
      originalConsoleError?.apply(console, args);
    };
  }
  activeInfoFilterCount++;
}

function exitTfliteInfoFilter() {
  activeInfoFilterCount = Math.max(0, activeInfoFilterCount - 1);
  if (activeInfoFilterCount === 0 && originalConsoleError) {
    console.error = originalConsoleError;
    originalConsoleError = null;
  }
}

async function getPortraitSegmenter(): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      enterTfliteInfoFilter();
      try {
        const wasmUrl = new URL(resolveAssetUrl('/mediapipe/wasm'), window.location.href).href;
        const modelUrl = new URL(
          resolveAssetUrl('/mediapipe/selfie_segmenter.tflite'),
          window.location.href,
        ).href;

        const vision = await FilesetResolver.forVisionTasks(wasmUrl);
        return await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelUrl,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } finally {
        exitTfliteInfoFilter();
      }
    })().catch((err) => {
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de charger l'image sélectionnée."));
    img.src = src;
  });
}

function drawToWorkingCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  mirrorHorizontal = false,
): HTMLCanvasElement {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  if (!srcW || !srcH) {
    throw new Error("Dimensions de l'image ou de la caméra invalides.");
  }

  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (mirrorHorizontal) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

/**
 * Fallback foreground estimator if WebAssembly segmentation is unavailable.
 * Compares pixel color against outer border background colors with a portrait oval prior.
 */
function estimateFallbackMask(canvas: HTMLCanvasElement): Float32Array {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, w, h).data;
  const mask = new Float32Array(w * h);

  // Sample border pixels (top, left, right edges) to estimate background color
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let samples = 0;
  for (let x = 0; x < w; x += 2) {
    for (const y of [2, 6, Math.round(h * 0.12)]) {
      const idx = (y * w + x) * 4;
      bgR += imgData[idx];
      bgG += imgData[idx + 1];
      bgB += imgData[idx + 2];
      samples++;
    }
  }
  for (let y = 0; y < Math.round(h * 0.7); y += 2) {
    for (const x of [2, w - 3]) {
      const idx = (y * w + x) * 4;
      bgR += imgData[idx];
      bgG += imgData[idx + 1];
      bgB += imgData[idx + 2];
      samples++;
    }
  }
  bgR /= Math.max(1, samples);
  bgG /= Math.max(1, samples);
  bgB /= Math.max(1, samples);

  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.54) / 0.44;
    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) / 0.36;
      const radialDist = Math.sqrt(nx * nx + ny * ny);
      const idx = (y * w + x) * 4;
      const dr = imgData[idx] - bgR;
      const dg = imgData[idx + 1] - bgG;
      const db = imgData[idx + 2] - bgB;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      // Combine portrait oval prior with color contrast against border
      const prior = radialDist < 0.72 ? 1 : radialDist > 1.28 ? 0 : 1 - (radialDist - 0.72) / 0.56;
      const diffScore = Math.min(1, Math.max(0, (colorDist - 24) / 48));
      const combined = prior * 0.65 + diffScore * 0.55;
      mask[y * w + x] = Math.min(1, Math.max(0, (combined - 0.35) / 0.4));
    }
  }
  return mask;
}

function smoothMask(mask: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += mask[yy * w + xx];
          count++;
        }
      }
      const avg = sum / count;
      // Smoothstep curve for crisp subject & soft hair edges
      const t = Math.min(1, Math.max(0, (avg - 0.16) / 0.62));
      out[y * w + x] = t * t * (3 - 2 * t);
    }
  }
  return out;
}

function computePortraitCrop(
  mask: Float32Array,
  w: number,
  h: number,
): { sx: number; sy: number; sw: number; sh: number; coveragePct: number } {
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  let fgPixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] > 0.5) {
        fgPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const coveragePct = Math.round((fgPixels / (w * h)) * 100);
  const targetRatio = TARGET_WIDTH / TARGET_HEIGHT; // 5:6

  if (maxX <= minX || maxY <= minY || coveragePct < 3) {
    // Center cover crop fallback
    const srcRatio = w / h;
    if (srcRatio > targetRatio) {
      const sw = h * targetRatio;
      return { sx: (w - sw) / 2, sy: 0, sw, sh: h, coveragePct };
    }
    const sh = w / targetRatio;
    return { sx: 0, sy: Math.max(0, (h - sh) * 0.25), sw: w, sh, coveragePct };
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const cx = (minX + maxX) / 2;

  // Frame head & upper torso cleanly with breathing room above the head
  const desiredH = Math.min(h, Math.max(boxH * 1.18, boxW / targetRatio));
  const desiredW = desiredH * targetRatio;

  const sw = Math.min(w, desiredW);
  const sh = sw / targetRatio;

  let sx = cx - sw / 2;
  sx = Math.max(0, Math.min(w - sw, sx));

  const headMargin = sh * 0.08;
  let sy = minY - headMargin;
  sy = Math.max(0, Math.min(h - sh, sy));

  return { sx, sy, sw, sh, coveragePct };
}

export async function processPortraitWithLightGrayBg(
  source: File | Blob | HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  options?: { mirrorHorizontal?: boolean },
): Promise<ProcessedPortraitResult> {
  let objectUrlToRevoke: string | null = null;
  let visualSource: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

  try {
    if (source instanceof Blob) {
      objectUrlToRevoke = URL.createObjectURL(source);
      visualSource = await loadImageElement(objectUrlToRevoke);
    } else {
      visualSource = source;
    }

    const workCanvas = drawToWorkingCanvas(visualSource, Boolean(options?.mirrorHorizontal));
    const { width: w, height: h } = workCanvas;

    let rawMask: Float32Array | null = null;
    let usedAiSegmentation = false;

    try {
      const segmenter = await getPortraitSegmenter();
      enterTfliteInfoFilter();
      try {
        const result = segmenter.segment(workCanvas);
        const masks = result.confidenceMasks;
        if (masks && masks.length > 0) {
          const candidate = masks.length >= 2 ? masks[1] : masks[0];
          rawMask = new Float32Array(candidate.getAsFloat32Array());
          usedAiSegmentation = true;
        }
        result.close();
      } finally {
        exitTfliteInfoFilter();
      }
    } catch (err) {
      console.warn('Segmentation MediaPipe indisponible, bascule locale:', err);
    }

    const activeMask = smoothMask(rawMask || estimateFallbackMask(workCanvas), w, h);

    // Composite foreground person onto clean studio light-gray background (#E5E7EB)
    const compCanvas = document.createElement('canvas');
    compCanvas.width = w;
    compCanvas.height = h;
    const compCtx = compCanvas.getContext('2d')!;

    // Subtle studio light-gray backdrop (#EEF0F3 -> #DFE3E8)
    const bgGrad = compCtx.createRadialGradient(
      w * 0.5,
      h * 0.36,
      w * 0.1,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78,
    );
    bgGrad.addColorStop(0, '#F1F3F5');
    bgGrad.addColorStop(0.55, '#E5E7EB');
    bgGrad.addColorStop(1, '#D7DCE2');
    compCtx.fillStyle = bgGrad;
    compCtx.fillRect(0, 0, w, h);

    const srcCtx = workCanvas.getContext('2d')!;
    const srcPixels = srcCtx.getImageData(0, 0, w, h).data;
    const bgPixels = compCtx.getImageData(0, 0, w, h);
    const out = bgPixels.data;

    for (let i = 0; i < w * h; i++) {
      const a = activeMask[i];
      if (a <= 0.005) continue;
      const p = i * 4;
      const inv = 1 - a;
      out[p] = Math.round(srcPixels[p] * a + out[p] * inv);
      out[p + 1] = Math.round(srcPixels[p + 1] * a + out[p + 1] * inv);
      out[p + 2] = Math.round(srcPixels[p + 2] * a + out[p + 2] * inv);
      out[p + 3] = 255;
    }
    compCtx.putImageData(bgPixels, 0, 0);

    // Crop intelligently around detected person to exact 300x360 ID badge proportions
    const crop = computePortraitCrop(activeMask, w, h);
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = TARGET_WIDTH;
    finalCanvas.height = TARGET_HEIGHT;
    const finalCtx = finalCanvas.getContext('2d')!;
    finalCtx.imageSmoothingEnabled = true;
    finalCtx.imageSmoothingQuality = 'high';
    finalCtx.drawImage(
      compCanvas,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      TARGET_WIDTH,
      TARGET_HEIGHT,
    );

    let quality = 0.84;
    let dataUrl = finalCanvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > MAX_DATA_URL_LENGTH && quality > 0.45) {
      quality -= 0.08;
      dataUrl = finalCanvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      const compactCanvas = document.createElement('canvas');
      compactCanvas.width = 240;
      compactCanvas.height = 288;
      const compactCtx = compactCanvas.getContext('2d')!;
      compactCtx.imageSmoothingEnabled = true;
      compactCtx.imageSmoothingQuality = 'high';
      compactCtx.drawImage(finalCanvas, 0, 0, 240, 288);
      let compactQuality = 0.72;
      dataUrl = compactCanvas.toDataURL('image/jpeg', compactQuality);
      while (dataUrl.length > MAX_DATA_URL_LENGTH && compactQuality > 0.35) {
        compactQuality -= 0.08;
        dataUrl = compactCanvas.toDataURL('image/jpeg', compactQuality);
      }
    }

    return {
      dataUrl,
      usedAiSegmentation,
      personCoveragePct: crop.coveragePct,
    };
  } finally {
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
    }
  }
}
