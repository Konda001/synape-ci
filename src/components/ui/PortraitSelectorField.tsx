import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FolderOpen,
  Loader2,
  RefreshCw,
  SwitchCamera,
  X,
} from 'lucide-react';
import { EDUCATOR_PORTRAITS } from '../../data/ivoryCoastRegions';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { processPortraitWithLightGrayBg } from '../../lib/portraitBackground';

interface PortraitSelectorFieldProps {
  value: string;
  onChange: (nextPhotoUrl: string) => void;
}

const PRESET_PORTRAITS = [
  { label: 'Portrait A', url: EDUCATOR_PORTRAITS.maleSenior },
  { label: 'Portrait B', url: EDUCATOR_PORTRAITS.femalePrincipal },
  { label: 'Portrait C', url: EDUCATOR_PORTRAITS.maleProfessor },
];

export const PortraitSelectorField: React.FC<PortraitSelectorFieldProps> = ({
  value,
  onChange,
}) => {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCamInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [processing, setProcessing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const isCustomPhoto =
    Boolean(value) && !PRESET_PORTRAITS.some((preset) => preset.url === value);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;

    const startStream = async () => {
      stopCameraStream();
      setCameraStarting(true);
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStarting(false);
        setCameraError(
          "La caméra en direct n'est pas prise en charge par ce navigateur. Utilisez la prise de photo native ci-dessous.",
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 960 },
            height: { ideal: 1280 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            "Accès à la caméra refusé ou indisponible dans cette fenêtre. Autorisez la caméra ou utilisez l'appareil photo natif ci-dessous.",
          );
        }
      } finally {
        if (!cancelled) {
          setCameraStarting(false);
        }
      }
    };

    startStream();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const handleProcessSource = async (
    source: File | HTMLVideoElement,
    mirrorHorizontal = false,
  ) => {
    setProcessing(true);
    setErrorText(null);
    setStatusText('Détection intelligente de la personne et application du fond gris clair...');
    try {
      const result = await processPortraitWithLightGrayBg(source, { mirrorHorizontal });
      onChange(result.dataUrl);
      setStatusText(
        result.usedAiSegmentation
          ? 'Personne détectée automatiquement : fond gris clair studio appliqué.'
          : 'Portrait cadré automatiquement avec arrière-plan gris clair.',
      );
      setCameraOpen(false);
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : "Impossible de traiter cette image. Veuillez réessayer avec une photo nette.",
      );
      setStatusText(null);
    } finally {
      setProcessing(false);
    }
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleProcessSource(file, false);
  };

  const handleCaptureFromVideo = async () => {
    if (!videoRef.current || !cameraReady) return;
    await handleProcessSource(videoRef.current, facingMode === 'user');
  };

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-slate-700">
        Portrait officiel d&apos;identification
      </label>

      {/* Preset Portraits (Choix du portrait) */}
      <div className="flex flex-wrap items-center gap-2.5">
        {PRESET_PORTRAITS.map((p) => (
          <button
            key={p.url}
            type="button"
            onClick={() => {
              setStatusText(null);
              setErrorText(null);
              onChange(p.url);
            }}
            className={`flex items-center gap-2 p-1.5 pr-3 rounded-lg border text-xs font-medium transition-colors ${
              value === p.url
                ? 'border-[#0E7C3A] bg-emerald-50 text-[#095E2B]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <img
              src={p.url}
              alt={p.label}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded object-cover"
            />
            {p.label}
          </button>
        ))}
      </div>

      {/* Two Custom Photo Options appearing right after Portrait selection */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800">
            Ou envoyer votre propre photo d&apos;identité (fond gris clair automatique)
          </div>
          <span className="text-[11px] text-slate-500">
            Détourage intelligent de la personne
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Option 1: Upload from Gallery */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleGalleryFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={processing}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-[#0E7C3A] hover:bg-emerald-50/40 disabled:opacity-60 rounded-lg transition-colors"
          >
            {processing ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#0E7C3A]" />
            ) : (
              <FolderOpen className="w-4 h-4 text-[#0E7C3A]" />
            )}
            Télécharger depuis la galerie
          </button>

          {/* Option 2: Direct Camera (Selfie or Rear) */}
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              setFacingMode('user');
              setCameraOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            <Camera className="w-4 h-4 text-[#F97316]" />
            Prendre une photo (Selfie / Caméra arrière)
          </button>
        </div>

        {/* Custom Photo Preview + Processing Status */}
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

        {!processing && isCustomPhoto && (
          <div className="flex items-center gap-3 p-2.5 bg-white border border-emerald-200 rounded-lg">
            <img
              src={resolveAssetUrl(value)}
              alt="Portrait personnalisé sur fond gris clair"
              className="w-12 h-14 rounded-md object-cover border border-slate-200 bg-[#E5E7EB] shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E7C3A]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Photo prête pour la carte officielle</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {statusText || 'Portrait recadré sur arrière-plan gris clair studio.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStatusText(null);
                setErrorText(null);
                onChange(PRESET_PORTRAITS[0].url);
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded-md shrink-0"
            >
              Réinitialiser
            </button>
          </div>
        )}
      </div>

      {/* Live Camera Capture Modal (Selfie & Rear Camera) */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E7C3A]">
                  Capture Portrait Carte CR80
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {facingMode === 'user' ? 'Mode Selfie (Caméra avant)' : 'Caméra arrière'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="Fermer la caméra"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Camera Mode Switcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFacingMode('user')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    facingMode === 'user'
                      ? 'bg-[#0E7C3A] text-white border-[#0E7C3A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Caméra avant (Selfie)
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode('environment')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    facingMode === 'environment'
                      ? 'bg-[#0E7C3A] text-white border-[#0E7C3A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                  Caméra arrière
                </button>
              </div>

              {/* Video Preview Stage with ID Card Silhouette Guide */}
              <div className="relative w-full aspect-[5/6] max-h-[340px] mx-auto rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />

                {/* Framing Guide */}
                {cameraReady && !cameraError && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <div className="w-40 h-52 rounded-[999px] border-2 border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.28)]" />
                    <span className="mt-2 px-2.5 py-0.5 rounded bg-slate-900/75 text-[10px] font-medium text-white">
                      Centrez le visage et les épaules
                    </span>
                  </div>
                )}

                {cameraStarting && (
                  <div className="absolute inset-0 bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-white text-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-[#F97316]" />
                    <span>Activation de la caméra...</span>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 bg-slate-900/95 p-5 flex flex-col items-center justify-center text-center gap-3 text-white">
                    <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
                    <input
                      ref={nativeCamInputRef}
                      type="file"
                      accept="image/*"
                      capture={facingMode}
                      onChange={handleGalleryFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => nativeCamInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] rounded-lg"
                    >
                      <Camera className="w-4 h-4" />
                      Ouvrir l&apos;appareil photo du téléphone
                    </button>
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-500 text-center">
                Après la capture, l&apos;arrière-plan est automatiquement remplacé par un fond gris
                clair uniforme.
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Inverser caméra
                </button>

                <button
                  type="button"
                  disabled={!cameraReady || processing}
                  onClick={handleCaptureFromVideo}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-50 rounded-lg"
                >
                  {processing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  {processing ? 'Détourage en cours...' : 'Capturer la photo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
