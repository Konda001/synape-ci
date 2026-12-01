import {
  getStampFontCss,
  OFFICIAL_SG_DEFAULT_NAME,
  resolveSecretaryGeneralName,
  resolveStampConfig,
  resolveStampModel,
  StampCustomizationConfig,
  StampModelId,
} from '../types/synapeci';

/**
 * Draws curved text along a circular arc on a Canvas 2D context.
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  inward = false,
) {
  if (!text) return;
  const chars = Array.from(text);
  const totalAngle = endAngle - startAngle;
  const step = chars.length > 1 ? totalAngle / (chars.length - 1) : 0;

  for (let i = 0; i < chars.length; i++) {
    const angle = chars.length === 1 ? (startAngle + endAngle) / 2 : startAngle + i * step;
    ctx.save();
    ctx.translate(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
    ctx.rotate(inward ? angle - Math.PI / 2 : angle + Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
}

/**
 * Renders the authentic handwritten signature of YOBOUE Kouakou at (x, y, w, h).
 */
export function drawSgSignatureCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 220, h / 74);
  ctx.strokeStyle = '#19369E';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Stroke 1: Trait horizontal traversant (gauche -> droite)
  ctx.lineWidth = 2.55;
  ctx.beginPath();
  ctx.moveTo(11, 36.2);
  ctx.bezierCurveTo(72, 36.8, 144, 35.4, 209, 33.2);
  ctx.stroke();

  // Stroke 2: Boucle supérieure, descente en S, boucle ovale inférieure et paraphe droit
  ctx.lineWidth = 2.65;
  ctx.beginPath();
  ctx.moveTo(126, 18.5);
  ctx.bezierCurveTo(115, 11.8, 102, 7.5, 97, 7.2);
  ctx.bezierCurveTo(96, 8.2, 114, 21, 125.5, 35.2);
  ctx.bezierCurveTo(133, 44.5, 134.8, 53, 131.5, 59.5);
  ctx.bezierCurveTo(127.8, 66.2, 117, 69, 107, 67.2);
  ctx.bezierCurveTo(96, 65, 89, 56.8, 91.8, 49.2);
  ctx.bezierCurveTo(94, 43.2, 101.5, 40.5, 114, 41.8);
  ctx.bezierCurveTo(131, 43.5, 155, 47.4, 178.5, 51.2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws curved text along an elliptical arc on a Canvas 2D context.
 */
function drawEllipseArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  inward = false,
) {
  if (!text) return;
  const chars = Array.from(text);
  const totalAngle = endAngle - startAngle;
  const step = chars.length > 1 ? totalAngle / (chars.length - 1) : 0;

  for (let i = 0; i < chars.length; i++) {
    const angle = chars.length === 1 ? (startAngle + endAngle) / 2 : startAngle + i * step;
    const px = cx + rx * Math.cos(angle);
    const py = cy + ry * Math.sin(angle);
    const tx = -rx * Math.sin(angle);
    const ty = ry * Math.cos(angle);
    const tangentAngle = Math.atan2(ty, tx);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(inward ? tangentAngle + Math.PI : tangentAngle);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
}

function splitTopLinesForRect(text: string): [string, string] {
  const clean = text.trim();
  if (clean.length <= 38) return [clean, ''];
  const mid = Math.floor(clean.length / 2);
  let splitIdx = clean.lastIndexOf(' ', mid + 4);
  if (splitIdx < 12) splitIdx = clean.indexOf(' ', mid - 4);
  if (splitIdx === -1) return [clean.slice(0, 38), clean.slice(38)];
  return [clean.slice(0, splitIdx).trim(), clean.slice(splitIdx + 1).trim()];
}

/**
 * Renders one of the 5 official customizable SYNAPE-CI stamps centered at (cx, cy) on Canvas 2D.
 */
export function drawOfficialStampCanvas(
  ctx: CanvasRenderingContext2D,
  model: StampModelId | string | undefined,
  cx: number,
  cy: number,
  size: number,
  secretaryName?: string,
  config?: Partial<StampCustomizationConfig> | null,
) {
  const resolved = resolveStampModel(model);
  const cfg = resolveStampConfig(resolved, config);
  const _sgDisplay = resolveSecretaryGeneralName(secretaryName || OFFICIAL_SG_DEFAULT_NAME);
  void _sgDisplay;
  const fontCss = getStampFontCss(cfg.fontFamily);
  const fw = cfg.fontWeight;
  const titleFw = fw === '700' ? '800' : '900';
  const fs = (base: number) => Number((base * cfg.fontScale).toFixed(2));

  const cleanBottom = cfg.bottomTitleText.replace(/★/g, '').trim();
  const bottomDisplay = cleanBottom
    ? cfg.showOrnaments
      ? `★ ${cleanBottom} ★`
      : cleanBottom
    : '';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((cfg.rotationDeg * Math.PI) / 180);
  ctx.globalAlpha = cfg.opacity;

  if (resolved === 'tampon_2') {
    // Ovale Bicolore (156x106 normalized)
    const s = size / 136;
    ctx.scale(s, s);

    if (cfg.showOuterBorder) {
      ctx.strokeStyle = cfg.primaryColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 73, 47, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.15;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 68, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (cfg.showInnerBorder) {
      ctx.strokeStyle = cfg.secondaryColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 23, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-44, -12, 88, 23, 4);
      ctx.stroke();
    }

    ctx.fillStyle = cfg.primaryColor;
    if (cfg.showTopTitle && cfg.topTitleText) {
      ctx.font = `${fw} ${fs(4.65)}px ${fontCss}`;
      drawEllipseArcText(
        ctx,
        cfg.topTitleText,
        0,
        0,
        58,
        33,
        -Math.PI * 1.13,
        Math.PI * 0.13,
        false,
      );
    }

    if (cfg.showBottomTitle && bottomDisplay) {
      ctx.font = `${fw} ${fs(5.9)}px ${fontCss}`;
      drawEllipseArcText(
        ctx,
        bottomDisplay,
        0,
        0,
        57,
        33,
        Math.PI * 0.8,
        Math.PI * 0.2,
        true,
      );
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (cfg.showOrnaments) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `700 7px ${fontCss}`;
      ctx.fillText('★', -56, 1.5);
      ctx.fillText('★', 56, 1.5);
    }

    if (cfg.showCenterTitle && cfg.centerTitleText) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `${titleFw} ${fs(10.2)}px ${fontCss}`;
      ctx.fillText(cfg.centerTitleText, 0, -2);
    }

    if (cfg.showCenterSubtitle && cfg.centerSubtitleText) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `${fw} ${fs(5.2)}px ${fontCss}`;
      ctx.fillText(cfg.centerSubtitleText, 0, 7);
    }

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_3') {
    // Octogonal & Blason
    const s = size / 120;
    ctx.scale(s, s);

    const drawOctagon = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = r * Math.cos(a);
        const py = r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    ctx.strokeStyle = cfg.primaryColor;
    if (cfg.showOuterBorder) {
      ctx.lineWidth = 2.8;
      drawOctagon(56);
      ctx.stroke();

      ctx.lineWidth = 1.1;
      drawOctagon(51);
      ctx.stroke();
    }

    if (cfg.showInnerBorder) {
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-21, -18);
      ctx.lineTo(21, -18);
      ctx.lineTo(21, 0);
      ctx.bezierCurveTo(21, 12, 0, 20, 0, 20);
      ctx.bezierCurveTo(0, 20, -21, 12, -21, 0);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.fillStyle = cfg.primaryColor;
    if (cfg.showTopTitle && cfg.topTitleText) {
      ctx.font = `${fw} ${fs(4.45)}px ${fontCss}`;
      drawArcText(ctx, cfg.topTitleText, 0, 0, 41, -Math.PI * 1.21, Math.PI * 0.21, false);
    }
    if (cfg.showBottomTitle && bottomDisplay) {
      ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
      drawArcText(ctx, bottomDisplay, 0, 0, 42, Math.PI * 0.78, Math.PI * 0.22, true);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (cfg.showCenterTitle && cfg.centerTitleText) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `${titleFw} ${fs(7.4)}px ${fontCss}`;
      ctx.fillText(cfg.centerTitleText, 0, -4.5);
    }
    if (cfg.showCenterSubtitle && cfg.centerSubtitleText) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `${fw} ${fs(4.7)}px ${fontCss}`;
      ctx.fillText(cfg.centerSubtitleText, 0, 5.5);
    }
    if (cfg.showOrnaments) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `${fw} 5.4px ${fontCss}`;
      ctx.fillText('★ ★', 0, 13.5);
    }

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_4') {
    // Rectangulaire Officiel (166x98 normalized)
    const s = size / 142;
    ctx.scale(s, s);
    const [topL1, topL2] = splitTopLinesForRect(cfg.topTitleText);

    ctx.strokeStyle = cfg.primaryColor;
    if (cfg.showOuterBorder) {
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(-78, -44, 156, 88, 8);
      ctx.stroke();

      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-73, -39, 146, 78, 5);
      ctx.stroke();
    }

    if (cfg.showInnerBorder) {
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-69, -15);
      ctx.lineTo(69, -15);
      ctx.moveTo(-69, 19);
      ctx.lineTo(69, 19);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cfg.primaryColor;

    if (cfg.showTopTitle && topL1) {
      ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
      if (topL2) {
        ctx.fillText(topL1, 0, -30);
        ctx.fillText(topL2, 0, -21.5);
      } else {
        ctx.fillText(topL1, 0, -25.5);
      }
    }

    if (cfg.showOrnaments) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `700 8px ${fontCss}`;
      ctx.fillText('★', -60, 0);
      ctx.fillText('★', 60, 0);
    }

    if (cfg.showCenterTitle && cfg.centerTitleText) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `${titleFw} ${fs(13.8)}px ${fontCss}`;
      ctx.fillText(cfg.centerTitleText, 0, -1);
    }

    if (cfg.showCenterSubtitle && cfg.centerSubtitleText) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
      ctx.fillText(cfg.centerSubtitleText, 0, 11.5);
    }

    if (cfg.showBottomTitle && bottomDisplay) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `${fw} ${fs(7)}px ${fontCss}`;
      ctx.fillText(bottomDisplay, 0, 30.5);
    }

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_5') {
    // Rosette Prestige 24 pointes
    const s = size / 120;
    ctx.scale(s, s);

    if (cfg.showOuterBorder) {
      ctx.strokeStyle = cfg.primaryColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const angle = (i * Math.PI) / 24 - Math.PI / 2;
        const r = i % 2 === 0 ? 55 : 49;
        const px = r * Math.cos(angle);
        const py = r * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = cfg.secondaryColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (cfg.showInnerBorder) {
      ctx.strokeStyle = cfg.primaryColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = cfg.secondaryColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(0, 0, 25.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = cfg.primaryColor;
    if (cfg.showTopTitle && cfg.topTitleText) {
      ctx.font = `${fw} ${fs(4.4)}px ${fontCss}`;
      drawArcText(ctx, cfg.topTitleText, 0, 0, 40, -Math.PI * 1.21, Math.PI * 0.21, false);
    }
    if (cfg.showBottomTitle && bottomDisplay) {
      ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
      drawArcText(ctx, bottomDisplay, 0, 0, 41, Math.PI * 0.78, Math.PI * 0.22, true);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (cfg.showOrnaments) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `900 7.5px ${fontCss}`;
      ctx.fillText('★ ★ ★', 0, -10.5);
    }

    if (cfg.showCenterTitle && cfg.centerTitleText) {
      ctx.fillStyle = cfg.primaryColor;
      ctx.font = `${titleFw} ${fs(8.6)}px ${fontCss}`;
      ctx.fillText(cfg.centerTitleText, 0, 1);
    }

    if (cfg.showCenterSubtitle && cfg.centerSubtitleText) {
      ctx.fillStyle = cfg.secondaryColor;
      ctx.font = `${fw} ${fs(5.6)}px ${fontCss}`;
      ctx.fillText(cfg.centerSubtitleText, 0, 12.5);
    }

    ctx.restore();
    return;
  }

  // Modèle 1 (défaut) : Sceau Circulaire Double Anneau
  const s = size / 120;
  ctx.scale(s, s);

  if (cfg.showOuterBorder) {
    ctx.strokeStyle = cfg.primaryColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 49.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (cfg.showInnerBorder) {
    ctx.strokeStyle = cfg.primaryColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 30.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.setLineDash([1.6, 2.4]);
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = cfg.secondaryColor;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect(-29, -9, 58, 18, 3);
    ctx.stroke();
  }

  ctx.fillStyle = cfg.primaryColor;
  if (cfg.showTopTitle && cfg.topTitleText) {
    ctx.font = `${fw} ${fs(4.5)}px ${fontCss}`;
    drawArcText(ctx, cfg.topTitleText, 0, 0, 41, -Math.PI * 1.21, Math.PI * 0.21, false);
  }
  if (cfg.showBottomTitle && bottomDisplay) {
    ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
    drawArcText(ctx, bottomDisplay, 0, 0, 42, Math.PI * 0.78, Math.PI * 0.22, true);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (cfg.showOrnaments) {
    ctx.fillStyle = cfg.primaryColor;
    ctx.font = `${fw} ${fs(5.8)}px ${fontCss}`;
    ctx.fillText('OFFICIEL', 0, -15.5);

    ctx.fillStyle = cfg.secondaryColor;
    ctx.font = `700 6px ${fontCss}`;
    ctx.fillText('★', -41, 1.5);
    ctx.fillText('★', 41, 1.5);
  }

  if (cfg.showCenterTitle && cfg.centerTitleText) {
    ctx.fillStyle = cfg.secondaryColor;
    ctx.font = `${titleFw} ${fs(8.6)}px ${fontCss}`;
    ctx.fillText(cfg.centerTitleText, 0, 0.5);
  }

  if (cfg.showCenterSubtitle && cfg.centerSubtitleText) {
    ctx.fillStyle = cfg.primaryColor;
    ctx.font = `${fw} ${fs(5.4)}px ${fontCss}`;
    ctx.fillText(cfg.centerSubtitleText, 0, 17);
  }

  ctx.restore();
}
