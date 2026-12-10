import React, { useEffect, useRef, useState } from 'react';
import {
  CreditCard,
  Globe,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  Map,
  Menu,
  Phone,
  QrCode,
  Settings,
  Shield,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  OperationType,
  testConnection,
  withFirestoreRetry,
} from './lib/firebase';
import {
  isFullAccessSgEmail,
  IVORY_COAST_REGIONS,
  resolveActiveRegions,
  sanitizeRegionsForFirestore,
  SECRETARY_GENERAL_EMAIL,
} from './data/ivoryCoastRegions';
import { SYNAPECI_INSTITUTIONAL_CONTACT } from './data/unionContent';
import {
  ensureSequenceLocksForMembers,
  sanitizeOptionalSignatureUrlForFirestore,
  syncOfficerRoutingDocs,
} from './lib/memberFirebaseHelpers';
import { seedNationalRegistry } from './lib/seedData';
import {
  getAllowedWorkspaceTabs,
  isActiveOfficer,
  isSecretaryGeneral,
  ROLE_LABELS,
  scopeCardRequestsForUser,
  scopeCotisationsForUser,
  scopeMembersForUser,
  scopeStructuresForUser,
  WorkspaceTabId,
} from './lib/rbac';
import {
  AuditLog,
  buildProgressiveMatriculePlan,
  buildSequenceLockKey,
  CardRequest,
  computeCardExpiryDate,
  computeFreedSequencesSnapshot,
  CotisationRecord,
  extractIsoDateFromFirestore,
  MemberDossier,
  NavSectionId,
  PlatformSettings,
  PublicMemberCounter,
  RegionsConfig,
  resolveMatriculePrefix,
  SiteShowcaseConfig,
  SmsCampaign,
  StructureUnit,
  UserAccount,
} from './types/synapeci';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SynapeciCrest } from './components/ui/SynapeciCrest';
import {
  PlatformGatewayView,
  PublicAdhesionView,
  SiteSectionId,
  SyndicatMissionsView,
  VitrineHomeView,
} from './components/ShowcaseSections';
import { MonDossierView } from './components/modules/MonDossierView';
import { DashboardView } from './components/modules/DashboardView';
import { MembersView } from './components/modules/MembersView';
import { InscriptionsView } from './components/modules/InscriptionsView';
import { CartesView } from './components/modules/CartesView';
import { VerificationView } from './components/modules/VerificationView';
import { StructuresView } from './components/modules/StructuresView';
import { CotisationsView } from './components/modules/CotisationsView';
import { StatistiquesView } from './components/modules/StatistiquesView';
import { UtilisateursView } from './components/modules/UtilisateursView';
import { ParametresView } from './components/modules/ParametresView';

interface NavItem {
  id: WorkspaceTabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SITE_NAV_ITEMS: { id: SiteSectionId; label: string }[] = [
  { id: 'accueil', label: 'Accueil' },
  { id: 'syndicat', label: 'Syndicat & Missions' },
  { id: 'adhesion', label: 'Adhésion' },
  { id: 'verification', label: 'Vérification QR' },
  { id: 'plateforme', label: 'Plateforme Numérique' },
];

const NAV_ITEMS: NavItem[] = [
  { id: 'mon_dossier', label: 'Mon dossier', subtitle: 'Accès personnel', icon: UserCheck },
  { id: 'dashboard', label: 'Tableau de bord', subtitle: 'Vue du périmètre', icon: LayoutGrid },
  { id: 'membres', label: 'Membres', subtitle: 'Registre habilité', icon: Users },
  { id: 'inscriptions', label: 'Inscriptions', subtitle: 'Demandes et validations', icon: UserPlus },
  { id: 'cartes', label: 'Cartes', subtitle: 'Création et impression', icon: CreditCard },
  { id: 'verification', label: 'Vérification', subtitle: 'Contrôle QR Code', icon: QrCode },
  { id: 'structures', label: 'Structures', subtitle: 'Régions et sections', icon: Map },
  { id: 'cotisations', label: 'Cotisations', subtitle: 'Suivi financier', icon: Wallet },
  { id: 'statistiques', label: 'Statistiques', subtitle: 'Rapports et analyses', icon: TrendingUp },
  { id: 'utilisateurs', label: 'Utilisateurs', subtitle: 'Rôles et permissions', icon: Shield },
  { id: 'parametres', label: 'Paramètres', subtitle: 'Configuration SG', icon: Settings },
];

function UnifiedPortalApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [siteSection, setSiteSection] = useState<SiteSectionId>('accueil');
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('mon_dossier');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [members, setMembers] = useState<MemberDossier[]>([]);
  const [cardRequests, setCardRequests] = useState<CardRequest[]>([]);
  const [structures, setStructures] = useState<StructureUnit[]>([]);
  const [cotisations, setCotisations] = useState<CotisationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [siteConfig, setSiteConfig] = useState<SiteShowcaseConfig | null>(null);
  const [regionsConfig, setRegionsConfig] = useState<RegionsConfig | null>(null);
  const [memberCounter, setMemberCounter] = useState<PublicMemberCounter | null>(null);
  const [smsCampaigns, setSmsCampaigns] = useState<SmsCampaign[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncEpoch, setSyncEpoch] = useState(0);

