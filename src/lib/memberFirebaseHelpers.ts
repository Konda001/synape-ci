import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { IVORY_COAST_REGIONS } from '../data/ivoryCoastRegions';
import { CardRequest, UserAccount } from '../types/synapeci';
import { db } from './firebase';

export const MAX_FIRESTORE_PHOTO_LENGTH = 120000;

export function getRegionRoutingDocId(regionName: string): string {
  const match = IVORY_COAST_REGIONS.find((r) => r.name === regionName);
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

export function buildCniLockKey(cniNumber: string): string {
  const cleaned = cniNumber
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
  if (!cleaned) return '';
  return `CNI-${cleaned.slice(0, 48)}`;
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
): Promise<string[]> {
  const uidSet = new Set<string>();
  if (actorUid) uidSet.add(actorUid);
  for (const uid of existingAuthorizedUids) {
    if (uid) uidSet.add(uid);
  }

  const routingIds = ['national', 'card_operators', getRegionRoutingDocId(regionName)];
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
export async function syncOfficerRoutingDocs(users: UserAccount[]): Promise<void> {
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
  for (const r of IVORY_COAST_REGIONS) {
    regionMap.set(`reg_${r.code}`, { regionName: r.name, uids: new Set<string>() });
  }

  for (const u of activeUsers) {
    if (
      (u.role === 'responsable_regional' || u.role === 'responsable_section') &&
      u.assignedRegion
    ) {
      const scopeId = getRegionRoutingDocId(u.assignedRegion);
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
    if (info.uids.size > 0) {
      batch.set(doc(db, 'officer_routing', scopeId), {
        id: scopeId,
        scopeType: 'region',
        region: info.regionName,
        uids: Array.from(info.uids).slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
  }

  await batch.commit();
}

export function findOpenCardRequestForMember(
  requests: CardRequest[],
  memberId: string,
): CardRequest | undefined {
  return requests.find(
    (r) => r.memberId === memberId && r.status !== 'remise' && r.status !== 'rejetee',
  );
}
