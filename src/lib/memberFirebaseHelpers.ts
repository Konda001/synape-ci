import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { IVORY_COAST_REGIONS } from '../data/ivoryCoastRegions';
import {
  CardRequest,
  CotisationRecord,
  MemberDossier,
  RegionGeoNode,
  StructureUnit,
  UserAccount,
  UserRole,
  UserStatus,
} from '../types/synapeci';
import { db } from './firebase';
import { ROLE_LABELS } from './rbac';

export const MAX_FIRESTORE_PHOTO_LENGTH = 120000;

export function getRegionRoutingDocId(
  regionName: string,
  regions: RegionGeoNode[] = IVORY_COAST_REGIONS,
): string {
  const match = regions.find((r) => r.name === regionName);
  if (match) return `reg_${match.code}`;
  const fallback = regionName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .slice(0, 40);
  return `reg_${fallback || 'NATIONAL'}`;
}

export function buildCniLockKey(cniNumber: string, nationality?: string): string {
  const cleaned = cniNumber
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
  if (!cleaned) return '';

  const nat = (nationality || '').trim();
  if (!nat || nat === "Côte d'Ivoire") {
    return `CNI-${cleaned.slice(0, 48)}`;
  }

  const natSlug = nat
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 16);

  if (!natSlug) {
    return `CNI-${cleaned.slice(0, 48)}`;
  }
  return `CNI-${natSlug}-${cleaned.slice(0, 36)}`;
}

