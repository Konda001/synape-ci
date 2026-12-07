import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Globe,
  LayoutGrid,
  LogIn,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Settings,
  Map,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, withFirestoreRetry } from '../lib/firebase';
import { resolveAssetUrl } from '../lib/assetUrl';
import {
  buildCniLockKey,
  resolveAuthorizedUidsForRegion,
  sanitizeOptionalSignatureUrlForFirestore,
  sanitizePhotoUrlForFirestore,
} from '../lib/memberFirebaseHelpers';
import {
  dispatchCardRequestNotifications,
  formatFriendlyFirestoreError,
} from '../lib/notificationService';
import { WorkspaceTabId } from '../lib/rbac';
import {
  EDUCATOR_PORTRAITS,
  IVORY_COAST_REGIONS,
  PUBLIC_DEMO_VERIFICATION_CARDS,
} from '../data/ivoryCoastRegions';
import { ALL_WORLD_COUNTRIES, DEFAULT_NATIONALITY } from '../data/countries';
import {
  DEFAULT_SITE_SHOWCASE_CONFIG,
  ENROLLMENT_STEPS,
  PLATFORM_MODULES_OVERVIEW,
  STAFF_CATEGORIES_INFO,
  SYNAPECI_INSTITUTIONAL_CONTACT,
  SYNAPECI_MISSIONS,
} from '../data/unionContent';
import {
  CardTemplateId,
  computeCardExpiryDate,
  computeNextSequentialMemberNumber,
  extractTeachingStartYear2,
  MemberDossier,
  NavSectionId,
  PlatformSettings,
  PublicMemberCounter,
  RegionGeoNode,
  resolveMatriculePrefix,
  resolveSecretaryGeneralName,
  resolveStampModel,
  SiteShowcaseConfig,
  StaffCategory,
  StructureUnit,
  UserAccount,
} from '../types/synapeci';
import { MemberCard3D } from './three/MemberCard3D';
import { NationalTerritorial3D } from './three/NationalTerritorial3D';
import { CardRequestToast, CardRequestToastState } from './ui/CardRequestToast';
import { MemberSignatureField } from './ui/MemberSignatureField';
import { PortraitSelectorField } from './ui/PortraitSelectorField';
import { SynapeciCrest, Tactile3DCard } from './ui/SynapeciCrest';

export type SiteSectionId =
  | 'accueil'
  | 'syndicat'
  | 'adhesion'
  | 'verification'
  | 'plateforme';

const ADHESION_DRAFT_KEY = 'synapeci_adhesion_draft_v1';

interface AdhesionDraft {
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  dateOfBirth: string;
  cniNumber: string;
  nationalityMode?: 'ci' | 'autre';
  nationality?: string;
  phone: string;
  email: string;
  region: string;
  department: string;
  section: string;
  establishment: string;
  functionTitle: string;
  teachingStartDate?: string;
  staffCategory: StaffCategory;
  photoChoice: string;
  memberSignatureUrl?: string;
  cardTemplate?: CardTemplateId;
  requestCardWithSignup?: boolean;
  pendingSubmit?: boolean;
}

const MODULE_ICONS: Record<NavSectionId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutGrid,
  membres: Users,
  inscriptions: UserPlus,
  cartes: CreditCard,
  verification: QrCode,
  structures: Map,
  cotisations: Wallet,
  statistiques: TrendingUp,
  utilisateurs: Shield,
  parametres: Settings,
};

/* -------------------------------------------------------------------------- */
/* 1. ACCUEIL — Site Web Vitrine Institutionnel + Aperçus Interactifs         */
/* -------------------------------------------------------------------------- */

interface ShowcasePhotoFrameProps {
  src: string;
  alt: string;
  aspectClass: string;
  fallbackTitle: string;
  children?: React.ReactNode;
}

const ShowcasePhotoFrame: React.FC<ShowcasePhotoFrameProps> = ({
  src,
  alt,
  aspectClass,
  fallbackTitle,
  children,
}) => {
  const [failed, setFailed] = useState(false);

  const resolvedSrc = resolveAssetUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-gradient-to-br from-[#064E24] via-[#0E7C3A] to-[#111827]`}
    >
      {resolvedSrc && !failed ? (
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-white">
          <SynapeciCrest className="w-12 h-12 opacity-90" />
          <div className="text-sm font-semibold text-emerald-50">{fallbackTitle}</div>
        </div>
      )}
      {children}
    </div>
  );
};

interface VitrineHomeViewProps {
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  regions?: RegionGeoNode[];
  members: MemberDossier[];
  structures: StructureUnit[];
  isAuthenticated: boolean;
  onNavigateSite: (section: SiteSectionId) => void;
  onOpenPlatformModule: (moduleId: NavSectionId) => void;
}

