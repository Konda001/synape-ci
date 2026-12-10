import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { IVORY_COAST_REGIONS } from '../data/ivoryCoastRegions';
import {
  buildSequenceLockKey,
  CardRequest,
  CotisationRecord,
  extractMatriculeSequenceNumber,
  extractTeachingStartYear2,
  MemberDossier,
  PublicMemberCounter,
  RegionGeoNode,
  resolveMatriculePrefix,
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

export class DuplicateCniError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateCniError';
  }
}

export interface EnrollMemberTransactionParams {
  memberId: string;
  cardReqId?: string;
  logId: string;
  actorUid: string;
  cniKey: string;
  cniNumber: string;
  strictDuplicateCheck: boolean;
  matriculePrefix: string;
  teachingStartDate: string;
  visibleMembers: MemberDossier[];
  memberPayloadWithoutMatricule: Record<string, unknown>;
  cardRequestPayloadWithoutMatricule?: Record<string, unknown>;
  auditLogFactory: (assignedMatricule: string) => Record<string, unknown>;
}

/**
 * Atomically reserves an unused progressive sequence number (`SEQ-XXXXX` in `/sequence_locks`)
 * and creates the member dossier + card request + CNI lock + counter update inside a single
 * Firestore transaction so two concurrent or cross-account registrations can never share the same
 * progressive registration number.
 */
