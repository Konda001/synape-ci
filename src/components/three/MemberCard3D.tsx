import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Globe, Layers, Mail, Phone, RotateCw, ShieldCheck } from 'lucide-react';
import { OFFICIAL_LOGO_URL, SynapeciCrest } from '../ui/SynapeciCrest';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { MemberStatus, CardStatus } from '../../types/synapeci';

export type CardTemplateId = 'modele_1' | 'modele_2';

export interface CardPreviewData {
  matricule: string;
  fullName: string;
  region: string;
  section: string;
  establishment: string;
  functionTitle: string;
  photoUrl: string;
  qrToken: string;
  memberStatus: MemberStatus;
  cardStatus: CardStatus;
  issuedAt?: string;
  expiresAt?: string;
  secretaryGeneral?: string;
  headquarters?: string;
}

interface MemberCard3DProps {
  data: CardPreviewData;
  interactive?: boolean;
  template?: CardTemplateId;
  onTemplateChange?: (template: CardTemplateId) => void;
  showTemplateSwitcher?: boolean;
}

const CARD_TEMPLATE_STORAGE_KEY = 'synapeci_default_card_template';

export function getSavedCardTemplate(): CardTemplateId {
  try {
    const val = window.localStorage.getItem(CARD_TEMPLATE_STORAGE_KEY);
    return val === 'modele_2' ? 'modele_2' : 'modele_1';
  } catch {
    return 'modele_1';
  }
}

export function saveCardTemplate(template: CardTemplateId) {
  try {
    window.localStorage.setItem(CARD_TEMPLATE_STORAGE_KEY, template);
  } catch {
    // ignore storage errors
  }
}

interface CardFaceProps {
  data: CardPreviewData;
  qrDataUrl: string;
  isRevoked: boolean;
  isUnissued: boolean;
  template: CardTemplateId;
}