  // Public connection test + real-time public national, showcase, regions & counter listeners (works before login)
  useEffect(() => {
    testConnection();
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'national'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as PlatformSettings);
        }
      },
      () => undefined,
    );
    const unsubSite = onSnapshot(
      doc(db, 'site_config', 'showcase'),
      (snap) => {
        if (snap.exists()) {
          setSiteConfig(snap.data() as SiteShowcaseConfig);
        }
      },
      () => undefined,
    );
    const unsubRegions = onSnapshot(
      doc(db, 'regions_config', 'national'),
      (snap) => {
        if (snap.exists()) {
          setRegionsConfig(snap.data() as RegionsConfig);
        }
      },
      () => undefined,
    );
    const unsubCounter = onSnapshot(
      doc(db, 'public_stats', 'member_counter'),
      (snap) => {
        if (snap.exists()) {
          setMemberCounter(snap.data() as PublicMemberCounter);
        }
      },
      () => undefined,
    );
    return () => {
      unsubSettings();
      unsubSite();
      unsubRegions();
      unsubCounter();
    };
  }, []);

  // Auth listener & User profile synchronization (non-blocking)
  useEffect(() => {
    const failsafeTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 3500);

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      window.clearTimeout(failsafeTimer);
      setFirebaseUser(fbUser);
      setSyncError(null);

      if (!fbUser) {
        setCurrentUser(null);
        setMembers([]);
        setCardRequests([]);
        setStructures([]);
        setCotisations([]);
        setAuditLogs([]);
        setUsers([]);
        setSmsCampaigns([]);
        setAuthReady(true);
        return;
      }

      const normalizedEmail = (fbUser.email || '').trim().toLowerCase();
      const isOfficialSg = normalizedEmail === SECRETARY_GENERAL_EMAIL;
      const isBootAdmin = isFullAccessSgEmail(normalizedEmail) && fbUser.emailVerified;
      const rawName = (fbUser.displayName || fbUser.email || 'Responsable SYNAPE-CI').trim();
      const safeDisplayName =
        rawName.length < 2 ? 'Responsable SYNAPE-CI' : rawName.slice(0, 120);

      const fallbackAccount: UserAccount = {
        uid: fbUser.uid,
        email: (fbUser.email || 'membre@synape-ci.org').slice(0, 160),
        displayName: safeDisplayName,
        role: isBootAdmin ? (isOfficialSg ? 'secretaire_general' : 'super_admin') : 'membre',
        assignedRegion: isBootAdmin ? 'National' : '',
        assignedSection: '',
        status: isBootAdmin ? 'actif' : 'en_attente',
      };

      setCurrentUser((prev) => (prev?.uid === fbUser.uid ? prev : fallbackAccount));
      setAuthReady(true);

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await withFirestoreRetry(() => getDoc(userRef));

        if (!snap.exists()) {
          await setDoc(userRef, {
            ...fallbackAccount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setCurrentUser(fallbackAccount);
        } else {
          const existing = snap.data() as UserAccount;
          if (
            isBootAdmin &&
            isOfficialSg &&
            (existing.role !== 'secretaire_general' ||
              existing.status !== 'actif' ||
              existing.assignedRegion !== 'National')
          ) {
            await updateDoc(userRef, {
              role: 'secretaire_general',
              assignedRegion: 'National',
              assignedSection: '',
              status: 'actif',
              updatedAt: serverTimestamp(),
            });
            setCurrentUser({
              ...existing,
              role: 'secretaire_general',
              assignedRegion: 'National',
              assignedSection: '',
              status: 'actif',
            });
          } else {
            setCurrentUser(existing);
          }
        }

        // Auto-seed initial national data on first super-admin boot if settings/national doesn't exist
        if (isBootAdmin) {
          const cfgSnap = await withFirestoreRetry(() => getDoc(doc(db, 'settings', 'national')));
          if (!cfgSnap.exists()) {
            setSeeding(true);
            try {
              await seedNationalRegistry(fbUser.uid, safeDisplayName);
            } finally {
              setSeeding(false);
            }
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('Synchronisation profil Firestore:', msg);
        setSyncError(`Synchronisation Firestore interrompue : ${msg}`);
      }
    });

    return () => {
      window.clearTimeout(failsafeTimer);
      unsub();
    };
  }, [syncEpoch]);

  const allowedTabs = getAllowedWorkspaceTabs(currentUser, firebaseUser?.email);
  const isSg = isSecretaryGeneral(currentUser, firebaseUser?.email);
  const isOfficer = isActiveOfficer(currentUser, firebaseUser?.email);

  // Clamp activeTab to authorized tabs whenever user role/status changes
  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0] || 'mon_dossier');
    }
  }, [allowedTabs.join('|'), activeTab]);

  // Firestore real-time subscriptions (strictly scoped by role & territory)
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser) return;

    const isBootAdmin =
      isFullAccessSgEmail(firebaseUser.email) && firebaseUser.emailVerified;
    const officerActive = isActiveOfficer(currentUser, firebaseUser.email);

    const reportListenerError = (err: unknown, op: OperationType, path: string) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Firestore ${op} (${path}):`, msg);
      setSyncError(`Accès aux données (${path}) : ${msg}`);
    };

    const canSeeStructures =
      isBootAdmin ||
      (officerActive &&
        (currentUser.role === 'secretaire_general' ||
          currentUser.role === 'super_admin' ||
          currentUser.role === 'admin_national' ||
          currentUser.role === 'responsable_regional' ||
          currentUser.role === 'responsable_section'));

    let unsubStructures = () => {};
    if (canSeeStructures) {
      const structuresQuery = isBootAdmin
        ? collection(db, 'structures')
        : query(collection(db, 'structures'), where('authorizedUids', 'array-contains', firebaseUser.uid));
      unsubStructures = onSnapshot(
        structuresQuery,
        (snap) => {
          setStructures(snap.docs.map((d) => d.data() as StructureUnit));
        },
        (err) => reportListenerError(err, OperationType.LIST, 'structures'),
      );
    } else {
      setStructures([]);
    }

    const membersQuery = isBootAdmin
      ? collection(db, 'members')
      : officerActive
        ? query(collection(db, 'members'), where('authorizedUids', 'array-contains', firebaseUser.uid))
        : query(collection(db, 'members'), where('createdBy', '==', firebaseUser.uid));

    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as MemberDossier));
      },
      (err) => reportListenerError(err, OperationType.LIST, 'members'),
    );

    const cardRequestsQuery = isBootAdmin
      ? collection(db, 'card_requests')
      : officerActive
        ? query(
            collection(db, 'card_requests'),
            where('authorizedUids', 'array-contains', firebaseUser.uid),
          )
        : query(
            collection(db, 'card_requests'),
            where('requestedBy', '==', firebaseUser.uid),
          );

    const unsubCardRequests = onSnapshot(
      cardRequestsQuery,
      (snap) => {
        setCardRequests(snap.docs.map((d) => d.data() as CardRequest));
      },
      (err) => reportListenerError(err, OperationType.LIST, 'card_requests'),
    );

    const canSeeCotisations =
      isBootAdmin ||
      (officerActive &&
        (currentUser.role === 'secretaire_general' ||
          currentUser.role === 'super_admin' ||
          currentUser.role === 'responsable_regional' ||
          currentUser.role === 'responsable_section'));

    let unsubCot = () => {};
    if (canSeeCotisations) {
      const cotQuery = isBootAdmin
        ? collection(db, 'cotisations')
        : query(
            collection(db, 'cotisations'),
            where('authorizedUids', 'array-contains', firebaseUser.uid),
          );
      unsubCot = onSnapshot(
        cotQuery,
        (snap) => {
          setCotisations(snap.docs.map((d) => d.data() as CotisationRecord));
        },
        (err) => reportListenerError(err, OperationType.LIST, 'cotisations'),
      );
    } else {
      setCotisations([]);
    }

    let unsubAudit = () => {};
    if (isBootAdmin || officerActive) {
      const auditQuery = isBootAdmin
        ? collection(db, 'audit_logs')
        : query(collection(db, 'audit_logs'), where('actorUid', '==', firebaseUser.uid));
      unsubAudit = onSnapshot(
        auditQuery,
        (snap) => {
          setAuditLogs(snap.docs.map((d) => d.data() as AuditLog));
        },
        (err) => reportListenerError(err, OperationType.LIST, 'audit_logs'),
      );
    } else {
      setAuditLogs([]);
    }

    const usersQuery = isBootAdmin
      ? collection(db, 'users')
      : query(collection(db, 'users'), where('uid', '==', firebaseUser.uid));

    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserAccount));
      },
      (err) => reportListenerError(err, OperationType.LIST, 'users'),
    );

    let unsubSms = () => {};
    if (isBootAdmin) {
      unsubSms = onSnapshot(
        collection(db, 'sms_campaigns'),
        (snap) => {
          setSmsCampaigns(snap.docs.map((d) => d.data() as SmsCampaign));
        },
        (err) => reportListenerError(err, OperationType.LIST, 'sms_campaigns'),
      );
    } else {
      setSmsCampaigns([]);
    }

    return () => {
      unsubStructures();
      unsubMembers();
      unsubCardRequests();
      unsubCot();
      unsubAudit();
      unsubUsers();
      unsubSms();
    };
  }, [
    authReady,
    firebaseUser?.uid,
    firebaseUser?.email,
    currentUser?.uid,
    currentUser?.role,
    currentUser?.status,
    currentUser?.assignedRegion,
    currentUser?.assignedSection,
    syncEpoch,
  ]);

  const navigateSite = (section: SiteSectionId) => {
    setSiteSection(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPlatformModule = (moduleId: WorkspaceTabId) => {
    const safeTarget = allowedTabs.includes(moduleId)
      ? moduleId
      : allowedTabs[0] || 'mon_dossier';
    setActiveTab(safeTarget);
    setSiteSection('plateforme');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDashboardNavigate = (moduleId: NavSectionId) => {
    if (!allowedTabs.includes(moduleId)) return;
    setActiveTab(moduleId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async (targetSectionAfterSignIn?: SiteSectionId) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (targetSectionAfterSignIn) {
        setSiteSection(targetSectionAfterSignIn);
      }
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Impossible de finaliser la connexion Google.';
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `Le domaine actuel (${window.location.hostname}) n'est pas encore autorisé dans Firebase Authentication. Ajoutez-le dans Firebase Console > Authentication > Settings > Authorized domains.`,
        );
      } else if (msg.includes('popup-blocked')) {
        setAuthError(
          'La fenêtre de connexion Google a été bloquée par le navigateur. Autorisez les popups pour ce site puis réessayez.',
        );
      } else if (
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        setAuthError(
          'Connexion annulée. Cliquez à nouveau sur Espace Syndical pour vous authentifier.',
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    await signOut(auth);
  };

  const handleManualSeed = async () => {
    if (!firebaseUser || !currentUser) return;
    setSeeding(true);
    setSyncError(null);
    try {
      await seedNationalRegistry(firebaseUser.uid, currentUser.displayName);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : String(error));
    } finally {
      setSeeding(false);
    }
  };

  const activeRegions = resolveActiveRegions(regionsConfig);

  // Ensure /officer_routing/national and /regions_config/national are initialized for already-seeded deployments
  useEffect(() => {
    if (!authReady || !firebaseUser || !isSg) return;
    getDoc(doc(db, 'regions_config', 'national'))
      .then((snap) => {
        if (!snap.exists()) {
          return setDoc(doc(db, 'regions_config', 'national'), {
            id: 'national',
            regions: sanitizeRegionsForFirestore(IVORY_COAST_REGIONS),
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        return undefined;
      })
      .catch(() => undefined);

    if (users.length === 0) return;
    getDoc(doc(db, 'officer_routing', 'national'))
      .then((snap) => {
        if (!snap.exists()) {
          return syncOfficerRoutingDocs(users, activeRegions);
        }
        return undefined;
      })
      .catch(() => undefined);
  }, [authReady, firebaseUser?.uid, isSg, users.length]);

  // Keep /public_stats/member_counter aligned with exact national registry totals & freed slots when SG is active
  useEffect(() => {
    if (!authReady || !firebaseUser || !isSg || members.length === 0) return;
    const snapshot = computeFreedSequencesSnapshot(members);
    const issuedCount = members.filter(
      (m) => m.matricule && m.status !== 'en_attente' && m.status !== 'rejete',
    ).length;
    const nextReg = members.length;
    const nextSeq = snapshot.maxSeq;
    const prevFreed = Array.isArray(memberCounter?.freedSequences)
      ? memberCounter.freedSequences
      : [];
    const freedMatches =
      prevFreed.length === snapshot.freedSequences.length &&
      prevFreed.every((v, idx) => v === snapshot.freedSequences[idx]);

    if (
      !memberCounter ||
      memberCounter.registeredCount !== nextReg ||
      memberCounter.issuedCount !== issuedCount ||
      memberCounter.lastSequence !== nextSeq ||
      !freedMatches
    ) {
      setDoc(doc(db, 'public_stats', 'member_counter'), {
        id: 'member_counter',
        registeredCount: nextReg,
        issuedCount,
        lastSequence: nextSeq,
        freedSequences: snapshot.freedSequences,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  }, [
    authReady,
    firebaseUser?.uid,
    isSg,
    members,
    memberCounter,
  ]);

  const autoNormalizedMatriculesRef = useRef(false);
  const syncedSeqLocksRef = useRef(false);

  // Automatically assign/normalize progressive SYNAPE-CI-AA-00001 matricules and /sequence_locks across ALL registered and pending members when SG is active
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !isSg ||
      !settings ||
      members.length === 0
    ) {
      return;
    }

    const prefix = resolveMatriculePrefix(settings.matriculePrefix);
    const plan = buildProgressiveMatriculePlan(members, prefix, false);

    if (plan.updates.length === 0) {
      if (!syncedSeqLocksRef.current) {
        syncedSeqLocksRef.current = true;
        void ensureSequenceLocksForMembers(members, firebaseUser.uid).catch(() => {
          syncedSeqLocksRef.current = false;
        });
      }
      return;
    }

    if (autoNormalizedMatriculesRef.current) return;

    autoNormalizedMatriculesRef.current = true;
    const updatesById = new globalThis.Map(plan.updates.map((u) => [u.member.id, u]));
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

    const batch = writeBatch(db);
    let opCount = 0;

    for (const { member, nextMatricule, nextQrToken, sequenceNumber } of plan.updates) {
      if (opCount >= 350) break;
      const isValidated = member.status !== 'en_attente' && member.status !== 'rejete';
      const issuedIso =
        extractIsoDateFromFirestore(member.validatedAt || member.createdAt) ||
        new Date().toISOString().slice(0, 10);
      const expiresIso = computeCardExpiryDate(issuedIso, settings.cardValidityYears || 3);

      batch.update(doc(db, 'members', member.id), {
        matricule: nextMatricule,
        qrToken: isValidated ? nextQrToken : '',
        updatedAt: serverTimestamp(),
      });
      opCount += 1;

      const seqKey = buildSequenceLockKey(sequenceNumber);
      if (seqKey && opCount < 430) {
        batch.set(doc(db, 'sequence_locks', seqKey), {
          seqKey,
          sequenceNumber,
          memberId: member.id,
          ownerUid: firebaseUser.uid,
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
        !finalUsedQrTokens.has(member.qrToken) &&
        opCount < 450
      ) {
        batch.delete(doc(db, 'card_verifications', member.qrToken));
        opCount += 1;
      }

      const oldSeqKey = buildSequenceLockKey(member.matricule);
      if (oldSeqKey && !finalUsedSeqKeys.has(oldSeqKey) && opCount < 450) {
        batch.delete(doc(db, 'sequence_locks', oldSeqKey));
        opCount += 1;
      }

      const linkedReqs = cardRequests.filter((r) => r.memberId === member.id);
      for (const req of linkedReqs) {
        if (opCount >= 450) break;
        batch.update(doc(db, 'card_requests', req.id), {
          matricule: nextMatricule,
          updatedAt: serverTimestamp(),
        });
        opCount += 1;
      }
    }

    batch
      .commit()
      .then(() => {
        const snapshot = computeFreedSequencesSnapshot(finalAllMembers);
        const validatedCount = finalAllMembers.filter(
          (m) => m.status !== 'en_attente' && m.status !== 'rejete',
        ).length;
        return setDoc(doc(db, 'public_stats', 'member_counter'), {
          id: 'member_counter',
          registeredCount: finalAllMembers.length,
          issuedCount: validatedCount,
          lastSequence: snapshot.maxSeq,
          freedSequences: snapshot.freedSequences,
          updatedAt: serverTimestamp(),
        });
      })
      .catch(() => {
        autoNormalizedMatriculesRef.current = false;
      });
  }, [authReady, firebaseUser?.uid, isSg, settings, members, cardRequests, memberCounter]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">
          Initialisation de SYNAPE-CI DIGITAL...
        </div>
      </div>
    );
  }

  const scopedMembers = scopeMembersForUser(members, currentUser, firebaseUser?.email);
  const scopedCardRequests = scopeCardRequestsForUser(
    cardRequests,
    currentUser,
    firebaseUser?.email,
  );
  const scopedStructures = scopeStructuresForUser(structures, currentUser, firebaseUser?.email);
  const scopedCotisations = scopeCotisationsForUser(cotisations, currentUser, firebaseUser?.email);
  const ownMembers = members.filter((m) => m.createdBy === firebaseUser?.uid);
  const ownCardRequests = cardRequests.filter((r) => r.requestedBy === firebaseUser?.uid);
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedTabs.includes(item.id));
  const activeNav =
    visibleNavItems.find((n) => n.id === activeTab) || visibleNavItems[0] || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col">
      {/* Persistent 3-Zone Top Website Navigation */}
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-[1380px] mx-auto flex items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => navigateSite('accueil')}
            className="flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            <SynapeciCrest className="w-9 h-9 shrink-0" />
            <span>{settings?.acronym || 'SYNAPE-CI'}</span>
          </button>

          {/* Zone 2: 5 Unified Site Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            {SITE_NAV_ITEMS.map((item) => {
              const active = siteSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateSite(item.id)}
                  className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                    active
                      ? 'text-[#0E7C3A] font-semibold border-b-2 border-[#0E7C3A]'
                      : 'hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {!firebaseUser ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => handleSignIn('plateforme')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                {signingIn ? 'Connexion...' : 'Espace Syndical'}
              </button>
            ) : siteSection !== 'plateforme' ? (
              <button
                type="button"
                onClick={() => openPlatformModule(allowedTabs[0] || 'mon_dossier')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="w-4 h-4 text-[#F97316]" />
                Mon Espace
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Déconnexion
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              aria-label="Ouvrir la navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Unified Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[290px] max-w-[85vw] bg-white h-full flex flex-col z-10 shadow-2xl">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <SynapeciCrest className="w-8 h-8" />
                <span className="text-sm font-bold text-[#111827]">
                  {settings?.acronym || 'SYNAPE-CI'} DIGITAL
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              <div className="space-y-1">
                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Portail &amp; Services
                </div>
                {SITE_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateSite(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      siteSection === item.id
                        ? 'bg-emerald-50 text-[#095E2B] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {firebaseUser && (
                <div className="space-y-1 pt-3 border-t border-slate-200">
                  <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Mon Espace Autorisé
                  </div>
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = siteSection === 'plateforme' && activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openPlatformModule(item.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs ${
                          active
                            ? 'bg-emerald-50 text-[#095E2B] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#0E7C3A]' : 'text-[#DF5200]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {firebaseUser && (
              <div className="p-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Page Container */}
      <div className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && siteSection !== 'plateforme' && (
          <div className="no-print mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {authError}
          </div>
        )}

        {siteSection === 'accueil' && (
          <VitrineHomeView
            settings={settings}
            siteConfig={siteConfig}
            regions={activeRegions}
            members={isOfficer ? scopedMembers : []}
            structures={isOfficer ? scopedStructures : []}
            isAuthenticated={isOfficer}
            onNavigateSite={navigateSite}
            onOpenPlatformModule={openPlatformModule}
          />
        )}

        {siteSection === 'syndicat' && (
          <SyndicatMissionsView
            settings={settings}
            siteConfig={siteConfig}
            regions={activeRegions}
            structures={isOfficer ? scopedStructures : []}
            onNavigateSite={navigateSite}
          />
        )}

        {siteSection === 'adhesion' && (
          <PublicAdhesionView
            members={ownMembers}
            currentUser={currentUser}
            settings={settings}
            siteConfig={siteConfig}
            regions={activeRegions}
            memberCounter={memberCounter}
            signingIn={signingIn}
            onSignIn={() => handleSignIn('adhesion')}
            onNavigateSite={navigateSite}
            onOpenPlatformModule={openPlatformModule}
          />
        )}

        {siteSection === 'verification' && <VerificationView />}

        {siteSection === 'plateforme' && !firebaseUser && (
          <PlatformGatewayView
            onSignIn={() => handleSignIn('plateforme')}
            signingIn={signingIn}
            authError={authError}
          />
        )}

        {siteSection === 'plateforme' && firebaseUser && (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Integrated 10-Module Sidebar (Desktop) */}
            <aside className="no-print hidden lg:flex lg:flex-col lg:w-[260px] bg-white border border-slate-200 rounded-2xl shrink-0 overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-200">
                <div className="text-xs font-bold text-[#111827] tracking-tight">
                  SYNAPE-CI DIGITAL
                </div>
                <div className="text-[11px] font-medium text-[#0E7C3A]">
                  Console syndicale unifiée
                </div>
              </div>

              <nav className="p-2.5 space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 transition-colors ${
                        active
                          ? 'bg-emerald-50 text-[#095E2B]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#0E7C3A]' : 'text-[#DF5200]/85'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight truncate">
                          {item.label}
                        </div>
                        <div className="text-[10.5px] text-slate-500 leading-tight mt-0.5 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-slate-200 bg-slate-50/70 space-y-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {currentUser?.displayName || firebaseUser.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {currentUser ? ROLE_LABELS[currentUser.role] : 'Adhérent'} ·{' '}
                    {currentUser?.assignedSection || currentUser?.assignedRegion || 'Personnel'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </div>
            </aside>

            {/* Mobile/Tablet Quick Module Strip */}
            <div className="no-print lg:hidden w-full overflow-x-auto pb-1">
              <div className="flex items-center gap-1.5 min-w-max">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                        active
                          ? 'bg-[#0E7C3A] text-white border-[#0E7C3A]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Module View */}
            <main className="flex-1 min-w-0 w-full space-y-4">
              <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="text-xs sm:text-sm text-slate-500 truncate">
                  Plateforme Numérique <span className="mx-1.5">/</span>{' '}
                  <span className="font-semibold text-slate-900">{activeNav.label}</span>
                  <span className="hidden sm:inline text-slate-400"> · {activeNav.subtitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('verification')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#0E7C3A] bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Contrôle QR
                </button>
              </div>

              {syncError && (
                <div className="no-print p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-3">
                  <span>{syncError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSyncError(null);
                        setSyncEpoch((e) => e + 1);
                      }}
                      className="px-3 py-1 font-semibold bg-[#0E7C3A] text-white rounded-md hover:bg-[#095E2B]"
                    >
                      Réessayer
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncError(null)}
                      className="px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 rounded-md"
                    >
                      Masquer
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'mon_dossier' && (
                <MonDossierView
                  ownMembers={ownMembers}
                  cardRequests={ownCardRequests}
                  regions={activeRegions}
                  currentUser={currentUser}
                  settings={settings}
                  siteConfig={siteConfig}
                  onGoToAdhesion={() => navigateSite('adhesion')}
                  onGoToVerification={() => setActiveTab('verification')}
                />
              )}
              {activeTab === 'dashboard' && allowedTabs.includes('dashboard') && (
                <DashboardView
                  members={scopedMembers}
                  structures={scopedStructures}
                  cotisations={scopedCotisations}
                  auditLogs={auditLogs}
                  settings={settings}
                  regions={activeRegions}
                  onNavigate={handleDashboardNavigate}
                  onSeedDatabase={handleManualSeed}
                  isAdmin={isSg}
                  seeding={seeding}
                />
              )}
              {activeTab === 'membres' && allowedTabs.includes('membres') && (
                <MembersView
                  members={scopedMembers}
                  cardRequests={scopedCardRequests}
                  cotisations={scopedCotisations}
                  regions={activeRegions}
                  currentUser={currentUser}
                  settings={settings}
                  siteConfig={siteConfig}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'inscriptions' && allowedTabs.includes('inscriptions') && (
                <InscriptionsView
                  members={scopedMembers}
                  cardRequests={scopedCardRequests}
                  regions={activeRegions}
                  currentUser={currentUser}
                  settings={settings}
                  memberCounter={memberCounter}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'cartes' && allowedTabs.includes('cartes') && (
                <CartesView
                  members={scopedMembers}
                  cardRequests={scopedCardRequests}
                  currentUser={currentUser}
                  settings={settings}
                  siteConfig={siteConfig}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'verification' && <VerificationView />}
              {activeTab === 'structures' && allowedTabs.includes('structures') && (
                <StructuresView
                  structures={scopedStructures}
                  members={scopedMembers}
                  regions={activeRegions}
                  currentUser={currentUser}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'cotisations' && allowedTabs.includes('cotisations') && (
                <CotisationsView
                  cotisations={scopedCotisations}
                  members={scopedMembers}
                  settings={settings}
                  currentUser={currentUser}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'statistiques' && allowedTabs.includes('statistiques') && (
                <StatistiquesView
                  members={scopedMembers}
                  cotisations={scopedCotisations}
                  regions={activeRegions}
                />
              )}
              {activeTab === 'utilisateurs' && allowedTabs.includes('utilisateurs') && (
                <UtilisateursView
                  users={users}
                  auditLogs={auditLogs}
                  members={scopedMembers}
                  cardRequests={scopedCardRequests}
                  cotisations={scopedCotisations}
                  structures={scopedStructures}
                  regions={activeRegions}
                  currentUser={currentUser}
                  firebaseEmail={firebaseUser.email}
                />
              )}
              {activeTab === 'parametres' && allowedTabs.includes('parametres') && (
                <ParametresView
                  settings={settings}
                  siteConfig={siteConfig}
                  regions={activeRegions}
                  users={users}
                  members={scopedMembers}
                  cardRequests={scopedCardRequests}
                  cotisations={scopedCotisations}
                  structures={scopedStructures}
                  smsCampaigns={smsCampaigns}
                  currentUser={currentUser}
                  firebaseEmail={firebaseUser.email}
                />
              )}
            </main>
          </div>
        )}
      </div>

      {/* Institutional Website Footer */}
      <footer className="no-print border-t border-slate-200 bg-white mt-auto px-4 sm:px-6 py-6 text-xs text-slate-600">
        <div className="max-w-[1380px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SynapeciCrest className="w-8 h-8 shrink-0" />
            <div>
              <div className="font-bold text-[#111827]">
                {settings?.acronym || 'SYNAPE-CI'} —{' '}
                {settings?.unionName ||
                  "Syndicat National des Acteurs du Privé de l'Éducation de Côte d'Ivoire"}
              </div>
              <div className="text-[11px] text-slate-500">
                {SYNAPECI_INSTITUTIONAL_CONTACT.motto} · Siège :{' '}
                {settings?.headquarters || SYNAPECI_INSTITUTIONAL_CONTACT.headquarters}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <Phone className="w-3.5 h-3.5 text-[#0E7C3A]" />
              {siteConfig?.contactPhone || SYNAPECI_INSTITUTIONAL_CONTACT.phone}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#DF5200]" />
              {siteConfig?.contactEmail || SYNAPECI_INSTITUTIONAL_CONTACT.email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#0E7C3A]" />
              {siteConfig?.contactWebsite || SYNAPECI_INSTITUTIONAL_CONTACT.website}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <UnifiedPortalApp />
    </ErrorBoundary>
  );
}
