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

export interface PlatformSettings {
  id: string;
  unionName: string;
  acronym: string;
  headquarters: string;
  secretaryGeneral: string;
  stampModel?: StampModelId;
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
