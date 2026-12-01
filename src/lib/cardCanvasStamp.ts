import {
  OFFICIAL_SG_DEFAULT_NAME,
  resolveSecretaryGeneralName,
  resolveStampModel,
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
 * Renders the calligraphic handwritten signature of YOBOUE Kouakou at (x, y, w, h).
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
  ctx.strokeStyle = '#0F2952';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Stroke 1: Initiale Y + liaison "oboue"
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(16, 25);
  ctx.bezierCurveTo(21, 12, 31, 12, 32, 28);
  ctx.bezierCurveTo(33, 40, 44, 16, 48, 15);
  ctx.bezierCurveTo(46, 34, 38, 66, 26, 67);
  ctx.bezierCurveTo(18, 68, 22, 51, 38, 42);
  ctx.bezierCurveTo(52, 34, 58, 29, 63, 29);
  ctx.bezierCurveTo(67, 29, 64, 38, 60, 37);
  ctx.bezierCurveTo(58, 36, 63, 27, 70, 28);
  ctx.bezierCurveTo(75, 29, 75, 18, 76, 14);
  ctx.bezierCurveTo(77, 20, 74, 36, 78, 37);
  ctx.bezierCurveTo(83, 38, 86, 28, 91, 29);
  ctx.bezierCurveTo(95, 30, 94, 37, 90, 36);
  ctx.bezierCurveTo(88, 35, 93, 28, 98, 30);
  ctx.bezierCurveTo(100, 33, 98, 37, 102, 36);
  ctx.bezierCurveTo(106, 35, 108, 28, 111, 29);
  ctx.bezierCurveTo(114, 30, 112, 37, 117, 36);
  ctx.bezierCurveTo(121, 35, 125, 27, 127, 29);
  ctx.bezierCurveTo(129, 31, 125, 36, 130, 35);
  ctx.bezierCurveTo(135, 34, 140, 27, 143, 26);
  ctx.stroke();

  // Stroke 2: Prénom "Kouakou"
  ctx.lineWidth = 2.25;
  ctx.beginPath();
  ctx.moveTo(148, 13);
  ctx.bezierCurveTo(147, 23, 144, 33, 143, 39);
  ctx.moveTo(159, 14);
  ctx.bezierCurveTo(153, 20, 147, 25, 145, 27);
  ctx.bezierCurveTo(150, 28, 155, 34, 160, 35);
  ctx.bezierCurveTo(164, 36, 168, 28, 172, 29);
  ctx.bezierCurveTo(175, 30, 173, 36, 170, 35);
  ctx.bezierCurveTo(169, 34, 173, 28, 178, 30);
  ctx.bezierCurveTo(180, 34, 182, 36, 186, 30);
  ctx.bezierCurveTo(189, 28, 193, 33, 196, 31);
  ctx.bezierCurveTo(200, 28, 203, 24, 209, 22);
  ctx.stroke();

  // Stroke 3: Paraphe souligné
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(28, 52);
  ctx.bezierCurveTo(68, 45, 135, 42, 198, 44);
  ctx.bezierCurveTo(170, 48, 116, 53, 88, 57);
  ctx.stroke();

  // Stroke 4: Accent final
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(126, 19);
  ctx.bezierCurveTo(130, 16, 134, 15, 137, 15);
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders one of the 5 official SYNAPE-CI stamps centered at (cx, cy) on Canvas 2D.
 */
export function drawOfficialStampCanvas(
  ctx: CanvasRenderingContext2D,
  model: StampModelId | string | undefined,
  cx: number,
  cy: number,
  size: number,
  secretaryName?: string,
) {
  const resolved = resolveStampModel(model);
  const sgDisplay = resolveSecretaryGeneralName(secretaryName || OFFICIAL_SG_DEFAULT_NAME);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.globalAlpha = 0.86;

  if (resolved === 'tampon_2') {
    // Ovale Bicolore (150x100 normalized)
    const s = size / 132;
    ctx.scale(s, s);

    ctx.strokeStyle = '#0B6E34';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 70, 44, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 65, 39.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#DF5200';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 23, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0B6E34';
    ctx.font = '800 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("SYNAPE-CI · CÔTE D'IVOIRE", 0, -30);
    ctx.font = '800 7.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CERTIFIÉ CONFORME', 0, 31);

    ctx.fillStyle = 'rgba(255, 247, 237, 0.55)';
    ctx.strokeStyle = '#DF5200';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-42, -10, 84, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#DF5200';
    ctx.font = '900 8px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SG NATIONAL', 0, -2.5);
    ctx.fillStyle = '#0B6E34';
    ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('★ ABIDJAN ★', 0, 6);

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_3') {
    // Octogonal & Blason Bleu Royal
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

    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.8;
    drawOctagon(54);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    drawOctagon(49);
    ctx.stroke();

    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '800 7.4px "Plus Jakarta Sans", sans-serif';
    drawArcText(ctx, "RÉP. CÔTE D'IVOIRE", 0, 0, 38, -Math.PI * 0.85, -Math.PI * 0.15, false);
    drawArcText(ctx, 'SECRÉTAIRE GÉNÉRAL', 0, 0, 39, Math.PI * 0.85, Math.PI * 0.15, true);

    // Shield
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-14, -17);
    ctx.lineTo(14, -17);
    ctx.lineTo(14, 0);
    ctx.bezierCurveTo(14, 11, 0, 19, 0, 19);
    ctx.bezierCurveTo(0, 19, -14, 11, -14, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 7.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SYNAPE', 0, -6);
    ctx.font = '800 6.8px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('★ CI ★', 0, 4);

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_4') {
    // Rectangulaire « Visé & Approuvé » (156x92 normalized)
    const s = size / 138;
    ctx.scale(s, s);

    ctx.strokeStyle = '#065F2C';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-73, -41, 146, 82, 8);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-68, -36, 136, 72, 5);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-64, -17);
    ctx.lineTo(64, -17);
    ctx.moveTo(-64, 16);
    ctx.lineTo(64, 16);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#065F2C';
    ctx.font = '800 8px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SYNAPE-CI · DIRECTION NATIONALE', 0, -26);

    ctx.fillStyle = '#DF5200';
    ctx.font = '900 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VISÉ & APPROUVÉ', 0, -3.5);

    ctx.fillStyle = '#065F2C';
    ctx.font = '700 6.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SECRÉTARIAT GÉNÉRAL NATIONAL', 0, 8);

    ctx.font = '800 7.2px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`★ ${sgDisplay.toUpperCase().slice(0, 22)} ★`, 0, 27);

    ctx.restore();
    return;
  }

  if (resolved === 'tampon_5') {
    // Rosette Prestige 24 pointes
    const s = size / 120;
    ctx.scale(s, s);

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const angle = (i * Math.PI) / 24 - Math.PI / 2;
      const r = i % 2 === 0 ? 54 : 48;
      const px = r * Math.cos(angle);
      const py = r * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#D94E00';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 45, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#0E7C3A';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(0, 0, 24.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#111827';
    ctx.font = '900 7.2px "Plus Jakarta Sans", sans-serif';
    drawArcText(ctx, 'SYNAPE-CI · UNION NATIONALE', 0, 0, 36.5, -Math.PI * 0.9, -Math.PI * 0.1, false);
    drawArcText(ctx, 'SECRÉTAIRE GÉNÉRAL', 0, 0, 37.5, Math.PI * 0.85, Math.PI * 0.15, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#D94E00';
    ctx.font = '900 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('★ ★ ★', 0, -9);

    ctx.fillStyle = '#111827';
    ctx.font = '900 8.2px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SCEAU SG', 0, 2);

    ctx.fillStyle = '#0E7C3A';
    ctx.font = '800 6.4px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ABIDJAN · CI', 0, 12.5);

    ctx.restore();
    return;
  }

  // Modèle 1 (défaut) : Sceau Circulaire Double Anneau Émeraude
  const s = size / 120;
  ctx.scale(s, s);

  ctx.strokeStyle = '#0E7C3A';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 53, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 48.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.setLineDash([1.6, 2.4]);
  ctx.beginPath();
  ctx.arc(0, 0, 26.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#0E7C3A';
  ctx.font = '900 7.3px "Plus Jakarta Sans", sans-serif';
  drawArcText(ctx, "SYNAPE-CI · CÔTE D'IVOIRE", 0, 0, 39, -Math.PI * 0.88, -Math.PI * 0.12, false);
  drawArcText(ctx, 'SECRÉTAIRE GÉNÉRAL', 0, 0, 40, Math.PI * 0.85, Math.PI * 0.15, true);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 8px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('★', -40.5, 1);
  ctx.fillText('★', 40.5, 1);

  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-27, -8.5, 54, 17, 3);
  ctx.stroke();

  ctx.font = '900 8px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SG NATIONAL', 0, 0.5);
  ctx.font = '800 6.4px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OFFICIEL', 0, -15);
  ctx.font = '800 6.2px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ABIDJAN', 0, 16.5);

  ctx.restore();
}
