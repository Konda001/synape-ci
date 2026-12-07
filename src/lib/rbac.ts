import { isFullAccessSgEmail } from '../data/ivoryCoastRegions';
import {
  CardRequest,
  CotisationRecord,
  MemberDossier,
  NavSectionId,
  StructureUnit,
  UserAccount,
  UserRole,
} from '../types/synapeci';

export type WorkspaceTabId = 'mon_dossier' | NavSectionId;

export const ROLE_LABELS: Record<UserRole, string> = {
  secretaire_general: 'Secrétaire Général National',
  super_admin: 'Secrétaire Général National (Fondateur)',
  admin_national: 'Administrateur National',
  responsable_regional: 'Délégué Régional',
  responsable_section: 'Secrétaire de Section',
  operateur_cartes: 'Opérateur Cartes & QR',
  verificateur: 'Vérificateur QR',
  membre: 'Adhérent (Accès personnel)',
};

export const ROLE_SCOPE_DESCRIPTIONS: Record<UserRole, string> = {
  secretaire_general:
    'Plein accès exclusif : registre national complet, validation, radiation, finances, rôles, site vitrine et SMS collectifs.',
  super_admin:
    'Plein accès exclusif : registre national complet, validation, radiation, finances, rôles, site vitrine et SMS collectifs.',
  admin_national:
    'Coordination administrative nationale (membres, inscriptions, cartes, structures, statistiques). Sans accès aux rôles, finances, site vitrine ni SMS.',
  responsable_regional:
    'Accès strictement limité à sa région d’affectation (membres, validations, cartes, structures, cotisations et statistiques régionales).',
  responsable_section:
    'Accès strictement limité à sa section syndicale (enrôlement, membres et cotisations de sa section).',
  operateur_cartes:
    'Production et impression des cartes CR80 des membres déjà validés + vérification QR.',
  verificateur:
    'Contrôle d’authenticité des cartes par QR Code et consultation de son dossier personnel.',
  membre:
    'Accès strictement personnel à son propre dossier d’adhésion, sa carte et la vérification QR.',
};

/**
 * Only the Secrétaire Général National (or the verified bootstrapped owner account)
 * holds full unrestricted national access.
 */
export function isSecretaryGeneral(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isFullAccessSgEmail(firebaseEmail)) {
    return true;
  }
  if (!user || user.status !== 'actif') return false;
  return user.role === 'secretaire_general' || user.role === 'super_admin';
}

export function isActiveOfficer(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isSecretaryGeneral(user, firebaseEmail)) return true;
  if (!user || user.status !== 'actif') return false;
  return (
    user.role === 'admin_national' ||
    user.role === 'responsable_regional' ||
    user.role === 'responsable_section' ||
    user.role === 'operateur_cartes'
  );
}

export function getAllowedWorkspaceTabs(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): WorkspaceTabId[] {
  if (!user) return ['mon_dossier', 'verification'];

  if (isSecretaryGeneral(user, firebaseEmail)) {
    return [
      'dashboard',
      'membres',
      'inscriptions',
      'cartes',
      'verification',
      'structures',
      'cotisations',
      'statistiques',
      'utilisateurs',
      'parametres',
    ];
  }

  // Pending, suspended, or simple members never access syndical management modules
  if (user.status !== 'actif' || user.role === 'membre' || user.role === 'verificateur') {
    return ['mon_dossier', 'verification'];
  }

  switch (user.role) {
    case 'admin_national':
      return [
        'dashboard',
        'membres',
        'inscriptions',
        'cartes',
        'verification',
        'structures',
        'statistiques',
      ];
    case 'responsable_regional':
      return [
        'dashboard',
        'membres',
        'inscriptions',
        'cartes',
        'verification',
        'structures',
        'cotisations',
        'statistiques',
      ];
    case 'responsable_section':
      return ['dashboard', 'membres', 'inscriptions', 'verification', 'cotisations'];
    case 'operateur_cartes':
      return ['cartes', 'verification'];
    default:
      return ['mon_dossier', 'verification'];
  }
}

