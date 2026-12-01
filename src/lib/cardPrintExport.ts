import QRCode from 'qrcode';
import { resolveAssetUrl } from './assetUrl';
import { OFFICIAL_LOGO_URL } from '../components/ui/SynapeciCrest';
import { CardPreviewData, CardTemplateId } from '../components/three/MemberCard3D';
import { drawOfficialStampCanvas, drawSgSignatureCanvas } from './cardCanvasStamp';
import {
  resolveCardSignatureDate,
  resolveSecretaryGeneralName,
  resolveStampModel,
} from '../types/synapeci';

const CARD_W = 1011; // 85.6mm at 300 DPI
const CARD_H = 638; // 53.98mm at 300 DPI

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function setCanvasLetterSpacing(ctx: CanvasRenderingContext2D, spacing: string) {
  const extended = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in extended) {
    extended.letterSpacing = spacing;
  }
}

function drawElasticText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontStylePrefix: string,
  baseSizePx: number,
  fontFamily: string,
  align: 'left' | 'right' | 'center' = 'left',
) {
  if (!text || maxWidth <= 0) return;
  ctx.save();
  ctx.textAlign = align;
  setCanvasLetterSpacing(ctx, '0px');
  ctx.font = `${fontStylePrefix} ${baseSizePx}px ${fontFamily}`;

  const naturalWidth = ctx.measureText(text).width;
  if (naturalWidth <= 0) {
    ctx.restore();
    return;
  }

  if (naturalWidth > maxWidth) {
    // Long text: bring characters closer together, then compress horizontally without clipping
    const excess = naturalWidth - maxWidth;
    const charGaps = Math.max(1, text.length - 1);
    const lsPx = Math.max(-baseSizePx * 0.048, -((excess / charGaps) * 0.55));
    setCanvasLetterSpacing(ctx, `${lsPx.toFixed(2)}px`);
    const afterLsWidth = ctx.measureText(text).width;

    if (afterLsWidth <= maxWidth) {
      ctx.fillText(text, x, y);
    } else {
      const neededScale = maxWidth / afterLsWidth;
      if (neededScale >= 0.75) {
        ctx.translate(x, y);
        ctx.scale(neededScale, 1);
        ctx.fillText(text, 0, 0);
      } else {
        const fontScale = Math.max(0.72, neededScale / 0.76);
        const scaledSize = baseSizePx * fontScale;
        ctx.font = `${fontStylePrefix} ${scaledSize.toFixed(1)}px ${fontFamily}`;
        const afterFontWidth = ctx.measureText(text).width;
        const finalScale = Math.min(1, maxWidth / Math.max(1, afterFontWidth));
        ctx.translate(x, y);
        ctx.scale(finalScale, 1);
        ctx.fillText(text, 0, 0);
      }
    }
  } else {
    // Short text: expand character spacing & gentle horizontal stretch to occupy free space
    const slack = maxWidth - naturalWidth;
    const charGaps = Math.max(1, text.length - 1);
    const targetBonus = Math.min(slack * 0.72, naturalWidth * 0.48);
    const lsPx = Math.min(baseSizePx * 0.13, (targetBonus * 0.65) / charGaps);
    setCanvasLetterSpacing(ctx, `${lsPx.toFixed(2)}px`);
    const afterLsWidth = ctx.measureText(text).width;
    const remaining = Math.max(0, maxWidth - afterLsWidth);
    const maxScale = maxWidth / Math.max(1, afterLsWidth);
    const stretch = Math.min(
      maxScale,
      Math.min(1.08, 1 + (remaining * 0.25) / Math.max(1, afterLsWidth)),
    );
    ctx.translate(x, y);
    ctx.scale(Math.max(1, stretch), 1);
    ctx.fillText(text, 0, 0);
  }

  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawContainImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
) {
  const safeW = Math.max(1, img.naturalWidth || img.width);
  const safeH = Math.max(1, img.naturalHeight || img.height);
  const scale = Math.min(maxW / safeW, maxH / safeH);
  const drawW = safeW * scale;
  const drawH = safeH * scale;
  const dx = x + (maxW - drawW) / 2;
  const dy = y + (maxH - drawH);
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

async function renderFrontCanvas(
  data: CardPreviewData,
  template: CardTemplateId,
  logoImg: HTMLImageElement | null,
  photoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null,
  memberSigImg: HTMLImageElement | null,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  const isRevoked =
    data.cardStatus === 'revoquee' ||
    data.memberStatus === 'suspendu' ||
    data.memberStatus === 'radie';
  const isUnissued = !data.matricule || data.cardStatus === 'non_emise';

  drawRoundedRectPath(ctx, 0, 0, CARD_W, CARD_H, 32);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const sgName = resolveSecretaryGeneralName(data.secretaryGeneral);
  const stampModel = resolveStampModel(data.stampModel);
  const signatureDateFr = resolveCardSignatureDate(data.signatureDate ?? data.issuedAt);

  if (template === 'modele_2') {
    const displayDrena = data.section
      ? `${data.region.replace(/^District Autonome d'|^Région du |^Région de la |^Région des |^Région de /i, '')} (${data.section.replace(/^Section /i, '')})`
      : data.region;

    // Top Emerald Banner
    const topGrad = ctx.createLinearGradient(0, 0, CARD_W, 0);
    topGrad.addColorStop(0, '#065F2C');
    topGrad.addColorStop(0.5, '#0E7C3A');
    topGrad.addColorStop(1, '#0A6C32');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, CARD_W, 132);

    // Logo in header
    if (logoImg) {
      ctx.save();
      drawRoundedRectPath(ctx, 32, 18, 96, 96, 48);
      ctx.clip();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(32, 18, 96, 96);
      drawCoverImage(ctx, logoImg, 32, 18, 96, 96);
      ctx.restore();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 46px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SYNAPE-CI', 148, 66);
    ctx.fillStyle = '#ECFDF5';
    drawElasticText(
      ctx,
      "Syndicat National du Personnel de l'Enseignement Privé",
      148,
      104,
      830,
      '500',
      24,
      '"Plus Jakarta Sans", sans-serif',
    );

    // Background watermark
    if (logoImg) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      drawCoverImage(ctx, logoImg, CARD_W / 2 - 170, 200, 340, 340);
      ctx.restore();
    }

    // CARTE DE MEMBRE strip
    ctx.fillStyle = '#0B6E34';
    ctx.fillRect(0, 132, CARD_W, 54);
    ctx.fillStyle = '#DF5200';
    ctx.fillRect(0, 182, CARD_W, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CARTE DE MEMBRE', 38, 169);

    // Overlapping Right Portrait
    const px = 768;
    const py = 152;
    const pw = 212;
    const ph = 256;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, px - 6, py - 6, pw + 12, ph + 12, 12);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    drawRoundedRectPath(ctx, px, py, pw, ph, 8);
    ctx.clip();
    if (photoImg) {
      drawCoverImage(ctx, photoImg, px, py, pw, ph);
    } else {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(px, py, pw, ph);
    }
    if (isRevoked) {
      ctx.fillStyle = 'rgba(127,29,29,0.75)';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('RÉVOQUÉE', px + 36, py + ph / 2);
    }
    ctx.restore();

    // Orange N° ribbon
    const ribGrad = ctx.createLinearGradient(0, 0, 745, 0);
    ribGrad.addColorStop(0, '#DF5200');
    ribGrad.addColorStop(0.65, '#EA6A15');
    ribGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ribGrad;
    ctx.fillRect(0, 204, 745, 46);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 27px "JetBrains Mono", monospace';
    ctx.fillText('N° :', 36, 237);
    const numLabelW = ctx.measureText('N° :').width + 12;
    drawElasticText(
      ctx,
      isUnissued ? 'EN ATTENTE' : data.matricule,
      36 + numLabelW,
      237,
      695 - numLabelW,
      '700',
      27,
      '"JetBrains Mono", monospace',
    );

    // Rows
    const rows: [string, string, string][] = [
      ['Nom :', data.fullName, '#111827'],
      ['Fonction :', data.functionTitle, '#1E293B'],
      ['Établissement :', data.establishment, '#1E293B'],
      ['DRENA :', displayDrena, '#0E7C3A'],
    ];

    rows.forEach(([label, val, color], idx) => {
      const ry = 288 + idx * 43;
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#DF5200';
      ctx.fillText(label, 36, ry);
      const labelW = ctx.measureText(label).width + 12;
      ctx.fillStyle = color;
      drawElasticText(
        ctx,
        val,
        36 + labelW,
        ry,
        712 - labelW,
        idx === 0 ? '700' : '600',
        idx === 0 ? 26 : 25,
        '"Plus Jakarta Sans", sans-serif',
      );
      if (idx < 3) {
        ctx.strokeStyle = 'rgba(203,213,225,0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(36, ry + 12);
        ctx.lineTo(745, ry + 12);
        ctx.stroke();
      }
    });

    // Bottom QR + Signature du Membre (left/center)
    if (qrImg) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(36, 456, 118, 118);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 456, 118, 118);
      ctx.drawImage(qrImg, 42, 462, 106, 106);
    }

    if (memberSigImg) {
      ctx.save();
      drawContainImage(ctx, memberSigImg, 188, 444, 240, 56);
      ctx.restore();
    }

    ctx.fillStyle = '#111827';
    ctx.font = 'italic 600 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Signature du Membre', 186, 522);
    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(186, 533);
    ctx.lineTo(465, 533);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Titulaire', 186, 559);

    // Signature SG seule sous la photo + Tampon sur la signature passant légèrement sur la bordure bas de la photo + Nom complet SG rapproché en bas
    const stampCenterX = px + pw / 2;
    const isWideStamp = stampModel === 'tampon_2' || stampModel === 'tampon_4';
    const stampCenterY = isWideStamp ? 444 : 450;
    const stampSize = isWideStamp ? 122 : 114;
    const sgDateBaselineY = isWideStamp ? 514 : 526;
    const sgNameBaselineY = isWideStamp ? 540 : 552;

    drawSgSignatureCanvas(ctx, stampCenterX - 102, 420, 204, 68);
    drawOfficialStampCanvas(
      ctx,
      stampModel,
      stampCenterX,
      stampCenterY,
      stampSize,
      sgName,
      data.stampConfig,
    );

    ctx.fillStyle = '#334155';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`Le ${signatureDateFr}`, stampCenterX, sgDateBaselineY);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#111827';
    drawElasticText(
      ctx,
      sgName,
      stampCenterX,
      sgNameBaselineY,
      224,
      '700',
      22,
      '"Plus Jakarta Sans", sans-serif',
      'center',
    );

    // Bottom Legal Strip
    const botGrad = ctx.createLinearGradient(0, 0, CARD_W, 0);
    botGrad.addColorStop(0, '#07632E');
    botGrad.addColorStop(0.6, '#0E7C3A');
    botGrad.addColorStop(1, '#DF5200');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 584, CARD_W, 54);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 600 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Toute falsification expose à des poursuites.', CARD_W / 2, 620);
    ctx.textAlign = 'left';
    return canvas;
  }

  // Modèle 1 Recto (Institutionnel avec toutes les informations complètes du Modèle 2)
  const displayDrena = data.section
    ? `${data.region.replace(/^District Autonome d'|^Région du |^Région de la |^Région des |^Région de /i, '')} (${data.section.replace(/^Section /i, '')})`
    : data.region;

  // Top Charcoal Banner
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, CARD_W, 132);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(0, 130, CARD_W, 2);

  if (logoImg) {
    ctx.save();
    drawRoundedRectPath(ctx, 32, 18, 96, 96, 48);
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(32, 18, 96, 96);
    drawCoverImage(ctx, logoImg, 32, 18, 96, 96);
    ctx.restore();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 45px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SYNAPE-CI', 148, 66);
  ctx.fillStyle = '#CBD5E1';
  drawElasticText(
    ctx,
    "Syndicat National du Personnel de l'Enseignement Privé",
    148,
    104,
    720,
    '500',
    24,
    '"Plus Jakarta Sans", sans-serif',
  );

  // Ivorian Tricolor Flag Badge
  ctx.fillStyle = '#DF5200';
  ctx.fillRect(892, 40, 29, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(921, 40, 29, 52);
  ctx.fillStyle = '#0E7C3A';
  ctx.fillRect(950, 40, 29, 52);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(892, 40, 87, 52);

  // Subtle body gradient
  const bodyGrad = ctx.createLinearGradient(0, 132, 0, 584);
  bodyGrad.addColorStop(0, '#F8FAFC');
  bodyGrad.addColorStop(0.5, '#FFFFFF');
  bodyGrad.addColorStop(1, '#F1F5F9');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 132, CARD_W, 452);

  // Centered Watermark
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.15;
    drawCoverImage(ctx, logoImg, CARD_W / 2 - 170, 200, 340, 340);
    ctx.restore();
  }

  // CARTE DE MEMBRE Sub-strip
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 132, CARD_W, 54);
  ctx.fillStyle = '#DF5200';
  ctx.fillRect(0, 182, CARD_W, 5);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CARTE DE MEMBRE', 38, 169);

  // Right Overlapping Portrait
  const px = 768;
  const py = 152;
  const pw = 212;
  const ph = 256;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRectPath(ctx, px - 6, py - 6, pw + 12, ph + 12, 12);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  drawRoundedRectPath(ctx, px, py, pw, ph, 8);
  ctx.clip();
  if (photoImg) {
    drawCoverImage(ctx, photoImg, px, py, pw, ph);
  } else {
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(px, py, pw, ph);
  }
  if (isRevoked) {
    ctx.fillStyle = 'rgba(127,29,29,0.75)';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('RÉVOQUÉE', px + 36, py + ph / 2);
  }
  ctx.restore();

  // Dark-to-Orange N° Ribbon
  const ribGrad = ctx.createLinearGradient(0, 0, 745, 0);
  ribGrad.addColorStop(0, '#111827');
  ribGrad.addColorStop(0.62, '#DF5200');
  ribGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ribGrad;
  ctx.fillRect(0, 204, 745, 46);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 27px "JetBrains Mono", monospace';
  ctx.fillText('N° :', 36, 237);
  const numLabelW = ctx.measureText('N° :').width + 12;
  drawElasticText(
    ctx,
    isUnissued ? 'EN ATTENTE' : data.matricule,
    36 + numLabelW,
    237,
    695 - numLabelW,
    '700',
    27,
    '"JetBrains Mono", monospace',
  );

  // Info Rows
  const rows: [string, string, string, string][] = [
    ['Nom :', data.fullName, '#111827', '#111827'],
    ['Fonction :', data.functionTitle, '#DF5200', '#1E293B'],
    ['Établissement :', data.establishment, '#DF5200', '#1E293B'],
    ['DRENA :', displayDrena, '#DF5200', '#0E7C3A'],
  ];

  rows.forEach(([label, val, labelColor, valColor], idx) => {
    const ry = 288 + idx * 43;
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = labelColor;
    ctx.fillText(label, 36, ry);
    const labelW = ctx.measureText(label).width + 12;
    ctx.fillStyle = valColor;
    drawElasticText(
      ctx,
      val,
      36 + labelW,
      ry,
      712 - labelW,
      idx === 0 ? '700' : '600',
      idx === 0 ? 26 : 25,
      '"Plus Jakarta Sans", sans-serif',
    );
    if (idx < 3) {
      ctx.strokeStyle = 'rgba(203,213,225,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(36, ry + 12);
      ctx.lineTo(745, ry + 12);
      ctx.stroke();
    }
  });

  // Bottom QR + Signature du Membre (left/center)
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(36, 456, 118, 118);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 456, 118, 118);
    ctx.drawImage(qrImg, 42, 462, 106, 106);
  }

  if (memberSigImg) {
    ctx.save();
    drawContainImage(ctx, memberSigImg, 188, 444, 240, 56);
    ctx.restore();
  }

  ctx.fillStyle = '#111827';
  ctx.font = 'italic 600 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Signature du Membre', 186, 522);
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(186, 533);
  ctx.lineTo(465, 533);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Titulaire', 186, 559);

  // Signature SG seule sous la photo + Tampon sur la signature passant légèrement sur la bordure bas de la photo + Nom complet SG rapproché en bas
  const stampCenterX = px + pw / 2;
  const isWideStamp = stampModel === 'tampon_2' || stampModel === 'tampon_4';
  const stampCenterY = isWideStamp ? 444 : 450;
  const stampSize = isWideStamp ? 122 : 114;
  const sgDateBaselineY = isWideStamp ? 514 : 526;
  const sgNameBaselineY = isWideStamp ? 540 : 552;

  drawSgSignatureCanvas(ctx, stampCenterX - 102, 420, 204, 68);
  drawOfficialStampCanvas(
    ctx,
    stampModel,
    stampCenterX,
    stampCenterY,
    stampSize,
    sgName,
    data.stampConfig,
  );

  ctx.fillStyle = '#334155';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Le ${signatureDateFr}`, stampCenterX, sgDateBaselineY);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#111827';
  drawElasticText(
    ctx,
    sgName,
    stampCenterX,
    sgNameBaselineY,
    224,
    '700',
    22,
    '"Plus Jakarta Sans", sans-serif',
    'center',
  );

  // Bottom Charcoal Legal Strip
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 584, CARD_W, 54);
  ctx.fillStyle = '#0E7C3A';
  ctx.fillRect(0, 584, CARD_W, 5);
  ctx.fillStyle = '#F1F5F9';
  ctx.font = 'italic 600 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Toute falsification expose à des poursuites.', CARD_W / 2, 620);
  ctx.textAlign = 'left';

  return canvas;
}

async function renderBackCanvas(
  data: CardPreviewData,
  template: CardTemplateId,
  logoImg: HTMLImageElement | null,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  const isRevoked =
    data.cardStatus === 'revoquee' ||
    data.memberStatus === 'suspendu' ||
    data.memberStatus === 'radie';

  drawRoundedRectPath(ctx, 0, 0, CARD_W, CARD_H, 32);
  ctx.clip();

  if (template === 'modele_2') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    if (logoImg) {
      ctx.save();
      ctx.globalAlpha = 0.13;
      drawCoverImage(ctx, logoImg, CARD_W / 2 - 170, CARD_H / 2 - 170, 340, 340);
      ctx.restore();
    }

    const topGrad = ctx.createLinearGradient(0, 0, CARD_W, 0);
    topGrad.addColorStop(0, '#07632E');
    topGrad.addColorStop(0.58, '#0E7C3A');
    topGrad.addColorStop(1, '#DF5200');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, CARD_W, 84);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 31px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DÉFENSE - DIGNITÉ - SOLIDARITÉ', CARD_W / 2, 53);
    ctx.textAlign = 'left';

    const bullets = [
      'Assistance et Protection des membres.',
      'Information et Représentation.',
      'Soutien juridique en cas de besoin.',
    ];
    bullets.forEach((line, idx) => {
      const by = 152 + idx * 48;
      ctx.fillStyle = '#DF5200';
      ctx.beginPath();
      ctx.arc(64, by - 9, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.font = 'italic 500 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(line, 94, by);
    });

    ctx.fillStyle = 'rgba(241,245,249,0.75)';
    ctx.fillRect(0, 315, CARD_W, 215);
    ctx.strokeStyle = 'rgba(203,213,225,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 315);
    ctx.lineTo(CARD_W, 315);
    ctx.moveTo(0, 530);
    ctx.lineTo(CARD_W, 530);
    ctx.stroke();

    const contacts = [
      'Contact : 07 52 52 52 52',
      'Email : contact@synape-ci.org',
      'www.synape-ci.org',
    ];
    contacts.forEach((c, idx) => {
      const cy = 376 + idx * 54;
      ctx.fillStyle = '#0E7C3A';
      ctx.beginPath();
      ctx.arc(68, cy - 9, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c, 102, cy);
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = isRevoked ? '#DC2626' : '#0E7C3A';
    ctx.font = '700 25px "JetBrains Mono", monospace';
    ctx.fillText(isRevoked ? 'TITRE RÉVOQUÉ' : 'CARTE VALIDE', 964, 410);
    ctx.fillStyle = '#475569';
    ctx.font = '500 23px "JetBrains Mono", monospace';
    ctx.fillText(`Exp. ${data.expiresAt || '2029-01-15'}`, 964, 448);
    ctx.textAlign = 'left';

    const botGrad = ctx.createLinearGradient(0, 0, CARD_W, 0);
    botGrad.addColorStop(0, '#D94E00');
    botGrad.addColorStop(0.5, '#F97316');
    botGrad.addColorStop(1, '#DF5200');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 558, CARD_W, 80);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 700 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Siège : ${data.headquarters || 'Cocody, Abidjan'}`, CARD_W / 2, 608);
    ctx.textAlign = 'left';
    return canvas;
  }

  // Modèle 1 Verso (Blanc Nuage + Bandes Noires Haut & Bas + Informations complètes Modèle 2)
  const bgGrad = ctx.createLinearGradient(0, 84, CARD_W, 554);
  bgGrad.addColorStop(0, '#FFFFFF');
  bgGrad.addColorStop(0.5, '#F4F7FA');
  bgGrad.addColorStop(1, '#E8EEF5');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Top Black Security Strip
  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, CARD_W, 84);
  ctx.fillStyle = '#0E7C3A';
  ctx.fillRect(0, 79, CARD_W, 5);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 31px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DÉFENSE - DIGNITÉ - SOLIDARITÉ', CARD_W / 2, 53);
  ctx.textAlign = 'left';

  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.11;
    drawCoverImage(ctx, logoImg, CARD_W / 2 - 170, CARD_H / 2 - 170, 340, 340);
    ctx.restore();
  }

  // Bulleted Syndical Commitments
  const bullets = [
    'Assistance et Protection des membres.',
    'Information et Représentation.',
    'Soutien juridique en cas de besoin.',
  ];
  bullets.forEach((line, idx) => {
    const by = 152 + idx * 48;
    ctx.fillStyle = '#DF5200';
    ctx.beginPath();
    ctx.arc(64, by - 9, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.font = 'italic 500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(line, 94, by);
  });

  // Middle Contact Band + Validity Status
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(0, 315, CARD_W, 215);
  ctx.strokeStyle = 'rgba(203,213,225,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 315);
  ctx.lineTo(CARD_W, 315);
  ctx.moveTo(0, 530);
  ctx.lineTo(CARD_W, 530);
  ctx.stroke();

  const contacts = [
    'Contact : 07 52 52 52 52',
    'Email : contact@synape-ci.org',
    'www.synape-ci.org',
  ];
  contacts.forEach((c, idx) => {
    const cy = 376 + idx * 54;
    ctx.fillStyle = '#0E7C3A';
    ctx.beginPath();
    ctx.arc(68, cy - 9, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(c, 102, cy);
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = isRevoked ? '#DC2626' : '#0E7C3A';
  ctx.font = '700 25px "JetBrains Mono", monospace';
  ctx.fillText(isRevoked ? 'TITRE RÉVOQUÉ' : 'CARTE VALIDE', 964, 384);
  ctx.fillStyle = '#475569';
  ctx.font = '500 23px "JetBrains Mono", monospace';
  ctx.fillText(`Dél. ${data.issuedAt || '2026-01-15'}`, 964, 424);
  ctx.fillStyle = '#334155';
  ctx.font = '600 23px "JetBrains Mono", monospace';
  ctx.fillText(`Exp. ${data.expiresAt || '2029-01-15'}`, 964, 460);
  ctx.textAlign = 'left';

  // Bottom Black Security Strip
  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 554, CARD_W, 84);
  ctx.fillStyle = '#DF5200';
  ctx.fillRect(0, 554, CARD_W, 5);

  ctx.fillStyle = '#FFFFFF';
  drawElasticText(
    ctx,
    `Siège : ${data.headquarters || 'Cocody, Abidjan'}`,
    38,
    607,
    580,
    'italic 700',
    26,
    '"Plus Jakarta Sans", sans-serif',
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#34D399';
  ctx.font = '600 23px "JetBrains Mono", monospace';
  ctx.fillText(data.qrToken || 'SYNAPE-CI', 972, 607);
  ctx.textAlign = 'left';

  return canvas;
}

export async function renderPrintableCardSheetCanvas(
  data: CardPreviewData,
  template: CardTemplateId,
): Promise<HTMLCanvasElement> {
  const qrPayload = data.qrToken || data.matricule || 'SYNAPE-CI-NON-EMISE';
  const qrUrl = await QRCode.toDataURL(qrPayload, {
    width: 260,
    margin: 1,
    color: { dark: '#111827', light: '#FFFFFF' },
  });

  const [logoImg, photoImg, qrImg, memberSigImg] = await Promise.all([
    loadImageSafe(OFFICIAL_LOGO_URL),
    loadImageSafe(resolveAssetUrl(data.photoUrl)),
    loadImageSafe(qrUrl),
    loadImageSafe(resolveAssetUrl(data.memberSignatureUrl || '')),
  ]);

  const [frontCanvas, backCanvas] = await Promise.all([
    renderFrontCanvas(data, template, logoImg, photoImg, qrImg, memberSigImg),
    renderBackCanvas(data, template, logoImg),
  ]);

  const sheetW = 1400;
  const sheetH = 1660;
  const sheet = document.createElement('canvas');
  sheet.width = sheetW;
  sheet.height = sheetH;
  const ctx = sheet.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  ctx.fillStyle = '#111827';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `SYNAPE-CI DIGITAL · PLANCHE OFFICIELLE CR80 (${template === 'modele_1' ? 'MODÈLE 1' : 'MODÈLE 2'})`,
    sheetW / 2,
    72,
  );
  ctx.fillStyle = '#475569';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${data.fullName} · Matricule : ${data.matricule || 'EN ATTENTE'} · Format 85,6 × 53,98 mm`,
    sheetW / 2,
    108,
  );

  const cardX = (sheetW - CARD_W) / 2;
  const frontY = 160;
  const backY = 890;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0E7C3A';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('RECTO (Face avant)', cardX, frontY - 14);
  ctx.fillText('VERSO (Face arrière)', cardX, backY - 14);

  // Subtle dashed cut guides
  ctx.save();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(cardX - 4, frontY - 4, CARD_W + 8, CARD_H + 8);
  ctx.strokeRect(cardX - 4, backY - 4, CARD_W + 8, CARD_H + 8);
  ctx.restore();

  ctx.drawImage(frontCanvas, cardX, frontY);
  ctx.drawImage(backCanvas, cardX, backY);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, cardX, frontY, CARD_W, CARD_H, 32);
  ctx.stroke();
  drawRoundedRectPath(ctx, cardX, backY, CARD_W, CARD_H, 32);
  ctx.stroke();

  return sheet;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadCardSheetPng(
  data: CardPreviewData,
  template: CardTemplateId,
) {
  const canvas = await renderPrintableCardSheetCanvas(data, template);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Échec de génération PNG'))),
      'image/png',
    );
  });
  const slug = (data.matricule || data.fullName || 'MEMBRE').replace(/[^a-zA-Z0-9_-]+/g, '_');
  triggerDownload(blob, `SYNAPE-CI_Carte_${slug}.png`);
}

function buildSinglePageA4Pdf(jpegBytes: Uint8Array, imgW: number, imgH: number): Blob {
  // Embed the 300 DPI sheet so CARD_W (1011px) prints at exact CR80 width (85.6mm = 242.65pt)
  const ptPerPx = 242.65 / CARD_W;
  const drawW = imgW * ptPerPx;
  const drawH = imgH * ptPerPx;
  const pageW = 595.28;
  const pageH = 841.89;
  const drawX = (pageW - drawW) / 2;
  const drawY = (pageH - drawH) / 2;

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(enc.encode(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(cursor);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`,
  );

  // 4: Contents
  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`,
  );

  // 5: Image XObject (DCTDecode JPEG)
  offsets.push(cursor);
  pushStr(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const xrefStart = cursor;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`,
  );

  const merged = new Uint8Array(new ArrayBuffer(cursor));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  return new Blob([merged], { type: 'application/pdf' });
}

export async function downloadCardSheetPdf(
  data: CardPreviewData,
  template: CardTemplateId,
) {
  const canvas = await renderPrintableCardSheetCanvas(data, template);
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Échec de génération PDF'))),
      'image/jpeg',
      0.95,
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBlob = buildSinglePageA4Pdf(jpegBytes, canvas.width, canvas.height);
  const slug = (data.matricule || data.fullName || 'MEMBRE').replace(/[^a-zA-Z0-9_-]+/g, '_');
  triggerDownload(pdfBlob, `SYNAPE-CI_Carte_${slug}_CR80.pdf`);
}
