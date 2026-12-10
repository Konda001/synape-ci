import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, withFirestoreRetry } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { downloadCardSheetPdf, downloadCardSheetPng } from '../../lib/cardPrintExport';
import {
  buildCniLockKey,
  sanitizeOptionalSignatureUrlForFirestore,
} from '../../lib/memberFirebaseHelpers';
import { formatFriendlyFirestoreError } from '../../lib/notificationService';
import {
  canChangeMemberStatus,
  canDeleteMember,
  canExportData,
  canRadiateMember,
  scopeMembersForUser,
} from '../../lib/rbac';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { DEFAULT_NATIONALITY } from '../../data/countries';
import {
  buildMemberMatricule,
  buildProgressiveMatriculePlan,
  buildSequenceLockKey,
  CardRequest,
  computeCardExpiryDate,
  computeFreedSequencesSnapshot,
  computeTeachingSeniorityLabel,
  convertMatriculeWithTeachingYear,
  CotisationRecord,
  extractIsoDateFromFirestore,
  extractMatriculeSequenceNumber,
  extractTeachingStartYear,
  extractTeachingStartYear2,
  findDuplicateSequenceMembers,
  isMemberCardPrinted,
  matriculeMatchesTeachingYear,
  MemberDossier,
  MemberStatus,
  PlatformSettings,
  RegionGeoNode,
  resolveMatriculePrefix,
  SiteShowcaseConfig,
  UserAccount,
} from '../../types/synapeci';
import { CardStatusText, MemberStatusText } from '../ui/SynapeciCrest';
import { MemberCard3D } from '../three/MemberCard3D';

