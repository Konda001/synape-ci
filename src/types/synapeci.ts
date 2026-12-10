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

export type CardTemplateId = 'modele_1';

export interface PublicMemberCounter {
  id: string;
  registeredCount: number;
  issuedCount: number;
  lastSequence: number;
  freedSequences?: number[];
  updatedAt?: unknown;
}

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
  nationality?: string;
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
export const DEFAULT_MATRICULE_PREFIX = 'SYNAPE-CI';

export function resolveMatriculePrefix(prefix?: string | null): string {
  const trimmed = (prefix || '').trim().toUpperCase();
  if (!trimmed || trimmed === 'SYN-CI') {
    return DEFAULT_MATRICULE_PREFIX;
  }
  return trimmed.slice(0, 20);
}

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

/**
 * Encodes a registration date as 6 digits YYMMDD (e.g. 2026-12-05 -> '261205').
 */
export function formatRegistrationDateCode(rawDate?: unknown): string {
  const d = toJsDate(rawDate) || new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function computeCardExpiryDate(
  issuedAt?: unknown,
  validityYears = 3,
): string {
  const baseDate = toJsDate(issuedAt) || new Date();
  const years = Math.max(1, Math.min(10, Math.round(validityYears || 3)));
  const exp = new Date(baseDate.getFullYear() + years, baseDate.getMonth(), baseDate.getDate());
  const yyyy = exp.getFullYear();
  const mm = String(exp.getMonth() + 1).padStart(2, '0');
  const dd = String(exp.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function splitFullNameParts(
  fullName?: string | null,
  explicitLastName?: string | null,
  explicitFirstName?: string | null,
): { lastName: string; firstName: string } {
  const ln = (explicitLastName || '').trim();
  const fn = (explicitFirstName || '').trim();
  if (ln || fn) {
    return { lastName: ln || '—', firstName: fn || '—' };
  }

  const raw = (fullName || '').trim();
  if (!raw) return { lastName: '—', firstName: '—' };
  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    return { lastName: tokens[0], firstName: '—' };
  }

  let splitIdx = 0;
  for (let i = 0; i < tokens.length - 1; i++) {
    const t = tokens[i];
    const hasLetter = /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(t);
    const isAllUpper = hasLetter && t === t.toUpperCase() && t !== t.toLowerCase();
    if (isAllUpper) {
      splitIdx = i + 1;
    } else {
      break;
    }
  }

  if (splitIdx === 0) {
    splitIdx = 1;
  }

  return {
    lastName: tokens.slice(0, splitIdx).join(' '),
    firstName: tokens.slice(splitIdx).join(' '),
  };
}

/**
 * Extracts the 4-digit year from teachingStartDate (e.g. '2015-09-15' -> '2015').
 */
export function extractTeachingStartYear(
  teachingStartDate?: string | null,
  fallbackYear?: number,
): string {
  const trimmed = (teachingStartDate || '').trim();
  if (trimmed) {
    const match = /\b(19\d{2}|20\d{2})\b/.exec(trimmed);
    if (match) {
      return match[1];
    }
  }
  return String(fallbackYear ?? new Date().getFullYear());
}

/**
 * Extracts the last 2 digits of the teaching start year (e.g. '2014-09-15' -> '14').
 */
export function extractTeachingStartYear2(
  teachingStartDate?: string | null,
  fallbackYear?: number,
): string {
  return extractTeachingStartYear(teachingStartDate, fallbackYear).slice(-2);
}

/**
 * Computes a human-readable seniority label from teachingStartDate.
 */
export function computeTeachingSeniorityLabel(teachingStartDate?: string | null): string {
  const trimmed = (teachingStartDate || '').trim();
  if (!trimmed) return '';
  const match = /\b(19\d{2}|20\d{2})\b/.exec(trimmed);
  if (!match) return '';
  const startYear = Number(match[1]);
  const currentYear = new Date().getFullYear();
  const diff = Math.max(0, currentYear - startYear);
  if (diff === 0) return `Moins d'1 an (début ${startYear})`;
  if (diff === 1) return `1 an d'ancienneté (depuis ${startYear})`;
  return `${diff} ans d'ancienneté (depuis ${startYear})`;
}

/**
 * Extracts the 5-digit sequential registration number from any SYNAPE-CI matricule format:
 *   - SYNAPE-CI-2014-00001        -> 1   (format officiel : indicatif + année début 4 chiffres + 00001)
 *   - SYNAPE-CI-14-00001          -> 1   (format intermédiaire 2 chiffres)
 *   - SYNAPE-CI-261206-14-00001   -> 1   (format précédent avec date d'enregistrement)
 *   - SYNAPE-CI-261205-00101-2014 -> 101 (format historique intermédiaire)
 *   - SYN-CI-2026-000101          -> 101 (format historique)
 */
export function extractMatriculeSequenceNumber(matricule?: string | null): number | null {
  const clean = (matricule || '').trim().toUpperCase();
  if (!clean) return null;

  const currentOrPrevMatch = /-(?:\d{4}|\d{2})-(\d{5})$/.exec(clean);
  if (currentOrPrevMatch) {
    const n = Number(currentOrPrevMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  const prevFullMatch = /-(?:\d{6}|\d{4})-(\d{5})-\d{4}$/.exec(clean);
  if (prevFullMatch) {
    const n = Number(prevFullMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  const legacyMatch = /-(\d{5,6})$/.exec(clean);
  if (legacyMatch) {
    const n = Number(legacyMatch[1].slice(-5));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

/**
 * Returns the next sequential 5-digit registration counter based on existing matricules
 * and optional external counter floor (e.g. 0 -> 1 -> '00001', 1 -> 2 -> '00002').
 */
export function computeNextSequentialMemberNumber(
  existingMatricules: Iterable<string> = [],
  minCounter = 0,
): number {
  let maxSeq = Math.max(0, Math.floor(Number.isFinite(minCounter) ? minCounter : 0));
  for (const m of existingMatricules) {
    const parsed = extractMatriculeSequenceNumber(m);
    if (parsed !== null && parsed > maxSeq && parsed < 99999) {
      maxSeq = parsed;
    }
  }
  return maxSeq + 1;
}

export function isMemberCardPrinted(
  member?: Pick<MemberDossier, 'cardStatus'> | null,
): boolean {
  return member?.cardStatus === 'produite' || member?.cardStatus === 'distribuee';
}

export function computeNextAvailableSequencePreview(
  existingMatricules: Iterable<string> = [],
  counter?: PublicMemberCounter | null,
): number {
  const matList = Array.from(existingMatricules);
  const usedSeqs = new Set<number>();
  for (const m of matList) {
    const parsed = extractMatriculeSequenceNumber(m);
    if (parsed !== null && parsed > 0 && parsed < 99999) {
      usedSeqs.add(parsed);
    }
  }
  const freed = Array.isArray(counter?.freedSequences)
    ? counter.freedSequences
        .filter((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n < 99999)
        .filter((n) => !usedSeqs.has(n))
        .sort((a, b) => a - b)
    : [];
  if (freed.length > 0) {
    return freed[0];
  }
  return computeNextSequentialMemberNumber(
    matList,
    Math.max(counter?.lastSequence ?? 0, counter?.registeredCount ?? 0, matList.length),
  );
}

export function computeFreedSequencesSnapshot(
  allMembers: Pick<MemberDossier, 'matricule'>[],
): { maxSeq: number; freedSequences: number[] } {
  const usedSeqs = new Set<number>();
  let maxSeq = 0;
  for (const m of allMembers) {
    const seq = extractMatriculeSequenceNumber(m.matricule);
    if (seq !== null && seq > 0 && seq < 99999) {
      usedSeqs.add(seq);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  const freedSequences: number[] = [];
  for (let s = 1; s <= maxSeq && freedSequences.length < 200; s++) {
    if (!usedSeqs.has(s)) {
      freedSequences.push(s);
    }
  }
  return { maxSeq, freedSequences };
}

/**
 * Builds an official SYNAPE-CI matricule with 3 structured blocks:
 *   <PREFIX>-<TEACHING_YY>-<SEQ5>
 *   e.g. SYNAPE-CI-14-00001
 */
export function buildSequenceLockKey(seqOrMatricule?: number | string | null): string {
  let seq: number | null = null;
  if (typeof seqOrMatricule === 'number') {
    seq = Number.isFinite(seqOrMatricule) && seqOrMatricule > 0 ? Math.floor(seqOrMatricule) : null;
  } else {
    seq = extractMatriculeSequenceNumber(seqOrMatricule);
  }
  if (!seq || seq <= 0 || seq > 999999) return '';
  return `SEQ-${String(seq).padStart(5, '0')}`;
}

export function findDuplicateSequenceMembers(allMembers: MemberDossier[]): MemberDossier[] {
  const counts = new Map<number, number>();
  for (const m of allMembers) {
    const seq = extractMatriculeSequenceNumber(m.matricule);
    if (seq !== null) {
      counts.set(seq, (counts.get(seq) ?? 0) + 1);
    }
  }
  return allMembers.filter((m) => {
    const seq = extractMatriculeSequenceNumber(m.matricule);
    return seq !== null && (counts.get(seq) ?? 0) > 1;
  });
}

export function buildMemberMatricule(
  prefix: string,
  teachingStartDate?: string | null,
  existingMatricules: Iterable<string> = [],
  registrationDate?: unknown,
  minCounter = 0,
): string {
  const cleanPrefix = resolveMatriculePrefix(prefix);
  const regJsDate = toJsDate(registrationDate) || new Date();
  const teachingYear2 = extractTeachingStartYear2(teachingStartDate, regJsDate.getFullYear());
  const existingSet = new Set<string>();
  const usedSeqSet = new Set<number>();
  for (const m of existingMatricules) {
    if (m) {
      existingSet.add(m.trim().toUpperCase());
      const parsed = extractMatriculeSequenceNumber(m);
      if (parsed !== null) usedSeqSet.add(parsed);
    }
  }

  let seq = computeNextSequentialMemberNumber(existingMatricules, minCounter);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const seq5 = String(seq).padStart(5, '0');
    const candidate = `${cleanPrefix}-${teachingYear2}-${seq5}`;
    if (!usedSeqSet.has(seq) && !existingSet.has(candidate)) {
      return candidate;
    }
    seq += 1;
  }
  const fallbackSeq5 = String((Date.now() % 99999) + 1).padStart(5, '0');
  return `${cleanPrefix}-${teachingYear2}-${fallbackSeq5}`;
}

export function matriculeMatchesTeachingYear(
  matricule?: string | null,
  teachingStartDate?: string | null,
  expectedPrefix?: string | null,
): boolean {
  const cleanMat = (matricule || '').trim().toUpperCase();
  if (!cleanMat) return true;
  const cleanPrefix = resolveMatriculePrefix(expectedPrefix);
  const escapedPrefix = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trimmedDate = (teachingStartDate || '').trim();
  const match = /\b(19\d{2}|20\d{2})\b/.exec(trimmedDate);
  if (match) {
    const teachingYear2 = match[1].slice(-2);
    return new RegExp(`^${escapedPrefix}-${teachingYear2}-\\d{5}$`).test(cleanMat);
  }
  return new RegExp(`^${escapedPrefix}-\\d{2}-\\d{5}$`).test(cleanMat);
}

export function convertMatriculeWithTeachingYear(
  oldMatricule: string,
  prefix: string,
  teachingStartDate?: string | null,
  existingMatricules: Iterable<string> = [],
  registrationDate?: unknown,
  minCounter = 0,
): string {
  const cleanOld = (oldMatricule || '').trim().toUpperCase();
  const cleanPrefix = resolveMatriculePrefix(prefix);
  const regJsDate = toJsDate(registrationDate) || new Date();
  const teachingYear2 = extractTeachingStartYear2(teachingStartDate, regJsDate.getFullYear());

  const existingList = Array.from(existingMatricules)
    .map((m) => m.trim().toUpperCase())
    .filter(Boolean);
  const existingSet = new Set(existingList);
  const usedSeqSet = new Set<number>();
  for (const m of existingList) {
    const parsed = extractMatriculeSequenceNumber(m);
    if (parsed !== null) usedSeqSet.add(parsed);
  }

  const existingSeq = extractMatriculeSequenceNumber(cleanOld);
  if (existingSeq !== null && !usedSeqSet.has(existingSeq)) {
    const seq5 = String(existingSeq).padStart(5, '0');
    const candidate = `${cleanPrefix}-${teachingYear2}-${seq5}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }

  return buildMemberMatricule(
    cleanPrefix,
    teachingStartDate,
    existingList,
    registrationDate,
    minCounter,
  );
}

export function getMemberCreationTimestampMs(member: Pick<MemberDossier, 'createdAt' | 'validatedAt'>): number {
  const created = toJsDate(member.createdAt);
  if (created) return created.getTime();
  const validated = toJsDate(member.validatedAt);
  if (validated) return validated.getTime();
  return 0;
}

/**
 * Sorts members chronologically by registration order (preserving existing sequence order on ties)
 * and ensures every member (already registered or pending) receives a progressive SYNAPE-CI-AA-XXXXX number.
 */
export function sortMembersByRegistrationOrder(members: MemberDossier[]): MemberDossier[] {
  return [...members].sort((a, b) => {
    const ta = getMemberCreationTimestampMs(a);
    const tb = getMemberCreationTimestampMs(b);
    if (ta !== tb) return ta - tb;
    const sa = extractMatriculeSequenceNumber(a.matricule) ?? Number.MAX_SAFE_INTEGER;
    const sb = extractMatriculeSequenceNumber(b.matricule) ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return a.id.localeCompare(b.id);
  });
}

export interface ProgressiveMatriculeAssignment {
  member: MemberDossier;
  nextMatricule: string;
  nextQrToken: string;
  sequenceNumber: number;
}

/**
 * Computes progressive SYNAPE-CI-AA-XXXXX updates for all members needing one:
 * - Printed cards (`produite` / `distribuee`) NEVER change their progressive sequence number.
 * - When `forceContinuousReindex` is false: preserves valid unique progressive sequences of printed
 *   cards and in-range unprinted cards (`<= N`), while automatically moving out-of-range unprinted
 *   cards (`> N` after a deletion) and duplicates/unnumbered dossiers into the lowest free slots.
 * - When `forceContinuousReindex` is true: keeps printed cards locked at their sequence and compacts
 *   all unprinted cards strictly into the lowest available slots `1..` in chronological order.
 */
export function buildProgressiveMatriculePlan(
  allMembers: MemberDossier[],
  prefix: string,
  forceContinuousReindex = false,
): { updates: ProgressiveMatriculeAssignment[]; maxSequence: number } {
  const cleanPrefix = resolveMatriculePrefix(prefix);
  const ordered = sortMembersByRegistrationOrder(allMembers);
  const totalCount = ordered.length;
  const updates: ProgressiveMatriculeAssignment[] = [];

  const usedSeqs = new Set<number>();
  let maxAssignedSeq = 0;
  const reservedPerMember = new Map<string, number>();

  // 1. Printed cards are ALWAYS locked to their existing valid unique progressive sequence
  for (const member of ordered) {
    if (!isMemberCardPrinted(member)) continue;
    const parsedSeq = extractMatriculeSequenceNumber(member.matricule);
    if (
      parsedSeq !== null &&
      parsedSeq > 0 &&
      parsedSeq < 99999 &&
      !usedSeqs.has(parsedSeq)
    ) {
      usedSeqs.add(parsedSeq);
      reservedPerMember.set(member.id, parsedSeq);
      if (parsedSeq > maxAssignedSeq) maxAssignedSeq = parsedSeq;
    }
  }

  // 2. When not force-reindexing, unprinted cards with valid unique sequence <= totalCount stay in place;
  //    unprinted cards > totalCount (left above count after a deletion) vacate their high slot so they fill gaps <= totalCount.
  if (!forceContinuousReindex) {
    for (const member of ordered) {
      if (reservedPerMember.has(member.id)) continue;
      const parsedSeq = extractMatriculeSequenceNumber(member.matricule);
      if (
        parsedSeq !== null &&
        parsedSeq > 0 &&
        parsedSeq <= totalCount &&
        !usedSeqs.has(parsedSeq)
      ) {
        usedSeqs.add(parsedSeq);
        reservedPerMember.set(member.id, parsedSeq);
        if (parsedSeq > maxAssignedSeq) maxAssignedSeq = parsedSeq;
      }
    }
  }

  // 3. Fill lowest free progressive slots from 1 upward for every unreserved member
  let nextSlotCursor = 1;
  for (const member of ordered) {
    const regJsDate = toJsDate(member.createdAt || member.validatedAt) || new Date();
    const teachingYear2 = extractTeachingStartYear2(
      member.teachingStartDate,
      regJsDate.getFullYear(),
    );

    let seq = reservedPerMember.get(member.id);
    if (!seq) {
      while (usedSeqs.has(nextSlotCursor)) {
        nextSlotCursor += 1;
      }
      seq = nextSlotCursor;
      usedSeqs.add(seq);
      nextSlotCursor += 1;
    }
    if (seq > maxAssignedSeq) maxAssignedSeq = seq;

    const existingSeq = extractMatriculeSequenceNumber(member.matricule);
    const preservePrintedMatricule =
      isMemberCardPrinted(member) &&
      existingSeq === seq &&
      /^[A-Z0-9_-]+-\d{2}-\d{5}$/i.test((member.matricule || '').trim());

    const nextMatricule = preservePrintedMatricule
      ? member.matricule.trim().toUpperCase()
      : `${cleanPrefix}-${teachingYear2}-${String(seq).padStart(5, '0')}`;
    const isValidated = member.status !== 'en_attente' && member.status !== 'rejete';
    const nextQrToken = isValidated ? `QR-${nextMatricule}` : '';

    if (
      member.matricule !== nextMatricule ||
      (isValidated && member.qrToken !== nextQrToken) ||
      (!isValidated && member.qrToken !== '')
    ) {
      updates.push({
        member,
        nextMatricule,
        nextQrToken,
        sequenceNumber: seq,
      });
    }
  }

  return { updates, maxSequence: maxAssignedSeq };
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

export interface DrenaOfficerAssignment {
  name: string;
  phone?: string;
  uid?: string;
}

export interface RegionGeoNode {
  code: string;
  name: string;
  capital: string;
  departments: string[];
  sections: string[]; // DRENA / Sections syndicales
  coords3d: [number, number]; // [x, z] on the Côte d'Ivoire 3D territorial plate
  regionalOfficerName?: string;
  regionalOfficerPhone?: string;
  regionalOfficerUid?: string;
  drenaOfficers?: Record<string, DrenaOfficerAssignment>;
}

export interface RegionsConfig {
  id: string;
  regions: RegionGeoNode[];
  updatedBy: string;
  updatedAt?: unknown;
}

