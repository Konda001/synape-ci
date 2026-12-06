import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Palette,
  PenTool,
  RotateCcw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Stamp,
  Type,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { isSecretaryGeneral } from '../../lib/rbac';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import {
  DEFAULT_SITE_SHOWCASE_CONFIG,
  SHOWCASE_IMAGE_PRESETS,
  SMS_TEMPLATES,
} from '../../data/unionContent';
import {
  CardRequest,
  CotisationRecord,
  getDefaultStampConfig,
  MemberDossier,
  PlatformSettings,
  RegionGeoNode,
  resolveCardSignatureDate,
  resolveMatriculePrefix,
  resolveSecretaryGeneralName,
  resolveStampConfig,
  resolveStampModel,
  SiteShowcaseConfig,
  SmsCampaign,
  STAMP_FONT_OPTIONS,
  StampCustomizationConfig,
  StampFontId,
  StampFontWeight,
  StampModelId,
  StructureUnit,
  UserAccount,
} from '../../types/synapeci';
import {
  OfficialStampSvg,
  SgSignatureSvg,
  STAMP_COLOR_PRESETS,
  STAMP_MODELS_META,
} from '../ui/OfficialStampSvg';
import { RegionsAdminPanel } from './RegionsAdminPanel';

interface ParametresViewProps {
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  regions?: RegionGeoNode[];
  users?: UserAccount[];
  members: MemberDossier[];
  cardRequests?: CardRequest[];
  cotisations?: CotisationRecord[];
  structures?: StructureUnit[];
  smsCampaigns: SmsCampaign[];
  currentUser: UserAccount | null;
  firebaseEmail?: string | null;
}

type ParamTabId = 'site' | 'tampons' | 'regions' | 'communication' | 'national';