interface MembersViewProps {
  members: MemberDossier[];
  cardRequests?: CardRequest[];
  cotisations?: CotisationRecord[];
  regions?: RegionGeoNode[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  firebaseEmail?: string | null;
}

export const MembersView: React.FC<MembersViewProps> = ({
  members,
  cardRequests = [],
  cotisations = [],
  regions,
  currentUser,
  settings,
  siteConfig,
  firebaseEmail,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('TOUTES');
  const [statusFilter, setStatusFilter] = useState<'TOUS' | MemberStatus>('TOUS');

  useEffect(() => {
    if (regionFilter !== 'TOUTES' && !activeRegions.some((r) => r.name === regionFilter)) {
      setRegionFilter('TOUTES');
    }
  }, [activeRegions, regionFilter]);
  const [selectedMember, setSelectedMember] = useState<MemberDossier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemberDossier | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exportingCard, setExportingCard] = useState<'pdf' | 'png' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Enforce strict fail-closed role-based territorial scoping
  const scopedMembers = useMemo(
    () => scopeMembersForUser(members, currentUser, firebaseEmail),
    [members, currentUser, firebaseEmail],
  );

  const allowExport = canExportData(currentUser, firebaseEmail);
  const allowStatusEdit = canChangeMemberStatus(currentUser, firebaseEmail);
  const allowRadiate = canRadiateMember(currentUser, firebaseEmail);
  const allowDeleteMember = canDeleteMember(currentUser, firebaseEmail);
  const isRegionLocked =
    currentUser?.role === 'responsable_regional' || currentUser?.role === 'responsable_section';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedMembers.filter((m) => {
      if (regionFilter !== 'TOUTES' && m.region !== regionFilter) return false;
      if (statusFilter !== 'TOUS' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.firstName.toLowerCase().includes(q) ||
        m.lastName.toLowerCase().includes(q) ||
        m.matricule.toLowerCase().includes(q) ||
        m.establishment.toLowerCase().includes(q) ||
        m.cniNumber.toLowerCase().includes(q)
      );
    });
  }, [scopedMembers, search, regionFilter, statusFilter]);

  const handleStatusChange = async (member: MemberDossier, nextStatus: MemberStatus) => {
    if (!currentUser) return;
    setBusyId(member.id);
    const nextCardStatus =
      nextStatus === 'suspendu' || nextStatus === 'radie'
        ? 'revoquee'
        : member.cardStatus === 'revoquee'
        ? 'produite'
        : member.cardStatus;

    try {
      await updateDoc(doc(db, 'members', member.id), {
        status: nextStatus,
        cardStatus: nextCardStatus,
        updatedAt: serverTimestamp(),
      });

      if (member.qrToken) {
        await updateDoc(doc(db, 'card_verifications', member.qrToken), {
          memberStatus: nextStatus,
          cardStatus: nextCardStatus,
          updatedAt: serverTimestamp(),
        });
      }

      const logId = `log-st-${Date.now()}`;
      await setDoc(doc(db, 'audit_logs', logId), {
        id: logId,
        action: `STATUT_MEMBRE_${nextStatus.toUpperCase()}`,
        targetType: 'membre',
        targetId: member.id,
        summary: `Changement de statut pour ${member.lastName} ${member.firstName} (${member.matricule || member.id}) -> ${nextStatus}.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });

      setSelectedMember((prev) =>
        prev && prev.id === member.id
          ? { ...prev, status: nextStatus, cardStatus: nextCardStatus }
          : prev,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const isPrintedMatriculeLocked = (member: MemberDossier) =>
    isMemberCardPrinted(member) &&
    /^[A-Z0-9_-]+-\d{2}-\d{5}$/i.test((member.matricule || '').trim());

  const markSelectedCardPrintedIfNeeded = async (member: MemberDossier) => {
    if (!currentUser || !allowStatusEdit || member.cardStatus !== 'a_produire') return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        cardStatus: 'produite',
        cardTemplate: 'modele_1',
        updatedAt: serverTimestamp(),
      });
      if (member.qrToken) {
        batch.update(doc(db, 'card_verifications', member.qrToken), {
          cardStatus: 'produite',
          cardTemplate: 'modele_1',
          updatedAt: serverTimestamp(),
        });
      }
      const linkedOpenReqs = cardRequests.filter(
        (r) => r.memberId === member.id && r.status !== 'remise' && r.status !== 'rejetee',
      );
      for (const req of linkedOpenReqs) {
        batch.update(doc(db, 'card_requests', req.id), {
          status: 'prete',
          processedBy: currentUser.displayName,
          updatedAt: serverTimestamp(),
        });
      }
      const logId = `log-card-print-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'CARTE_PRODUITE',
        targetType: 'carte',
        targetId: member.id,
        summary: `Impression CR80 de la carte ${member.matricule} (${member.lastName} ${member.firstName}) : numéro d'ordre verrouillé.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });
      await withFirestoreRetry(() => batch.commit());
      setSelectedMember((prev) =>
        prev && prev.id === member.id ? { ...prev, cardStatus: 'produite' } : prev,
      );
    } catch {
      // Non-blocking export status sync
    }
  };

  const handleSyncMatriculeWithTeachingYear = async (member: MemberDossier) => {
    if (!currentUser) return;
    if (isPrintedMatriculeLocked(member)) {
      setFeedback({
        type: 'err',
        text: "Carte déjà imprimée : le numéro d'ordre progressif de ce membre est définitivement verrouillé.",
      });
      return;
    }
    setBusyId(member.id);
    const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
    const otherMatricules = members.filter((m) => m.id !== member.id).map((m) => m.matricule);
    const otherUsedSeqs = new Set<number>();
    for (const om of otherMatricules) {
      const parsed = extractMatriculeSequenceNumber(om);
      if (parsed !== null) otherUsedSeqs.add(parsed);
    }

    const initialMatricule = member.matricule
      ? convertMatriculeWithTeachingYear(
          member.matricule,
          prefix,
          member.teachingStartDate,
          otherMatricules,
          member.createdAt || member.validatedAt || new Date(),
          members.length,
        )
      : buildMemberMatricule(
          prefix,
          member.teachingStartDate,
          otherMatricules,
          member.createdAt || member.validatedAt || new Date(),
          members.length,
        );

    let candidateSeq = extractMatriculeSequenceNumber(initialMatricule) ?? members.length + 1;
    let finalSeqKey = buildSequenceLockKey(candidateSeq);
    let lockOwnedBySameMember = false;
    let lockOwnedByOther = false;

    for (let attempt = 0; attempt < 40; attempt++) {
      while (otherUsedSeqs.has(candidateSeq)) {
        candidateSeq += 1;
      }
      const testKey = buildSequenceLockKey(candidateSeq);
      const lockSnap = testKey
        ? await getDoc(doc(db, 'sequence_locks', testKey)).catch(() => null)
        : null;
      if (!lockSnap || !lockSnap.exists()) {
        finalSeqKey = testKey;
        lockOwnedBySameMember = false;
        lockOwnedByOther = false;
        break;
      }
      const existingMemberId = (lockSnap.data() as { memberId?: string })?.memberId;
      if (existingMemberId === member.id) {
        finalSeqKey = testKey;
        lockOwnedBySameMember = true;
        lockOwnedByOther = false;
        break;
      }
      lockOwnedByOther = true;
      candidateSeq += 1;
    }

    const regYear = extractIsoDateFromFirestore(member.createdAt || member.validatedAt)?.slice(0, 4);
    const teachingYear2 = extractTeachingStartYear2(
      member.teachingStartDate,
      Number(regYear) || new Date().getFullYear(),
    );
    const nextMatricule = `${prefix}-${teachingYear2}-${String(candidateSeq).padStart(5, '0')}`;
    const isValidated = member.status !== 'en_attente' && member.status !== 'rejete';
    const nextQrToken = isValidated ? `QR-${nextMatricule}` : '';
    const issuedIso =
      extractIsoDateFromFirestore(member.validatedAt || member.createdAt) ||
      new Date().toISOString().slice(0, 10);
    const expiresIso = computeCardExpiryDate(issuedIso, settings?.cardValidityYears || 3);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        matricule: nextMatricule,
        qrToken: nextQrToken,
        cardTemplate: 'modele_1',
        updatedAt: serverTimestamp(),
      });

      if (finalSeqKey && !lockOwnedBySameMember && (!lockOwnedByOther || allowRadiate)) {
        batch.set(doc(db, 'sequence_locks', finalSeqKey), {
          seqKey: finalSeqKey,
          sequenceNumber: candidateSeq,
          memberId: member.id,
          ownerUid: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      const oldSeq = extractMatriculeSequenceNumber(member.matricule);
      const oldSeqKey = buildSequenceLockKey(oldSeq);
      if (
        allowRadiate &&
        oldSeq !== null &&
        oldSeqKey &&
        oldSeqKey !== finalSeqKey &&
        !otherUsedSeqs.has(oldSeq)
      ) {
        batch.delete(doc(db, 'sequence_locks', oldSeqKey));
      }

      if (isValidated) {
        batch.set(doc(db, 'card_verifications', nextQrToken), {
          qrToken: nextQrToken,
          matricule: nextMatricule,
          fullName: `${member.lastName} ${member.firstName}`,
          region: member.region,
          section: member.section,
          establishment: member.establishment,
          functionTitle: member.functionTitle,
          photoUrl: member.photoUrl,
          memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
          memberStatus: member.status,
          cardStatus: member.cardStatus,
          cardTemplate: 'modele_1',
          ownerUid: member.createdBy,
          issuedAt: issuedIso,
          expiresAt: expiresIso,
          updatedAt: serverTimestamp(),
        });
      }

      const linkedReqs = cardRequests.filter((r) => r.memberId === member.id);
      for (const req of linkedReqs) {
        batch.update(doc(db, 'card_requests', req.id), {
          matricule: nextMatricule,
          updatedAt: serverTimestamp(),
        });
      }

      const logId = `log-mat-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'ACTUALISATION_MATRICULE_ANCIENNETE',
        targetType: 'membre',
        targetId: member.id,
        summary: `Actualisation du matricule ${member.matricule || 'non attribué'} -> ${nextMatricule} (ancienneté ${extractTeachingStartYear(member.teachingStartDate)}).`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });

      await withFirestoreRetry(() => batch.commit());
      setSelectedMember((prev) =>
        prev && prev.id === member.id
          ? { ...prev, matricule: nextMatricule, qrToken: nextQrToken }
          : prev,
      );
      setFeedback({
        type: 'ok',
        text: `Numéro membre actualisé au format officiel sans doublon : ${nextMatricule}.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const duplicateSequenceMembers = useMemo(
    () => findDuplicateSequenceMembers(scopedMembers),
    [scopedMembers],
  );
  const duplicateMemberIdSet = useMemo(
    () => new Set(duplicateSequenceMembers.map((m) => m.id)),
    [duplicateSequenceMembers],
  );

  const progressivePlan = useMemo(() => {
    const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
    return buildProgressiveMatriculePlan(scopedMembers, prefix, false);
  }, [scopedMembers, settings?.matriculePrefix]);

  const continuousReindexPlan = useMemo(() => {
    const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
    return buildProgressiveMatriculePlan(scopedMembers, prefix, true);
  }, [scopedMembers, settings?.matriculePrefix]);

  const outdatedMatriculeMembers = progressivePlan.updates;
  const hasContinuousReindexNeeded = allowRadiate && continuousReindexPlan.updates.length > 0;

  const handleBulkSyncAllMatricules = async (forceContinuous = false) => {
    const plan = forceContinuous ? continuousReindexPlan : progressivePlan;
    if (!currentUser || !allowStatusEdit || plan.updates.length === 0) return;
    setBusyId('bulk-matricules');
    setFeedback(null);
    let updatedCount = 0;

    try {
      const existingLockKeys = new Set<string>();
      if (!allowRadiate) {
        await Promise.all(
          plan.updates.map(async (item) => {
            const seqKey = buildSequenceLockKey(item.sequenceNumber);
            if (!seqKey) return;
            try {
              const snap = await getDoc(doc(db, 'sequence_locks', seqKey));
              if (snap.exists()) existingLockKeys.add(seqKey);
            } catch {
              // ignore
            }
          }),
        );
      }

      const updatesById = new Map(plan.updates.map((u) => [u.member.id, u]));
      const finalAllMembers = members.map((m) => {
        const u = updatesById.get(m.id);
        if (!u) return m;
        const isValidated = m.status !== 'en_attente' && m.status !== 'rejete';
        return {
          ...m,
          matricule: u.nextMatricule,
          qrToken: isValidated ? u.nextQrToken : '',
        };
      });
      const finalUsedSeqKeys = new Set<string>();
      const finalUsedQrTokens = new Set<string>();
      for (const m of finalAllMembers) {
        const k = buildSequenceLockKey(m.matricule);
        if (k) finalUsedSeqKeys.add(k);
        if (m.qrToken) finalUsedQrTokens.add(m.qrToken);
      }

      let batch = writeBatch(db);
      let opCount = 0;

      for (const item of plan.updates) {
        const { member, nextMatricule, nextQrToken, sequenceNumber } = item;
        const isValidated = member.status !== 'en_attente' && member.status !== 'rejete';
        const issuedIso =
          extractIsoDateFromFirestore(member.validatedAt || member.createdAt) ||
          new Date().toISOString().slice(0, 10);
        const expiresIso = computeCardExpiryDate(issuedIso, settings?.cardValidityYears || 3);

        batch.update(doc(db, 'members', member.id), {
          matricule: nextMatricule,
          qrToken: isValidated ? nextQrToken : '',
          updatedAt: serverTimestamp(),
        });
        opCount += 1;

        const seqKey = buildSequenceLockKey(sequenceNumber);
        if (seqKey && (allowRadiate || !existingLockKeys.has(seqKey))) {
          batch.set(doc(db, 'sequence_locks', seqKey), {
            seqKey,
            sequenceNumber,
            memberId: member.id,
            ownerUid: currentUser.uid,
            createdAt: serverTimestamp(),
          });
          opCount += 1;
        }

        if (isValidated) {
          batch.set(doc(db, 'card_verifications', nextQrToken), {
            qrToken: nextQrToken,
            matricule: nextMatricule,
            fullName: `${member.lastName} ${member.firstName}`,
            region: member.region,
            section: member.section,
            establishment: member.establishment,
            functionTitle: member.functionTitle,
            photoUrl: member.photoUrl,
            memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
            memberStatus: member.status,
            cardStatus: member.cardStatus,
            cardTemplate: 'modele_1',
            ownerUid: member.createdBy,
            issuedAt: issuedIso,
            expiresAt: expiresIso,
            updatedAt: serverTimestamp(),
          });
          opCount += 1;
        }

        if (
          allowRadiate &&
          member.qrToken &&
          member.qrToken !== nextQrToken &&
          !finalUsedQrTokens.has(member.qrToken)
        ) {
          batch.delete(doc(db, 'card_verifications', member.qrToken));
          opCount += 1;
        }

        const linkedReqs = cardRequests.filter((r) => r.memberId === member.id);
        for (const req of linkedReqs) {
          batch.update(doc(db, 'card_requests', req.id), {
            matricule: nextMatricule,
            updatedAt: serverTimestamp(),
          });
          opCount += 1;
        }
        updatedCount += 1;

        if (opCount >= 360) {
          await withFirestoreRetry(() => batch.commit());
          batch = writeBatch(db);
          opCount = 0;
        }
      }

      if (allowRadiate) {
        const orphanedKeys = new Set<string>();
        for (const item of plan.updates) {
          const oldKey = buildSequenceLockKey(item.member.matricule);
          if (oldKey && !finalUsedSeqKeys.has(oldKey)) {
            orphanedKeys.add(oldKey);
          }
        }
        for (const oldKey of orphanedKeys) {
          batch.delete(doc(db, 'sequence_locks', oldKey));
          opCount += 1;
          if (opCount >= 380) {
            await withFirestoreRetry(() => batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
      }

      const logId = `log-mat-bulk-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: forceContinuous
          ? 'REINDEXATION_ORDRE_PROGRESSIF'
          : 'NORMALISATION_MATRICULES_OFFICIELS',
        targetType: 'membre',
        targetId: 'national',
        summary: `${forceContinuous ? 'Réindexation continue (00001→N)' : 'Actualisation progressive'} de ${updatedCount} matricule(s) au format officiel SYNAPE-CI-AA-00001.`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: currentUser.assignedRegion || 'National',
        createdAt: serverTimestamp(),
      });
      opCount += 1;

      if (opCount > 0) {
        await withFirestoreRetry(() => batch.commit());
      }

      if (allowRadiate) {
        const snapshot = computeFreedSequencesSnapshot(finalAllMembers);
        const validatedCount = finalAllMembers.filter(
          (m) => m.status !== 'en_attente' && m.status !== 'rejete',
        ).length;
        void setDoc(doc(db, 'public_stats', 'member_counter'), {
          id: 'member_counter',
          registeredCount: finalAllMembers.length,
          issuedCount: validatedCount,
          lastSequence: snapshot.maxSeq,
          freedSequences: snapshot.freedSequences,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      setFeedback({
        type: 'ok',
        text: `${updatedCount} numéro(s) membre actualisé(s) sans doublon au format officiel progressif SYNAPE-CI-AA-00001.`,
      });
    } catch (error) {
      setFeedback({ type: 'err', text: formatFriendlyFirestoreError(error) });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteMember = async () => {
    if (!currentUser || !allowDeleteMember || !deleteTarget) return;
    const target = deleteTarget;
    setBusyId(target.id);
    setFeedback(null);

    try {
      const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
      const remainingMembers = members.filter((m) => m.id !== target.id);
      const reallocationPlan = buildProgressiveMatriculePlan(remainingMembers, prefix, false);
      const updatesById = new Map(reallocationPlan.updates.map((u) => [u.member.id, u]));

      const finalRemainingMembers = remainingMembers.map((m) => {
        const u = updatesById.get(m.id);
        if (!u) return m;
        const isValidated = m.status !== 'en_attente' && m.status !== 'rejete';
        return {
          ...m,
          matricule: u.nextMatricule,
          qrToken: isValidated ? u.nextQrToken : '',
        };
      });

      const finalUsedSeqKeys = new Set<string>();
      const finalUsedQrTokens = new Set<string>();
      for (const m of finalRemainingMembers) {
        const k = buildSequenceLockKey(m.matricule);
        if (k) finalUsedSeqKeys.add(k);
        if (m.qrToken) finalUsedQrTokens.add(m.qrToken);
      }

      let batch = writeBatch(db);
      let opCount = 0;
      const flushIfNeeded = async () => {
        if (opCount >= 360) {
          await withFirestoreRetry(() => batch.commit());
          batch = writeBatch(db);
          opCount = 0;
        }
      };

      batch.delete(doc(db, 'members', target.id));
      opCount += 1;

      if (target.qrToken && !finalUsedQrTokens.has(target.qrToken)) {
        batch.delete(doc(db, 'card_verifications', target.qrToken));
        opCount += 1;
      }

      const cniKey = buildCniLockKey(target.cniNumber, target.nationality);
      const otherSharesCni =
        Boolean(cniKey) &&
        remainingMembers.some((m) => buildCniLockKey(m.cniNumber, m.nationality) === cniKey);
      if (cniKey && !otherSharesCni) {
        batch.delete(doc(db, 'cni_locks', cniKey));
        opCount += 1;
      }

      const linkedRequests = cardRequests.filter((r) => r.memberId === target.id);
      for (const req of linkedRequests) {
        batch.delete(doc(db, 'card_requests', req.id));
        opCount += 1;
        await flushIfNeeded();
      }

      const linkedCotisations = cotisations.filter((c) => c.memberId === target.id);
      for (const cot of linkedCotisations) {
        batch.delete(doc(db, 'cotisations', cot.id));
        opCount += 1;
        await flushIfNeeded();
      }

      // Immediately reassign vacated/compacted progressive numbers to unprinted members above count
      for (const item of reallocationPlan.updates) {
        const { member, nextMatricule, nextQrToken, sequenceNumber } = item;
        const isValidated = member.status !== 'en_attente' && member.status !== 'rejete';
        const issuedIso =
          extractIsoDateFromFirestore(member.validatedAt || member.createdAt) ||
          new Date().toISOString().slice(0, 10);
        const expiresIso = computeCardExpiryDate(issuedIso, settings?.cardValidityYears || 3);

        batch.update(doc(db, 'members', member.id), {
          matricule: nextMatricule,
          qrToken: isValidated ? nextQrToken : '',
          updatedAt: serverTimestamp(),
        });
        opCount += 1;

        const seqKey = buildSequenceLockKey(sequenceNumber);
        if (seqKey) {
          batch.set(doc(db, 'sequence_locks', seqKey), {
            seqKey,
            sequenceNumber,
            memberId: member.id,
            ownerUid: currentUser.uid,
            createdAt: serverTimestamp(),
          });
          opCount += 1;
        }

        if (isValidated) {
          batch.set(doc(db, 'card_verifications', nextQrToken), {
            qrToken: nextQrToken,
            matricule: nextMatricule,
            fullName: `${member.lastName} ${member.firstName}`,
            region: member.region,
            section: member.section,
            establishment: member.establishment,
            functionTitle: member.functionTitle,
            photoUrl: member.photoUrl,
            memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
            memberStatus: member.status,
            cardStatus: member.cardStatus,
            cardTemplate: 'modele_1',
            ownerUid: member.createdBy,
            issuedAt: issuedIso,
            expiresAt: expiresIso,
            updatedAt: serverTimestamp(),
          });
          opCount += 1;
        }

        if (
          member.qrToken &&
          member.qrToken !== nextQrToken &&
          !finalUsedQrTokens.has(member.qrToken)
        ) {
          batch.delete(doc(db, 'card_verifications', member.qrToken));
          opCount += 1;
        }

        const memberReqs = cardRequests.filter((r) => r.memberId === member.id);
        for (const req of memberReqs) {
          batch.update(doc(db, 'card_requests', req.id), {
            matricule: nextMatricule,
            updatedAt: serverTimestamp(),
          });
          opCount += 1;
        }
        await flushIfNeeded();
      }

      // Remove deleted & orphaned sequence_locks so freed slots can be claimed by new enrollments
      const orphanedSeqKeys = new Set<string>();
      const targetSeqKey = buildSequenceLockKey(target.matricule);
      if (targetSeqKey && !finalUsedSeqKeys.has(targetSeqKey)) {
        orphanedSeqKeys.add(targetSeqKey);
      }
      for (const item of reallocationPlan.updates) {
        const oldSeqKey = buildSequenceLockKey(item.member.matricule);
        if (oldSeqKey && !finalUsedSeqKeys.has(oldSeqKey)) {
          orphanedSeqKeys.add(oldSeqKey);
        }
      }
      for (const oldKey of orphanedSeqKeys) {
        batch.delete(doc(db, 'sequence_locks', oldKey));
        opCount += 1;
        await flushIfNeeded();
      }

      const logId = `log-del-mem-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'SUPPRESSION_DEFINITIVE_MEMBRE',
        targetType: 'membre',
        targetId: target.id,
        summary: `Suppression définitive du membre ${target.lastName} ${target.firstName} (${target.matricule || target.id}) par le Secrétaire Général National.${
          reallocationPlan.updates.length > 0
            ? ` ${reallocationPlan.updates.length} numéro(s) non imprimé(s) réattribué(s).`
            : ''
        }`.slice(0, 300),
        actorUid: currentUser.uid,
        actorName: (currentUser.displayName || currentUser.email || 'Secrétaire Général').slice(
          0,
          120,
        ),
        actorRole: currentUser.role,
        region: target.region || 'National',
        createdAt: serverTimestamp(),
      });
      opCount += 1;

      if (opCount > 0) {
        await withFirestoreRetry(() => batch.commit());
      }

      const snapshot = computeFreedSequencesSnapshot(finalRemainingMembers);
      const validatedCount = finalRemainingMembers.filter(
        (m) => m.status !== 'en_attente' && m.status !== 'rejete',
      ).length;
      void setDoc(doc(db, 'public_stats', 'member_counter'), {
        id: 'member_counter',
        registeredCount: finalRemainingMembers.length,
        issuedCount: validatedCount,
        lastSequence: snapshot.maxSeq,
        freedSequences: snapshot.freedSequences,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);

      setSelectedMember((prev) => (prev && prev.id === target.id ? null : prev));
      setDeleteTarget(null);
      setFeedback({
        type: 'ok',
        text:
          reallocationPlan.updates.length > 0
            ? `Le dossier de ${target.lastName} ${target.firstName} (${target.matricule || target.id}) a été supprimé définitivement et ${reallocationPlan.updates.length} numéro(s) non imprimé(s) ont été réajustés.`
            : snapshot.freedSequences.length > 0
              ? `Le dossier de ${target.lastName} ${target.firstName} (${target.matricule || target.id}) a été supprimé définitivement. Le numéro libéré (${String(snapshot.freedSequences[0]).padStart(5, '0')}) sera attribué à la prochaine inscription.`
              : `Le dossier de ${target.lastName} ${target.firstName} (${target.matricule || target.id}) a été supprimé définitivement du registre national.`,
      });
    } catch (error) {
      const friendly = formatFriendlyFirestoreError(error);
      setFeedback({ type: 'err', text: friendly });
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Matricule',
      'Nom',
      'Prénoms',
      'Nationalité',
      'CNI',
      'Téléphone',
      'Région',
      'Section',
      'Établissement',
      'Fonction',
      "Début d'enseignement",
      'Statut',
      'Carte',
    ];
    const rows = filtered.map((m) => [
      m.matricule || 'EN_ATTENTE',
      m.lastName,
      m.firstName,
      m.nationality || DEFAULT_NATIONALITY,
      m.cniNumber,
      m.phone,
      m.region,
      m.section,
      m.establishment,
      m.functionTitle,
      m.teachingStartDate || '',
      m.status,
      m.cardStatus,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `synapeci-membres-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Base nationale des membres
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Registre centralisé des adhérents · {filtered.length} dossier(s) affiché(s)
          </p>
        </div>
        {allowExport && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exporter CSV
          </button>
        )}
      </div>

      {allowStatusEdit &&
        (outdatedMatriculeMembers.length > 0 ||
          duplicateSequenceMembers.length > 0 ||
          hasContinuousReindexNeeded) && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            duplicateSequenceMembers.length > 0
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>
            {duplicateSequenceMembers.length > 0 ? (
              <>
                <strong>{duplicateSequenceMembers.length}</strong> dossier(s) partagent un doublon
                de numéro d&apos;ordre progressif.{' '}
                {outdatedMatriculeMembers.length > 0 && (
                  <>
                    L&apos;actualisation attribuera un rang progressif unique à chacun au format{' '}
                    <span className="font-mono-tabular font-semibold">SYNAPE-CI-AA-00001</span>.
                  </>
                )}
              </>
            ) : outdatedMatriculeMembers.length > 0 ? (
              <>
                <strong>{outdatedMatriculeMembers.length}</strong> dossier(s) (inscrits ou en cours
                d&apos;inscription) nécessitent une attribution ou normalisation au format progressif{' '}
                <span className="font-mono-tabular font-semibold">SYNAPE-CI-AA-00001</span>.
              </>
            ) : (
              <>
                Certains numéros d&apos;ordre présentent des sauts de numérotation. Vous pouvez
                réindexer continuellement l&apos;ensemble des membres de{' '}
                <span className="font-mono-tabular font-semibold">00001</span> à{' '}
                <span className="font-mono-tabular font-semibold">
                  {String(scopedMembers.length).padStart(5, '0')}
                </span>
                .
              </>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {outdatedMatriculeMembers.length > 0 && (
              <button
                type="button"
                disabled={busyId === 'bulk-matricules'}
                onClick={() => handleBulkSyncAllMatricules(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {busyId === 'bulk-matricules'
                  ? 'Actualisation...'
                  : duplicateSequenceMembers.length > 0
                  ? 'Supprimer les doublons & normaliser'
                  : 'Mettre tous les N° au format officiel'}
              </button>
            )}
            {hasContinuousReindexNeeded && (
              <button
                type="button"
                disabled={busyId === 'bulk-matricules'}
                onClick={() => handleBulkSyncAllMatricules(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-200 hover:bg-amber-300 disabled:opacity-60 rounded-lg"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Réindexer l&apos;ordre continu (00001 →{' '}
                {String(scopedMembers.length).padStart(5, '0')})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0E7C3A]" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
            aria-label="Fermer le message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, matricule SYNAPE-CI, CNI ou établissement..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            disabled={isRegionLocked}
            value={isRegionLocked && currentUser?.assignedRegion ? currentUser.assignedRegion : regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 disabled:bg-slate-50"
          >
            <option value="TOUTES">Toutes les régions</option>
            {activeRegions.map((r) => (
              <option key={r.code} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['TOUS', 'actif', 'en_attente', 'suspendu', 'radie'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'TOUS'
                  ? 'Tous'
                  : st === 'en_attente'
                  ? 'En attente'
                  : st === 'actif'
                  ? 'Actifs'
                  : st === 'suspendu'
                  ? 'Suspendus'
                  : 'Radiés'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Adhérent</th>
                <th className="py-3 px-4">Matricule</th>
                <th className="py-3 px-4">Région &amp; Section</th>
                <th className="py-3 px-4">Établissement</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Carte</th>
                <th className="py-3 px-4 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Aucun membre ne correspond aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveAssetUrl(m.photoUrl)}
                          alt={`${m.lastName} ${m.firstName}`}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {m.lastName} {m.firstName}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{m.functionTitle}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-slate-800 whitespace-nowrap">
                      <div>{m.matricule || 'Non attribué'}</div>
                      {duplicateMemberIdSet.has(m.id) && (
                        <div className="text-[11px] font-sans font-semibold text-red-600 mt-0.5">
                          Doublon d&apos;ordre
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-800">{m.region}</div>
                      <div className="text-xs text-slate-500">{m.section}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-[220px] truncate">
                      {m.establishment}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <MemberStatusText status={m.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <CardStatusText status={m.cardStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedMember(m)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0E7C3A] bg-[#0E7C3A]/10 hover:bg-[#0E7C3A]/15 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Consulter
                        </button>
                        {allowDeleteMember && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => setDeleteTarget(m)}
                            aria-label={`Supprimer définitivement ${m.lastName} ${m.firstName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Supprimer
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Member Dossier Drawer / Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-6 my-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <div className="text-xs font-medium text-[#0E7C3A]">
                  Dossier numérique unique · {selectedMember.matricule || 'En attente de matricule'}
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  {selectedMember.lastName} {selectedMember.firstName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-xs text-slate-500">N° CNI / Pièce d&apos;identité</div>
                    <div className="font-mono-tabular font-semibold text-slate-900">
                      {selectedMember.cniNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Nationalité</div>
                    <div className="font-medium text-slate-900">
                      {selectedMember.nationality || DEFAULT_NATIONALITY}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Date de naissance</div>
                    <div className="font-mono-tabular text-slate-900">{selectedMember.dateOfBirth}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Téléphone</div>
                    <div className="font-mono-tabular text-slate-900">{selectedMember.phone}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Email</div>
                    <div className="text-slate-900 truncate">{selectedMember.email || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Catégorie</div>
                    <div className="text-slate-900">{selectedMember.staffCategory}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Fonction</div>
                    <div className="text-slate-900">{selectedMember.functionTitle}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Début d&apos;enseignement &amp; ancienneté</div>
                    <div className="font-mono-tabular text-slate-900">
                      {selectedMember.teachingStartDate || 'Non renseignée'}
                    </div>
                    {selectedMember.teachingStartDate && (
                      <div className="text-[11px] font-semibold text-[#0E7C3A]">
                        {computeTeachingSeniorityLabel(selectedMember.teachingStartDate)}
                      </div>
                    )}
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-slate-500">Établissement &amp; Affectation</div>
                    <div className="font-medium text-slate-900">
                      {selectedMember.establishment} — {selectedMember.section} ({selectedMember.region})
                    </div>
                  </div>
                </div>

                {/* Administrative Actions */}
                {allowStatusEdit && (
                  <div className="p-4 border border-slate-200 rounded-xl space-y-3">
                    <div className="text-xs font-semibold text-slate-700">
                      Actions administratives &amp; disciplinaires (traçabilité active)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {isPrintedMatriculeLocked(selectedMember) ? (
                        <div className="w-full text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                          Carte imprimée ({selectedMember.cardStatus === 'distribuee' ? 'distribuée' : 'produite'}) — numéro d&apos;ordre progressif verrouillé.
                        </div>
                      ) : (
                        (!selectedMember.matricule ||
                          duplicateMemberIdSet.has(selectedMember.id) ||
                          !matriculeMatchesTeachingYear(
                            selectedMember.matricule,
                            selectedMember.teachingStartDate,
                            resolveMatriculePrefix(settings?.matriculePrefix),
                          )) && (
                          <button
                            type="button"
                            disabled={busyId === selectedMember.id}
                            onClick={() => handleSyncMatriculeWithTeachingYear(selectedMember)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0E7C3A] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Mettre le N° au format officiel (
                            {extractTeachingStartYear(selectedMember.teachingStartDate)})
                          </button>
                        )
                      )}
                      {selectedMember.status !== 'actif' &&
                        (selectedMember.status !== 'radie' || allowRadiate) && (
                          <button
                            type="button"
                            disabled={busyId === selectedMember.id}
                            onClick={() => handleStatusChange(selectedMember, 'actif')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Réactiver membre
                          </button>
                        )}
                      {selectedMember.status === 'actif' && (
                        <button
                          type="button"
                          disabled={busyId === selectedMember.id}
                          onClick={() => handleStatusChange(selectedMember, 'suspendu')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-lg"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Suspendre (révoque carte)
                        </button>
                      )}
                      {allowRadiate && selectedMember.status !== 'radie' && (
                        <button
                          type="button"
                          disabled={busyId === selectedMember.id}
                          onClick={() => handleStatusChange(selectedMember, 'radie')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          Radier définitivement
                        </button>
                      )}
                      {allowDeleteMember && (
                        <button
                          type="button"
                          disabled={busyId === selectedMember.id}
                          onClick={() => setDeleteTarget(selectedMember)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Supprimer définitivement
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 3D Card Preview + Direct CR80 Print/Export */}
              <div className="flex flex-col items-center gap-3">
                {(() => {
                  const issuedIso = extractIsoDateFromFirestore(
                    selectedMember.validatedAt || selectedMember.createdAt,
                  );
                  const memberCardPayload = {
                    matricule: selectedMember.matricule,
                    fullName: `${selectedMember.lastName} ${selectedMember.firstName}`,
                    lastName: selectedMember.lastName,
                    firstName: selectedMember.firstName,
                    region: selectedMember.region,
                    section: selectedMember.section,
                    establishment: selectedMember.establishment,
                    functionTitle: selectedMember.functionTitle,
                    photoUrl: selectedMember.photoUrl,
                    memberSignatureUrl: selectedMember.memberSignatureUrl,
                    qrToken: selectedMember.qrToken,
                    memberStatus: selectedMember.status,
                    cardStatus: selectedMember.cardStatus,
                    issuedAt: issuedIso,
                    expiresAt: computeCardExpiryDate(issuedIso, settings?.cardValidityYears ?? 3),
                    secretaryGeneral: settings?.secretaryGeneral,
                    stampModel: settings?.stampModel,
                    stampConfig: settings?.stampConfig,
                    headquarters: settings?.headquarters,
                    contactPhone: siteConfig?.contactPhone,
                    contactEmail: siteConfig?.contactEmail,
                    contactWebsite: siteConfig?.contactWebsite,
                    unionName: settings?.unionName,
                    acronym: settings?.acronym,
                  };
                  return (
                    <>
                      <MemberCard3D data={memberCardPayload} />

                      {selectedMember.status === 'actif' && selectedMember.matricule && (
                        <div className="w-full max-w-[430px] flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={exportingCard !== null}
                            onClick={async () => {
                              setExportingCard('pdf');
                              try {
                                await downloadCardSheetPdf(memberCardPayload, 'modele_1');
                                await markSelectedCardPrintedIfNeeded(selectedMember);
                              } finally {
                                setExportingCard(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            {exportingCard === 'pdf' ? 'PDF CR80...' : 'Imprimer / PDF (CR80)'}
                          </button>
                          <button
                            type="button"
                            disabled={exportingCard !== null}
                            onClick={async () => {
                              setExportingCard('png');
                              try {
                                await downloadCardSheetPng(memberCardPayload, 'modele_1');
                                await markSelectedCardPrintedIfNeeded(selectedMember);
                              } finally {
                                setExportingCard(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#DF5200]" />
                            {exportingCard === 'png' ? 'PNG...' : 'PNG (300 DPI)'}
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Member Deletion Confirmation Modal (Secrétaire Général National only) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-member-dialog-title"
          className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div className="min-w-0">
                <h3 id="delete-member-dialog-title" className="text-base font-bold text-slate-900">
                  Supprimer définitivement ce membre ?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Vous êtes sur le point de supprimer irréversiblement le dossier de{' '}
                  <strong className="text-slate-900">
                    {deleteTarget.lastName} {deleteTarget.firstName}
                  </strong>{' '}
                  ({deleteTarget.matricule || 'Sans matricule'} · {deleteTarget.region}).
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 text-xs text-red-900 leading-relaxed">
              Cette action efface définitivement la fiche membre, sa carte numérique, son QR Code de
              vérification, son verrou CNI et ses demandes de carte liées.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={handleConfirmDeleteMember}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {busyId === deleteTarget.id
                  ? 'Suppression...'
                  : 'Confirmer la suppression définitive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