export async function enrollMemberWithUniqueSequence(
  params: EnrollMemberTransactionParams,
): Promise<{ assignedMatricule: string; assignedSeq: number }> {
  const {
    memberId,
    cardReqId,
    logId,
    actorUid,
    cniKey,
    cniNumber,
    strictDuplicateCheck,
    matriculePrefix,
    teachingStartDate,
    visibleMembers,
    memberPayloadWithoutMatricule,
    cardRequestPayloadWithoutMatricule,
    auditLogFactory,
  } = params;

  const cleanPrefix = resolveMatriculePrefix(matriculePrefix);
  const teachingYear2 = extractTeachingStartYear2(teachingStartDate, new Date().getFullYear());

  const visibleUsedSeqs = new Set<number>();
  let visibleMaxSeq = 0;
  for (const m of visibleMembers) {
    const parsed = extractMatriculeSequenceNumber(m.matricule);
    if (parsed !== null && parsed > 0 && parsed < 99999) {
      visibleUsedSeqs.add(parsed);
      if (parsed > visibleMaxSeq) visibleMaxSeq = parsed;
    }
  }

  return runTransaction(db, async (tx) => {
    // 1. All reads MUST occur before any writes in a Firestore transaction
    const cniRef = cniKey ? doc(db, 'cni_locks', cniKey) : null;
    const cniSnap = cniRef ? await tx.get(cniRef) : null;
    let canCreateCniLock = Boolean(cniRef);

    if (cniSnap && cniSnap.exists()) {
      canCreateCniLock = false;
      if (strictDuplicateCheck) {
        throw new DuplicateCniError(
          `Ce numéro CNI (${cniNumber.trim().toUpperCase()}) est déjà associé à un dossier enregistré dans le registre national SYNAPE-CI.`,
        );
      }
    }

    const counterRef = doc(db, 'public_stats', 'member_counter');
    const counterSnap = await tx.get(counterRef);
    let prevReg = 0;
    let prevIssued = 0;
    let prevSeq = 0;
    let prevFreed: number[] = [];
    if (counterSnap.exists()) {
      const cData = counterSnap.data() as PublicMemberCounter;
      prevReg = Number(cData.registeredCount) || 0;
      prevIssued = Number(cData.issuedCount) || 0;
      prevSeq = Number(cData.lastSequence) || 0;
      if (Array.isArray(cData.freedSequences)) {
        prevFreed = Array.from(
          new Set(
            cData.freedSequences.filter(
              (n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n < 99999,
            ),
          ),
        ).sort((a, b) => a - b);
      }
    }

    const consumedFreed = new Set<number>();
    let selectedSeq = 0;
    let selectedSeqKey = '';

    // 1a. Try reclaiming the lowest freed progressive sequence from a previously deleted member first
    const availableFreedCandidates = prevFreed.filter((n) => !visibleUsedSeqs.has(n)).slice(0, 15);
    for (const freedCandidate of availableFreedCandidates) {
      const seqKey = buildSequenceLockKey(freedCandidate);
      if (!seqKey) continue;
      const lockSnap = await tx.get(doc(db, 'sequence_locks', seqKey));
      if (!lockSnap.exists()) {
        selectedSeq = freedCandidate;
        selectedSeqKey = seqKey;
        consumedFreed.add(freedCandidate);
        break;
      } else {
        consumedFreed.add(freedCandidate);
      }
    }

    // 1b. Otherwise allocate the next progressive sequence after the highest known rank
    if (!selectedSeq) {
      let candidateSeq = Math.max(prevSeq, prevReg, visibleMaxSeq, visibleMembers.length) + 1;
      for (let attempt = 0; attempt < 40; attempt++) {
        while (visibleUsedSeqs.has(candidateSeq)) {
          candidateSeq += 1;
        }
        const seqKey = buildSequenceLockKey(candidateSeq);
        const lockSnap = await tx.get(doc(db, 'sequence_locks', seqKey));
        if (!lockSnap.exists()) {
          selectedSeq = candidateSeq;
          selectedSeqKey = seqKey;
          consumedFreed.add(candidateSeq);
          break;
        }
        candidateSeq += 1;
      }
    }

    if (!selectedSeq || !selectedSeqKey) {
      throw new Error(
        "Impossible de réserver un numéro d'ordre progressif unique pour le moment. Réessayez dans un instant.",
      );
    }

    const nextFreedSequences = prevFreed
      .filter((n) => n !== selectedSeq && !consumedFreed.has(n) && !visibleUsedSeqs.has(n))
      .slice(0, 200);

    const seq5 = String(selectedSeq).padStart(5, '0');
    const assignedMatricule = `${cleanPrefix}-${teachingYear2}-${seq5}`;

    // 2. All writes after reads
    tx.set(doc(db, 'members', memberId), {
      ...memberPayloadWithoutMatricule,
      matricule: assignedMatricule,
    });

    tx.set(doc(db, 'sequence_locks', selectedSeqKey), {
      seqKey: selectedSeqKey,
      sequenceNumber: selectedSeq,
      memberId,
      ownerUid: actorUid,
      createdAt: serverTimestamp(),
    });

    if (canCreateCniLock && cniRef && cniKey) {
      tx.set(cniRef, {
        cniKey,
        ownerUid: actorUid,
        memberId,
        createdAt: serverTimestamp(),
      });
    }

    if (cardReqId && cardRequestPayloadWithoutMatricule) {
      tx.set(doc(db, 'card_requests', cardReqId), {
        ...cardRequestPayloadWithoutMatricule,
        matricule: assignedMatricule,
      });
    }

    tx.set(doc(db, 'audit_logs', logId), auditLogFactory(assignedMatricule));

    if (!counterSnap.exists()) {
      tx.set(counterRef, {
        id: 'member_counter',
        registeredCount: 1,
        issuedCount: 0,
        lastSequence: Math.min(selectedSeq, 1),
        freedSequences: [],
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextLastSeq = Math.min(
        Math.max(prevSeq, selectedSeq),
        Math.max(prevSeq + 100, prevReg + 100),
      );
      tx.set(counterRef, {
        id: 'member_counter',
        registeredCount: prevReg + 1,
        issuedCount: prevIssued,
        lastSequence: nextLastSeq,
        freedSequences: nextFreedSequences,
        updatedAt: serverTimestamp(),
      });
    }

    return { assignedMatricule, assignedSeq: selectedSeq };
  });
}

/**
 * Ensures `/sequence_locks/SEQ-XXXXX` exists for every member in the registry (SG only),
 * preventing any future enrollment from colliding with existing progressive sequences.
 */
export async function ensureSequenceLocksForMembers(
  members: MemberDossier[],
  actorUid: string,
): Promise<number> {
  if (!actorUid || members.length === 0) return 0;

  const missingOrMismatched: { seqKey: string; seq: number; memberId: string }[] = [];

  await Promise.all(
    members.map(async (m) => {
      const seq = extractMatriculeSequenceNumber(m.matricule);
      if (!seq || seq <= 0 || seq >= 99999) return;
      const seqKey = buildSequenceLockKey(seq);
      if (!seqKey) return;
      try {
        const snap = await getDoc(doc(db, 'sequence_locks', seqKey));
        const existingMemberId = snap.exists() ? (snap.data() as { memberId?: string }).memberId : '';
        if (!snap.exists() || existingMemberId !== m.id) {
          missingOrMismatched.push({ seqKey, seq, memberId: m.id });
        }
      } catch {
        // ignore read error
      }
    }),
  );

  if (missingOrMismatched.length === 0) return 0;

  let written = 0;
  for (let i = 0; i < missingOrMismatched.length; i += 400) {
    const chunk = missingOrMismatched.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, 'sequence_locks', item.seqKey), {
        seqKey: item.seqKey,
        sequenceNumber: item.seq,
        memberId: item.memberId,
        ownerUid: actorUid,
        createdAt: serverTimestamp(),
      });
      written += 1;
    }
    await batch.commit();
  }
  return written;
}