export const CardFrontFace: React.FC<CardFaceProps> = ({
  data,
  isRevoked,
  isUnissued,
  qrDataUrl,
  template,
}) => {
  if (template === 'modele_2') {
    const displayDrena = data.section
      ? `${data.region.replace(/^District Autonome d'|^Région du |^Région de la |^Région des |^Région de /i, '')} (${data.section.replace(/^Section /i, '')})`
      : data.region;

    return (
      <div className="w-full h-full bg-white flex flex-col justify-between relative overflow-hidden select-none">
        {/* Top Emerald Banner */}
        <div className="relative z-10 bg-gradient-to-r from-[#065F2C] via-[#0E7C3A] to-[#0A6C32] text-white px-3.5 pt-2 pb-1.5 flex items-center gap-2.5 border-b border-white/30">
          <SynapeciCrest className="w-10 h-10 shrink-0 border-white/70" />
          <div className="min-w-0">
            <div className="text-lg font-extrabold tracking-wide leading-none">
              SYNAPE-CI
            </div>
            <div className="text-[9.5px] font-medium text-emerald-50/95 leading-tight mt-0.5 truncate">
              Syndicat National du Personnel de l&apos;Enseignement Privé
            </div>
          </div>
        </div>

        {/* Sub-header CARTE DE MEMBRE + Overlapping Right Portrait */}
        <div className="relative z-10 flex-1 flex flex-col justify-between overflow-hidden bg-gradient-to-b from-slate-50/40 via-transparent to-slate-100/40">
          {/* Centered Official SYNAPE-CI Logo Watermark in Background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 pt-4"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt=""
              referrerPolicy="no-referrer"
              className="w-36 h-36 rounded-full object-contain opacity-[0.17] mix-blend-multiply select-none"
            />
          </div>

          {/* CARTE DE MEMBRE strip */}
          <div className="relative z-10 bg-[#0B6E34] text-white px-4 py-1 pr-28 border-b-2 border-[#DF5200]">
            <span className="text-xs font-extrabold tracking-wider">
              CARTE DE MEMBRE
            </span>
          </div>

          {/* Right Overlapping Portrait */}
          <div className="absolute right-3 top-2 w-[90px] h-[108px] rounded bg-white p-1 border border-slate-200 shadow-md z-20">
            <div className="w-full h-full rounded-xs overflow-hidden bg-slate-100 relative">
              {data.photoUrl ? (
                <img
                  src={resolveAssetUrl(data.photoUrl)}
                  alt={data.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                  Photo
                </div>
              )}
              {isRevoked && (
                <div className="absolute inset-0 bg-red-900/75 flex items-center justify-center">
                  <span className="text-[9px] font-bold text-white -rotate-12 border border-white px-1">
                    RÉVOQUÉE
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Middle Body Rows */}
          <div className="relative z-10 pr-28 pt-1.5 pb-1 space-y-1">
            {/* Orange-to-transparent N° Ribbon */}
            <div
              className="px-3.5 py-0.5 text-[11px] font-bold text-white"
              style={{
                background:
                  'linear-gradient(90deg, #DF5200 0%, #EA6A15 62%, rgba(255,255,255,0) 100%)',
              }}
            >
              <span className="font-mono-tabular">
                N° : {isUnissued ? 'EN ATTENTE' : data.matricule}
              </span>
            </div>

            <div className="px-3.5 space-y-0.5 text-[10.5px] leading-snug">
              <div className="flex items-baseline gap-1 border-b border-slate-200/70 pb-0.5 truncate">
                <span className="font-bold text-[#DF5200] shrink-0">Nom :</span>
                <span className="font-bold text-[#111827] truncate">{data.fullName}</span>
              </div>
              <div className="flex items-baseline gap-1 border-b border-slate-200/70 pb-0.5 truncate">
                <span className="font-bold text-[#DF5200] shrink-0">Fonction :</span>
                <span className="font-semibold text-slate-800 truncate">{data.functionTitle}</span>
              </div>
              <div className="flex items-baseline gap-1 border-b border-slate-200/70 pb-0.5 truncate">
                <span className="font-bold text-[#DF5200] shrink-0">Établissement :</span>
                <span className="font-medium text-slate-800 truncate">{data.establishment}</span>
              </div>
              <div className="flex items-baseline gap-1 truncate">
                <span className="font-bold text-[#DF5200] shrink-0">DRENA :</span>
                <span className="font-semibold text-[#0E7C3A] truncate">{displayDrena}</span>
              </div>
            </div>
          </div>

          {/* Bottom QR + Signatures */}
          <div className="relative z-20 px-3.5 pb-1 flex items-end justify-between gap-2">
            <div className="flex items-end gap-3">
              <div className="bg-white p-0.5 rounded border border-slate-200 shadow-xs shrink-0 -mb-2">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR ${data.matricule}`}
                    className="w-12 h-12 block"
                  />
                ) : (
                  <div className="w-12 h-12 bg-slate-100 flex items-center justify-center text-[9px] text-slate-500">
                    QR
                  </div>
                )}
              </div>

              <div className="pb-0.5">
                <div className="text-[10px] italic font-semibold text-[#111827] border-b border-slate-300 px-1">
                  Signature SG
                </div>
                <div className="text-[8.5px] text-slate-500 mt-0.5 truncate max-w-[115px]">
                  {data.secretaryGeneral || 'KOFFI Brou Sylvain'}
                </div>
              </div>
            </div>

            <div className="pb-0.5 pr-1 text-right">
              <div className="text-[10px] italic font-semibold text-[#111827] border-b border-slate-300 px-1">
                Signature du Membre
              </div>
              <div className="text-[8.5px] text-slate-500 mt-0.5">Titulaire</div>
            </div>
          </div>
        </div>

        {/* Bottom Green-to-Orange Legal Strip */}
        <div
          className="relative z-10 px-4 py-1 text-center text-[10px] italic font-medium text-white"
          style={{
            background: 'linear-gradient(90deg, #07632E 0%, #0E7C3A 60%, #DF5200 100%)',
          }}
        >
          Toute falsification expose à des poursuites.
        </div>
      </div>
    );
  }

  // Modèle 1 — Institutionnel 3D (Officiel)
  return (
    <div className="w-full h-full bg-white flex flex-col justify-between relative overflow-hidden">
      {/* Header Band — Charcoal + Logo Orange/Green accent */}
      <div className="relative z-10 bg-[#111827] text-white px-4 py-2.5 flex items-center justify-between border-b-2 border-[#DF5200]">
        <div className="flex items-center gap-2.5 min-w-0">
          <SynapeciCrest className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold tracking-wider text-[#F97316]">
              RÉPUBLIQUE DE CÔTE D&apos;IVOIRE
            </div>
            <div className="text-sm font-bold tracking-tight leading-tight truncate">
              SYNAPE-CI · CARTE DE MEMBRE
            </div>
          </div>
        </div>
        <div className="flex h-5 w-8 rounded overflow-hidden border border-white/25 shrink-0">
          <div className="flex-1 bg-[#DF5200]" />
          <div className="flex-1 bg-white" />
          <div className="flex-1 bg-[#0E7C3A]" />
        </div>
      </div>

      {/* Card Body with Centered Official Logo Watermark in Background */}
      <div className="relative flex-1 px-4 py-3 flex items-center gap-3.5 bg-white overflow-hidden">
        {/* Centered Official SYNAPE-CI Logo Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        >
          <img
            src={OFFICIAL_LOGO_URL}
            alt=""
            referrerPolicy="no-referrer"
            className="w-36 h-36 rounded-full object-contain opacity-[0.17] mix-blend-multiply select-none"
          />
        </div>

        {/* Portrait Frame */}
        <div className="relative z-10 w-20 h-24 rounded-lg overflow-hidden border-2 border-[#0E7C3A]/35 bg-slate-100 shrink-0 shadow-xs">
          {data.photoUrl ? (
            <img
              src={resolveAssetUrl(data.photoUrl)}
              alt={data.fullName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
              Photo
            </div>
          )}
          {isRevoked && (
            <div className="absolute inset-0 bg-red-900/75 flex items-center justify-center">
              <span className="text-[10px] font-bold text-white -rotate-12 border border-white px-1">
                RÉVOQUÉE
              </span>
            </div>
          )}
        </div>

        {/* Member Identity Data */}
        <div className="relative z-10 flex-1 min-w-0 space-y-1">
          <div>
            <div className="text-[10px] text-slate-500 font-medium">Titulaire</div>
            <div className="text-sm font-bold text-slate-900 truncate">{data.fullName}</div>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-500 font-medium">Fonction</div>
              <div className="text-[11px] font-semibold text-slate-800 truncate">
                {data.functionTitle}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-slate-500 font-medium">Région</div>
              <div className="text-[11px] font-semibold text-[#0E7C3A] truncate">
                {data.region}
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-slate-500 font-medium">Établissement</div>
            <div className="text-[11px] font-medium text-slate-800 truncate">
              {data.establishment}
            </div>
          </div>
        </div>

        {/* Metallic Smart Chip */}
        <div
          aria-hidden="true"
          className="relative z-10 self-start mt-0.5 w-8 h-6 rounded border border-amber-600/60 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-500 opacity-95 shadow-inner shrink-0"
        />
      </div>

      {/* Footer Matricule Strip */}
      <div className="relative z-10 px-4 py-2 bg-[#F8FAF9] border-t border-[#0E7C3A]/20 flex items-center justify-between text-[11px]">
        <div>
          <span className="text-slate-500 mr-1.5">Matricule :</span>
          <span className="font-mono-tabular font-bold text-[#111827]">
            {isUnissued ? 'EN ATTENTE DE VALIDATION' : data.matricule}
          </span>
        </div>
        <span className="font-semibold text-[#DF5200]">{data.section}</span>
      </div>
    </div>
  );
};

export const CardBackFace: React.FC<CardFaceProps> = ({
  data,
  qrDataUrl,
  isRevoked,
  template,
}) => {
  if (template === 'modele_2') {
    return (
      <div className="relative w-full h-full bg-white text-[#111827] flex flex-col justify-between overflow-hidden select-none">
        {/* Centered Official SYNAPE-CI Logo Watermark in Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        >
          <img
            src={OFFICIAL_LOGO_URL}
            alt=""
            referrerPolicy="no-referrer"
            className="w-36 h-36 rounded-full object-contain opacity-[0.13] mix-blend-multiply select-none"
          />
        </div>

        {/* Top Green-to-Orange Motto Banner */}
        <div
          className="relative z-10 px-4 py-2 text-center text-white font-extrabold text-xs tracking-wider"
          style={{
            background: 'linear-gradient(90deg, #07632E 0%, #0E7C3A 58%, #DF5200 100%)',
          }}
        >
          DÉFENSE - DIGNITÉ - SOLIDARITÉ
        </div>

        {/* Bulleted Syndical Commitments */}
        <div className="relative z-10 px-5 py-2 space-y-1 text-[11px] italic font-medium text-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#DF5200] shrink-0" />
            <span>Assistance et Protection des membres.</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#DF5200] shrink-0" />
            <span>Information et Représentation.</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#DF5200] shrink-0" />
            <span>Soutien juridique en cas de besoin.</span>
          </div>
        </div>

        {/* Middle Contact Band + Authenticity Status */}
        <div className="relative z-10 px-5 py-2 bg-slate-100/60 border-y border-slate-200/70 flex items-center justify-between gap-2">
          <div className="space-y-1 text-[10.5px] font-semibold text-[#111827]">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full bg-[#0E7C3A] text-white flex items-center justify-center shrink-0">
                <Phone className="w-2.5 h-2.5" />
              </span>
              <span className="font-mono-tabular">Contact : 07 52 52 52 52</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full bg-[#0E7C3A] text-white flex items-center justify-center shrink-0">
                <Mail className="w-2.5 h-2.5" />
              </span>
              <span>Email : contact@synape-ci.org</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full bg-[#0E7C3A] text-white flex items-center justify-center shrink-0">
                <Globe className="w-2.5 h-2.5" />
              </span>
              <span>www.synape-ci.org</span>
            </div>
          </div>

          <div className="text-right text-[9.5px] space-y-0.5 shrink-0">
            <div className={`font-mono font-bold ${isRevoked ? 'text-red-600' : 'text-[#0E7C3A]'}`}>
              {isRevoked ? 'TITRE RÉVOQUÉ' : 'CARTE VALIDE'}
            </div>
            <div className="font-mono-tabular text-slate-500">
              Exp. {data.expiresAt || '2029-01-15'}
            </div>
          </div>
        </div>

        {/* Bottom Solid Orange Headquarters Strip */}
        <div
          className="relative z-10 px-4 py-1.5 text-center text-white text-xs font-bold italic"
          style={{
            background: 'linear-gradient(90deg, #D94E00 0%, #F97316 50%, #DF5200 100%)',
          }}
        >
          Siège : {data.headquarters || 'Cocody, Abidjan'}
        </div>
      </div>
    );
  }

  // Modèle 1 — Verso Sécurité & QR Code (Blanc Nuage + Bandes Noires Haut & Bas)
  return (
    <div className="relative w-full h-full bg-[#F3F6F9] text-[#111827] flex flex-col justify-between overflow-hidden select-none">
      {/* Top Black Security Strip */}
      <div className="relative z-10 h-8 bg-[#0B0F17] border-b-2 border-[#0E7C3A] flex items-center justify-between px-4 shrink-0">
        <span className="text-[10px] font-mono tracking-wide text-slate-200">
          SYNAPE-CI DIGITAL · REGISTRE NATIONAL
        </span>
        <span
          className={`text-[10px] font-mono font-bold tracking-wider ${
            isRevoked ? 'text-red-400' : 'text-emerald-400'
          }`}
        >
          {isRevoked ? 'INVALIDE' : 'AUTHENTIFIÉE'}
        </span>
      </div>

      {/* Cloud-White Center Zone ("Blanc Nuage") */}
      <div className="relative z-10 flex-1 px-4 py-2.5 flex items-center gap-4 overflow-hidden bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E8EEF5]">
        {/* Subtle Cloud-White Watermark Crest */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        >
          <img
            src={OFFICIAL_LOGO_URL}
            alt=""
            referrerPolicy="no-referrer"
            className="w-32 h-32 rounded-full object-contain opacity-[0.09] mix-blend-multiply select-none"
          />
        </div>

        {/* Verifiable QR Code */}
        <div className="relative z-10 bg-white p-1.5 rounded-lg border border-slate-200/90 shrink-0 shadow-sm">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt={`QR Code ${data.matricule}`} className="w-24 h-24 block" />
          ) : (
            <div className="w-24 h-24 bg-slate-100 flex items-center justify-center text-[10px] text-slate-500">
              QR
            </div>
          )}
        </div>

        <div className="relative z-10 space-y-1.5 text-[11px] min-w-0">
          <div className="font-bold text-[#DF5200] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#0E7C3A]" />
            <span>Contrôle d&apos;authenticité instantané</span>
          </div>
          <p className="text-slate-700 leading-snug text-[10px]">
            Cette carte est la propriété du SYNAPE-CI. Scannez ce QR Code sur la plateforme
            nationale pour vérifier l&apos;état actif du membre.
          </p>
          <div className="pt-1.5 border-t border-slate-300/80 grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <span className="text-slate-500 block">Délivrée le</span>
              <span className="font-mono-tabular font-semibold text-[#111827]">
                {data.issuedAt || '2026-01-15'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Expire le</span>
              <span className="font-mono-tabular font-semibold text-[#111827]">
                {data.expiresAt || '2029-01-15'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Black Security Strip */}
      <div className="relative z-10 h-8 bg-[#0B0F17] border-t-2 border-[#DF5200] flex items-center justify-between px-4 text-[10px] text-slate-200 shrink-0">
        <span className="truncate pr-2">
          Le Secrétaire Général :{' '}
          <strong className="font-semibold text-white">
            {data.secretaryGeneral || 'KOFFI Brou Sylvain'}
          </strong>
        </span>
        <span className="font-mono-tabular font-semibold text-emerald-400 shrink-0">
          {data.qrToken || 'NON-ASSIGNÉ'}
        </span>
      </div>
    </div>
  );
};

export const MemberCardPrintSheet: React.FC<{
  data: CardPreviewData;
  template: CardTemplateId;
}> = ({ data, template }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  useEffect(() => {
    const payload = data.qrToken || data.matricule || 'SYNAPE-CI-NON-EMISE';
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [data.qrToken, data.matricule]);

  const isRevoked =
    data.cardStatus === 'revoquee' ||
    data.memberStatus === 'suspendu' ||
    data.memberStatus === 'radie';
  const isUnissued = !data.matricule || data.cardStatus === 'non_emise';

  return (
    <div className="hidden print-only-card-sheet">
      <div className="text-xs font-semibold text-slate-700 mb-2">
        SYNAPE-CI DIGITAL · Planche d&apos;impression CR80 ({template === 'modele_1' ? 'Modèle 1 Institutionnel' : 'Modèle 2 Vert & Orange'})
      </div>
      <div className="w-[430px] aspect-[1.586/1] rounded-2xl overflow-hidden border border-slate-300 shadow-none">
        <CardFrontFace
          data={data}
          qrDataUrl={qrDataUrl}
          isRevoked={isRevoked}
          isUnissued={isUnissued}
          template={template}
        />
      </div>
      <div className="w-[430px] aspect-[1.586/1] rounded-2xl overflow-hidden border border-slate-300 shadow-none">
        <CardBackFace
          data={data}
          qrDataUrl={qrDataUrl}
          isRevoked={isRevoked}
          isUnissued={isUnissued}
          template={template}
        />
      </div>
    </div>
  );
};

export const MemberCard3D: React.FC<MemberCard3DProps> = ({
  data,
  interactive = true,
  template: controlledTemplate,
  onTemplateChange,
  showTemplateSwitcher = true,
}) => {
  const [internalTemplate, setInternalTemplate] = useState<CardTemplateId>(getSavedCardTemplate);
  const template = controlledTemplate ?? internalTemplate;

  const setTemplate = (next: CardTemplateId) => {
    if (onTemplateChange) {
      onTemplateChange(next);
    } else {
      setInternalTemplate(next);
    }
    saveCardTemplate(next);
  };

  const [flipped, setFlipped] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const payload = data.qrToken || data.matricule || 'SYNAPE-CI-NON-EMISE';
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [data.qrToken, data.matricule]);

  const handlePointer = (clientX: number, clientY: number) => {
    if (!interactive || exploded) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 22,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const resetPointer = () => {
    setTilt((prev) => ({ ...prev, rx: 0, ry: 0, active: false }));
  };

  const handleCardTap = () => {
    if (!interactive) return;
    setFlipped((f) => !f);
  };

  const isRevoked =
    data.cardStatus === 'revoquee' ||
    data.memberStatus === 'suspendu' ||
    data.memberStatus === 'radie';
  const isUnissued = !data.matricule || data.cardStatus === 'non_emise';

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Template Preset Switcher (Modèle 1 vs Modèle 2) */}
      {interactive && showTemplateSwitcher && (
        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
          role="group"
          aria-label="Sélection du modèle prédéfini de carte"
        >
          <button
            type="button"
            onClick={() => setTemplate('modele_1')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              template === 'modele_1'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Modèle 1 · Institutionnel
          </button>
          <button
            type="button"
            onClick={() => setTemplate('modele_2')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              template === 'modele_2'
                ? 'bg-[#0E7C3A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Modèle 2 · Vert &amp; Orange
          </button>
        </div>
      )}

      {/* 3D Interactive Stage */}
      <div
        ref={containerRef}
        onClick={handleCardTap}
        onMouseMove={(e) => handlePointer(e.clientX, e.clientY)}
        onMouseLeave={resetPointer}
        onTouchMove={(e) => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchEnd={resetPointer}
        className="perspective-1200 w-full max-w-[430px] aspect-[1.586/1] cursor-pointer select-none"
        role="button"
        tabIndex={0}
        aria-label="Carte de membre 3D interactive — cliquer ou toucher pour retourner"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCardTap();
          }
        }}
      >
        <div
          className="relative w-full h-full preserve-3d"
          style={{
            transform: exploded
              ? 'rotateX(16deg) rotateY(-24deg) scale(0.92)'
              : `rotateX(${tilt.rx}deg) rotateY(${(flipped ? 180 : 0) + tilt.ry}deg)`,
            transition: tilt.active
              ? 'transform 90ms ease-out'
              : 'transform 600ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* Exploded Layer 0 (PVC Core Substrate) */}
          {exploded && (
            <div
              className="absolute inset-0 rounded-2xl bg-[#111827] border border-emerald-500/40 shadow-xl"
              style={{ transform: 'translateZ(-52px)' }}
            >
              <span className="absolute bottom-2 left-3 text-[10px] font-mono text-emerald-300">
                Couche 1 · Noyau PVC CR80 Sécurisé
              </span>
            </div>
          )}

          {/* RECTO (Front Face) */}
          <div
            className="absolute inset-0 backface-hidden rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-xl"
            style={{
              transform: exploded ? 'translateZ(0px)' : 'translateZ(1px)',
            }}
          >
            {/* Dynamic Holographic Specular Sheen */}
            <div
              className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-200"
              style={{
                opacity: tilt.active ? 0.3 : 0.1,
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.9), transparent 55%)`,
              }}
            />

            <CardFrontFace
              data={data}
              qrDataUrl={qrDataUrl}
              isRevoked={isRevoked}
              isUnissued={isUnissued}
              template={template}
            />
          </div>

          {/* Exploded Layer 3 (Hologram + UV Overlay) */}
          {exploded && (
            <div
              className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#DF5200]/70 bg-gradient-to-tr from-[#DF5200]/10 via-transparent to-[#0E7C3A]/15"
              style={{ transform: 'translateZ(48px)' }}
            >
              <span className="absolute top-2 right-3 text-[10px] font-mono text-[#0E7C3A] bg-white/95 px-1.5 py-0.5 rounded border border-slate-200">
                Couche 3 · Hologramme UV &amp; Puce
              </span>
            </div>
          )}

          {/* VERSO (Back Face) */}
          <div
            className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl overflow-hidden border border-slate-300 shadow-xl"
            style={{
              transform: exploded ? 'rotateY(180deg) translateZ(30px)' : 'rotateY(180deg)',
            }}
          >
            <CardBackFace
              data={data}
              qrDataUrl={qrDataUrl}
              isRevoked={isRevoked}
              isUnissued={isUnissued}
              template={template}
            />
          </div>
        </div>
      </div>

      {/* Interactive 3D Controls Bar */}
      {interactive && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExploded(false);
              setFlipped((f) => !f);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5 text-[#0E7C3A]" />
            {flipped ? 'Voir Recto' : 'Retourner (Verso)'}
          </button>

          <button
            type="button"
            onClick={() => setExploded((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors ${
              exploded
                ? 'bg-[#111827] border-[#111827] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#DF5200]" />
            {exploded ? 'Assembler la carte' : 'Couches de sécurité 3D'}
          </button>
        </div>
      )}
    </div>
  );
};