export const ParametresView: React.FC<ParametresViewProps> = ({
  settings,
  siteConfig,
  regions,
  users = [],
  members,
  cardRequests = [],
  cotisations = [],
  structures = [],
  smsCampaigns,
  currentUser,
  firebaseEmail,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<ParamTabId>('site');
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;

  // --- Access Check: EXCLUSIVELY Secrétaire Général National ---
  const hasFullSgAccess = useMemo(
    () => isSecretaryGeneral(currentUser, firebaseEmail),
    [currentUser, firebaseEmail],
  );

  // --- 1. Site Showcase Configuration State ---
  const mergedSite = useMemo(
    () => ({
      ...DEFAULT_SITE_SHOWCASE_CONFIG,
      ...(siteConfig || {}),
    }),
    [siteConfig],
  );

  const [heroTitle, setHeroTitle] = useState(mergedSite.heroTitle);
  const [heroSubtitle, setHeroSubtitle] = useState(mergedSite.heroSubtitle);
  const [heroBannerUrl, setHeroBannerUrl] = useState(mergedSite.heroBannerUrl);
  const [heroBannerCaption, setHeroBannerCaption] = useState(mergedSite.heroBannerCaption);
  const [galleryTitle, setGalleryTitle] = useState(mergedSite.galleryTitle);
  const [gallerySubtitle, setGallerySubtitle] = useState(mergedSite.gallerySubtitle);
  const [galleryImage1Url, setGalleryImage1Url] = useState(mergedSite.galleryImage1Url);
  const [galleryImage1Title, setGalleryImage1Title] = useState(mergedSite.galleryImage1Title);
  const [galleryImage1Caption, setGalleryImage1Caption] = useState(
    mergedSite.galleryImage1Caption,
  );
  const [galleryImage2Url, setGalleryImage2Url] = useState(mergedSite.galleryImage2Url);
  const [galleryImage2Title, setGalleryImage2Title] = useState(mergedSite.galleryImage2Title);
  const [galleryImage2Caption, setGalleryImage2Caption] = useState(
    mergedSite.galleryImage2Caption,
  );
  const [galleryImage3Url, setGalleryImage3Url] = useState(mergedSite.galleryImage3Url);
  const [galleryImage3Title, setGalleryImage3Title] = useState(mergedSite.galleryImage3Title);
  const [galleryImage3Caption, setGalleryImage3Caption] = useState(
    mergedSite.galleryImage3Caption,
  );
  const [announcementText, setAnnouncementText] = useState(mergedSite.announcementText);
  const [contactPhone, setContactPhone] = useState(mergedSite.contactPhone);
  const [contactEmail, setContactEmail] = useState(mergedSite.contactEmail);
  const [contactWebsite, setContactWebsite] = useState(mergedSite.contactWebsite);
  const [savingSite, setSavingSite] = useState(false);
  const [siteFeedback, setSiteFeedback] = useState<string | null>(null);

  useEffect(() => {
    setHeroTitle(mergedSite.heroTitle);
    setHeroSubtitle(mergedSite.heroSubtitle);
    setHeroBannerUrl(mergedSite.heroBannerUrl);
    setHeroBannerCaption(mergedSite.heroBannerCaption);
    setGalleryTitle(mergedSite.galleryTitle);
    setGallerySubtitle(mergedSite.gallerySubtitle);
    setGalleryImage1Url(mergedSite.galleryImage1Url);
    setGalleryImage1Title(mergedSite.galleryImage1Title);
    setGalleryImage1Caption(mergedSite.galleryImage1Caption);
    setGalleryImage2Url(mergedSite.galleryImage2Url);
    setGalleryImage2Title(mergedSite.galleryImage2Title);
    setGalleryImage2Caption(mergedSite.galleryImage2Caption);
    setGalleryImage3Url(mergedSite.galleryImage3Url);
    setGalleryImage3Title(mergedSite.galleryImage3Title);
    setGalleryImage3Caption(mergedSite.galleryImage3Caption);
    setAnnouncementText(mergedSite.announcementText);
    setContactPhone(mergedSite.contactPhone);
    setContactEmail(mergedSite.contactEmail);
    setContactWebsite(mergedSite.contactWebsite);
  }, [mergedSite]);

  // --- 2. National Registry Configuration State ---
  const [unionName, setUnionName] = useState(
    settings?.unionName ||
      "Syndicat National des Acteurs du Privé de l'Éducation de Côte d'Ivoire",
  );
  const [acronym, setAcronym] = useState(settings?.acronym || 'SYNAPE-CI');
  const [headquarters, setHeadquarters] = useState(
    settings?.headquarters || 'Cocody, Abidjan — Immeuble Éducation Privée',
  );
  const [secretaryGeneral, setSecretaryGeneral] = useState(
    resolveSecretaryGeneralName(settings?.secretaryGeneral),
  );
  const [stampModel, setStampModel] = useState<StampModelId>(
    resolveStampModel(settings?.stampModel),
  );
  const [stampConfig, setStampConfig] = useState<StampCustomizationConfig>(() =>
    resolveStampConfig(settings?.stampModel, settings?.stampConfig),
  );
  const [previewFlatAngle, setPreviewFlatAngle] = useState(false);
  const [savingStamp, setSavingStamp] = useState(false);
  const [savedStampBanner, setSavedStampBanner] = useState(false);
  const [matriculePrefix, setMatriculePrefix] = useState(
    resolveMatriculePrefix(settings?.matriculePrefix),
  );
  const [cardValidityYears, setCardValidityYears] = useState(
    String(settings?.cardValidityYears ?? 3),
  );
  const [annualDuesFcfa, setAnnualDuesFcfa] = useState(
    String(settings?.annualDuesFcfa ?? 12000),
  );
  const [cotisationsEnabled, setCotisationsEnabled] = useState(
    settings?.cotisationsEnabled ?? true,
  );
  const [strictDuplicateCheck, setStrictDuplicateCheck] = useState(
    settings?.strictDuplicateCheck ?? true,
  );
  const [savingNational, setSavingNational] = useState(false);
  const [savedNationalBanner, setSavedNationalBanner] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setUnionName(settings.unionName);
    setAcronym(settings.acronym);
    setHeadquarters(settings.headquarters);
    setSecretaryGeneral(resolveSecretaryGeneralName(settings.secretaryGeneral));
    const resolvedM = resolveStampModel(settings.stampModel);
    setStampModel(resolvedM);
    setStampConfig(resolveStampConfig(resolvedM, settings.stampConfig));
    setMatriculePrefix(resolveMatriculePrefix(settings.matriculePrefix));
    setCardValidityYears(String(settings.cardValidityYears));
    setAnnualDuesFcfa(String(settings.annualDuesFcfa));
    setCotisationsEnabled(settings.cotisationsEnabled);
    setStrictDuplicateCheck(settings.strictDuplicateCheck);
  }, [settings]);

  // --- 3. SMS Communication State ---
  const [audienceScope, setAudienceScope] = useState<'tous' | 'actifs' | 'region'>('tous');
  const [targetRegion, setTargetRegion] = useState(activeRegions[0].name);
  const [smsTitle, setSmsTitle] = useState('Information du Secrétariat Général National');
  const [smsMessage, setSmsMessage] = useState(SMS_TEMPLATES[0].body);
  const [sendingSms, setSendingSms] = useState(false);
  const [smsFeedback, setSmsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (activeRegions.length > 0 && !activeRegions.some((r) => r.name === targetRegion)) {
      setTargetRegion(activeRegions[0].name);
    }
  }, [activeRegions, targetRegion]);

  const targetedMembers = useMemo(() => {
    return members.filter((m) => {
      const cleanPhone = (m.phone || '').replace(/\s+/g, '');
      if (cleanPhone.length < 6) return false;
      if (audienceScope === 'actifs') return m.status === 'actif';
      if (audienceScope === 'region') return m.region === targetRegion;
      return m.status !== 'rejete' && m.status !== 'radie';
    });
  }, [members, audienceScope, targetRegion]);

  const uniquePhoneNumbers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of targetedMembers) {
      const normalized = m.phone.replace(/\s+/g, '');
      if (!seen.has(normalized)) {
        seen.add(normalized);
        list.push(normalized);
      }
    }
    return list;
  }, [targetedMembers]);

  const smsSegmentCount = Math.max(1, Math.ceil(smsMessage.trim().length / 160));
  const nativeSmsHref = useMemo(() => {
    if (uniquePhoneNumbers.length === 0) return '#';
    const recipients = uniquePhoneNumbers.slice(0, 50).join(',');
    return `sms:${recipients}?body=${encodeURIComponent(smsMessage.trim())}`;
  }, [uniquePhoneNumbers, smsMessage]);

  const sortedCampaigns = useMemo(
    () =>
      [...smsCampaigns].sort((a, b) =>
        a.id < b.id ? 1 : a.id > b.id ? -1 : 0,
      ),
    [smsCampaigns],
  );

  // --- Handlers ---
  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !hasFullSgAccess) return;
    setSavingSite(true);
    setSiteFeedback(null);

    const logId = `log-site-${Date.now()}`;
    const safeActorName = (currentUser.displayName || currentUser.email || 'Secrétaire Général')
      .trim()
      .slice(0, 120);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'site_config', 'showcase'), {
        id: 'showcase',
        heroTitle: heroTitle.trim().slice(0, 180),
        heroSubtitle: heroSubtitle.trim().slice(0, 400),
        heroBannerUrl: heroBannerUrl.trim().slice(0, 512),
        heroBannerCaption: heroBannerCaption.trim().slice(0, 180),
        galleryTitle: galleryTitle.trim().slice(0, 140),
        gallerySubtitle: gallerySubtitle.trim().slice(0, 260),
        galleryImage1Url: galleryImage1Url.trim().slice(0, 512),
        galleryImage1Title: galleryImage1Title.trim().slice(0, 120),
        galleryImage1Caption: galleryImage1Caption.trim().slice(0, 220),
        galleryImage2Url: galleryImage2Url.trim().slice(0, 512),
        galleryImage2Title: galleryImage2Title.trim().slice(0, 120),
        galleryImage2Caption: galleryImage2Caption.trim().slice(0, 220),
        galleryImage3Url: galleryImage3Url.trim().slice(0, 512),
        galleryImage3Title: galleryImage3Title.trim().slice(0, 120),
        galleryImage3Caption: galleryImage3Caption.trim().slice(0, 220),
        announcementText: announcementText.trim().slice(0, 300),
        contactPhone: contactPhone.trim().slice(0, 40),
        contactEmail: contactEmail.trim().slice(0, 160),
        contactWebsite: contactWebsite.trim().slice(0, 160),
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'ACTUALISATION_SITE_VITRINE',
        targetType: 'site',
        targetId: 'showcase',
        summary: `Mise à jour des contenus et images de la vitrine nationale par ${safeActorName}.`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: safeActorName.length >= 2 ? safeActorName : 'Secrétaire Général',
        actorRole: currentUser.role,
        region: 'National',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setSiteFeedback(
        "Le site vitrine et les zones d'images de l'accueil ont été actualisés en temps réel.",
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'site_config/showcase');
    } finally {
      setSavingSite(false);
    }
  };

  const handleResetSiteDefaults = () => {
    setHeroTitle(DEFAULT_SITE_SHOWCASE_CONFIG.heroTitle);
    setHeroSubtitle(DEFAULT_SITE_SHOWCASE_CONFIG.heroSubtitle);
    setHeroBannerUrl(DEFAULT_SITE_SHOWCASE_CONFIG.heroBannerUrl);
    setHeroBannerCaption(DEFAULT_SITE_SHOWCASE_CONFIG.heroBannerCaption);
    setGalleryTitle(DEFAULT_SITE_SHOWCASE_CONFIG.galleryTitle);
    setGallerySubtitle(DEFAULT_SITE_SHOWCASE_CONFIG.gallerySubtitle);
    setGalleryImage1Url(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage1Url);
    setGalleryImage1Title(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage1Title);
    setGalleryImage1Caption(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage1Caption);
    setGalleryImage2Url(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage2Url);
    setGalleryImage2Title(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage2Title);
    setGalleryImage2Caption(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage2Caption);
    setGalleryImage3Url(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage3Url);
    setGalleryImage3Title(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage3Title);
    setGalleryImage3Caption(DEFAULT_SITE_SHOWCASE_CONFIG.galleryImage3Caption);
    setAnnouncementText(DEFAULT_SITE_SHOWCASE_CONFIG.announcementText);
    setContactPhone(DEFAULT_SITE_SHOWCASE_CONFIG.contactPhone);
    setContactEmail(DEFAULT_SITE_SHOWCASE_CONFIG.contactEmail);
    setContactWebsite(DEFAULT_SITE_SHOWCASE_CONFIG.contactWebsite);
  };

  const handleSelectStampModel = (nextModel: StampModelId) => {
    const prevDefaults = getDefaultStampConfig(stampModel);
    const nextDefaults = getDefaultStampConfig(nextModel);
    setStampModel(nextModel);
    setStampConfig((prev) => ({
      ...prev,
      primaryColor:
        prev.primaryColor.toLowerCase() === prevDefaults.primaryColor.toLowerCase()
          ? nextDefaults.primaryColor
          : prev.primaryColor,
      secondaryColor:
        prev.secondaryColor.toLowerCase() === prevDefaults.secondaryColor.toLowerCase()
          ? nextDefaults.secondaryColor
          : prev.secondaryColor,
      centerSubtitleText:
        prev.centerSubtitleText === prevDefaults.centerSubtitleText
          ? nextDefaults.centerSubtitleText
          : prev.centerSubtitleText,
    }));
  };

  const handleResetStampDefaults = () => {
    setStampConfig(getDefaultStampConfig(stampModel));
  };

  const commitNationalSettings = async (source: 'national' | 'tampons') => {
    if (!currentUser || !hasFullSgAccess) return;
    if (source === 'tampons') {
      setSavingStamp(true);
      setSavedStampBanner(false);
    } else {
      setSavingNational(true);
      setSavedNationalBanner(false);
    }

    const logId = `log-cfg-${Date.now()}`;
    const safeActorName = (currentUser.displayName || currentUser.email || 'Secrétaire Général')
      .trim()
      .slice(0, 120);
    const resolvedModel = resolveStampModel(stampModel);
    const cleanStampCfg = resolveStampConfig(resolvedModel, stampConfig);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'national'), {
        id: 'national',
        unionName: unionName.trim().slice(0, 160),
        acronym: acronym.trim().slice(0, 32),
        headquarters: headquarters.trim().slice(0, 160),
        secretaryGeneral: resolveSecretaryGeneralName(secretaryGeneral).slice(0, 120),
        stampModel: resolvedModel,
        stampConfig: cleanStampCfg,
        matriculePrefix: resolveMatriculePrefix(matriculePrefix),
        cardValidityYears: Math.max(1, Math.min(10, Number(cardValidityYears) || 3)),
        annualDuesFcfa: Math.max(0, Math.min(1000000, Number(annualDuesFcfa) || 12000)),
        cotisationsEnabled,
        strictDuplicateCheck,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });

      if (source === 'national') {
        const safePhone = (
          contactPhone.trim().length >= 4
            ? contactPhone.trim()
            : DEFAULT_SITE_SHOWCASE_CONFIG.contactPhone
        ).slice(0, 40);
        const safeEmail = (
          contactEmail.trim().length >= 3
            ? contactEmail.trim()
            : DEFAULT_SITE_SHOWCASE_CONFIG.contactEmail
        ).slice(0, 160);
        const safeWebsite = (
          contactWebsite.trim().length >= 3
            ? contactWebsite.trim()
            : DEFAULT_SITE_SHOWCASE_CONFIG.contactWebsite
        ).slice(0, 160);

        batch.set(doc(db, 'site_config', 'showcase'), {
          id: 'showcase',
          heroTitle: (
            heroTitle.trim().length >= 5
              ? heroTitle.trim()
              : DEFAULT_SITE_SHOWCASE_CONFIG.heroTitle
          ).slice(0, 180),
          heroSubtitle: (
            heroSubtitle.trim().length >= 5
              ? heroSubtitle.trim()
              : DEFAULT_SITE_SHOWCASE_CONFIG.heroSubtitle
          ).slice(0, 400),
          heroBannerUrl: heroBannerUrl.trim().slice(0, 512),
          heroBannerCaption: heroBannerCaption.trim().slice(0, 180),
          galleryTitle: (
            galleryTitle.trim().length >= 2
              ? galleryTitle.trim()
              : DEFAULT_SITE_SHOWCASE_CONFIG.galleryTitle
          ).slice(0, 140),
          gallerySubtitle: gallerySubtitle.trim().slice(0, 260),
          galleryImage1Url: galleryImage1Url.trim().slice(0, 512),
          galleryImage1Title: galleryImage1Title.trim().slice(0, 120),
          galleryImage1Caption: galleryImage1Caption.trim().slice(0, 220),
          galleryImage2Url: galleryImage2Url.trim().slice(0, 512),
          galleryImage2Title: galleryImage2Title.trim().slice(0, 120),
          galleryImage2Caption: galleryImage2Caption.trim().slice(0, 220),
          galleryImage3Url: galleryImage3Url.trim().slice(0, 512),
          galleryImage3Title: galleryImage3Title.trim().slice(0, 120),
          galleryImage3Caption: galleryImage3Caption.trim().slice(0, 220),
          announcementText: announcementText.trim().slice(0, 300),
          contactPhone: safePhone,
          contactEmail: safeEmail,
          contactWebsite: safeWebsite,
          updatedBy: currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: source === 'tampons' ? 'PERSONNALISATION_TAMPON' : 'MISE_A_JOUR_PARAMETRES',
        targetType: 'parametre',
        targetId: 'national',
        summary:
          source === 'tampons'
            ? `Personnalisation du tampon officiel (${resolvedModel}, police ${cleanStampCfg.fontFamily}, couleurs ${cleanStampCfg.primaryColor}/${cleanStampCfg.secondaryColor}).`.slice(
                0,
                300,
              )
            : `Configuration nationale mise à jour (SG: ${resolveSecretaryGeneralName(secretaryGeneral)}, Cachet: ${resolvedModel}, Contacts: ${contactPhone.trim()}, Cotisations: ${cotisationsEnabled ? 'activées' : 'désactivées'}).`.slice(
                0,
                300,
              ),
        actorUid: currentUser.uid,
        actorName: safeActorName.length >= 2 ? safeActorName : 'Secrétaire Général',
        actorRole: currentUser.role,
        region: 'National',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      if (source === 'tampons') {
        setSavedStampBanner(true);
      } else {
        setSavedNationalBanner(true);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/national');
    } finally {
      if (source === 'tampons') {
        setSavingStamp(false);
      } else {
        setSavingNational(false);
      }
    }
  };

  const handleSaveNational = async (e: React.FormEvent) => {
    e.preventDefault();
    await commitNationalSettings('national');
  };

  const handleSaveStampStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    await commitNationalSettings('tampons');
  };

  const handleSendSmsCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !hasFullSgAccess) return;
    setSmsFeedback(null);

    if (smsTitle.trim().length < 2 || smsMessage.trim().length < 5) {
      setSmsFeedback({
        type: 'err',
        text: 'Veuillez saisir un objet (min. 2 caractères) et un message SMS (min. 5 caractères).',
      });
      return;
    }

    if (uniquePhoneNumbers.length === 0) {
      setSmsFeedback({
        type: 'err',
        text: 'Aucun membre avec numéro de téléphone valide ne correspond à cette audience.',
      });
      return;
    }

    setSendingSms(true);
    const campaignId = `sms-${Date.now()}`;
    const logId = `log-sms-${Date.now()}`;
    const safeActorName = (currentUser.displayName || currentUser.email || 'Secrétaire Général')
      .trim()
      .slice(0, 120);
    const scopeLabel =
      audienceScope === 'tous'
        ? 'Tous les membres'
        : audienceScope === 'actifs'
          ? 'Membres actifs'
          : targetRegion;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'sms_campaigns', campaignId), {
        id: campaignId,
        title: smsTitle.trim().slice(0, 120),
        message: smsMessage.trim().slice(0, 480),
        audienceScope,
        targetRegion: audienceScope === 'region' ? targetRegion.slice(0, 80) : 'National',
        recipientCount: uniquePhoneNumbers.length,
        recipientPhonesPreview: uniquePhoneNumbers.slice(0, 50),
        deliveryChannel: 'sms_passerelle',
        status: 'envoye',
        senderUid: currentUser.uid,
        senderName: safeActorName.length >= 2 ? safeActorName : 'Secrétaire Général',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'ENVOI_SMS_COLLECTIF',
        targetType: 'communication',
        targetId: campaignId,
        summary: `Diffusion SMS « ${smsTitle.trim().slice(0, 60)} » à ${uniquePhoneNumbers.length} membre(s) (${scopeLabel}).`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: safeActorName.length >= 2 ? safeActorName : 'Secrétaire Général',
        actorRole: currentUser.role,
        region: audienceScope === 'region' ? targetRegion.slice(0, 80) : 'National',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setSmsFeedback({
        type: 'ok',
        text: `Campagne SMS enregistrée et transmise à ${uniquePhoneNumbers.length} numéro(s) (${scopeLabel}).`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `sms_campaigns/${campaignId}`);
    } finally {
      setSendingSms(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Paramètres — Site vitrine, Registre &amp; Communication SMS
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Administration complète réservée au Secrétaire Général National ({resolveSecretaryGeneralName(settings?.secretaryGeneral)})
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs shrink-0">
          <ShieldCheck
            className={`w-4 h-4 ${hasFullSgAccess ? 'text-[#0E7C3A]' : 'text-amber-600'}`}
          />
          <span className="font-semibold text-slate-800">
            {hasFullSgAccess
              ? 'Accès complet Secrétaire Général National'
              : 'Mode lecture seule'}
          </span>
        </div>
      </div>

      {!hasFullSgAccess && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            La mise à jour du site vitrine, les paramètres nationaux et l&apos;envoi de SMS
            collectifs aux membres sont réservés au compte habilité{' '}
            <strong>Secrétaire Général National</strong> ou <strong>Administrateur National</strong>.
          </span>
        </div>
      )}

      {/* Sub-navigation Tabs inside Paramètres */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('site')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'site'
              ? 'bg-white text-[#111827] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-[#0E7C3A]" />
          Paramètres du site &amp; Images
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('tampons')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'tampons'
              ? 'bg-white text-[#111827] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Stamp className="w-3.5 h-3.5 text-[#0E7C3A]" />
          Tampons &amp; Cachet SG
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('regions')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'regions'
              ? 'bg-white text-[#111827] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 text-[#0E7C3A]" />
          Régions, DRENA &amp; Responsables ({activeRegions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('communication')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'communication'
              ? 'bg-white text-[#111827] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#DF5200]" />
          Communication SMS ({uniquePhoneNumbers.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('national')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'national'
              ? 'bg-white text-[#111827] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Settings className="w-3.5 h-3.5 text-[#111827]" />
          Configuration nationale
        </button>
      </div>

      {/* TAB 1: PARAMÈTRES DU SITE & IMAGES */}
      {activeSubTab === 'site' && (
        <form
          onSubmit={handleSaveSiteConfig}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          {siteFeedback && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {siteFeedback}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Éditeur du site vitrine &amp; des zones d&apos;images d&apos;accueil
              </h2>
              <p className="text-xs text-slate-500">
                Chaque modification publiée par le Secrétaire Général National s&apos;applique
                immédiatement sur la page d&apos;accueil publique.
              </p>
            </div>
            {hasFullSgAccess && (
              <button
                type="button"
                onClick={handleResetSiteDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap self-start"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Visuels par défaut
              </button>
            )}
          </div>

          {/* Textes d'accueil & communiqué */}
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Communiqué national affiché en haut de l&apos;accueil
              </label>
              <input
                maxLength={300}
                disabled={!hasFullSgAccess}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Laisser vide pour masquer le bandeau communiqué"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Grand titre de la page d&apos;accueil *
              </label>
              <input
                required
                minLength={5}
                maxLength={180}
                disabled={!hasFullSgAccess}
                value={heroTitle}
                onChange={(e) => setHeroTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paragraphe de présentation (sous le titre) *
              </label>
              <textarea
                required
                minLength={5}
                maxLength={400}
                rows={3}
                disabled={!hasFullSgAccess}
                value={heroSubtitle}
                onChange={(e) => setHeroSubtitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Zone Image Principale (16:9) */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <ImageIcon className="w-4 h-4 text-[#0E7C3A]" />
              Grande zone image principale (Bannière 16:9 de l&apos;accueil)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-5 rounded-xl overflow-hidden border border-slate-200 aspect-[16/9] bg-slate-100">
                <img
                  src={resolveAssetUrl(heroBannerUrl)}
                  alt="Aperçu bannière accueil"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="md:col-span-7 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Image à la une (URL locale ou https://)
                  </label>
                  <input
                    maxLength={512}
                    disabled={!hasFullSgAccess}
                    value={heroBannerUrl}
                    onChange={(e) => setHeroBannerUrl(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                  {hasFullSgAccess && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {SHOWCASE_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={`hero-${preset.url}`}
                          type="button"
                          onClick={() => setHeroBannerUrl(preset.url)}
                          className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Légende affichée sur la bannière
                  </label>
                  <input
                    maxLength={180}
                    disabled={!hasFullSgAccess}
                    value={heroBannerCaption}
                    onChange={(e) => setHeroBannerCaption(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Galerie 3 Zones Images */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Titre de la section galerie *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={140}
                  disabled={!hasFullSgAccess}
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sous-titre de la galerie
                </label>
                <input
                  maxLength={260}
                  disabled={!hasFullSgAccess}
                  value={gallerySubtitle}
                  onChange={(e) => setGallerySubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  index: 1,
                  url: galleryImage1Url,
                  setUrl: setGalleryImage1Url,
                  title: galleryImage1Title,
                  setTitle: setGalleryImage1Title,
                  caption: galleryImage1Caption,
                  setCaption: setGalleryImage1Caption,
                },
                {
                  index: 2,
                  url: galleryImage2Url,
                  setUrl: setGalleryImage2Url,
                  title: galleryImage2Title,
                  setTitle: setGalleryImage2Title,
                  caption: galleryImage2Caption,
                  setCaption: setGalleryImage2Caption,
                },
                {
                  index: 3,
                  url: galleryImage3Url,
                  setUrl: setGalleryImage3Url,
                  title: galleryImage3Title,
                  setTitle: setGalleryImage3Title,
                  caption: galleryImage3Caption,
                  setCaption: setGalleryImage3Caption,
                },
              ].map((slot) => (
                <div
                  key={`edit-slot-${slot.index}`}
                  className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-[#F8FAF9]"
                >
                  <div className="text-xs font-bold text-[#0E7C3A]">
                    Zone image {slot.index} (4:3)
                  </div>
                  <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-white">
                    <img
                      src={resolveAssetUrl(slot.url)}
                      alt={slot.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      URL image
                    </label>
                    <input
                      maxLength={512}
                      disabled={!hasFullSgAccess}
                      value={slot.url}
                      onChange={(e) => slot.setUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg disabled:bg-slate-50"
                    />
                    {hasFullSgAccess && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) slot.setUrl(e.target.value);
                        }}
                        className="mt-1.5 w-full px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-600"
                      >
                        <option value="">Choisir un visuel intégré...</option>
                        {SHOWCASE_IMAGE_PRESETS.map((p) => (
                          <option key={p.url} value={p.url}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Titre
                    </label>
                    <input
                      maxLength={120}
                      disabled={!hasFullSgAccess}
                      value={slot.title}
                      onChange={(e) => slot.setTitle(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Légende
                    </label>
                    <textarea
                      rows={2}
                      maxLength={220}
                      disabled={!hasFullSgAccess}
                      value={slot.caption}
                      onChange={(e) => slot.setCaption(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coordonnées officielles affichées sur le site */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Téléphone officiel du site *
              </label>
              <input
                required
                minLength={4}
                maxLength={40}
                disabled={!hasFullSgAccess}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email de contact *
              </label>
              <input
                required
                type="email"
                maxLength={160}
                disabled={!hasFullSgAccess}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site web officiel *
              </label>
              <input
                required
                minLength={3}
                maxLength={160}
                disabled={!hasFullSgAccess}
                value={contactWebsite}
                onChange={(e) => setContactWebsite(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          {hasFullSgAccess && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSite}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
              >
                <Save className="w-4 h-4" />
                {savingSite ? 'Publication...' : 'Actualiser le site vitrine'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: STUDIO TAMPONS & CACHET SG */}
      {activeSubTab === 'tampons' && (
        <form onSubmit={handleSaveStampStudio} className="space-y-6">
          {savedStampBanner && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Configuration du tampon officiel enregistrée et appliquée à toutes les cartes de membres.
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Colonne gauche : Contrôles de personnalisation */}
            <div className="lg:col-span-7 space-y-5">
              {/* 1. Modèle de tampon */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#0E7C3A]" />
                      1. Forme et modèle du tampon officiel
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Choisissez la structure de base du cachet puis personnalisez sa police, ses couleurs et ses éléments.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {STAMP_MODELS_META.map((meta) => {
                    const isSelected = stampModel === meta.id;
                    const isWide = meta.id === 'tampon_2' || meta.id === 'tampon_4';
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        disabled={!hasFullSgAccess}
                        onClick={() => handleSelectStampModel(meta.id)}
                        className={`relative rounded-xl border p-2.5 transition-all flex flex-col items-center gap-2 text-center ${
                          isSelected
                            ? 'border-[#0E7C3A] bg-emerald-50/50 ring-2 ring-[#0E7C3A]/20'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        } disabled:opacity-75 disabled:cursor-not-allowed`}
                      >
                        {isSelected && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#0E7C3A] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                        <div className="h-14 w-full flex items-center justify-center">
                          <OfficialStampSvg
                            model={meta.id}
                            secretaryName={secretaryGeneral}
                            config={isSelected ? stampConfig : undefined}
                            className={isWide ? 'w-16 h-11' : 'w-13 h-13'}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-800 leading-tight line-clamp-2">
                          {meta.name.replace(/^Modèle \d · /, '')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Police & Typographie */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2">
                  <Type className="w-4 h-4 text-[#0E7C3A]" />
                  2. Police, graisse et taille des écritures
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STAMP_FONT_OPTIONS.map((font) => {
                    const active = stampConfig.fontFamily === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        disabled={!hasFullSgAccess}
                        onClick={() =>
                          setStampConfig((prev) => ({
                            ...prev,
                            fontFamily: font.id as StampFontId,
                          }))
                        }
                        className={`text-left px-3 py-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                          active
                            ? 'border-[#0E7C3A] bg-emerald-50/50 ring-1 ring-[#0E7C3A]/30'
                            : 'border-slate-200 hover:bg-slate-50'
                        } disabled:opacity-75`}
                      >
                        <div className="min-w-0">
                          <div
                            className="text-sm font-bold text-slate-900 truncate"
                            style={{ fontFamily: font.cssFont }}
                          >
                            SYNAPE-CI · Officiel
                          </div>
                          <div className="text-[11px] text-slate-500">{font.label}</div>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#0E7C3A] shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Épaisseur (graisse)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['700', 'Gras'],
                          ['800', 'Très gras'],
                          ['900', 'Ultra'],
                        ] as [StampFontWeight, string][]
                      ).map(([weightVal, label]) => (
                        <button
                          key={weightVal}
                          type="button"
                          disabled={!hasFullSgAccess}
                          onClick={() =>
                            setStampConfig((prev) => ({ ...prev, fontWeight: weightVal }))
                          }
                          className={`py-1.5 px-2 text-xs rounded-lg border transition-colors ${
                            stampConfig.fontWeight === weightVal
                              ? 'bg-[#111827] text-white border-[#111827] font-bold'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span>Taille globale des textes</span>
                      <span className="font-mono-tabular text-[#0E7C3A]">
                        {Math.round(stampConfig.fontScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.2}
                      step={0.02}
                      disabled={!hasFullSgAccess}
                      value={stampConfig.fontScale}
                      onChange={(e) =>
                        setStampConfig((prev) => ({
                          ...prev,
                          fontScale: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#0E7C3A]"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Couleurs, Opacité & Inclinaison */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#DF5200]" />
                  3. Couleurs d&apos;encre, opacité &amp; orientation
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Couleur principale */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Couleur principale (anneaux &amp; pourtour)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {STAMP_COLOR_PRESETS.map((preset) => (
                        <button
                          key={`p-${preset.hex}`}
                          type="button"
                          disabled={!hasFullSgAccess}
                          title={preset.label}
                          onClick={() =>
                            setStampConfig((prev) => ({ ...prev, primaryColor: preset.hex }))
                          }
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            stampConfig.primaryColor.toLowerCase() === preset.hex.toLowerCase()
                              ? 'border-slate-900 scale-110 ring-2 ring-slate-300'
                              : 'border-white shadow-xs hover:scale-105'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                      <label className="inline-flex items-center gap-1.5 px-2 py-1 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 cursor-pointer bg-slate-50">
                        <input
                          type="color"
                          disabled={!hasFullSgAccess}
                          value={stampConfig.primaryColor}
                          onChange={(e) =>
                            setStampConfig((prev) => ({ ...prev, primaryColor: e.target.value }))
                          }
                          className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                        />
                        {stampConfig.primaryColor.toUpperCase()}
                      </label>
                    </div>
                  </div>

                  {/* Couleur secondaire */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Couleur secondaire (centre &amp; accents)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {STAMP_COLOR_PRESETS.map((preset) => (
                        <button
                          key={`s-${preset.hex}`}
                          type="button"
                          disabled={!hasFullSgAccess}
                          title={preset.label}
                          onClick={() =>
                            setStampConfig((prev) => ({ ...prev, secondaryColor: preset.hex }))
                          }
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            stampConfig.secondaryColor.toLowerCase() === preset.hex.toLowerCase()
                              ? 'border-slate-900 scale-110 ring-2 ring-slate-300'
                              : 'border-white shadow-xs hover:scale-105'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                      <label className="inline-flex items-center gap-1.5 px-2 py-1 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 cursor-pointer bg-slate-50">
                        <input
                          type="color"
                          disabled={!hasFullSgAccess}
                          value={stampConfig.secondaryColor}
                          onChange={(e) =>
                            setStampConfig((prev) => ({ ...prev, secondaryColor: e.target.value }))
                          }
                          className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                        />
                        {stampConfig.secondaryColor.toUpperCase()}
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span>Opacité de l&apos;encre</span>
                      <span className="font-mono-tabular text-[#0E7C3A]">
                        {Math.round(stampConfig.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={1}
                      step={0.02}
                      disabled={!hasFullSgAccess}
                      value={stampConfig.opacity}
                      onChange={(e) =>
                        setStampConfig((prev) => ({ ...prev, opacity: Number(e.target.value) }))
                      }
                      className="w-full accent-[#0E7C3A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span>Angle d&apos;inclinaison sur la carte</span>
                      <span className="font-mono-tabular text-[#DF5200]">
                        {stampConfig.rotationDeg > 0
                          ? `+${stampConfig.rotationDeg}°`
                          : `${stampConfig.rotationDeg}°`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={1}
                      disabled={!hasFullSgAccess}
                      value={stampConfig.rotationDeg}
                      onChange={(e) =>
                        setStampConfig((prev) => ({
                          ...prev,
                          rotationDeg: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#DF5200]"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Activation / Désactivation des parties du tampon & Libellés */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#0E7C3A]" />
                  4. Activation / Désactivation des parties du tampon &amp; textes
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      key: 'showOuterBorder' as const,
                      label: 'Bordure extérieure',
                      hint: 'Anneau / cadre principal',
                    },
                    {
                      key: 'showInnerBorder' as const,
                      label: 'Bordure intérieure',
                      hint: 'Filets pointillés & cadre',
                    },
                    {
                      key: 'showOrnaments' as const,
                      label: 'Ornements & étoiles',
                      hint: 'Étoiles ★ et mention Officiel',
                    },
                  ].map((item) => {
                    const enabled = stampConfig[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={!hasFullSgAccess}
                        onClick={() =>
                          setStampConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                        }
                        className={`p-3 rounded-lg border text-left transition-all flex items-start justify-between gap-2 ${
                          enabled
                            ? 'border-[#0E7C3A] bg-emerald-50/40'
                            : 'border-slate-200 bg-slate-50/70 opacity-75'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{item.label}</div>
                          <div className="text-[10.5px] text-slate-500">{item.hint}</div>
                        </div>
                        {enabled ? (
                          <Eye className="w-4 h-4 text-[#0E7C3A] shrink-0 mt-0.5" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Éléments textuels activables + modifiables */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  {[
                    {
                      toggleKey: 'showTopTitle' as const,
                      textKey: 'topTitleText' as const,
                      label: 'Texte supérieur (arc haut / en-tête)',
                      maxLen: 120,
                      placeholder:
                        "Syndicat National des Acteurs du Privé de l'Education en Côte d'Ivoire",
                    },
                    {
                      toggleKey: 'showCenterTitle' as const,
                      textKey: 'centerTitleText' as const,
                      label: 'Titre central du tampon',
                      maxLen: 32,
                      placeholder: 'SYNAPE-CI',
                    },
                    {
                      toggleKey: 'showCenterSubtitle' as const,
                      textKey: 'centerSubtitleText' as const,
                      label: 'Sous-titre central',
                      maxLen: 60,
                      placeholder: 'SG NATIONAL',
                    },
                    {
                      toggleKey: 'showBottomTitle' as const,
                      textKey: 'bottomTitleText' as const,
                      label: 'Texte inférieur (arc bas / pied)',
                      maxLen: 60,
                      placeholder: 'SECRÉTAIRE GÉNÉRAL',
                    },
                  ].map((field) => {
                    const isActive = stampConfig[field.toggleKey];
                    return (
                      <div
                        key={field.toggleKey}
                        className={`p-3 rounded-lg border transition-colors ${
                          isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <label className="text-xs font-bold text-slate-800">{field.label}</label>
                          <button
                            type="button"
                            disabled={!hasFullSgAccess}
                            onClick={() =>
                              setStampConfig((prev) => ({
                                ...prev,
                                [field.toggleKey]: !prev[field.toggleKey],
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                              isActive
                                ? 'bg-emerald-50 border-emerald-200 text-[#0E7C3A]'
                                : 'bg-white border-slate-200 text-slate-500'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <Eye className="w-3 h-3" /> Activé
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" /> Désactivé
                              </>
                            )}
                          </button>
                        </div>
                        <input
                          type="text"
                          maxLength={field.maxLen}
                          disabled={!hasFullSgAccess || !isActive}
                          value={stampConfig[field.textKey]}
                          placeholder={field.placeholder}
                          onChange={(e) =>
                            setStampConfig((prev) => ({
                              ...prev,
                              [field.textKey]: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Colonne droite : Aperçu Studio en temps réel */}
            <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111827]">
                      Aperçu Studio en direct
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Rendu vectoriel identique à l&apos;impression CR80 300 DPI
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewFlatAngle((v) => !v)}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                  >
                    {previewFlatAngle ? 'Angle carte' : 'Vue droite (0°)'}
                  </button>
                </div>

                {/* Zoomed standalone stamp */}
                <div className="h-52 rounded-xl border border-slate-200 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:14px_14px] bg-slate-50 flex items-center justify-center p-4 overflow-hidden">
                  <div
                    className="transition-transform duration-150"
                    style={{
                      transform: `rotate(${previewFlatAngle ? 0 : stampConfig.rotationDeg}deg)`,
                      opacity: stampConfig.opacity,
                    }}
                  >
                    <OfficialStampSvg
                      model={stampModel}
                      secretaryName={secretaryGeneral}
                      config={stampConfig}
                      className={
                        stampModel === 'tampon_2' || stampModel === 'tampon_4'
                          ? 'w-56 h-36'
                          : 'w-44 h-44'
                      }
                    />
                  </div>
                </div>

                {/* Simulated card corner placement */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Rendu sur la carte (sous la photo du membre)
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-center">
                    <div className="w-[116px] flex flex-col items-center">
                      <div className="w-[96px] h-[52px] rounded-t bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] font-medium text-slate-500 relative z-10">
                        Bord bas photo
                      </div>
                      <div className="relative w-full h-[46px] flex items-center justify-center">
                        <div className="w-[94px] h-[34px] relative z-10">
                          <SgSignatureSvg name={secretaryGeneral} className="w-full h-full" />
                        </div>
                        <div className="absolute -top-[12px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                          <div
                            style={{
                              transform: `rotate(${stampConfig.rotationDeg}deg)`,
                              opacity: stampConfig.opacity,
                            }}
                          >
                            <OfficialStampSvg
                              model={stampModel}
                              secretaryName={secretaryGeneral}
                              config={stampConfig}
                              className={
                                stampModel === 'tampon_2' || stampModel === 'tampon_4'
                                  ? 'w-[74px] h-[48px]'
                                  : 'w-[58px] h-[58px]'
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div className="text-[9px] font-semibold font-mono-tabular text-slate-600 leading-none mt-0.5 text-center">
                        Le {resolveCardSignatureDate()}
                      </div>
                      <div className="text-[10.5px] font-bold text-[#111827] leading-none mt-1 text-center">
                        {resolveSecretaryGeneralName(secretaryGeneral)}
                      </div>
                    </div>
                  </div>
                </div>

                {hasFullSgAccess && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleResetStampDefaults}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Réinitialiser ce modèle
                    </button>

                    <button
                      type="submit"
                      disabled={savingStamp}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingStamp ? 'Enregistrement...' : 'Enregistrer le tampon'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2B: GESTION DES RÉGIONS, DRENA & RESPONSABLES */}
      {activeSubTab === 'regions' && (
        <RegionsAdminPanel
          regions={activeRegions}
          users={users}
          members={members}
          cardRequests={cardRequests}
          cotisations={cotisations}
          structures={structures}
          currentUser={currentUser}
          hasFullSgAccess={hasFullSgAccess}
        />
      )}

      {/* TAB 3: COMMUNICATION SMS AUX MEMBRES */}
      {activeSubTab === 'communication' && (
        <div className="space-y-6">
          {smsFeedback && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-center gap-2.5 ${
                smsFeedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {smsFeedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{smsFeedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSendSmsCampaign}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Diffusion SMS aux adhérents du SYNAPE-CI
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rédigez un message officiel et diffusez-le à l&apos;ensemble des membres ou à une
                  délégation régionale ciblée.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Destinataires ciblés *
                  </label>
                  <select
                    disabled={!hasFullSgAccess}
                    value={audienceScope}
                    onChange={(e) =>
                      setAudienceScope(e.target.value as 'tous' | 'actifs' | 'region')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  >
                    <option value="tous">Ensemble des membres enregistrés</option>
                    <option value="actifs">Membres actifs uniquement</option>
                    <option value="region">Membres d&apos;une région spécifique</option>
                  </select>
                </div>

                {audienceScope === 'region' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Région cible *
                    </label>
                    <select
                      disabled={!hasFullSgAccess}
                      value={targetRegion}
                      onChange={(e) => setTargetRegion(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                    >
                      {activeRegions.map((r) => (
                        <option key={r.code} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#F8FAF9] border border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-600">Numéros joignables</span>
                    <span className="text-base font-bold text-[#0E7C3A] font-mono-tabular">
                      {uniquePhoneNumbers.length}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Objet de la communication *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  disabled={!hasFullSgAccess}
                  value={smsTitle}
                  onChange={(e) => setSmsTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Modèles rapides du Secrétariat Général
                  </label>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {smsMessage.length}/480 car. · {smsSegmentCount} SMS
                  </span>
                </div>
                {hasFullSgAccess && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {SMS_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSmsTitle(tpl.title);
                          setSmsMessage(tpl.body);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                      >
                        {tpl.title}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  required
                  minLength={5}
                  maxLength={480}
                  rows={4}
                  disabled={!hasFullSgAccess}
                  value={smsMessage}
                  onChange={(e) => setSmsMessage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>

              {hasFullSgAccess && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  {uniquePhoneNumbers.length > 0 ? (
                    <a
                      href={nativeSmsHref}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#111827] bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                    >
                      <Smartphone className="w-4 h-4 text-[#DF5200]" />
                      Ouvrir SMS sur l&apos;appareil ({Math.min(50, uniquePhoneNumbers.length)})
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">Aucun numéro disponible</span>
                  )}

                  <button
                    type="submit"
                    disabled={sendingSms || uniquePhoneNumbers.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DF5200] hover:bg-[#b94300] disabled:opacity-50 rounded-lg whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    {sendingSms
                      ? 'Diffusion en cours...'
                      : `Envoyer le SMS (${uniquePhoneNumbers.length})`}
                  </button>
                </div>
              )}
            </form>

            {/* Destinataires & Historique */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                    <Users className="w-4 h-4 text-[#0E7C3A]" />
                    Aperçu des destinataires ({targetedMembers.length})
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-[#0E7C3A]">
                    {uniquePhoneNumbers.length} unique(s)
                  </span>
                </div>

                {targetedMembers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aucun membre avec numéro mobile trouvé dans cette sélection.
                  </p>
                ) : (
                  <div className="max-h-[210px] overflow-y-auto divide-y divide-slate-100 text-xs">
                    {targetedMembers.slice(0, 25).map((m) => (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 truncate">
                          {m.lastName} {m.firstName}
                        </span>
                        <span className="font-mono-tabular text-slate-500 shrink-0">
                          {m.phone}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="text-sm font-bold text-[#111827]">
                  Historique des envois SMS ({sortedCampaigns.length})
                </div>
                {sortedCampaigns.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aucune campagne SMS envoyée pour le moment.
                  </p>
                ) : (
                  <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-100 space-y-2">
                    {sortedCampaigns.map((camp) => (
                      <div key={camp.id} className="pt-2.5 first:pt-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {camp.title}
                          </span>
                          <span className="text-[11px] font-mono-tabular font-semibold text-[#0E7C3A] shrink-0">
                            {camp.recipientCount} destinataire(s)
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2">{camp.message}</p>
                        <div className="text-[11px] text-slate-400">
                          {camp.senderName} · {camp.targetRegion || 'National'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CONFIGURATION NATIONALE */}
      {activeSubTab === 'national' && (
        <form
          onSubmit={handleSaveNational}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          {savedNationalBanner && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Configuration nationale enregistrée dans le registre centralisé.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dénomination officielle du syndicat
              </label>
              <input
                required
                disabled={!hasFullSgAccess}
                value={unionName}
                onChange={(e) => setUnionName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sigle</label>
              <input
                required
                disabled={!hasFullSgAccess}
                value={acronym}
                onChange={(e) => setAcronym(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Secrétaire Général National (Signataire &amp; gestionnaire du site)
              </label>
              <input
                required
                disabled={!hasFullSgAccess}
                value={secretaryGeneral}
                onChange={(e) => setSecretaryGeneral(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Siège social national
              </label>
              <input
                required
                disabled={!hasFullSgAccess}
                value={headquarters}
                onChange={(e) => setHeadquarters(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Préfixe des matricules
              </label>
              <input
                required
                disabled={!hasFullSgAccess}
                value={matriculePrefix}
                onChange={(e) => setMatriculePrefix(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Validité des cartes (années)
              </label>
              <input
                required
                type="number"
                min={1}
                max={10}
                disabled={!hasFullSgAccess}
                value={cardValidityYears}
                onChange={(e) => setCardValidityYears(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cotisation annuelle de référence (FCFA)
              </label>
              <input
                required
                type="number"
                min={0}
                disabled={!hasFullSgAccess}
                value={annualDuesFcfa}
                onChange={(e) => setAnnualDuesFcfa(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div className="md:col-span-2 pt-3 border-t border-slate-100">
              <div className="text-xs font-bold text-[#111827] mb-3">
                Contacts officiels (affichés au verso de toutes les cartes, sur le site et dans le pied de page)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Téléphone officiel *
                  </label>
                  <input
                    required
                    minLength={4}
                    maxLength={40}
                    disabled={!hasFullSgAccess}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email officiel *
                  </label>
                  <input
                    required
                    type="email"
                    maxLength={160}
                    disabled={!hasFullSgAccess}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Site web officiel *
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={160}
                    disabled={!hasFullSgAccess}
                    value={contactWebsite}
                    onChange={(e) => setContactWebsite(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Signature & 5 Modèles de Tampons Officiels */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0E7C3A]" />
                  Signature &amp; Choix du Cachet officiel du Secrétaire Général National
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sélectionnez l&apos;un des 5 modèles de tampons officiels qui sera apposé avec la
                  signature de <strong>{resolveSecretaryGeneralName(secretaryGeneral)}</strong> sur
                  toutes les cartes syndicales (aperçu 3D, PDF &amp; PNG).
                </p>
              </div>

              {/* Aperçu combiné Signature + Tampon actif */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('tampons')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0E7C3A] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <Stamp className="w-3.5 h-3.5" />
                  Personnaliser police, couleurs &amp; éléments
                </button>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-4 shrink-0">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <PenTool className="w-3 h-3 text-[#0F2952]" />
                      Signature SG active
                    </div>
                    <div className="w-28 h-10 -mb-1">
                      <SgSignatureSvg name={secretaryGeneral} className="w-full h-full" />
                    </div>
                    <div className="text-[11px] font-bold text-slate-800 border-t border-slate-300 pt-0.5">
                      {resolveSecretaryGeneralName(secretaryGeneral)}
                    </div>
                  </div>
                  <div className="h-14 w-px bg-slate-200" />
                  <div
                    className="flex flex-col items-center"
                    style={{
                      transform: `rotate(${stampConfig.rotationDeg}deg)`,
                      opacity: stampConfig.opacity,
                    }}
                  >
                    <OfficialStampSvg
                      model={stampModel}
                      secretaryName={secretaryGeneral}
                      config={stampConfig}
                      className={
                        stampModel === 'tampon_2' || stampModel === 'tampon_4'
                          ? 'w-20 h-14'
                          : 'w-14 h-14'
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {STAMP_MODELS_META.map((meta) => {
                const isSelected = stampModel === meta.id;
                const isWide = meta.id === 'tampon_2' || meta.id === 'tampon_4';
                return (
                  <button
                    key={meta.id}
                    type="button"
                    disabled={!hasFullSgAccess}
                    onClick={() => handleSelectStampModel(meta.id)}
                    className={`group relative text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-[#0E7C3A] bg-emerald-50/40 ring-2 ring-[#0E7C3A]/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    } disabled:opacity-75 disabled:cursor-not-allowed`}
                  >
                    {isSelected && (
                      <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#0E7C3A] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}

                    <div className="h-24 w-full rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-2 overflow-hidden">
                      <OfficialStampSvg
                        model={meta.id}
                        secretaryName={secretaryGeneral}
                        config={isSelected ? stampConfig : undefined}
                        className={
                          isWide
                            ? 'w-[104px] h-[68px] -rotate-3 transition-transform group-hover:scale-105'
                            : 'w-20 h-20 -rotate-3 transition-transform group-hover:scale-105'
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border ${meta.badgeBg}`}
                      >
                        {meta.styleLabel}
                      </span>
                      <div className="text-xs font-bold text-slate-900 leading-snug">
                        {meta.name}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <label className="flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-200 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Activer le module Cotisations (Suivi financier)
                </div>
                <div className="text-xs text-slate-500">
                  Permet d&apos;enregistrer et suivre les paiements des adhérents par section
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!hasFullSgAccess}
                checked={cotisationsEnabled}
                onChange={(e) => setCotisationsEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C3A]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-200 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Contrôle strict anti-doublon à l&apos;enrôlement
                </div>
                <div className="text-xs text-slate-500">
                  Bloque toute inscription partageant une CNI, un numéro de téléphone ou un email déjà
                  enregistré
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!hasFullSgAccess}
                checked={strictDuplicateCheck}
                onChange={(e) => setStrictDuplicateCheck(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C3A]"
              />
            </label>
          </div>

          {hasFullSgAccess && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNational}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
              >
                <Save className="w-4 h-4" />
                {savingNational ? 'Enregistrement...' : 'Enregistrer la configuration'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