export const VitrineHomeView: React.FC<VitrineHomeViewProps> = ({
  settings,
  siteConfig,
  regions,
  members,
  structures,
  isAuthenticated,
  onNavigateSite,
  onOpenPlatformModule,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const [selectedRegion, setSelectedRegion] = useState(activeRegions[0].name);

  useEffect(() => {
    if (activeRegions.length > 0 && !activeRegions.some((r) => r.name === selectedRegion)) {
      setSelectedRegion(activeRegions[0].name);
    }
  }, [activeRegions, selectedRegion]);

  const activeSite = useMemo(
    () => ({
      ...DEFAULT_SITE_SHOWCASE_CONFIG,
      ...(siteConfig || {}),
    }),
    [siteConfig],
  );

  const demoCard = useMemo(() => {
    const base = PUBLIC_DEMO_VERIFICATION_CARDS[0];
    return {
      ...base,
      expiresAt: computeCardExpiryDate(base.issuedAt, settings?.cardValidityYears ?? 3),
      secretaryGeneral: resolveSecretaryGeneralName(settings?.secretaryGeneral),
      stampModel: resolveStampModel(settings?.stampModel),
      stampConfig: settings?.stampConfig,
      headquarters: settings?.headquarters || 'Cocody, Abidjan',
      contactPhone: activeSite.contactPhone,
      contactEmail: activeSite.contactEmail,
      contactWebsite: activeSite.contactWebsite,
      unionName: settings?.unionName,
      acronym: settings?.acronym,
    };
  }, [settings, activeSite]);

  const activeRegionMeta = useMemo(
    () => activeRegions.find((r) => r.name === selectedRegion) || activeRegions[0],
    [activeRegions, selectedRegion],
  );

  const activeRegionMemberCount = useMemo(
    () => members.filter((m) => m.region === selectedRegion).length,
    [members, selectedRegion],
  );

  const activeRegionStructureCount = useMemo(
    () => structures.filter((s) => s.region === selectedRegion).length,
    [structures, selectedRegion],
  );

  const annualDues = settings?.annualDuesFcfa ?? 12000;
  const validityYears = settings?.cardValidityYears ?? 3;

  const gallerySlots = useMemo(
    () => [
      {
        url: activeSite.galleryImage1Url,
        title: activeSite.galleryImage1Title,
        caption: activeSite.galleryImage1Caption,
      },
      {
        url: activeSite.galleryImage2Url,
        title: activeSite.galleryImage2Title,
        caption: activeSite.galleryImage2Caption,
      },
      {
        url: activeSite.galleryImage3Url,
        title: activeSite.galleryImage3Title,
        caption: activeSite.galleryImage3Caption,
      },
    ],
    [activeSite],
  );

  return (
    <div className="space-y-12">
      {/* COMMUNIQUÉ OFFICIEL DU SECRÉTARIAT GÉNÉRAL */}
      {activeSite.announcementText.trim().length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 text-slate-700">
            <span className="font-bold text-[#DF5200] shrink-0">Communiqué national :</span>
            <span>{activeSite.announcementText}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSite('adhesion')}
            className="font-semibold text-[#0E7C3A] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Déposer un dossier
          </button>
        </div>
      )}

      {/* HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-1">
        <div className="lg:col-span-6 space-y-5">
          <div className="flex items-center gap-3">
            <SynapeciCrest className="w-12 h-12 shrink-0" />
            <div className="space-y-0.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#DF5200]">
                {settings?.unionName ||
                  "Syndicat National des Acteurs du Privé de l'Éducation de Côte d'Ivoire"}
              </div>
              <div className="text-xs text-slate-500">
                {SYNAPECI_INSTITUTIONAL_CONTACT.motto} · Siège :{' '}
                {settings?.headquarters || 'Cocody, Abidjan'}
              </div>
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#111827] tracking-tight leading-[1.12] text-balance">
            {activeSite.heroTitle}
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            {activeSite.heroSubtitle}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigateSite('adhesion')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Adhérer en ligne
            </button>

            <button
              type="button"
              onClick={() => onNavigateSite('verification')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#111827] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#DF5200]" />
              Vérifier une carte QR
            </button>

            <button
              type="button"
              onClick={() =>
                isAuthenticated ? onOpenPlatformModule('dashboard') : onNavigateSite('plateforme')
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#DF5200] hover:text-[#b94300] transition-colors whitespace-nowrap"
            >
              Ouvrir la plateforme
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3D Card Showcase */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col items-center gap-4">
          <div className="w-full flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="text-xs font-semibold text-slate-700">
              Carte officielle CR80 — Aperçu 3D recto-verso
            </div>
            <span className="px-2.5 py-1 text-[11px] font-medium rounded-md border bg-[#111827] text-white border-[#111827]">
              Spécimen officiel
            </span>
          </div>

          <MemberCard3D data={demoCard} />
        </div>
      </section>

      {/* NATIONAL METRICS STRIP (Grounded in configured data) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">Couverture nationale</div>
          <div className="text-2xl font-bold text-[#111827] font-mono-tabular">
            {activeRegions.length} pôles
          </div>
          <div className="text-xs text-[#0E7C3A] font-medium">
            Districts et régions couverts
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">Cotisation annuelle officielle</div>
          <div className="text-2xl font-bold text-[#111827] font-mono-tabular">
            {annualDues.toLocaleString('fr-FR')} FCFA
          </div>
          <div className="text-xs text-slate-500">Barème national configuré</div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">Validité de la carte CR80</div>
          <div className="text-2xl font-bold text-[#111827] font-mono-tabular">
            {validityYears} ans
          </div>
          <div className="text-xs text-[#DF5200] font-medium">
            Modèle 1 Institutionnel recto-verso avec QR unique
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">
            {isAuthenticated ? 'Adhérents synchronisés' : 'Modules intégrés'}
          </div>
          <div className="text-2xl font-bold text-[#111827] font-mono-tabular">
            {isAuthenticated ? members.length : PLATFORM_MODULES_OVERVIEW.length}
          </div>
          <div className="text-xs text-slate-500">
            {isAuthenticated
              ? 'Dossiers actifs & en attente'
              : 'Gestion complète sur ce site'}
          </div>
        </div>
      </section>

      {/* ZONES IMAGES D'ACCUEIL — À LA UNE + GALERIE INSTITUTIONNELLE */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
              Vie syndicale &amp; Établissements
            </div>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight mt-0.5">
              {activeSite.galleryTitle}
            </h2>
            {activeSite.gallerySubtitle && (
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                {activeSite.gallerySubtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateSite('syndicat')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#DF5200] hover:text-[#b94300] whitespace-nowrap"
          >
            Voir les délégations régionales
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Grande zone image principale 16:9 */}
        <div className="group rounded-2xl overflow-hidden border border-slate-200 bg-white">
          <ShowcasePhotoFrame
            src={activeSite.heroBannerUrl}
            alt={activeSite.heroBannerCaption || activeSite.heroTitle}
            aspectClass="aspect-[16/9] max-h-[460px]"
            fallbackTitle={activeSite.heroTitle}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-5 sm:p-8">
              <div className="max-w-3xl space-y-1.5 text-white">
                <div className="text-xs font-semibold text-[#F97316]">
                  {settings?.acronym || 'SYNAPE-CI'} · Côte d&apos;Ivoire
                </div>
                <p className="text-base sm:text-xl font-bold leading-snug">
                  {activeSite.heroBannerCaption}
                </p>
              </div>
            </div>
          </ShowcasePhotoFrame>
        </div>

        {/* Grille de 3 zones images 4:3 configurables */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {gallerySlots.map((slot, idx) => (
            <article
              key={`gallery-slot-${idx}`}
              className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <ShowcasePhotoFrame
                src={slot.url}
                alt={slot.title || `Illustration SYNAPE-CI ${idx + 1}`}
                aspectClass="aspect-[4/3]"
                fallbackTitle={slot.title || 'SYNAPE-CI'}
              />
              <div className="p-4 space-y-1.5 flex-1">
                <h3 className="text-sm font-bold text-[#111827] leading-snug">
                  {slot.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{slot.caption}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* MISSIONS SYNDICALES */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#DF5200]">
              Mandat &amp; Engagements
            </div>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight mt-0.5">
              Les quatre piliers du SYNAPE-CI
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSite('syndicat')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E7C3A] hover:text-[#095E2B]"
          >
            Découvrir les structures et catégories
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SYNAPECI_MISSIONS.map((mission) => (
            <Tactile3DCard
              key={mission.index}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="text-xs font-bold font-mono-tabular text-[#DF5200]">
                  {mission.index}.
                </div>
                <h3 className="text-sm font-bold text-[#111827] leading-snug">
                  {mission.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{mission.summary}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 text-[11px] font-medium text-[#0E7C3A]">
                {mission.outcome}
              </div>
            </Tactile3DCard>
          ))}
        </div>
      </section>

      {/* PARCOURS D'ADHÉSION EN 4 ÉTAPES */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
              Processus d&apos;identification numérique
            </div>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight mt-0.5">
              De l&apos;inscription en ligne à la carte officielle vérifiable
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSite('adhesion')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg self-start whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-[#F97316]" />
            Démarrer une adhésion
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {ENROLLMENT_STEPS.map((item) => (
            <div key={item.step} className="space-y-2 border-t-2 border-slate-200 pt-3">
              <div className="text-xs font-bold font-mono-tabular text-[#0E7C3A]">
                Étape {item.step}
              </div>
              <h3 className="text-sm font-bold text-[#111827]">{item.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* RÉSEAU TERRITORIAL 3D + INSPECTEUR RÉGIONAL */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
              Implantation nationale en Côte d&apos;Ivoire
            </h2>
            <p className="text-sm text-slate-600">
              Cliquez sur un pôle régional dans la carte 3D pour consulter ses départements et sections
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0E7C3A]">
            Région sélectionnée : {selectedRegion}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8">
            <NationalTerritorial3D
              members={members}
              regions={activeRegions}
              selectedRegion={selectedRegion}
              onSelectRegion={setSelectedRegion}
            />
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-mono-tabular font-bold text-[#DF5200]">
                    Code pôle : {activeRegionMeta.code}
                  </div>
                  <h3 className="text-lg font-bold text-[#111827] mt-0.5">
                    {activeRegionMeta.name}
                  </h3>
                  <div className="text-xs text-slate-500">
                    Chef-lieu : {activeRegionMeta.capital}
                  </div>
                </div>
                <MapPin className="w-5 h-5 text-[#0E7C3A] shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-slate-100">
                  <div className="text-slate-500">Sections actives</div>
                  <div className="text-lg font-bold text-[#111827] font-mono-tabular mt-0.5">
                    {activeRegionMeta.sections.length}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-slate-100">
                  <div className="text-slate-500">
                    {isAuthenticated ? 'Dossiers / Structures' : 'Départements'}
                  </div>
                  <div className="text-lg font-bold text-[#0E7C3A] font-mono-tabular mt-0.5">
                    {isAuthenticated
                      ? `${activeRegionMemberCount} / ${activeRegionStructureCount}`
                      : activeRegionMeta.departments.length}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Départements &amp; communes rattachés
                </div>
                <div className="text-xs text-slate-600 leading-relaxed">
                  {activeRegionMeta.departments.join(' · ')}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  DRENA &amp; Sections syndicales répertoriées
                </div>
                <ul className="space-y-1 text-xs text-slate-600">
                  {activeRegionMeta.sections.map((sec) => (
                    <li key={sec} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0E7C3A] shrink-0" />
                      <span>{sec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {activeRegionMeta.regionalOfficerName && (
                <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs">
                  <div className="text-[11px] text-slate-500">Délégué régional</div>
                  <div className="font-semibold text-slate-900">
                    {activeRegionMeta.regionalOfficerName}
                  </div>
                  {activeRegionMeta.regionalOfficerPhone && (
                    <div className="font-mono-tabular text-[11px] text-[#0E7C3A]">
                      {activeRegionMeta.regionalOfficerPhone}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigateSite('adhesion')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Adhérer dans cette région
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. SYNDICAT & MISSIONS — Gouvernance, Catégories & Annuaire Territorial    */
/* -------------------------------------------------------------------------- */

interface SyndicatMissionsViewProps {
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  regions?: RegionGeoNode[];
  structures: StructureUnit[];
  onNavigateSite: (section: SiteSectionId) => void;
}

export const SyndicatMissionsView: React.FC<SyndicatMissionsViewProps> = ({
  settings,
  siteConfig,
  regions,
  structures,
  onNavigateSite,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (regionFilter !== 'ALL' && !activeRegions.some((r) => r.name === regionFilter)) {
      setRegionFilter('ALL');
    }
  }, [activeRegions, regionFilter]);

  const filteredRegions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeRegions.filter((r) => {
      if (regionFilter !== 'ALL' && r.name !== regionFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.capital.toLowerCase().includes(q) ||
        r.departments.some((d) => d.toLowerCase().includes(q)) ||
        r.sections.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [activeRegions, regionFilter, searchTerm]);

  return (
    <div className="space-y-10 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-bold uppercase tracking-wider text-[#DF5200]">
            Institution &amp; Organisation Territoriale
          </div>
          <h1 className="text-3xl font-bold text-[#111827] tracking-tight">
            {settings?.unionName ||
              "Syndicat National des Acteurs du Privé de l'Éducation de Côte d'Ivoire"}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Organisé du niveau établissement jusqu&apos;au Bureau Exécutif National à{' '}
            {settings?.headquarters || 'Cocody, Abidjan'}, le {settings?.acronym || 'SYNAPE-CI'}{' '}
            fédère l&apos;ensemble des personnels de l&apos;enseignement privé autour de la devise «{' '}
            {SYNAPECI_INSTITUTIONAL_CONTACT.motto} ».
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-1.5 shrink-0">
          <div className="font-bold text-[#111827]">Secrétariat Général National</div>
          <div className="text-slate-700 font-medium">
            {resolveSecretaryGeneralName(settings?.secretaryGeneral)}
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <Phone className="w-3.5 h-3.5 text-[#0E7C3A]" />
            <span className="font-mono-tabular">
              {siteConfig?.contactPhone || SYNAPECI_INSTITUTIONAL_CONTACT.phone}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <Mail className="w-3.5 h-3.5 text-[#DF5200]" />
            <span>{siteConfig?.contactEmail || SYNAPECI_INSTITUTIONAL_CONTACT.email}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <Globe className="w-3.5 h-3.5 text-[#0E7C3A]" />
            <span>{siteConfig?.contactWebsite || SYNAPECI_INSTITUTIONAL_CONTACT.website}</span>
          </div>
        </div>
      </div>

      {/* Catégories professionnelles couvertes */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#111827]">
            Catégories professionnelles représentées
          </h2>
          <p className="text-sm text-slate-600">
            Tout acteur exerçant dans un établissement privé agréé en Côte d&apos;Ivoire est éligible à
            l&apos;identification officielle
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {STAFF_CATEGORIES_INFO.map((item, idx) => (
            <div
              key={item.category}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
            >
              <div className="text-xs font-mono-tabular font-bold text-[#0E7C3A]">
                0{idx + 1}.
              </div>
              <h3 className="text-sm font-bold text-[#111827] leading-snug">{item.category}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{item.scope}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Annuaire des Régions & Sections */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#111827]">
              Annuaire national des délégations et sections
            </h2>
            <p className="text-sm text-slate-600">
              {structures.length > 0
                ? `${activeRegions.length} pôles régionaux et ${structures.length} structures synchronisées`
                : `${activeRegions.length} pôles régionaux et leurs DRENA / sections locales rattachées`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher ville, DRENA, section..."
                className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
            >
              <option value="ALL">Toutes les régions ({activeRegions.length})</option>
              {activeRegions.map((r) => (
                <option key={r.code} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRegions.map((reg) => {
            const liveUnits = structures.filter((s) => s.region === reg.name);
            return (
              <div
                key={reg.code}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono-tabular font-bold text-[#DF5200]">
                      {reg.code} · {reg.capital}
                    </div>
                    <h3 className="text-base font-bold text-[#111827]">{reg.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSite('adhesion')}
                    className="text-xs font-semibold text-[#0E7C3A] hover:underline whitespace-nowrap"
                  >
                    Adhérer ici
                  </button>
                </div>

                <div className="text-xs text-slate-600">
                  <strong>Départements :</strong> {reg.departments.join(', ')}
                </div>

                {reg.regionalOfficerName && (
                  <div className="text-xs text-slate-700">
                    <strong>Délégué régional :</strong> {reg.regionalOfficerName}
                    {reg.regionalOfficerPhone ? ` (${reg.regionalOfficerPhone})` : ''}
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-700">DRENA / Sections locales :</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    {reg.sections.map((sec) => {
                      const drenaOff = reg.drenaOfficers?.[sec];
                      return (
                        <span key={sec} className="inline-flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0E7C3A]" />
                          <span>
                            {sec}
                            {drenaOff?.name ? ` (${drenaOff.name})` : ''}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {liveUnits.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500">
                      Délégations et établissements enregistrés ({liveUnits.length})
                    </div>
                    {liveUnits.slice(0, 3).map((u) => (
                      <div
                        key={u.id}
                        className="text-xs text-slate-700 flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Building2 className="w-3.5 h-3.5 text-[#DF5200] shrink-0" />
                          <span className="truncate">{u.name}</span>
                        </span>
                        {u.delegateName && (
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {u.delegateName}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. ADHÉSION EN LIGNE — Formulaire + Aperçu Carte 3D + Dépôt Firestore      */
/* -------------------------------------------------------------------------- */

interface PublicAdhesionViewProps {
  members: MemberDossier[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  regions?: RegionGeoNode[];
  memberCounter: PublicMemberCounter | null;
  signingIn: boolean;
  onSignIn: () => Promise<void>;
  onNavigateSite: (section: SiteSectionId) => void;
  onOpenPlatformModule: (moduleId: WorkspaceTabId) => void;
}

function loadSavedDraft(): Partial<AdhesionDraft> | null {
  try {
    const raw = window.sessionStorage.getItem(ADHESION_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Partial<AdhesionDraft>) : null;
  } catch {
    return null;
  }
}

export const PublicAdhesionView: React.FC<PublicAdhesionViewProps> = ({
  members,
  currentUser,
  settings,
  siteConfig,
  regions,
  memberCounter,
  signingIn,
  onSignIn,
  onNavigateSite,
  onOpenPlatformModule,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const initialDraft = useMemo(() => loadSavedDraft(), []);

  const [lastName, setLastName] = useState(initialDraft?.lastName || '');
  const [firstName, setFirstName] = useState(initialDraft?.firstName || '');
  const [gender, setGender] = useState<'M' | 'F'>(initialDraft?.gender || 'M');
  const [dateOfBirth, setDateOfBirth] = useState(initialDraft?.dateOfBirth || '1988-06-15');
  const [cniNumber, setCniNumber] = useState(initialDraft?.cniNumber || '');
  const [nationalityMode, setNationalityMode] = useState<'ci' | 'autre'>(
    initialDraft?.nationalityMode === 'autre' ? 'autre' : 'ci',
  );
  const [nationality, setNationality] = useState(
    initialDraft?.nationality || DEFAULT_NATIONALITY,
  );
  const [phone, setPhone] = useState(initialDraft?.phone || '');
  const [email, setEmail] = useState(initialDraft?.email || '');
  const [region, setRegion] = useState(initialDraft?.region || activeRegions[0].name);
  const [department, setDepartment] = useState(
    initialDraft?.department || activeRegions[0].departments[0],
  );
  const [section, setSection] = useState(
    initialDraft?.section || activeRegions[0].sections[0],
  );
  const [establishment, setEstablishment] = useState(initialDraft?.establishment || '');
  const [staffCategory, setStaffCategory] = useState<StaffCategory>(
    initialDraft?.staffCategory || 'Enseignant du secondaire',
  );
  const [functionTitle, setFunctionTitle] = useState(initialDraft?.functionTitle || '');
  const [teachingStartDate, setTeachingStartDate] = useState(
    initialDraft?.teachingStartDate || '',
  );
  const [photoChoice, setPhotoChoice] = useState(
    initialDraft?.photoChoice || EDUCATOR_PORTRAITS.maleSenior,
  );
  const [memberSignatureUrl, setMemberSignatureUrl] = useState(
    initialDraft?.memberSignatureUrl || '',
  );
  const cardTemplate: CardTemplateId = 'modele_1';
  const [requestCardWithSignup, setRequestCardWithSignup] = useState<boolean>(
    initialDraft?.requestCardWithSignup ?? true,
  );
  const [pendingAutoSubmit, setPendingAutoSubmit] = useState(Boolean(initialDraft?.pendingSubmit));

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [screenNotification, setScreenNotification] = useState<CardRequestToastState | null>(null);
  const [submittedDossierId, setSubmittedDossierId] = useState<string | null>(null);
  const [liveCounter, setLiveCounter] = useState<PublicMemberCounter | null>(memberCounter);

  useEffect(() => {
    if (memberCounter) {
      setLiveCounter(memberCounter);
    }
  }, [memberCounter]);

  // Poll public member registration counter every 10 seconds
  useEffect(() => {
    let active = true;
    const pollCounter = () => {
      getDoc(doc(db, 'public_stats', 'member_counter'))
        .then((snap) => {
          if (active && snap.exists()) {
            setLiveCounter(snap.data() as PublicMemberCounter);
          }
        })
        .catch(() => undefined);
    };
    pollCounter();
    const timer = window.setInterval(pollCounter, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const selectedRegionMeta = useMemo(
    () => activeRegions.find((r) => r.name === region) || activeRegions[0],
    [activeRegions, region],
  );

  useEffect(() => {
    if (activeRegions.length === 0) return;
    const found = activeRegions.find((r) => r.name === region);
    if (!found) {
      const first = activeRegions[0];
      setRegion(first.name);
      setDepartment(first.departments[0] || first.capital);
      setSection(first.sections[0] || `DRENA ${first.capital}`);
      return;
    }
    if (found.departments.length > 0 && !found.departments.includes(department)) {
      setDepartment(found.departments[0]);
    }
    if (found.sections.length > 0 && !found.sections.includes(section)) {
      setSection(found.sections[0]);
    }
  }, [activeRegions, region, department, section]);

  // Save draft continuously so nothing is lost across Google authentication
  useEffect(() => {
    try {
      const payload: AdhesionDraft = {
        firstName,
        lastName,
        gender,
        dateOfBirth,
        cniNumber,
        nationalityMode,
        nationality,
        phone,
        email,
        region,
        department,
        section,
        establishment,
        functionTitle,
        teachingStartDate,
        staffCategory,
        photoChoice,
        memberSignatureUrl,
        cardTemplate,
        requestCardWithSignup,
        pendingSubmit: pendingAutoSubmit,
      };
      window.sessionStorage.setItem(ADHESION_DRAFT_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    firstName,
    lastName,
    gender,
    dateOfBirth,
    cniNumber,
    nationalityMode,
    nationality,
    phone,
    email,
    region,
    department,
    section,
    establishment,
    functionTitle,
    teachingStartDate,
    staffCategory,
    photoChoice,
    memberSignatureUrl,
    requestCardWithSignup,
    pendingAutoSubmit,
  ]);

  const resolvedNationality =
    nationalityMode === 'autre' ? nationality.trim() : DEFAULT_NATIONALITY;

  const duplicateMatch = useMemo(() => {
    const cleanCni = cniNumber.trim().toUpperCase();
    const cleanPhone = phone.replace(/\s+/g, '');
    const cleanEmail = email.trim().toLowerCase();
    const targetNat = resolvedNationality || DEFAULT_NATIONALITY;
    return members.find(
      (m) =>
        (cleanCni.length >= 4 &&
          m.cniNumber.toUpperCase() === cleanCni &&
          (m.nationality || DEFAULT_NATIONALITY) === targetNat) ||
        (cleanPhone.length >= 8 && m.phone.replace(/\s+/g, '') === cleanPhone) ||
        (cleanEmail.length >= 5 && m.email.toLowerCase() === cleanEmail),
    );
  }, [members, cniNumber, resolvedNationality, phone, email]);

  const handleRegionChange = (nextReg: string) => {
    setRegion(nextReg);
    const meta = activeRegions.find((r) => r.name === nextReg);
    if (meta) {
      setDepartment(meta.departments[0] || meta.capital);
      setSection(meta.sections[0] || `DRENA ${meta.capital}`);
    }
  };

  const commitDossierToFirestore = async (actor: UserAccount) => {
    setFeedback(null);

    if (lastName.trim().length < 2 || firstName.trim().length < 2) {
      setFeedback({
        type: 'err',
        text: 'Veuillez renseigner votre nom et vos prénoms (minimum 2 caractères).',
      });
      return;
    }

    if (cniNumber.trim().length < 4 || phone.trim().length < 6) {
      setFeedback({
        type: 'err',
        text: "Veuillez saisir un numéro de pièce d'identité valide et un numéro de téléphone joignable.",
      });
      return;
    }

    if (nationalityMode === 'autre' && !nationality.trim()) {
      setFeedback({
        type: 'err',
        text: 'Veuillez sélectionner votre pays de nationalité dans la liste déroulante.',
      });
      return;
    }

    if (!teachingStartDate.trim()) {
      setFeedback({
        type: 'err',
        text: "Veuillez indiquer votre date de début d'enseignement.",
      });
      return;
    }

    if (settings?.strictDuplicateCheck !== false && duplicateMatch) {
      setPendingAutoSubmit(false);
      setFeedback({
        type: 'err',
        text: `Doublon détecté : ${duplicateMatch.lastName} ${duplicateMatch.firstName} (${duplicateMatch.matricule || 'En attente'}) utilise déjà ce numéro de pièce, téléphone ou email.`,
      });
      return;
    }

    setSubmitting(true);
    const nowTs = Date.now();
    const memberId = `mem-${nowTs}`;
    const cardReqId = `req-card-${nowTs}`;
    const logId = `log-adh-${nowTs}`;
    const safeLastName = lastName.trim().toUpperCase().slice(0, 80);
    const safeFirstName = firstName.trim().slice(0, 80);
    const safeFullName = `${safeLastName} ${safeFirstName}`.slice(0, 160);
    const safeActorName = (actor.displayName || actor.email || 'Adhérent SYNAPE-CI').slice(0, 120);
    const safePhotoUrl = sanitizePhotoUrlForFirestore(photoChoice, EDUCATOR_PORTRAITS.maleSenior);
    const safeSignatureUrl = sanitizeOptionalSignatureUrlForFirestore(memberSignatureUrl);
    const finalNationality = (
      nationalityMode === 'autre' ? nationality.trim() : DEFAULT_NATIONALITY
    ).slice(0, 80);
    const cniKey = buildCniLockKey(cniNumber, finalNationality);

    try {
      // Cross-account CNI uniqueness check when strictDuplicateCheck is active
      let canCreateCniLock = Boolean(cniKey);
      if (cniKey) {
        try {
          const existingLock = await getDoc(doc(db, 'cni_locks', cniKey));
          if (existingLock.exists()) {
            canCreateCniLock = false;
            if (settings?.strictDuplicateCheck !== false) {
              setPendingAutoSubmit(false);
              setSubmitting(false);
              setFeedback({
                type: 'err',
                text: `Ce numéro CNI (${cniNumber.trim().toUpperCase()}) est déjà associé à un dossier enregistré dans le registre national SYNAPE-CI.`,
              });
              return;
            }
          }
        } catch {
          canCreateCniLock = false;
        }
      }

      const authorizedUids = await resolveAuthorizedUidsForRegion(
        region,
        actor.uid,
        [],
        activeRegions,
      );

      let prevReg = 0;
      let prevIssued = 0;
      let prevSeq = 0;
      try {
        const counterSnap = await getDoc(doc(db, 'public_stats', 'member_counter'));
        if (counterSnap.exists()) {
          const cData = counterSnap.data() as PublicMemberCounter;
          prevReg = Number(cData.registeredCount) || 0;
          prevIssued = Number(cData.issuedCount) || 0;
          prevSeq = Number(cData.lastSequence) || 0;
        }
      } catch {
        // default to 0 if unavailable
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'members', memberId), {
        id: memberId,
        matricule: '',
        firstName: safeFirstName,
        lastName: safeLastName,
        gender,
        dateOfBirth: dateOfBirth.slice(0, 20),
        cniNumber: cniNumber.trim().toUpperCase().slice(0, 40),
        nationality: finalNationality,
        phone: phone.trim().slice(0, 30),
        email: (email.trim() || actor.email || '').slice(0, 160),
        photoUrl: safePhotoUrl,
        memberSignatureUrl: safeSignatureUrl,
        region: region.slice(0, 80),
        department: department.slice(0, 80),
        section: section.slice(0, 80),
        establishment: establishment.trim().slice(0, 140),
        functionTitle: functionTitle.trim().slice(0, 80),
        teachingStartDate: teachingStartDate.slice(0, 20),
        staffCategory,
        status: 'en_attente',
        cardStatus: 'non_emise',
        cardTemplate,
        cardRequested: requestCardWithSignup,
        qrToken: '',
        createdBy: actor.uid,
        authorizedUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (canCreateCniLock && cniKey) {
        batch.set(doc(db, 'cni_locks', cniKey), {
          cniKey,
          ownerUid: actor.uid,
          memberId,
          createdAt: serverTimestamp(),
        });
      }

      if (requestCardWithSignup) {
        batch.set(doc(db, 'card_requests', cardReqId), {
          id: cardReqId,
          memberId,
          matricule: '',
          fullName: safeFullName,
          region: region.slice(0, 80),
          section: section.slice(0, 80),
          establishment: establishment.trim().slice(0, 140),
          functionTitle: functionTitle.trim().slice(0, 80),
          photoUrl: safePhotoUrl,
          memberSignatureUrl: safeSignatureUrl,
          cardTemplate,
          requestType: 'premiere_carte',
          status: 'en_attente',
          notes: "Demande initiale jointe lors de l'inscription en ligne.",
          rejectionReason: '',
          requestedBy: actor.uid,
          authorizedUids,
          processedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: requestCardWithSignup ? 'DEPOT_ADHESION_ET_CARTE' : 'DEPOT_ADHESION_PORTAIL',
        targetType: 'membre',
        targetId: memberId,
        summary: `Demande d'adhésion${requestCardWithSignup ? ' + carte officielle' : ''} soumise par ${safeFullName} (${region}).`.slice(
          0,
          300,
        ),
        actorUid: actor.uid,
        actorName: safeActorName.length >= 2 ? safeActorName : 'Membre SYNAPE-CI',
        actorRole: actor.role || 'membre',
        region: region.slice(0, 80),
        createdAt: serverTimestamp(),
      });

      await withFirestoreRetry(() => batch.commit());
      void setDoc(doc(db, 'public_stats', 'member_counter'), {
        id: 'member_counter',
        registeredCount: prevReg + 1,
        issuedCount: prevIssued,
        lastSequence: prevSeq,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      window.sessionStorage.removeItem(ADHESION_DRAFT_KEY);
      setPendingAutoSubmit(false);
      setSubmittedDossierId(memberId);

      const safeEmail = (email.trim() || actor.email || '').slice(0, 160);
      const delivery = requestCardWithSignup
        ? await dispatchCardRequestNotifications({
            requestId: cardReqId,
            memberName: safeFullName,
            memberEmail: safeEmail,
            memberPhone: phone.trim().slice(0, 30),
            requestType: 'premiere_carte',
            requestTypeLabel: 'Première carte officielle',
            matricule: '',
            region: region.slice(0, 80),
            section: section.slice(0, 80),
            notes: "Demande initiale jointe lors de l'inscription en ligne.",
            unionName: settings?.acronym || 'SYNAPE-CI',
          })
        : null;

      const okMsg = requestCardWithSignup
        ? `Dossier ${memberId} et demande de carte (Modèle 1 Institutionnel) enregistrés avec succès. Vous pouvez modifier votre photo ou suivre la validation dans « Mon dossier ».`
        : `Dossier ${memberId} enregistré avec succès en attente de validation. Aucune carte officielle n'est émise avant contrôle par votre délégation.`;
      setFeedback({ type: 'ok', text: okMsg });
      setScreenNotification({
        type: 'success',
        title: requestCardWithSignup
          ? 'Adhésion et demande de carte envoyées'
          : "Dossier d'adhésion enregistré",
        message: okMsg,
        requestId: requestCardWithSignup ? cardReqId : undefined,
        delivery,
      });
    } catch (error) {
      setPendingAutoSubmit(false);
      const friendly = formatFriendlyFirestoreError(error);
      setFeedback({
        type: 'err',
        text: `Impossible d'enregistrer la demande : ${friendly}`,
      });
      setScreenNotification({
        type: 'error',
        title: "Échec de l'envoi de la demande",
        message: friendly,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-complete submission if the visitor authenticated right after clicking submit
  useEffect(() => {
    if (currentUser && pendingAutoSubmit && !submitting && !submittedDossierId) {
      commitDossierToFirestore(currentUser);
    }
  }, [currentUser?.uid, pendingAutoSubmit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedDossierId(null);
    if (!currentUser) {
      setPendingAutoSubmit(true);
      await onSignIn();
      return;
    }
    await commitDossierToFirestore(currentUser);
  };

  const nextSeqNumber = useMemo(
    () =>
      computeNextSequentialMemberNumber(
        members.map((m) => m.matricule),
        Math.max(liveCounter?.registeredCount ?? 0, liveCounter?.lastSequence ?? 0),
      ),
    [members, liveCounter],
  );
  const nextSeq5 = String(nextSeqNumber).padStart(5, '0');

  const liveCardPreview = useMemo(() => {
    const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
    const currentYear = new Date().getFullYear();
    const teachingYear2 = teachingStartDate.trim()
      ? extractTeachingStartYear2(teachingStartDate, currentYear)
      : 'AA';
    const previewLastName = (lastName || 'KOUASSI').toUpperCase();
    const previewFirstName = firstName || 'Jean-Paul';
    return {
      matricule: submittedDossierId
        ? 'EN ATTENTE DE VALIDATION'
        : `${prefix}-${teachingYear2}-${nextSeq5}`,
      fullName: `${previewLastName} ${previewFirstName}`,
      lastName: previewLastName,
      firstName: previewFirstName,
      region,
      section,
      establishment: establishment || 'Collège Privé Le Progrès',
      functionTitle: functionTitle || staffCategory,
      photoUrl: photoChoice,
      memberSignatureUrl,
      qrToken: submittedDossierId ? `DOSSIER-${submittedDossierId}` : 'QR-SYNAPE-CI-APERCU',
      memberStatus: 'en_attente' as const,
      cardStatus: 'non_emise' as const,
      expiresAt: computeCardExpiryDate(new Date(), settings?.cardValidityYears ?? 3),
      secretaryGeneral: resolveSecretaryGeneralName(settings?.secretaryGeneral),
      stampModel: resolveStampModel(settings?.stampModel),
      stampConfig: settings?.stampConfig,
      headquarters: settings?.headquarters || 'Cocody, Abidjan',
      contactPhone: siteConfig?.contactPhone,
      contactEmail: siteConfig?.contactEmail,
      contactWebsite: siteConfig?.contactWebsite,
      unionName: settings?.unionName,
      acronym: settings?.acronym,
    };
  }, [
    submittedDossierId,
    nextSeq5,
    lastName,
    firstName,
    region,
    section,
    establishment,
    functionTitle,
    staffCategory,
    teachingStartDate,
    photoChoice,
    memberSignatureUrl,
    settings,
    siteConfig,
  ]);

  return (
    <div className="space-y-8 pt-2">
      <CardRequestToast
        notification={screenNotification}
        onClose={() => setScreenNotification(null)}
      />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
            Adhésion numérique officielle
          </div>
          <h1 className="text-3xl font-bold text-[#111827] tracking-tight mt-0.5">
            Déposer votre dossier d&apos;adhésion au SYNAPE-CI
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Un membre égale un dossier numérique unique. Remplissez vos informations tout en
            visualisant votre future carte CR80 en 3D.
          </p>
        </div>

        <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2.5 shrink-0">
          Cotisation annuelle :{' '}
          <strong className="font-mono-tabular text-[#111827]">
            {(settings?.annualDuesFcfa ?? 12000).toLocaleString('fr-FR')} FCFA
          </strong>{' '}
          · Validité carte :{' '}
          <strong className="font-mono-tabular text-[#0E7C3A]">
            {settings?.cardValidityYears ?? 3} ans
          </strong>
        </div>
      </div>

      {currentUser && members.length > 0 && !submittedDossierId && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <strong>Dossier existant détecté :</strong> Vous avez déjà un dossier enregistré (
            {members[0].lastName} {members[0].firstName}). Pour modifier votre photo d&apos;identité
            ou demander votre carte officielle, ouvrez votre espace personnel.
          </div>
          <button
            type="button"
            onClick={() => onOpenPlatformModule('mon_dossier')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap shrink-0"
          >
            Ouvrir Mon Dossier &amp; Carte
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#0E7C3A]" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>

          {feedback.type === 'ok' && currentUser && (
            <button
              type="button"
              onClick={() =>
                onOpenPlatformModule(
                  currentUser.role !== 'membre' && currentUser.status === 'actif'
                    ? 'inscriptions'
                    : 'mon_dossier',
                )
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap shrink-0"
            >
              Suivre mon dossier &amp; ma carte
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Formulaire d'adhésion */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          {duplicateMatch && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                Alerte anti-doublon : Un dossier existe déjà pour{' '}
                <strong>
                  {duplicateMatch.lastName} {duplicateMatch.firstName}
                </strong>{' '}
                ({duplicateMatch.matricule || 'En attente'}).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nom *</label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Ex: KOUASSI"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prénoms *</label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Ex: Konan Emmanuel"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Genre *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'M' | 'F')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="M">Masculin</option>
                <option value="F">Féminin</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date de naissance *
              </label>
              <input
                required
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                N° CNI / Attestation *
              </label>
              <input
                required
                minLength={4}
                maxLength={40}
                value={cniNumber}
                onChange={(e) => setCniNumber(e.target.value)}
                placeholder={
                  nationalityMode === 'autre'
                    ? 'Ex: N° Passeport / Carte consulaire / Titre'
                    : 'Ex: CI01880208773'
                }
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
              <div className="mt-2 space-y-2">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="public-adhesion-nationality-mode"
                      checked={nationalityMode === 'ci'}
                      onChange={() => {
                        setNationalityMode('ci');
                        setNationality(DEFAULT_NATIONALITY);
                      }}
                      className="accent-[#0E7C3A]"
                    />
                    <span>Côte d&apos;Ivoire</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="public-adhesion-nationality-mode"
                      checked={nationalityMode === 'autre'}
                      onChange={() => {
                        setNationalityMode('autre');
                        if (nationality === DEFAULT_NATIONALITY) {
                          setNationality('');
                        }
                      }}
                      className="accent-[#0E7C3A]"
                    />
                    <span className="font-semibold text-slate-900">Autre (autre nationalité)</span>
                  </label>
                </div>

                {nationalityMode === 'autre' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Pays de nationalité *
                    </label>
                    <select
                      required
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
                    >
                      <option value="">-- Sélectionner un pays --</option>
                      {ALL_WORLD_COUNTRIES.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Téléphone mobile *
              </label>
              <input
                required
                minLength={6}
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+225 07 00 00 00 00"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="membre@etablissement.ci"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Région / District *
              </label>
              <select
                value={region}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {activeRegions.map((r) => (
                  <option key={r.code} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Département *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {selectedRegionMeta.departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section syndicale *
              </label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {selectedRegionMeta.sections.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Établissement privé d&apos;exercice *
              </label>
              <input
                required
                minLength={2}
                maxLength={140}
                value={establishment}
                onChange={(e) => setEstablishment(e.target.value)}
                placeholder="Ex: Collège Privé Les Élites"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catégorie professionnelle *
              </label>
              <select
                value={staffCategory}
                onChange={(e) => setStaffCategory(e.target.value as StaffCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {STAFF_CATEGORIES_INFO.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fonction exacte dans l&apos;établissement *
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={functionTitle}
                onChange={(e) => setFunctionTitle(e.target.value)}
                placeholder="Ex: Professeur de Français / Instituteur CE2"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date de début d&apos;enseignement *
              </label>
              <input
                required
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={teachingStartDate}
                onChange={(e) => setTeachingStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>
          </div>

          {/* Choix du portrait + Options Galerie & Caméra (fond gris clair intelligent) */}
          <PortraitSelectorField value={photoChoice} onChange={setPhotoChoice} />

          {/* Signature du membre (tracé à l'écran ou image téléchargée) */}
          <MemberSignatureField value={memberSignatureUrl} onChange={setMemberSignatureUrl} />

          {/* Choix de la carte & Demande officielle CR80 */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Carte officielle CR80 · Modèle 1 Institutionnel
                </div>
                <div className="text-[11px] text-slate-500">
                  Le modèle officiel unique recto-verso intègre votre identité, votre ancienneté et le QR de vérification.
                </div>
              </div>
              <span className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0E7C3A] text-white">
                Modèle 1 · Institutionnel
              </span>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={requestCardWithSignup}
                onChange={(e) => setRequestCardWithSignup(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0E7C3A] focus:ring-[#0E7C3A]"
              />
              <span>
                Déposer automatiquement ma demande de carte syndicale CR80 avec cette inscription
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-[#0E7C3A] shrink-0" />
              <span>
                {currentUser
                  ? `Session active : ${currentUser.displayName}`
                  : 'Une authentification Google sécurise le dépôt unique de votre dossier.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || signingIn}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {currentUser ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  {submitting ? 'Enregistrement...' : "Déposer ma demande d'adhésion"}
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  {signingIn ? 'Connexion...' : 'Valider avec Google & déposer'}
                </>
              )}
            </button>
          </div>
        </form>

        {/* Aperçu 3D en temps réel de la future carte */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#DF5200]">
              Prévisualisation en direct
            </div>
            <h2 className="text-lg font-bold text-[#111827]">
              Votre future carte de membre CR80
            </h2>
            <p className="text-xs text-slate-500">
              Votre numéro matricule figurant au verso suit la structure{' '}
              <span className="font-mono-tabular font-semibold text-slate-700">
                {resolveMatriculePrefix(settings?.matriculePrefix)}-AA-XXXXX
              </span>{' '}
              (indicatif, 2 derniers chiffres de l&apos;année de début d&apos;enseignement et bloc
              d&apos;inscrits{' '}
              <strong className="font-mono-tabular text-[#0E7C3A]">#{nextSeq5}</strong> actualisé
              automatiquement toutes les 10 secondes).
            </p>
          </div>

          <MemberCard3D data={liveCardPreview} />

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Déjà membre avec carte émise ?</span>
            <button
              type="button"
              onClick={() => onNavigateSite('verification')}
              className="font-semibold text-[#0E7C3A] hover:underline"
            >
              Vérifier mon QR Code
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. PASSERELLE PLATEFORME NUMÉRIQUE (quand non authentifié)                 */
/* -------------------------------------------------------------------------- */

interface PlatformGatewayViewProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export const PlatformGatewayView: React.FC<PlatformGatewayViewProps> = ({
  onSignIn,
  signingIn,
  authError,
}) => {
  return (
    <div className="space-y-8 pt-2">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0E7C3A]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
              Espace d&apos;administration &amp; gestion intégrée
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] tracking-tight">
            SYNAPE-CI DIGITAL — 10 modules unifiés dans ce portail
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Connectez-vous avec votre compte Google habilité pour accéder au registre national des
            membres, à la file de validation des adhésions, à l&apos;atelier d&apos;impression de
            cartes CR80, aux cotisations et au pilotage territorial.
          </p>
        </div>

        <button
          type="button"
          disabled={signingIn}
          onClick={onSignIn}
          className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <LogIn className="w-4 h-4 text-[#F97316]" />
          {signingIn ? 'Authentification Google...' : 'Ouvrir la plateforme SYNAPE-CI DIGITAL'}
        </button>
      </div>

      {authError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {authError}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#111827]">
          Modules disponibles après authentification
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {PLATFORM_MODULES_OVERVIEW.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            return (
              <div
                key={mod.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5 text-[#0E7C3A]" />
                  <Globe className="w-3.5 h-3.5 text-slate-300" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#111827]">{mod.title}</div>
                  <div className="text-[11px] font-medium text-[#DF5200]">{mod.subtitle}</div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{mod.purpose}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
