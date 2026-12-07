import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  FolderOpen,
  Loader2,
  Maximize2,
  PenTool,
  Trash2,
  X,
} from 'lucide-react';
import { resolveAssetUrl } from '../../lib/assetUrl';
import {
  processUploadedSignatureImage,
  trimCanvasSignature,
} from '../../lib/signatureProcessor';

interface MemberSignatureFieldProps {
  value: string;
  onChange: (nextSignatureUrl: string) => void;
}

type InkColor = '#172554' | '#111827';

const CANVAS_W = 720;
const CANVAS_H = 260;

export const MemberSignatureField: React.FC<MemberSignatureFieldProps> = ({
  value,
  onChange,
}) => {
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState<InkColor>('#172554');
  const [processing, setProcessing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [hasDrawnStrokes, setHasDrawnStrokes] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const inlineCanvasRef = useRef<HTMLCanvasElement>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inkColorRef = useRef<InkColor>(inkColor);
  inkColorRef.current = inkColor;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const commitCanvasToParent = useCallback((canvas: HTMLCanvasElement | null, explicit = false) => {
    if (!canvas) return false;
    const dataUrl = trimCanvasSignature(canvas);
    if (dataUrl) {
      setHasDrawnStrokes(true);
      setErrorText(null);
      onChangeRef.current(dataUrl);
      setStatusText(
        explicit
          ? 'Signature validée et appliquée sur votre carte officielle.'
          : 'Signature manuscrite appliquée en direct sur votre carte.',
      );
      return true;
    }
    if (explicit) {
      setErrorText("Veuillez d'abord tracer votre signature dans le cadre blanc.");
    }
    return false;
  }, []);

  const bindDrawingCanvas = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      onStrokeEnd: (target: HTMLCanvasElement) => void,
    ) => {
      if (!canvas) return () => {};

      let drawing = false;
      let lastPt: { x: number; y: number } | null = null;
      let lastTouchAt = 0;

      const getPoint = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / Math.max(1, rect.width);
        const scaleY = canvas.height / Math.max(1, rect.height);
        return {
          x: (clientX - rect.left) * scaleX,
          y: (clientY - rect.top) * scaleY,
        };
      };

      const startAt = (clientX: number, clientY: number) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const pt = getPoint(clientX, clientY);
        drawing = true;
        lastPt = pt;
        setHasDrawnStrokes(true);
        setErrorText(null);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = inkColorRef.current;
        ctx.fillStyle = inkColorRef.current;
        ctx.lineWidth = 4.4;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      };

      const moveAt = (clientX: number, clientY: number) => {
        if (!drawing || !lastPt) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const pt = getPoint(clientX, clientY);
        const midX = (lastPt.x + pt.x) / 2;
        const midY = (lastPt.y + pt.y) / 2;

        ctx.strokeStyle = inkColorRef.current;
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(lastPt.x, lastPt.y);
        ctx.quadraticCurveTo(lastPt.x, lastPt.y, midX, midY);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();

        lastPt = pt;
      };

      const finish = () => {
        if (!drawing) return;
        drawing = false;
        lastPt = null;
        onStrokeEnd(canvas);
      };

      const onTouchStart = (e: TouchEvent) => {
        lastTouchAt = Date.now();
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const touch = e.touches[0] || e.changedTouches[0];
        if (touch) {
          startAt(touch.clientX, touch.clientY);
        }
      };

      const onTouchMove = (e: TouchEvent) => {
        lastTouchAt = Date.now();
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const touch = e.touches[0] || e.changedTouches[0];
        if (touch) {
          moveAt(touch.clientX, touch.clientY);
        }
      };

      const onTouchEnd = (e: TouchEvent) => {
        lastTouchAt = Date.now();
        if (e.cancelable) e.preventDefault();
        finish();
      };

      const onMouseDown = (e: MouseEvent) => {
        if (Date.now() - lastTouchAt < 700) return;
        if (e.button !== 0) return;
        e.preventDefault();
        startAt(e.clientX, e.clientY);
      };

      const onMouseMove = (e: MouseEvent) => {
        if (!drawing) return;
        if (Date.now() - lastTouchAt < 700) return;
        moveAt(e.clientX, e.clientY);
      };

      const onMouseUp = () => {
        if (!drawing) return;
        finish();
      };

      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      canvas.addEventListener('touchmove', onTouchMove, { passive: false });
      canvas.addEventListener('touchend', onTouchEnd, { passive: false });
      canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
      canvas.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);

      return () => {
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchmove', onTouchMove);
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('touchcancel', onTouchEnd);
        canvas.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
    },
    [],
  );

  useEffect(() => {
    return bindDrawingCanvas(inlineCanvasRef.current, (canvas) => {
      commitCanvasToParent(canvas, false);
    });
  }, [bindDrawingCanvas, commitCanvasToParent]);

  useEffect(() => {
    if (!fullscreenOpen) return;
    return bindDrawingCanvas(modalCanvasRef.current, () => {
      // Committed explicitly when user taps "Valider la signature" or drawn live
    });
  }, [fullscreenOpen, bindDrawingCanvas]);

  const handleClearCanvas = (target: HTMLCanvasElement | null, clearValue = true) => {
    const ctx = target?.getContext('2d');
    if (target && ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
    }
    if (clearValue) {
      setHasDrawnStrokes(false);
      setStatusText(null);
      setErrorText(null);
      onChange('');
    }
  };

  const handleValidateModalSignature = () => {
    const modalCanvas = modalCanvasRef.current;
    if (!modalCanvas) return;
    const ok = commitCanvasToParent(modalCanvas, true);
    if (ok) {
      // Mirror strokes onto inline canvas so user sees their signature inline too
      const inline = inlineCanvasRef.current;
      const ictx = inline?.getContext('2d');
      if (inline && ictx) {
        ictx.clearRect(0, 0, inline.width, inline.height);
        ictx.drawImage(modalCanvas, 0, 0, inline.width, inline.height);
      }
      setFullscreenOpen(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    setErrorText(null);
    setStatusText('Extraction propre de la signature sur fond transparent...');
    try {
      const cleanedUrl = await processUploadedSignatureImage(file);
      onChange(cleanedUrl);
      setStatusText('Signature importée et détourée automatiquement pour votre carte.');
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : "Impossible de traiter cette image de signature.",
      );
      setStatusText(null);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Signature du membre (apparaîtra sur la carte officielle)
          </label>
          <p className="text-[11px] text-slate-500">
            Signez directement avec le doigt ou la souris, ou importez une photo de votre signature.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setMode('draw');
              setErrorText(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              mode === 'draw'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 text-[#0E7C3A]" />
            Signer sur l&apos;écran
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setErrorText(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              mode === 'upload'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#DF5200]" />
            Importer une image
          </button>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        {/* Keep Draw Canvas mounted so toggling to Upload doesn't wipe strokes */}
        <div className={mode === 'draw' ? 'space-y-2.5' : 'hidden'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-600">Encre :</span>
              <button
                type="button"
                onClick={() => setInkColor('#172554')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                  inkColor === '#172554'
                    ? 'bg-blue-50 border-blue-400 text-blue-950'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#172554]" />
                Bleu stylo
              </button>
              <button
                type="button"
                onClick={() => setInkColor('#111827')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                  inkColor === '#111827'
                    ? 'bg-slate-100 border-slate-400 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#111827]" />
                Noire
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setErrorText(null);
                  setFullscreenOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0E7C3A] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md"
              >
                <Maximize2 className="w-3 h-3" />
                Grand écran
              </button>
              <button
                type="button"
                onClick={() => handleClearCanvas(inlineCanvasRef.current, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md"
              >
                <Eraser className="w-3.5 h-3.5 text-[#DF5200]" />
                Effacer
              </button>
              <button
                type="button"
                onClick={() => commitCanvasToParent(inlineCanvasRef.current, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-md"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valider
              </button>
            </div>
          </div>

          <div
            className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden touch-none select-none"
            style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
          >
            <canvas
              ref={inlineCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full h-44 sm:h-48 block cursor-crosshair touch-none select-none"
              style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
            />
            {!hasDrawnStrokes && !value && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400 px-4 text-center">
                <PenTool className="w-5 h-5 mb-1 opacity-60" />
                <span className="text-xs font-medium">
                  Tracez votre signature ici avec le doigt ou la souris
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute left-6 right-6 bottom-6 border-b border-slate-200" />
          </div>
        </div>

        <div className={mode === 'upload' ? 'space-y-2.5' : 'hidden'}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-[#0E7C3A] hover:bg-emerald-50/40 disabled:opacity-60 rounded-lg transition-colors"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#0E7C3A]" />
              ) : (
                <FolderOpen className="w-4 h-4 text-[#0E7C3A]" />
              )}
              Télécharger une image de signature
            </button>
            <span className="text-[11px] text-slate-500">
              PNG, JPG ou photo prise sur papier blanc (fond supprimé automatiquement)
            </span>
          </div>
        </div>

        {processing && (
          <div className="flex items-center gap-2 text-xs text-[#0E7C3A] font-medium bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{statusText}</span>
          </div>
        )}

        {errorText && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errorText}
          </div>
        )}

        {!processing && value && (
          <div className="flex items-center gap-3 p-2.5 bg-white border border-emerald-200 rounded-lg">
            <div className="w-28 h-12 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center p-1 shrink-0 overflow-hidden">
              <img
                src={resolveAssetUrl(value)}
                alt="Aperçu de la signature du membre"
                className="max-w-full max-h-full object-contain mix-blend-multiply"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E7C3A]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Signature enregistrée pour la carte officielle</span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {statusText || 'Sera imprimée sous « Signature du Membre », devant « Titulaire ».'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleClearCanvas(inlineCanvasRef.current, true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded-md shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Supprimer
            </button>
          </div>
        )}
      </div>

      {/* Grand écran mobile / tactile Signature Modal */}
      {fullscreenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/80 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E7C3A]">
                  Zone de signature tactile
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tracez votre signature sur l&apos;écran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInkColor('#172554')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                      inkColor === '#172554'
                        ? 'bg-blue-50 border-blue-400 text-blue-950'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#172554]" />
                    Bleu stylo
                  </button>
                  <button
                    type="button"
                    onClick={() => setInkColor('#111827')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                      inkColor === '#111827'
                        ? 'bg-slate-100 border-slate-400 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#111827]" />
                    Encre noire
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleClearCanvas(modalCanvasRef.current, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Eraser className="w-3.5 h-3.5 text-[#DF5200]" />
                  Recommencer
                </button>
              </div>

              <div
                className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden touch-none select-none"
                style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
              >
                <canvas
                  ref={modalCanvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="w-full h-56 sm:h-64 block cursor-crosshair touch-none select-none"
                  style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
                />
                <div className="pointer-events-none absolute left-8 right-8 bottom-8 border-b border-slate-200" />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleValidateModalSignature}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Valider la signature
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
