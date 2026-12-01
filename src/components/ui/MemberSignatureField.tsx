import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  FolderOpen,
  Loader2,
  PenTool,
  Trash2,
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

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Initialize crisp canvas buffer when mount or mode switches back to draw
  useEffect(() => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== 640 || canvas.height !== 220) {
      canvas.width = 640;
      canvas.height = 220;
    }
  }, [mode]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    setErrorText(null);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = 3.6;

    // Draw initial dot so quick taps also register
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getCanvasPoint(e);
    const midX = (prev.x + pt.x) / 2;
    const midY = (prev.y + pt.y) / 2;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
    setHasDrawnStrokes(true);
  };

  const finalizeStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = trimCanvasSignature(canvas);
    if (dataUrl) {
      setHasDrawnStrokes(true);
      onChange(dataUrl);
      setStatusText('Signature manuscrite appliquée en direct sur votre carte.');
    }
  };

  const handleClearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnStrokes(false);
    setStatusText(null);
    setErrorText(null);
    onChange('');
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
        {mode === 'draw' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-600">Couleur d&apos;encre :</span>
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

              <button
                type="button"
                onClick={handleClearPad}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md"
              >
                <Eraser className="w-3.5 h-3.5 text-[#DF5200]" />
                Effacer le tracé
              </button>
            </div>

            <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finalizeStroke}
                onPointerCancel={finalizeStroke}
                className="w-full h-36 block cursor-crosshair touch-none"
              />
              {!hasDrawnStrokes && !value && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                  <PenTool className="w-5 h-5 mb-1 opacity-60" />
                  <span className="text-xs font-medium">
                    Tracez votre signature ici avec le doigt ou la souris
                  </span>
                </div>
              )}
              {/* Baseline guide */}
              <div className="pointer-events-none absolute left-6 right-6 bottom-5 border-b border-slate-200" />
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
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
        )}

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
                {statusText || 'Sera imprimée au-dessus de « Signature du Membre ».'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearPad}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded-md shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Supprimer
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
