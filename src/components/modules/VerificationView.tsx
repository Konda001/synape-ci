import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CheckCircle2, QrCode, Search, ShieldAlert, Upload, X } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { PUBLIC_DEMO_VERIFICATION_CARDS } from '../../data/ivoryCoastRegions';
import { CardVerification } from '../../types/synapeci';
import { VerificationSeal3D } from '../three/VerificationSeal3D';
import { CardStatusText, MemberStatusText } from '../ui/SynapeciCrest';

export const VerificationView: React.FC = () => {
  const [queryInput, setQueryInput] = useState('QR-SYNAPE-CI-260115-00101-2014');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CardVerification | null>(null);
  const [status, setStatus] = useState<'idle' | 'valid' | 'revoked' | 'not_found'>('idle');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const verifyCode = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setLoading(true);
    setCameraError(null);

    // Normalize both SYNAPE-CI-... and QR-SYNAPE-CI-...
    const normalizedToken = clean.startsWith('QR-') ? clean : `QR-${clean}`;

    try {
      // 1. Live Firestore non-PII verification index lookup
      const snap = await getDoc(doc(db, 'card_verifications', normalizedToken));
      let record: CardVerification | null = null;
      if (snap.exists()) {
        record = snap.data() as CardVerification;
      } else {
        // Fallback to public demo verification fixtures if database has not been seeded yet
        const demo = PUBLIC_DEMO_VERIFICATION_CARDS.find(
          (c) => c.qrToken === normalizedToken || c.matricule === clean,
        );
        if (demo) record = demo;
      }

      if (!record) {
        setResult(null);
        setStatus('not_found');
      } else {
        setResult(record);
        const isOk =
          record.memberStatus === 'actif' &&
          record.cardStatus !== 'revoquee' &&
          record.cardStatus !== 'non_emise';
        setStatus(isOk ? 'valid' : 'revoked');
      }
    } catch {
      const demo = PUBLIC_DEMO_VERIFICATION_CARDS.find(
        (c) => c.qrToken === normalizedToken || c.matricule === clean,
      );
      if (demo) {
        setResult(demo);
        setStatus(demo.memberStatus === 'actif' ? 'valid' : 'revoked');
      } else {
        setResult(null);
        setStatus('not_found');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    verifyCode('QR-SYNAPE-CI-260115-00101-2014');
    return () => {
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      scanTimerRef.current = window.setInterval(() => {
        const v = videoRef.current;
        if (!v || v.readyState !== 4 || !ctx) return;
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code && code.data) {
          setQueryInput(code.data);
          verifyCode(code.data);
          stopCamera();
        }
      }, 250);
    } catch {
      setCameraError("Accès à la caméra refusé ou indisponible sur cet appareil.");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          setQueryInput(decoded.data);
          verifyCode(decoded.data);
        } else {
          setCameraError('Aucun QR Code SYNAPE-CI détecté dans cette image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Vérification — Contrôle QR Code
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Contrôle instantané d&apos;authenticité des cartes syndicales par scan QR ou numéro matricule
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Scanner & Search Controls */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyCode(queryInput);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-semibold text-slate-700">
              Matricule SYNAPE-CI ou jeton QR
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="SYNAPE-CI-260115-00101-2014 ou QR-SYNAPE-CI-..."
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                {loading ? 'Contrôle...' : 'Vérifier'}
              </button>
            </div>
          </form>

          {/* Camera & Image Upload Controls */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Camera className="w-4 h-4 text-[#0E7C3A]" />
                Scanner par caméra
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                <X className="w-4 h-4" />
                Arrêter la caméra
              </button>
            )}

            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
              <Upload className="w-4 h-4 text-[#DF5200]" />
              Importer image QR
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>

          {cameraError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {cameraError}
            </div>
          )}

          {cameraActive && (
            <div className="rounded-xl overflow-hidden border border-slate-300 bg-black">
              <video ref={videoRef} className="w-full max-h-[260px] object-cover" muted playsInline />
            </div>
          )}

          {/* Quick verification presets */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              Jeux de contrôle rapide (registre public)
            </div>
            <div className="flex flex-wrap gap-2">
              {PUBLIC_DEMO_VERIFICATION_CARDS.map((c) => (
                <button
                  key={c.qrToken}
                  type="button"
                  onClick={() => {
                    setQueryInput(c.matricule);
                    verifyCode(c.matricule);
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                >
                  {c.matricule} ({c.memberStatus})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Result Card + 3D Verification Seal */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <VerificationSeal3D state={status} />

            <div className="flex-1 min-w-0 space-y-3">
              {status === 'valid' && result && (
                <>
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-base">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    Carte authentique et membre actif
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={resolveAssetUrl(result.photoUrl)}
                      alt={result.fullName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{result.fullName}</div>
                      <div className="text-xs font-mono-tabular text-[#0E7C3A] font-semibold">
                        {result.matricule}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                    <div>
                      <strong>Fonction :</strong> {result.functionTitle}
                    </div>
                    <div>
                      <strong>Établissement :</strong> {result.establishment}
                    </div>
                    <div>
                      <strong>Région :</strong> {result.region} · {result.section}
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      <MemberStatusText status={result.memberStatus} />
                      <span>·</span>
                      <CardStatusText status={result.cardStatus} />
                      <span>·</span>
                      <span className="font-mono-tabular">Exp. {result.expiresAt}</span>
                    </div>
                  </div>
                </>
              )}

              {status === 'revoked' && result && (
                <>
                  <div className="flex items-center gap-2 text-red-700 font-bold text-base">
                    <ShieldAlert className="w-5 h-5 shrink-0" />
                    Carte suspendue ou révoquée
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{result.fullName}</div>
                  <div className="text-xs font-mono-tabular text-slate-600">{result.matricule}</div>
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
                    Ce titre n&apos;est plus valide pour les avantages syndicaux. Veuillez contacter la délégation régionale ({result.region}).
                  </p>
                </>
              )}

              {status === 'not_found' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-red-700 font-bold text-base">
                    <ShieldAlert className="w-5 h-5 shrink-0" />
                    Identifiant introuvable
                  </div>
                  <p className="text-xs text-slate-600">
                    Aucun dossier officiel ne correspond au code saisi. Vérifiez le numéro matricule ou signalez toute suspicion de fraude au Bureau Exécutif National.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