const SAFE_PHOTO_URL_PATTERNS = [
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/,
  /^https:\/\/[^\s"'<>]{4,512}$/,
  /^\/[a-zA-Z0-9_\-./]{4,240}\.(jpg|jpeg|png|webp)$/,
];

export function sanitizePhotoUrlForFirestore(photoUrl: string, fallbackUrl: string): string {
  const trimmed = (photoUrl || '').trim();
  if (
    trimmed.length >= 4 &&
    trimmed.length <= MAX_FIRESTORE_PHOTO_LENGTH &&
    SAFE_PHOTO_URL_PATTERNS.some((re) => re.test(trimmed))
  ) {
    return trimmed;
  }
  return fallbackUrl.slice(0, MAX_FIRESTORE_PHOTO_LENGTH);
}

export function sanitizeOptionalSignatureUrlForFirestore(sigUrl?: string): string {
  const trimmed = (sigUrl || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.length <= MAX_FIRESTORE_PHOTO_LENGTH &&
    SAFE_PHOTO_URL_PATTERNS.some((re) => re.test(trimmed))
  ) {
    return trimmed;
  }
  return '';
}

/**
 * Resolves the authorized officer UIDs for a given region from /officer_routing/*
 * so newly submitted dossiers and card requests appear immediately in the dashboards
 * of National Admins, Card Operators, and Regional/Section officers.
 */
export async function resolveAuthorizedUidsForRegion(
  regionName: string,
  actorUid: string,
  existingAuthorizedUids: string[] = [],
  regions: RegionGeoNode[] = IVORY_COAST_REGIONS,
): Promise<string[]> {
  const uidSet = new Set<string>();
  if (actorUid) uidSet.add(actorUid);
  for (const uid of existingAuthorizedUids) {
    if (uid) uidSet.add(uid);
  }

  const routingIds = ['national', 'card_operators', getRegionRoutingDocId(regionName, regions)];
  await Promise.all(
    routingIds.map(async (scopeId) => {
      try {
        const snap = await getDoc(doc(db, 'officer_routing', scopeId));
        if (snap.exists()) {
          const data = snap.data() as { uids?: unknown };
          if (Array.isArray(data.uids)) {
            for (const uid of data.uids) {
              if (typeof uid === 'string' && uid.trim()) {
                uidSet.add(uid.trim());
              }
            }
          }
        }
      } catch {
        // Non-blocking: routing docs might not exist before SG initializes them
      }
    }),
  );

  return Array.from(uidSet).slice(0, 20);
}

/**
 * Synchronizes /officer_routing/{scopeId} from the authoritative /users list
 * (callable only by the Secrétaire Général National).
 */
export async function syncOfficerRoutingDocs(
  users: UserAccount[],
  regions: RegionGeoNode[] = IVORY_COAST_REGIONS,
): Promise<void> {
  const activeUsers = users.filter((u) => u.status === 'actif');

  const nationalUids = activeUsers
    .filter(
      (u) =>
        u.role === 'secretaire_general' ||
        u.role === 'super_admin' ||
        u.role === 'admin_national',
    )
    .map((u) => u.uid)
    .slice(0, 20);

  const cardOperatorUids = activeUsers
    .filter((u) => u.role === 'operateur_cartes')
    .map((u) => u.uid)
    .slice(0, 20);

  const regionMap = new Map<string, { regionName: string; uids: Set<string> }>();
  for (const r of regions) {
    regionMap.set(`reg_${r.code}`, { regionName: r.name, uids: new Set<string>() });
  }

  for (const u of activeUsers) {
    if (
      (u.role === 'responsable_regional' || u.role === 'responsable_section') &&
      u.assignedRegion
    ) {
      const scopeId = getRegionRoutingDocId(u.assignedRegion, regions);
      const bucket = regionMap.get(scopeId) || {
        regionName: u.assignedRegion,
        uids: new Set<string>(),
      };
      bucket.uids.add(u.uid);
      regionMap.set(scopeId, bucket);
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'officer_routing', 'national'), {
    id: 'national',
    scopeType: 'national',
    region: 'National',
    uids: nationalUids,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'officer_routing', 'card_operators'), {
    id: 'card_operators',
    scopeType: 'card_operators',
    region: 'National',
    uids: cardOperatorUids,
    updatedAt: serverTimestamp(),
  });

  for (const [scopeId, info] of regionMap.entries()) {
    batch.set(doc(db, 'officer_routing', scopeId), {
      id: scopeId,
      scopeType: 'region',
      region: info.regionName,
      uids: Array.from(info.uids).slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function syncUserAuthorizedScope(params: {
  targetUid: string;
  role: UserRole;
  status: UserStatus;
  assignedRegion: string;
  assignedSection: string;
  members: MemberDossier[];
  cardRequests: CardRequest[];
  cotisations: CotisationRecord[];
  structures: StructureUnit[];
}): Promise<void> {
  const {
    targetUid,
    role,
    status,
    assignedRegion,
    assignedSection,
    members,
    cardRequests,
    cotisations,
    structures,
  } = params;

  const isActive = status === 'actif';
  const updates: { refPath: [string, string]; authorizedUids: string[] }[] = [];

  for (const m of members) {
    const current = Array.isArray(m.authorizedUids) ? m.authorizedUids : [m.createdBy];
    const shouldInclude =
      targetUid === m.createdBy ||
      (isActive &&
        (role === 'secretaire_general' ||
          role === 'super_admin' ||
          role === 'admin_national' ||
          (role === 'responsable_regional' &&
            Boolean(assignedRegion) &&
            m.region === assignedRegion) ||
          (role === 'responsable_section' &&
            Boolean(assignedSection) &&
            m.section === assignedSection) ||
          (role === 'operateur_cartes' && m.status === 'actif')));

    const nextSet = new Set(current.filter((id) => id && id !== targetUid));
    if (shouldInclude) nextSet.add(targetUid);
    const nextList = Array.from(nextSet).slice(0, 20);
    if (nextList.length === 0) nextList.push(m.createdBy);

    const changed =
      nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
    if (changed) {
      updates.push({ refPath: ['members', m.id], authorizedUids: nextList });
    }
  }

  for (const r of cardRequests) {
    const current = Array.isArray(r.authorizedUids) ? r.authorizedUids : [r.requestedBy];
    const shouldInclude =
      targetUid === r.requestedBy ||
      (isActive &&
        (role === 'secretaire_general' ||
          role === 'super_admin' ||
          role === 'admin_national' ||
          role === 'operateur_cartes' ||
          (role === 'responsable_regional' &&
            Boolean(assignedRegion) &&
            r.region === assignedRegion) ||
          (role === 'responsable_section' &&
            Boolean(assignedSection) &&
            r.section === assignedSection)));

    const nextSet = new Set(current.filter((id) => id && id !== targetUid));
    if (shouldInclude) nextSet.add(targetUid);
    const nextList = Array.from(nextSet).slice(0, 20);
    if (nextList.length === 0) nextList.push(r.requestedBy);

    const changed =
      nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
    if (changed) {
      updates.push({ refPath: ['card_requests', r.id], authorizedUids: nextList });
    }
  }

  for (const c of cotisations) {
    const current = Array.isArray(c.authorizedUids) ? c.authorizedUids : [c.recordedBy];
    const shouldInclude =
      targetUid === c.recordedBy ||
      (isActive &&
        (role === 'secretaire_general' ||
          role === 'super_admin' ||
          (role === 'responsable_regional' &&
            Boolean(assignedRegion) &&
            c.region === assignedRegion) ||
          (role === 'responsable_section' &&
            Boolean(assignedSection) &&
            c.section === assignedSection)));

    const nextSet = new Set(current.filter((id) => id && id !== targetUid));
    if (shouldInclude) nextSet.add(targetUid);
    const nextList = Array.from(nextSet).slice(0, 20);
    if (nextList.length === 0) nextList.push(c.recordedBy);

    const changed =
      nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
    if (changed) {
      updates.push({ refPath: ['cotisations', c.id], authorizedUids: nextList });
    }
  }

  for (const s of structures) {
    const current = Array.isArray(s.authorizedUids) ? s.authorizedUids : [];
    const shouldInclude =
      isActive &&
      (role === 'secretaire_general' ||
        role === 'super_admin' ||
        role === 'admin_national' ||
        (role === 'responsable_regional' &&
          Boolean(assignedRegion) &&
          s.region === assignedRegion) ||
        (role === 'responsable_section' &&
          Boolean(assignedRegion) &&
          s.region === assignedRegion));

    const nextSet = new Set(current.filter((id) => id && id !== targetUid));
    if (shouldInclude) nextSet.add(targetUid);
    const nextList = Array.from(nextSet).slice(0, 20);

    const changed =
      nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
    if (changed) {
      updates.push({ refPath: ['structures', s.id], authorizedUids: nextList });
    }
  }

  for (let i = 0; i < updates.length; i += 400) {
    const chunk = updates.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.update(doc(db, item.refPath[0], item.refPath[1]), {
        authorizedUids: item.authorizedUids,
        ...(item.refPath[0] !== 'cotisations' ? { updatedAt: serverTimestamp() } : {}),
      });
    }
    await batch.commit();
  }
}

export async function assignUserRoleAndSync(params: {
  actor: UserAccount;
  target: UserAccount;
  role: UserRole;
  status: UserStatus;
  assignedRegion: string;
  assignedSection: string;
  regions: RegionGeoNode[];
  users: UserAccount[];
  members: MemberDossier[];
  cardRequests: CardRequest[];
  cotisations: CotisationRecord[];
  structures: StructureUnit[];
}): Promise<{ normalizedRegion: string; normalizedSection: string }> {
  const {
    actor,
    target,
    role,
    status,
    assignedRegion,
    assignedSection,
    regions,
    users,
    members,
    cardRequests,
    cotisations,
    structures,
  } = params;

  const activeList = regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const normalizedRegion =
    role === 'secretaire_general' || role === 'super_admin' || role === 'admin_national'
      ? 'National'
      : role === 'responsable_regional' || role === 'responsable_section'
        ? assignedRegion && assignedRegion !== 'National' && activeList.some((r) => r.name === assignedRegion)
          ? assignedRegion
          : activeList[0].name
        : '';

  const regionMeta = activeList.find((r) => r.name === normalizedRegion);
  const normalizedSection =
    role === 'responsable_section'
      ? regionMeta?.sections.includes(assignedSection)
        ? assignedSection
        : regionMeta?.sections[0] || ''
      : '';

  const logId = `log-usr-${Date.now()}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    role,
    status,
    assignedRegion: normalizedRegion,
    assignedSection: normalizedSection,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'audit_logs', logId), {
    id: logId,
    action: 'MODIFICATION_ROLE_UTILISATEUR',
    targetType: 'utilisateur',
    targetId: target.uid,
    summary: `Habilitations mises à jour pour ${target.displayName} : ${ROLE_LABELS[role]}, statut ${status}, périmètre ${normalizedSection || normalizedRegion || 'Personnel'}.`.slice(
      0,
      300,
    ),
    actorUid: actor.uid,
    actorName: (actor.displayName || actor.email || 'Secrétaire Général').slice(0, 120),
    actorRole: actor.role,
    region: normalizedRegion || 'National',
    createdAt: serverTimestamp(),
  });
  await batch.commit();

  await syncUserAuthorizedScope({
    targetUid: target.uid,
    role,
    status,
    assignedRegion: normalizedRegion,
    assignedSection: normalizedSection,
    members,
    cardRequests,
    cotisations,
    structures,
  });

  const nextUsers = users.map((u) =>
    u.uid === target.uid
      ? {
          ...u,
          role,
          status,
          assignedRegion: normalizedRegion,
          assignedSection: normalizedSection,
        }
      : u,
  );
  await syncOfficerRoutingDocs(nextUsers, activeList);

  return { normalizedRegion, normalizedSection };
}

export async function cascadeRegionAndDrenaRenames(params: {
  regionRenames: Record<string, string>;
  drenaRenames: Record<string, string>;
  members: MemberDossier[];
  cardRequests: CardRequest[];
  structures: StructureUnit[];
  cotisations: CotisationRecord[];
  users: UserAccount[];
  nextRegions: RegionGeoNode[];
}): Promise<number> {
  const {
    regionRenames,
    drenaRenames,
    members,
    cardRequests,
    structures,
    cotisations,
    users,
    nextRegions,
  } = params;

  const hasRegionRenames = Object.keys(regionRenames).length > 0;
  const hasDrenaRenames = Object.keys(drenaRenames).length > 0;
  if (!hasRegionRenames && !hasDrenaRenames) return 0;

  type PendingOp = {
    collectionName: 'members' | 'card_requests' | 'structures' | 'cotisations' | 'users';
    docId: string;
    payload: Record<string, unknown>;
  };

  const ops: PendingOp[] = [];
  const verifOps: { docId: string; payload: Record<string, unknown> }[] = [];

  for (const m of members) {
    const nextReg = regionRenames[m.region] || m.region;
    const nextSec = drenaRenames[m.section] || m.section;
    if (nextReg !== m.region || nextSec !== m.section) {
      ops.push({
        collectionName: 'members',
        docId: m.id,
        payload: {
          region: nextReg.slice(0, 80),
          section: nextSec.slice(0, 80),
          updatedAt: serverTimestamp(),
        },
      });
      if (m.qrToken && m.matricule) {
        verifOps.push({
          docId: m.qrToken,
          payload: {
            region: nextReg.slice(0, 80),
            section: nextSec.slice(0, 80),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
  }

  for (const r of cardRequests) {
    const nextReg = regionRenames[r.region] || r.region;
    const nextSec = drenaRenames[r.section] || r.section;
    if (nextReg !== r.region || nextSec !== r.section) {
      ops.push({
        collectionName: 'card_requests',
        docId: r.id,
        payload: {
          region: nextReg.slice(0, 80),
          section: nextSec.slice(0, 80),
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  for (const s of structures) {
    const nextReg = regionRenames[s.region] || s.region;
    const nextName = s.type === 'section' ? drenaRenames[s.name] || s.name : s.name;
    if (nextReg !== s.region || nextName !== s.name) {
      ops.push({
        collectionName: 'structures',
        docId: s.id,
        payload: {
          region: nextReg.slice(0, 80),
          name: nextName.slice(0, 140),
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  for (const c of cotisations) {
    const nextReg = regionRenames[c.region] || c.region;
    const nextSec = drenaRenames[c.section] || c.section;
    if (nextReg !== c.region || nextSec !== c.section) {
      ops.push({
        collectionName: 'cotisations',
        docId: c.id,
        payload: {
          region: nextReg.slice(0, 80),
          section: nextSec.slice(0, 80),
        },
      });
    }
  }

  const nextUsers = users.map((u) => {
    const nextReg = u.assignedRegion ? regionRenames[u.assignedRegion] || u.assignedRegion : u.assignedRegion;
    const nextSec = u.assignedSection ? drenaRenames[u.assignedSection] || u.assignedSection : u.assignedSection;
    if (nextReg !== u.assignedRegion || nextSec !== u.assignedSection) {
      ops.push({
        collectionName: 'users',
        docId: u.uid,
        payload: {
          assignedRegion: (nextReg || '').slice(0, 80),
          assignedSection: (nextSec || '').slice(0, 80),
          updatedAt: serverTimestamp(),
        },
      });
      return {
        ...u,
        assignedRegion: nextReg || '',
        assignedSection: nextSec || '',
      };
    }
    return u;
  });

  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, op.collectionName, op.docId), op.payload);
    }
    await batch.commit();
  }

  if (verifOps.length > 0) {
    await Promise.allSettled(
      verifOps.map((op) => updateDoc(doc(db, 'card_verifications', op.docId), op.payload)),
    );
  }

  await syncOfficerRoutingDocs(nextUsers, nextRegions);
  return ops.length;
}

export function findOpenCardRequestForMember(
  requests: CardRequest[],
  memberId: string,
): CardRequest | undefined {
  return requests.find(
    (r) => r.memberId === memberId && r.status !== 'remise' && r.status !== 'rejetee',
  );
}