export function scopeMembersForUser(
  members: MemberDossier[],
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): MemberDossier[] {
  if (!user) return [];
  if (isSecretaryGeneral(user, firebaseEmail)) return members;
  if (user.status !== 'actif') {
    return members.filter((m) => m.createdBy === user.uid);
  }

  switch (user.role) {
    case 'admin_national':
      return members;
    case 'responsable_regional':
      return user.assignedRegion
        ? members.filter((m) => m.region === user.assignedRegion)
        : members.filter((m) => m.createdBy === user.uid);
    case 'responsable_section':
      return user.assignedSection
        ? members.filter((m) => m.section === user.assignedSection)
        : user.assignedRegion
          ? members.filter((m) => m.region === user.assignedRegion)
          : members.filter((m) => m.createdBy === user.uid);
    case 'operateur_cartes':
      return members.filter(
        (m) => m.status !== 'en_attente' && m.status !== 'rejete' && Boolean(m.matricule),
      );
    case 'verificateur':
    case 'membre':
    default:
      return members.filter((m) => m.createdBy === user.uid);
  }
}

export function scopeCotisationsForUser(
  cotisations: CotisationRecord[],
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): CotisationRecord[] {
  if (!user) return [];
  if (isSecretaryGeneral(user, firebaseEmail)) return cotisations;
  if (user.status !== 'actif') return [];

  if (user.role === 'responsable_regional') {
    return user.assignedRegion
      ? cotisations.filter((c) => c.region === user.assignedRegion)
      : [];
  }
  if (user.role === 'responsable_section') {
    return user.assignedSection
      ? cotisations.filter((c) => c.section === user.assignedSection)
      : [];
  }
  return [];
}

export function scopeStructuresForUser(
  structures: StructureUnit[],
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): StructureUnit[] {
  if (!user) return [];
  if (isSecretaryGeneral(user, firebaseEmail)) return structures;
  if (user.status !== 'actif') return [];

  if (user.role === 'admin_national') return structures;
  if (user.role === 'responsable_regional') {
    return user.assignedRegion
      ? structures.filter((s) => s.region === user.assignedRegion)
      : [];
  }
  if (user.role === 'responsable_section') {
    return user.assignedRegion
      ? structures.filter(
          (s) =>
            s.region === user.assignedRegion &&
            (s.type !== 'section' || !user.assignedSection || s.name === user.assignedSection),
        )
      : [];
  }
  return [];
}

export function scopeCardRequestsForUser(
  requests: CardRequest[],
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): CardRequest[] {
  if (!user) return [];
  if (isSecretaryGeneral(user, firebaseEmail)) return requests;
  if (user.status !== 'actif') {
    return requests.filter((r) => r.requestedBy === user.uid);
  }

  switch (user.role) {
    case 'admin_national':
    case 'operateur_cartes':
      return requests;
    case 'responsable_regional':
      return user.assignedRegion
        ? requests.filter((r) => r.region === user.assignedRegion)
        : requests.filter((r) => r.requestedBy === user.uid);
    case 'responsable_section':
      return user.assignedSection
        ? requests.filter((r) => r.section === user.assignedSection)
        : user.assignedRegion
          ? requests.filter((r) => r.region === user.assignedRegion)
          : requests.filter((r) => r.requestedBy === user.uid);
    default:
      return requests.filter((r) => r.requestedBy === user.uid);
  }
}

export function canValidateDossiers(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isSecretaryGeneral(user, firebaseEmail)) return true;
  if (!user || user.status !== 'actif') return false;
  return user.role === 'admin_national' || user.role === 'responsable_regional';
}

export function canChangeMemberStatus(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return canValidateDossiers(user, firebaseEmail);
}

export function canRadiateMember(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return isSecretaryGeneral(user, firebaseEmail);
}

export function canDeleteMember(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return isSecretaryGeneral(user, firebaseEmail);
}

export function canEnrollMembers(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isSecretaryGeneral(user, firebaseEmail)) return true;
  if (!user || user.status !== 'actif') return false;
  return (
    user.role === 'admin_national' ||
    user.role === 'responsable_regional' ||
    user.role === 'responsable_section'
  );
}

export function canManageCards(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isSecretaryGeneral(user, firebaseEmail)) return true;
  if (!user || user.status !== 'actif') return false;
  return (
    user.role === 'admin_national' ||
    user.role === 'responsable_regional' ||
    user.role === 'operateur_cartes'
  );
}

export function canRevokeCards(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return canValidateDossiers(user, firebaseEmail);
}

export function canDeleteCards(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return canRevokeCards(user, firebaseEmail);
}

export function canCreateStructures(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return canValidateDossiers(user, firebaseEmail);
}

export function canRecordCotisations(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  if (isSecretaryGeneral(user, firebaseEmail)) return true;
  if (!user || user.status !== 'actif') return false;
  return user.role === 'responsable_regional' || user.role === 'responsable_section';
}

export function canExportData(
  user: UserAccount | null | undefined,
  firebaseEmail?: string | null,
): boolean {
  return canValidateDossiers(user, firebaseEmail);
}
