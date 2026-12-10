import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, UserPlus, XCircle } from 'lucide-react';
import { doc, getDoc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, withFirestoreRetry } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import {
  buildCniLockKey,
  DuplicateCniError,
  enrollMemberWithUniqueSequence,
  resolveAuthorizedUidsForRegion,
  sanitizeOptionalSignatureUrlForFirestore,
  sanitizePhotoUrlForFirestore,
} from '../../lib/memberFirebaseHelpers';
import {
  dispatchCardRequestNotifications,
  formatFriendlyFirestoreError,
} from '../../lib/notificationService';
import {
  canEnrollMembers,
  canValidateDossiers,
  isSecretaryGeneral,
  scopeMembersForUser,
} from '../../lib/rbac';
import { EDUCATOR_PORTRAITS, IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { ALL_WORLD_COUNTRIES, DEFAULT_NATIONALITY } from '../../data/countries';
import {
  buildSequenceLockKey,
  CardRequest,
  CardTemplateId,
  computeCardExpiryDate,
  computeNextAvailableSequencePreview,
  computeTeachingSeniorityLabel,
  extractIsoDateFromFirestore,
  extractMatriculeSequenceNumber,
  extractTeachingStartYear2,
  MemberDossier,
  PlatformSettings,
  PublicMemberCounter,
  RegionGeoNode,
  resolveMatriculePrefix,
  StaffCategory,
  UserAccount,
} from '../../types/synapeci';
import { CardRequestToast, CardRequestToastState } from '../ui/CardRequestToast';
import { MemberSignatureField } from '../ui/MemberSignatureField';
import { PortraitSelectorField } from '../ui/PortraitSelectorField';

interface InscriptionsViewProps {
  members: MemberDossier[];
  cardRequests: CardRequest[];
  regions?: RegionGeoNode[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  memberCounter?: PublicMemberCounter | null;
  firebaseEmail?: string | null;
}

export const InscriptionsView: React.FC<InscriptionsViewProps> = ({
  members,
  cardRequests,
  regions,
  currentUser,
  settings,
  memberCounter,
  firebaseEmail,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const isRegionLocked =
    currentUser?.role === 'responsable_regional' || currentUser?.role === 'responsable_section';
  const isSectionLocked = currentUser?.role === 'responsable_section';
  const defaultRegion =
    isRegionLocked && currentUser?.assignedRegion
      ? currentUser.assignedRegion
      : activeRegions[0].name;
  const defaultRegionMeta =
    activeRegions.find((r) => r.name === defaultRegion) || activeRegions[0];

  const [subTab, setSubTab] = useState<'queue' | 'new'>('queue');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [dateOfBirth, setDateOfBirth] = useState('1988-06-15');
  const [cniNumber, setCniNumber] = useState('');
  const [nationalityMode, setNationalityMode] = useState<'ci' | 'autre'>('ci');
  const [nationality, setNationality] = useState(DEFAULT_NATIONALITY);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [region, setRegion] = useState(defaultRegion);
  const [department, setDepartment] = useState(defaultRegionMeta.departments[0]);
  const [section, setSection] = useState(
    isSectionLocked && currentUser?.assignedSection
      ? currentUser.assignedSection
      : defaultRegionMeta.sections[0],
  );
  const [establishment, setEstablishment] = useState('');
  const [functionTitle, setFunctionTitle] = useState('');
  const [teachingStartDate, setTeachingStartDate] = useState('');
  const [staffCategory, setStaffCategory] = useState<StaffCategory>('Enseignant du secondaire');
  const [photoChoice, setPhotoChoice] = useState<string>(EDUCATOR_PORTRAITS.maleSenior);
  const [memberSignatureUrl, setMemberSignatureUrl] = useState<string>('');
  const cardTemplate: CardTemplateId = 'modele_1';
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [screenNotification, setScreenNotification] = useState<CardRequestToastState | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [liveCounter, setLiveCounter] = useState<PublicMemberCounter | null>(memberCounter ?? null);

  useEffect(() => {
    if (memberCounter) {
      setLiveCounter(memberCounter);
    }
  }, [memberCounter]);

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

  const nextSeqNumber = useMemo(
    () =>
      computeNextAvailableSequencePreview(
        members.map((m) => m.matricule),
        liveCounter,
      ),
    [members, liveCounter],
  );
  const nextSeq5 = String(nextSeqNumber).padStart(5, '0');

  const selectedRegionMeta = useMemo(
    () => activeRegions.find((r) => r.name === region) || activeRegions[0],
    [activeRegions, region],
  );

  useEffect(() => {
    if (activeRegions.length === 0) return;
    if (isRegionLocked && currentUser?.assignedRegion) {
      const assignedMeta = activeRegions.find((r) => r.name === currentUser.assignedRegion);
      if (assignedMeta && region !== assignedMeta.name) {
        setRegion(assignedMeta.name);
        setDepartment(assignedMeta.departments[0] || assignedMeta.capital);
        if (!isSectionLocked) {
          setSection(assignedMeta.sections[0] || `DRENA ${assignedMeta.capital}`);
        }
      }
      if (isSectionLocked && currentUser?.assignedSection && section !== currentUser.assignedSection) {
        setSection(currentUser.assignedSection);
      }
      return;
    }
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
    if (!isSectionLocked && found.sections.length > 0 && !found.sections.includes(section)) {
      setSection(found.sections[0]);
    }
  }, [
    activeRegions,
    region,
    department,
    section,
    isRegionLocked,
    isSectionLocked,
    currentUser?.assignedRegion,
    currentUser?.assignedSection,
  ]);

  const resolvedNationality =
    nationalityMode === 'autre' ? nationality.trim() : DEFAULT_NATIONALITY;

  // Real-time anti-duplicate check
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

  const scopedMembers = useMemo(
    () => scopeMembersForUser(members, currentUser, firebaseEmail),
    [members, currentUser, firebaseEmail],
  );
  const allowValidate = canValidateDossiers(currentUser, firebaseEmail);
  const allowEnroll = canEnrollMembers(currentUser, firebaseEmail);

  const pendingQueue = useMemo(
    () => scopedMembers.filter((m) => m.status === 'en_attente'),
    [scopedMembers],
  );

  const handleRegionChange = (nextReg: string) => {
    setRegion(nextReg);
    const meta = activeRegions.find((r) => r.name === nextReg);
    if (meta) {
      setDepartment(meta.departments[0] || meta.capital);
      setSection(meta.sections[0] || `DRENA ${meta.capital}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setFeedback(null);

    if (nationalityMode === 'autre' && !nationality.trim()) {
      setFeedback({
        type: 'err',
        text: 'Veuillez sélectionner le pays de nationalité du membre dans la liste déroulante.',
      });
      return;
    }

    if (settings?.strictDuplicateCheck !== false && duplicateMatch) {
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
    const logId = `log-ins-${nowTs}`;
    const safePhotoUrl = sanitizePhotoUrlForFirestore(photoChoice, EDUCATOR_PORTRAITS.maleSenior);
    const safeSignatureUrl = sanitizeOptionalSignatureUrlForFirestore(memberSignatureUrl);
    const finalNationality = (
      nationalityMode === 'autre' ? nationality.trim() : DEFAULT_NATIONALITY
    ).slice(0, 80);
    const cniKey = buildCniLockKey(cniNumber, finalNationality);

    try {
      const authorizedUids = await resolveAuthorizedUidsForRegion(
        region,
        currentUser.uid,
        [],
        activeRegions,
      );

      const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
      const { assignedMatricule } = await withFirestoreRetry(() =>
        enrollMemberWithUniqueSequence({
          memberId,
          cardReqId,
          logId,
          actorUid: currentUser.uid,
          cniKey,
          cniNumber,
          strictDuplicateCheck: settings?.strictDuplicateCheck !== false,
          matriculePrefix: prefix,
          teachingStartDate,
          visibleMembers: members,
          memberPayloadWithoutMatricule: {
            id: memberId,
            firstName: firstName.trim(),
            lastName: lastName.trim().toUpperCase(),
            gender,
            dateOfBirth,
            cniNumber: cniNumber.trim().toUpperCase(),
            nationality: finalNationality,
            phone: phone.trim(),
            email: email.trim(),
            photoUrl: safePhotoUrl,
            memberSignatureUrl: safeSignatureUrl,
            region,
            department,
            section,
            establishment: establishment.trim(),
            functionTitle: functionTitle.trim(),
            teachingStartDate: teachingStartDate.slice(0, 20),
            staffCategory,
            status: 'en_attente',
            cardStatus: 'non_emise',
            cardTemplate,
            cardRequested: true,
            qrToken: '',
            createdBy: currentUser.uid,
            authorizedUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          cardRequestPayloadWithoutMatricule: {
            id: cardReqId,
            memberId,
            fullName: `${lastName.trim().toUpperCase()} ${firstName.trim()}`.slice(0, 160),
            region,
            section,
            establishment: establishment.trim().slice(0, 140),
            functionTitle: functionTitle.trim().slice(0, 80),
            photoUrl: safePhotoUrl,
            memberSignatureUrl: safeSignatureUrl,
            cardTemplate,
            requestType: 'premiere_carte',
            status: 'en_attente',
            notes: 'Demande de carte créée lors de l’enrôlement en section/délégation.',
            rejectionReason: '',
            requestedBy: currentUser.uid,
            authorizedUids,
            processedBy: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          auditLogFactory: (assigned) => ({
            id: logId,
            action: 'DEPOT_ADHESION',
            targetType: 'membre',
            targetId: memberId,
            summary: `Nouvelle demande d'adhésion enregistrée pour ${lastName.toUpperCase()} ${firstName} (${assigned} · ${region}).`,
            actorUid: currentUser.uid,
            actorName: currentUser.displayName,
            actorRole: currentUser.role,
            region,
            createdAt: serverTimestamp(),
          }),
        }),
      );

      const submittedFullName = `${lastName.trim().toUpperCase()} ${firstName.trim()}`;
      const submittedEmail = email.trim();
      const submittedPhone = phone.trim();
      const submittedRegion = region;
      const submittedSection = section;

      setFirstName('');
      setLastName('');
      setCniNumber('');
      setNationalityMode('ci');
      setNationality(DEFAULT_NATIONALITY);
      setPhone('');
      setEmail('');
      setEstablishment('');
      setFunctionTitle('');
      setTeachingStartDate('');
      setMemberSignatureUrl('');
      const okMsg = `Dossier d'adhésion (${assignedMatricule}) et demande de carte enregistrés en attente de validation. Aucune carte ne sera produite avant contrôle.`;
      setFeedback({ type: 'ok', text: okMsg });
      setSubTab('queue');

      const delivery = await dispatchCardRequestNotifications({
        eventType: 'demande',
        requestId: cardReqId,
        memberName: submittedFullName,
        memberEmail: submittedEmail,
        memberPhone: submittedPhone,
        requestType: 'premiere_carte',
        requestTypeLabel: 'Première carte officielle',
        matricule: assignedMatricule,
        region: submittedRegion,
        section: submittedSection,
        notes: 'Demande de carte créée lors de l’enrôlement en section/délégation.',
        unionName: settings?.acronym || 'SYNAPE-CI',
      });
      setScreenNotification({
        type: 'success',
        title: "Dossier d'adhésion & demande de carte enregistrés",
        message: `${submittedFullName} · ${assignedMatricule} (${submittedRegion})`,
        requestId: cardReqId,
        delivery,
      });
    } catch (error) {
      if (error instanceof DuplicateCniError) {
        setFeedback({ type: 'err', text: error.message });
        setScreenNotification({
          type: 'error',
          title: 'Doublon national CNI détecté',
          message: error.message,
        });
        return;
      }
      const friendly = formatFriendlyFirestoreError(error);
      setFeedback({ type: 'err', text: friendly });
      setScreenNotification({
        type: 'error',
        title: "Échec de l'enregistrement du dossier",
        message: friendly,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleValidate = async (member: MemberDossier) => {
    if (!currentUser) return;
    setProcessingId(member.id);
    const prefix = resolveMatriculePrefix(settings?.matriculePrefix);
    const isSg = isSecretaryGeneral(currentUser, firebaseEmail);
    const isElevatedCounterRole =
      isSg ||
      currentUser.role === 'admin_national' ||
      currentUser.role === 'responsable_regional';

    const otherUsedSeqs = new Set<number>();
    let otherMaxSeq = 0;
    for (const m of members) {
      if (m.id === member.id) continue;
      const parsed = extractMatriculeSequenceNumber(m.matricule);
      if (parsed !== null && parsed > 0 && parsed < 99999) {
        otherUsedSeqs.add(parsed);
        if (parsed > otherMaxSeq) otherMaxSeq = parsed;
      }
    }

    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const expiryIso = computeCardExpiryDate(today, settings?.cardValidityYears || 3);
    const preferredTemplate: CardTemplateId = 'modele_1';
    const linkedPendingRequests = cardRequests.filter(
      (r) => r.memberId === member.id && r.status === 'en_attente',
    );
    const yearFallback =
      Number((extractIsoDateFromFirestore(member.createdAt) || todayIso).slice(0, 4)) ||
      today.getFullYear();
    const teachingYear2 = extractTeachingStartYear2(member.teachingStartDate, yearFallback);

    try {
      const authorizedUids = await resolveAuthorizedUidsForRegion(
        member.region,
        member.createdBy,
        member.authorizedUids,
        activeRegions,
      );

      const logId = `log-val-${Date.now()}`;
      const { matricule } = await withFirestoreRetry(() =>
        runTransaction(db, async (tx) => {
          // 1. All reads before any writes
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

          const existingSeq = extractMatriculeSequenceNumber(member.matricule);
          let selectedSeq = 0;
          let selectedSeqKey = '';
          let lockExists = false;
          let lockOwnedByThisMember = false;
          const consumedFreed = new Set<number>();

          if (
            existingSeq !== null &&
            existingSeq > 0 &&
            existingSeq < 99999 &&
            !otherUsedSeqs.has(existingSeq)
          ) {
            const existingSeqKey = buildSequenceLockKey(existingSeq);
            const existingLockSnap = await tx.get(doc(db, 'sequence_locks', existingSeqKey));
            if (!existingLockSnap.exists()) {
              selectedSeq = existingSeq;
              selectedSeqKey = existingSeqKey;
              lockExists = false;
              lockOwnedByThisMember = false;
            } else if ((existingLockSnap.data() as { memberId?: string })?.memberId === member.id) {
              selectedSeq = existingSeq;
              selectedSeqKey = existingSeqKey;
              lockExists = true;
              lockOwnedByThisMember = true;
            }
          }

          if (!selectedSeq) {
            const freedCandidates = prevFreed.filter((n) => !otherUsedSeqs.has(n)).slice(0, 15);
            for (const freedCandidate of freedCandidates) {
              const seqKey = buildSequenceLockKey(freedCandidate);
              if (!seqKey) continue;
              const lockSnap = await tx.get(doc(db, 'sequence_locks', seqKey));
              if (!lockSnap.exists()) {
                selectedSeq = freedCandidate;
                selectedSeqKey = seqKey;
                lockExists = false;
                lockOwnedByThisMember = false;
                consumedFreed.add(freedCandidate);
                break;
              } else {
                consumedFreed.add(freedCandidate);
              }
            }
          }

          if (!selectedSeq) {
            let candidateSeq = Math.max(prevSeq, prevReg, otherMaxSeq, members.length) + 1;
            for (let attempt = 0; attempt < 40; attempt++) {
              while (otherUsedSeqs.has(candidateSeq)) {
                candidateSeq += 1;
              }
              const seqKey = buildSequenceLockKey(candidateSeq);
              const lockSnap = await tx.get(doc(db, 'sequence_locks', seqKey));
              if (!lockSnap.exists()) {
                selectedSeq = candidateSeq;
                selectedSeqKey = seqKey;
                lockExists = false;
                lockOwnedByThisMember = false;
                consumedFreed.add(candidateSeq);
                break;
              }
              candidateSeq += 1;
            }
          }

          if (!selectedSeq || !selectedSeqKey) {
            throw new Error(
              "Impossible d'attribuer un numéro d'ordre progressif unique pour le moment. Réessayez.",
            );
          }

          const nextFreedSequences = prevFreed
            .filter((n) => n !== selectedSeq && !consumedFreed.has(n) && !otherUsedSeqs.has(n))
            .slice(0, 200);

          let oldLockToDeleteRef: ReturnType<typeof doc> | null = null;
          if (isSg && existingSeq !== null && existingSeq !== selectedSeq && !otherUsedSeqs.has(existingSeq)) {
            const oldKey = buildSequenceLockKey(existingSeq);
            if (oldKey && oldKey !== selectedSeqKey) {
              const oldRef = doc(db, 'sequence_locks', oldKey);
              const oldSnap = await tx.get(oldRef);
              if (oldSnap.exists() && (oldSnap.data() as { memberId?: string })?.memberId === member.id) {
                oldLockToDeleteRef = oldRef;
              }
            }
          }

          const finalMatricule = `${prefix}-${teachingYear2}-${String(selectedSeq).padStart(5, '0')}`;
          const finalQrToken = `QR-${finalMatricule}`;

          // 2. All writes after reads
          tx.update(doc(db, 'members', member.id), {
            status: 'actif',
            cardStatus: 'a_produire',
            cardTemplate: preferredTemplate,
            matricule: finalMatricule,
            qrToken: finalQrToken,
            authorizedUids,
            validatedBy: currentUser.displayName,
            validatedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (!lockExists || (isSg && !lockOwnedByThisMember)) {
            tx.set(doc(db, 'sequence_locks', selectedSeqKey), {
              seqKey: selectedSeqKey,
              sequenceNumber: selectedSeq,
              memberId: member.id,
              ownerUid: currentUser.uid,
              createdAt: serverTimestamp(),
            });
          }

          if (oldLockToDeleteRef) {
            tx.delete(oldLockToDeleteRef);
          }

          tx.set(doc(db, 'card_verifications', finalQrToken), {
            qrToken: finalQrToken,
            matricule: finalMatricule,
            fullName: `${member.lastName} ${member.firstName}`,
            region: member.region,
            section: member.section,
            establishment: member.establishment,
            functionTitle: member.functionTitle,
            photoUrl: member.photoUrl,
            memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
            memberStatus: 'actif',
            cardStatus: 'a_produire',
            cardTemplate: preferredTemplate,
            ownerUid: member.createdBy,
            issuedAt: todayIso,
            expiresAt: expiryIso,
            updatedAt: serverTimestamp(),
          });

          for (const req of linkedPendingRequests) {
            tx.update(doc(db, 'card_requests', req.id), {
              matricule: finalMatricule,
              status: 'en_production',
              photoUrl: member.photoUrl,
              memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
              processedBy: currentUser.displayName,
              authorizedUids,
              updatedAt: serverTimestamp(),
            });
          }

          tx.set(doc(db, 'audit_logs', logId), {
            id: logId,
            action: 'VALIDATION_ADHESION',
            targetType: 'membre',
            targetId: member.id,
            summary: `Validation du dossier ${member.lastName} ${member.firstName} · Attribution du matricule permanent ${finalMatricule}.`,
            actorUid: currentUser.uid,
            actorName: currentUser.displayName,
            actorRole: currentUser.role,
            region: member.region,
            createdAt: serverTimestamp(),
          });

          if (!counterSnap.exists()) {
            tx.set(counterRef, {
              id: 'member_counter',
              registeredCount: isSg || currentUser.role === 'admin_national' ? members.length : 1,
              issuedCount: 1,
              lastSequence:
                isSg || currentUser.role === 'admin_national'
                  ? selectedSeq
                  : Math.min(selectedSeq, 1),
              freedSequences: [],
              updatedAt: serverTimestamp(),
            });
          } else {
            const nextLastSeq = isElevatedCounterRole
              ? Math.max(prevSeq, selectedSeq)
              : Math.min(Math.max(prevSeq, selectedSeq), Math.max(prevSeq + 100, prevReg + 100));
            tx.set(counterRef, {
              id: 'member_counter',
              registeredCount: Math.max(prevReg, members.length),
              issuedCount: prevIssued + 1,
              lastSequence: nextLastSeq,
              freedSequences: nextFreedSequences,
              updatedAt: serverTimestamp(),
            });
          }

          return { matricule: finalMatricule, assignedSeq: selectedSeq };
        }),
      );

      const memberFullName = `${member.lastName} ${member.firstName}`;
      setFeedback({
        type: 'ok',
        text: `Dossier de ${memberFullName} validé. Matricule permanent attribué : ${matricule}.`,
      });
      const delivery = await dispatchCardRequestNotifications({
        eventType: 'validation',
        requestId: linkedPendingRequests[0]?.id || member.id,
        memberName: memberFullName,
        memberEmail: member.email || '',
        memberPhone: member.phone || '',
        requestType: 'premiere_carte',
        requestTypeLabel: 'Adhésion validée & carte mise en production CR80',
        matricule,
        region: member.region,
        section: member.section,
        notes: 'Votre dossier est validé et votre carte passe en production.',
        unionName: settings?.acronym || 'SYNAPE-CI',
      });
      setScreenNotification({
        type: 'success',
        title: 'Adhésion validée & matricule attribué',
        message: `${memberFullName} · ${matricule}`,
        requestId: linkedPendingRequests[0]?.id || member.id,
        delivery,
      });
    } catch (error) {
      const friendly = formatFriendlyFirestoreError(error);
      setFeedback({ type: 'err', text: friendly });
      setScreenNotification({
        type: 'error',
        title: 'Échec de la validation du dossier',
        message: friendly,
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (member: MemberDossier) => {
    if (!currentUser) return;
    setProcessingId(member.id);
    const rejectionReason = 'Dossier non conforme ou pièces manquantes';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        status: 'rejete',
        cardStatus: 'non_emise',
        rejectionReason,
        updatedAt: serverTimestamp(),
      });

      const logId = `log-rej-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'REJET_ADHESION',
        targetType: 'membre',
        targetId: member.id,
        summary: `Rejet de la demande d'adhésion pour ${member.lastName} ${member.firstName}.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });
      await withFirestoreRetry(() => batch.commit());
      const memberFullName = `${member.lastName} ${member.firstName}`;
      setFeedback({
        type: 'ok',
        text: `Le dossier de ${memberFullName} a été marqué comme rejeté.`,
      });
      const delivery = await dispatchCardRequestNotifications({
        eventType: 'rejetee',
        requestId: member.id,
        memberName: memberFullName,
        memberEmail: member.email || '',
        memberPhone: member.phone || '',
        requestType: 'premiere_carte',
        requestTypeLabel: "Dossier d'adhésion",
        matricule: member.matricule || '',
        region: member.region,
        section: member.section,
        notes: rejectionReason,
        unionName: settings?.acronym || 'SYNAPE-CI',
      });
      setScreenNotification({
        type: 'success',
        title: "Dossier d'adhésion rejeté",
        message: `${memberFullName} · Notification préparée`,
        requestId: member.id,
        delivery,
      });
    } catch (error) {
      const friendly = formatFriendlyFirestoreError(error);
      setFeedback({ type: 'err', text: friendly });
      setScreenNotification({
        type: 'error',
        title: 'Échec du rejet du dossier',
        message: friendly,
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <CardRequestToast
        notification={screenNotification}
        onClose={() => setScreenNotification(null)}
      />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Inscriptions — Demandes et validations
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Enrôlement numérique, contrôle anti-doublon et attribution des identifiants permanents
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('queue')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'queue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            File de validation ({pendingQueue.length})
          </button>
          {allowEnroll && (
            <button
              type="button"
              onClick={() => setSubTab('new')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Nouvelle demande
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {subTab === 'queue' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {pendingQueue.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                Aucune demande en attente de validation
              </div>
              <p className="text-xs text-slate-500">
                Tous les dossiers déposés ont été contrôlés ou vous pouvez enregistrer une nouvelle adhésion.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('new')}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
              >
                Enregistrer une adhésion
              </button>
            </div>
          ) : (
            pendingQueue.map((m) => (
              <div
                key={m.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <img
                    src={resolveAssetUrl(m.photoUrl)}
                    alt={m.lastName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-slate-900">
                      {m.lastName} {m.firstName}
                    </div>
                    <div className="text-xs text-slate-600">
                      {m.functionTitle} · {m.establishment}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-tabular">
                      {m.matricule ? `N° : ${m.matricule} · ` : ''}CNI : {m.cniNumber}
                      {m.nationality && m.nationality !== DEFAULT_NATIONALITY
                        ? ` (${m.nationality})`
                        : ''}{' '}
                      · Tél : {m.phone} · {m.region} / {m.section}
                      {m.teachingStartDate
                        ? ` · Début ens. : ${m.teachingStartDate} (${computeTeachingSeniorityLabel(m.teachingStartDate)})`
                        : ''}
                    </div>
                  </div>
                </div>

                {allowValidate ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={processingId === m.id}
                      onClick={() => handleReject(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Rejeter
                    </button>
                    <button
                      type="button"
                      disabled={processingId === m.id}
                      onClick={() => handleValidate(m)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {processingId === m.id ? 'Validation...' : 'Valider & attribuer matricule'}
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-amber-700 shrink-0">
                    Validation par Délégué Régional / Bureau National requise
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nom *</label>
              <input
                required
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
                N° CNI / Attestation d&apos;identité *
              </label>
              <input
                required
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
                      name="inscription-nationality-mode"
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
                      name="inscription-nationality-mode"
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
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+225 07 00 00 00 00"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="membre@etablissement.ci"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Région / District *
              </label>
              <select
                disabled={isRegionLocked}
                value={region}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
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
                Section syndicale *
              </label>
              <select
                disabled={isSectionLocked}
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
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
                value={establishment}
                onChange={(e) => setEstablishment(e.target.value)}
                placeholder="Ex: Collège Privé Les Élites"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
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
                <option value="Enseignant du secondaire">Enseignant du secondaire</option>
                <option value="Instituteur / Primaire">Instituteur / Primaire</option>
                <option value="Educateur / Préscolaire">Educateur / Préscolaire</option>
                <option value="Directeur / Fondateur">Directeur / Fondateur</option>
                <option value="Personnel administratif">Personnel administratif</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fonction exacte *
              </label>
              <input
                required
                value={functionTitle}
                onChange={(e) => setFunctionTitle(e.target.value)}
                placeholder="Ex: Professeur de Français"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date de début d&apos;enseignement *
              </label>
              <input
                required
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={teachingStartDate}
                onChange={(e) => setTeachingStartDate(e.target.value)}
                className="w-full md:max-w-xs px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
            </div>
          </div>

          {/* Photo ID Selector + Gallery & Camera (Smart Light-Gray Backdrop) */}
          <PortraitSelectorField value={photoChoice} onChange={setPhotoChoice} />

          {/* Member Signature Selector (Draw on Screen or Upload Image) */}
          <MemberSignatureField value={memberSignatureUrl} onChange={setMemberSignatureUrl} />

          {/* Card Model Info + 10s Live Counter Preview */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Carte officielle CR80 · Modèle 1 Institutionnel
              </div>
              <div className="text-[11px] text-slate-500">
                Prochain numéro prévisionnel (actualisé toutes les 10 s) :{' '}
                <span className="font-mono-tabular font-semibold text-[#0E7C3A]">
                  {resolveMatriculePrefix(settings?.matriculePrefix)}-
                  {teachingStartDate.trim() ? extractTeachingStartYear2(teachingStartDate) : 'AA'}-
                  {nextSeq5}
                </span>
              </div>
            </div>
            <span className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0E7C3A] text-white">
              Modèle 1 · Institutionnel
            </span>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
            >
              {submitting ? 'Enregistrement...' : 'Soumettre le dossier d\'adhésion'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
