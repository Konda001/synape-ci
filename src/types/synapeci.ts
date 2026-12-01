export type NavSectionId =
  | 'dashboard'
  | 'membres'
  | 'inscriptions'
  | 'cartes'
  | 'verification'
  | 'structures'
  | 'cotisations'
  | 'statistiques'
  | 'utilisateurs'
  | 'parametres';

export type UserRole =
  | 'super_admin'
  | 'admin_national'
  | 'secretaire_general'
  | 'responsable_regional'
  | 'responsable_section'
  | 'operateur_cartes'
  | 'verificateur'
  | 'membre';

export type UserStatus = 'actif' | 'en_attente' | 'suspendu';

export type MemberStatus = 'en_attente' | 'actif' | 'suspendu' | 'radie' | 'rejete';

export type CardStatus = 'non_emise' | 'a_produire' | 'produite' | 'distribuee' | 'revoquee';

export type CardTemplateId = 'modele_1' | 'modele_2';

export type CardRequestType = 'premiere_carte' | 'renouvellement' | 'duplicata_perte';

export type CardRequestStatus =
  | 'en_attente'
  | 'en_production'
  | 'prete'
  | 'remise'
  | 'rejetee';

export type StaffCategory =
  | 'Enseignant du secondaire'
  | 'Instituteur / Primaire'
  | 'Educateur / Préscolaire'
  | 'Directeur / Fondateur'
  | 'Personnel administratif';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedRegion: string;
  assignedSection: string;
  status: UserStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberDossier {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  dateOfBirth: string;
  cniNumber: string;
  phone: string;
  email: string;
  photoUrl: string;
  memberSignatureUrl?: string;
  region: string;
  department: string;
  section: string;
  establishment: string;
  functionTitle: string;
  teachingStartDate?: string;
  staffCategory: StaffCategory;
  status: MemberStatus;
  cardStatus: CardStatus;
  cardTemplate?: CardTemplateId;
  cardRequested?: boolean;
  qrToken: string;
  rejectionReason?: string;
  createdBy: string;
  authorizedUids: string[];
  validatedBy?: string;
  validatedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CardVerification {
  qrToken: string;
  matricule: string;
  fullName: string;
  region: string;
  section: string;
  establishment: string;
  functionTitle: string;
  photoUrl: string;
  memberSignatureUrl?: string;
  memberStatus: MemberStatus;
  cardStatus: CardStatus;
  cardTemplate?: CardTemplateId;
  ownerUid?: string;
  issuedAt: string;
  expiresAt: string;
  updatedAt?: unknown;
}

export interface CardRequest {
  id: string;
  memberId: string;
  matricule: string;
  fullName: string;
  region: string;
  section: string;
  establishment: string;
  functionTitle: string;
  photoUrl: string;
  memberSignatureUrl?: string;
  cardTemplate: CardTemplateId;
  requestType: CardRequestType;
  status: CardRequestStatus;
  notes: string;
  rejectionReason: string;
  requestedBy: string;
  authorizedUids: string[];
  processedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OfficerRouting {
  id: string;
  scopeType: 'national' | 'card_operators' | 'region';
  region: string;
  uids: string[];
  updatedAt?: unknown;
}

export interface CniLockEntry {
  cniKey: string;
  ownerUid: string;
  memberId: string;
  createdAt?: unknown;
}

export interface StructureUnit {
  id: string;
  type: 'region' | 'section' | 'etablissement';
  name: string;
  code: string;
  region: string;
  department: string;
  delegateName: string;
  delegateContact: string;
  createdBy: string;
  authorizedUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CotisationRecord {
  id: string;
  memberId: string;
  memberMatricule: string;
  memberName: string;
  region: string;
  section: string;
  period: string;
  amountFcfa: number;
  paymentMethod: 'Orange Money' | 'MTN MoMo' | 'Wave' | 'Virement' | 'Espèces Section';
  reference: string;
  status: 'paye' | 'partiel' | 'en_retard';
  recordedBy: string;
  authorizedUids: string[];
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  targetType:
    | 'membre'
    | 'carte'
    | 'structure'
    | 'cotisation'
    | 'utilisateur'
    | 'parametre'
    | 'site'
    | 'communication';
  targetId: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  region: string;
  createdAt?: unknown;
}

export type StampModelId =
  | 'tampon_1'
  | 'tampon_2'
  | 'tampon_3'
  | 'tampon_4'
  | 'tampon_5';

export type StampFontId = 'sans' | 'serif' | 'display' | 'mono' | 'classic';
export type StampFontWeight = '700' | '800' | '900';

export interface StampCustomizationConfig {
  fontFamily: StampFontId;
  fontWeight: StampFontWeight;
  fontScale: number;
  primaryColor: string;
  secondaryColor: string;
  showOuterBorder: boolean;
  showInnerBorder: boolean;
  showTopTitle: boolean;
  topTitleText: string;
  showBottomTitle: boolean;
  bottomTitleText: string;
  showCenterTitle: boolean;
  centerTitleText: string;
  showCenterSubtitle: boolean;
  centerSubtitleText: string;
  showOrnaments: boolean;
  rotationDeg: number;
  opacity: number;
}

export const STAMP_FONT_OPTIONS: { id: StampFontId; label: string; cssFont: string }[] = [
  { id: 'sans', label: 'Plus Jakarta Sans (Moderne)', cssFont: '"Plus Jakarta Sans", sans-serif' },
  { id: 'serif', label: 'Georgia (Sérif officiel)', cssFont: 'Georgia, serif' },
  { id: 'display', label: 'Outfit (Institutionnel)', cssFont: 'Outfit, sans-serif' },
  { id: 'mono', label: 'JetBrains Mono (Administratif)', cssFont: '"JetBrains Mono", monospace' },
  { id: 'classic', label: 'Times New Roman (Classique)', cssFont: '"Times New Roman", serif' },
];

export function getStampFontCss(fontId?: StampFontId | string | null): string {
  const found = STAMP_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.cssFont : '"Plus Jakarta Sans", sans-serif';
}

export const DEFAULT_STAMP_TOP_TITLE =
  "Syndicat National des Acteurs du Privé de l'Education en Côte d'Ivoire";
export const DEFAULT_STAMP_BOTTOM_TITLE = 'SECRÉTAIRE GÉNÉRAL';
export const DEFAULT_STAMP_CENTER_TITLE = 'SYNAPE-CI';

export function getDefaultStampConfig(model?: StampModelId | string | null): StampCustomizationConfig {
  const resolved = resolveStampModel(model);
  const palettes: Record<StampModelId, { primary: string; secondary: string; subtitle: string }> = {
    tampon_1: { primary: '#0E7C3A', secondary: '#0E7C3A', subtitle: 'SG NATIONAL' },
    tampon_2: { primary: '#0B6E34', secondary: '#DF5200', subtitle: 'SG NATIONAL · ABIDJAN' },
    tampon_3: { primary: '#1E3A8A', secondary: '#1E3A8A', subtitle: 'SG NATIONAL' },
    tampon_4: { primary: '#065F2C', secondary: '#DF5200', subtitle: 'SECRÉTARIAT GÉNÉRAL NATIONAL' },
    tampon_5: { primary: '#111827', secondary: '#D94E00', subtitle: 'SG NATIONAL' },
  };
  const pal = palettes[resolved];
  return {
    fontFamily: 'sans',
    fontWeight: '800',
    fontScale: 1,
    primaryColor: pal.primary,
    secondaryColor: pal.secondary,
    showOuterBorder: true,
    showInnerBorder: true,
    showTopTitle: true,
    topTitleText: DEFAULT_STAMP_TOP_TITLE,
    showBottomTitle: true,
    bottomTitleText: DEFAULT_STAMP_BOTTOM_TITLE,
    showCenterTitle: true,
    centerTitleText: DEFAULT_STAMP_CENTER_TITLE,
    showCenterSubtitle: true,
    centerSubtitleText: pal.subtitle,
    showOrnaments: true,
    rotationDeg: -6,
    opacity: 0.9,
  };
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

export function resolveStampConfig(
  model?: StampModelId | string | null,
  custom?: Partial<StampCustomizationConfig> | null,
): StampCustomizationConfig {
  const base = getDefaultStampConfig(model);
  if (!custom) return base;

  const validFont: StampFontId =
    custom.fontFamily === 'sans' ||
    custom.fontFamily === 'serif' ||
    custom.fontFamily === 'display' ||
    custom.fontFamily === 'mono' ||
    custom.fontFamily === 'classic'
      ? custom.fontFamily
      : base.fontFamily;

  const validWeight: StampFontWeight =
    custom.fontWeight === '700' || custom.fontWeight === '800' || custom.fontWeight === '900'
      ? custom.fontWeight
      : base.fontWeight;

  const rawScale = typeof custom.fontScale === 'number' ? custom.fontScale : base.fontScale;
  const rawRot = typeof custom.rotationDeg === 'number' ? custom.rotationDeg : base.rotationDeg;
  const rawOpacity = typeof custom.opacity === 'number' ? custom.opacity : base.opacity;

  return {
    fontFamily: validFont,
    fontWeight: validWeight,
    fontScale: Math.max(0.75, Math.min(1.25, rawScale)),
    primaryColor: sanitizeHexColor(custom.primaryColor, base.primaryColor),
    secondaryColor: sanitizeHexColor(custom.secondaryColor, base.secondaryColor),
    showOuterBorder:
      typeof custom.showOuterBorder === 'boolean' ? custom.showOuterBorder : base.showOuterBorder,
    showInnerBorder:
      typeof custom.showInnerBorder === 'boolean' ? custom.showInnerBorder : base.showInnerBorder,
    showTopTitle:
      typeof custom.showTopTitle === 'boolean' ? custom.showTopTitle : base.showTopTitle,
    topTitleText:
      typeof custom.topTitleText === 'string'
        ? custom.topTitleText.slice(0, 120)
        : base.topTitleText,
    showBottomTitle:
      typeof custom.showBottomTitle === 'boolean' ? custom.showBottomTitle : base.showBottomTitle,
    bottomTitleText:
      typeof custom.bottomTitleText === 'string'
        ? custom.bottomTitleText.slice(0, 60)
        : base.bottomTitleText,
    showCenterTitle:
      typeof custom.showCenterTitle === 'boolean' ? custom.showCenterTitle : base.showCenterTitle,
    centerTitleText:
      typeof custom.centerTitleText === 'string'
        ? custom.centerTitleText.slice(0, 32)
        : base.centerTitleText,
    showCenterSubtitle:
      typeof custom.showCenterSubtitle === 'boolean'
        ? custom.showCenterSubtitle
        : base.showCenterSubtitle,
    centerSubtitleText:
      typeof custom.centerSubtitleText === 'string'
        ? custom.centerSubtitleText.slice(0, 60)
        : base.centerSubtitleText,
    showOrnaments:
      typeof custom.showOrnaments === 'boolean' ? custom.showOrnaments : base.showOrnaments,
    rotationDeg: Math.max(-25, Math.min(25, rawRot)),
    opacity: Math.max(0.35, Math.min(1, rawOpacity)),
  };
}

export const OFFICIAL_SG_DEFAULT_NAME = 'YOBOUE Kouakou';

export function resolveSecretaryGeneralName(name?: string | null): string {
  const trimmed = (name || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'koffi brou sylvain') {
    return OFFICIAL_SG_DEFAULT_NAME;
  }
  return trimmed;
}

export function resolveStampModel(stamp?: string | null): StampModelId {
  if (
    stamp === 'tampon_1' ||
    stamp === 'tampon_2' ||
    stamp === 'tampon_3' ||
    stamp === 'tampon_4' ||
    stamp === 'tampon_5'
  ) {
    return stamp;
  }
  return 'tampon_1';
}

function toJsDate(raw?: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'object' && raw !== null) {
    const maybeTs = raw as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof maybeTs.seconds === 'number') {
      const d = new Date(maybeTs.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof raw === 'number') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    if (dmy) {
      const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (ymd) {
      const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function extractIsoDateFromFirestore(raw?: unknown): string | undefined {
  const d = toJsDate(raw);
  if (!d) return undefined;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function resolveCardSignatureDate(raw?: unknown): string {
  const d = toJsDate(raw) || new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export interface PlatformSettings {
  id: string;
  unionName: string;
  acronym: string;
  headquarters: string;
  secretaryGeneral: string;
  stampModel?: StampModelId;
  stampConfig?: StampCustomizationConfig;
  matriculePrefix: string;
  cardValidityYears: number;
  annualDuesFcfa: number;
  cotisationsEnabled: boolean;
  strictDuplicateCheck: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface SiteShowcaseConfig {
  id: string;
  heroTitle: string;
  heroSubtitle: string;
  heroBannerUrl: string;
  heroBannerCaption: string;
  galleryTitle: string;
  gallerySubtitle: string;
  galleryImage1Url: string;
  galleryImage1Title: string;
  galleryImage1Caption: string;
  galleryImage2Url: string;
  galleryImage2Title: string;
  galleryImage2Caption: string;
  galleryImage3Url: string;
  galleryImage3Title: string;
  galleryImage3Caption: string;
  announcementText: string;
  contactPhone: string;
  contactEmail: string;
  contactWebsite: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface SmsCampaign {
  id: string;
  title: string;
  message: string;
  audienceScope: 'tous' | 'actifs' | 'region';
  targetRegion: string;
  recipientCount: number;
  recipientPhonesPreview: string[];
  deliveryChannel: 'sms_passerelle' | 'sms_appareil';
  status: 'envoye' | 'prepare';
  senderUid: string;
  senderName: string;
  createdAt?: unknown;
}

export interface RegionGeoNode {
  code: string;
  name: string;
  capital: string;
  departments: string[];
  sections: string[];
  coords3d: [number, number]; // [x, z] on the Côte d'Ivoire 3D territorial plate
}
