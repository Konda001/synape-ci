import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db, withFirestoreRetry } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import {
  findOpenCardRequestForMember,
  resolveAuthorizedUidsForRegion,
  sanitizeOptionalSignatureUrlForFirestore,
  sanitizePhotoUrlForFirestore,
} from '../../lib/memberFirebaseHelpers';
import {
  dispatchCardRequestNotifications,
  formatFriendlyFirestoreError,
} from '../../lib/notificationService';
import { ROLE_LABELS } from '../../lib/rbac';
import { EDUCATOR_PORTRAITS, IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { DEFAULT_NATIONALITY } from '../../data/countries';
import {
  CardRequest,
  CardRequestStatus,
  CardRequestType,
  CardTemplateId,
  computeCardExpiryDate,
  computeTeachingSeniorityLabel,
  extractIsoDateFromFirestore,
  MemberDossier,
  PlatformSettings,
  RegionGeoNode,
  SiteShowcaseConfig,
  UserAccount,
} from '../../types/synapeci';
import { MemberCard3D } from '../three/MemberCard3D';
import { CardRequestToast, CardRequestToastState } from '../ui/CardRequestToast';
import { MemberSignatureField } from '../ui/MemberSignatureField';
import { PortraitSelectorField } from '../ui/PortraitSelectorField';
import { CardStatusText, MemberStatusText } from '../ui/SynapeciCrest';

interface MonDossierViewProps {
  ownMembers: MemberDossier[];
  cardRequests: CardRequest[];
  regions?: RegionGeoNode[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  onGoToAdhesion: () => void;
  onGoToVerification: () => void;
}

const REQUEST_STATUS_LABELS: Record<CardRequestStatus, { label: string; cls: string }> = {
  en_attente: { label: 'En attente de validation', cls: 'text-amber-700 bg-amber-50 border-amber-200' },
  en_production: { label: 'En production CR80', cls: 'text-[#DF5200] bg-orange-50 border-orange-200' },
  prete: { label: 'Carte prête (à retirer)', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  remise: { label: 'Carte remise au membre', cls: 'text-[#0E7C3A] bg-emerald-50 border-emerald-200' },
  rejetee: { label: 'Demande rejetée', cls: 'text-red-700 bg-red-50 border-red-200' },
};

const REQUEST_TYPE_LABELS: Record<CardRequestType, string> = {
  premiere_carte: 'Première carte officielle',
  renouvellement: 'Renouvellement',
  duplicata_perte: 'Duplicata (perte / détérioration)',
};

export const MonDossierView: React.FC<MonDossierViewProps> = ({
  ownMembers,
  cardRequests,
  regions,
  currentUser,
  settings,
  siteConfig,
  onGoToAdhesion,
  onGoToVerification,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const isSuspended = currentUser?.status === 'suspendu';

  const [editingPhotoForId, setEditingPhotoForId] = useState<string | null>(null);
  const [draftPhoto, setDraftPhoto] = useState<string>('');
  const [draftMemberSignature, setDraftMemberSignature] = useState<string>('');
  const [draftPhone, setDraftPhone] = useState<string>('');
  const [draftEstablishment, setDraftEstablishment] = useState<string>('');
  const [draftFunctionTitle, setDraftFunctionTitle] = useState<string>('');
  const [draftTeachingStartDate, setDraftTeachingStartDate] = useState<string>('');

  const [requestModalMemberId, setRequestModalMemberId] = useState<string | null>(null);
  const [requestType, setRequestType] = useState<CardRequestType>('premiere_carte');
  const requestTemplate: CardTemplateId = 'modele_1';
  const [requestNotes, setRequestNotes] = useState('');
  const [requestNotifyEmail, setRequestNotifyEmail] = useState('');
  const [requestNotifyPhone, setRequestNotifyPhone] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [screenNotification, setScreenNotification] = useState<CardRequestToastState | null>(null);

  const openPhotoEditor = (member: MemberDossier) => {
    setFeedback(null);
    setEditingPhotoForId(member.id);
    setDraftPhoto(member.photoUrl);
    setDraftMemberSignature(member.memberSignatureUrl || '');
    setDraftPhone(member.phone);
    setDraftEstablishment(member.establishment);
    setDraftFunctionTitle(member.functionTitle);
    setDraftTeachingStartDate(member.teachingStartDate || '');
  };

  const openCardRequestForm = (member: MemberDossier) => {
    setFeedback(null);
    setRequestModalMemberId(member.id);
    setRequestType(
      member.cardStatus === 'revoquee'
        ? 'duplicata_perte'
        : member.cardStatus === 'produite' || member.cardStatus === 'distribuee'
          ? 'renouvellement'
          : 'premiere_carte',
    );
    setRequestNotes('');
    setRequestNotifyEmail((member.email || currentUser?.email || '').trim());
    setRequestNotifyPhone((member.phone || '').trim());
  };

  const handleSavePhotoAndDetails = async (member: MemberDossier, resubmitRejected = false) => {
    if (!currentUser) return;
    setFeedback(null);
    setBusyId(member.id);

    const safePhoto = sanitizePhotoUrlForFirestore(
      draftPhoto || member.photoUrl,
      EDUCATOR_PORTRAITS.maleSenior,
    );
    const safeSignature = sanitizeOptionalSignatureUrlForFirestore(draftMemberSignature);

    const isPendingOrRejected = member.status === 'en_attente' || member.status === 'rejete';
    const canSyncVerificationDoc =
      Boolean(member.qrToken) &&
      member.status === 'actif' &&
      (member.cardStatus === 'non_emise' || member.cardStatus === 'a_produire');

    try {
      const authorizedUids = isPendingOrRejected
        ? await resolveAuthorizedUidsForRegion(
            member.region,
            member.createdBy,
            member.authorizedUids,
            activeRegions,
          )
        : member.authorizedUids;

      const batch = writeBatch(db);
      if (member.status === 'rejete' && resubmitRejected) {
        batch.update(doc(db, 'members', member.id), {
          phone: (draftPhone.trim() || member.phone).slice(0, 30),
          establishment: (draftEstablishment.trim() || member.establishment).slice(0, 140),
          functionTitle: (draftFunctionTitle.trim() || member.functionTitle).slice(0, 80),
          teachingStartDate: (draftTeachingStartDate.trim() || member.teachingStartDate || '').slice(0, 20),
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          status: 'en_attente',
          cardStatus: 'non_emise',
          rejectionReason: '',
          authorizedUids,
          updatedAt: serverTimestamp(),
        });
      } else if (member.status === 'en_attente') {
        batch.update(doc(db, 'members', member.id), {
          phone: (draftPhone.trim() || member.phone).slice(0, 30),
          establishment: (draftEstablishment.trim() || member.establishment).slice(0, 140),
          functionTitle: (draftFunctionTitle.trim() || member.functionTitle).slice(0, 80),
          teachingStartDate: (draftTeachingStartDate.trim() || member.teachingStartDate || '').slice(0, 20),
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          authorizedUids,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(doc(db, 'members', member.id), {
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          updatedAt: serverTimestamp(),
        });
      }

      // Update any open pending or in-production card requests with the fresh photo & signature
      const pendingRequests = cardRequests.filter(
        (r) =>
          r.memberId === member.id &&
          r.requestedBy === currentUser.uid &&
          r.status === 'en_attente',
      );
      for (const req of pendingRequests) {
        batch.update(doc(db, 'card_requests', req.id), {
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          authorizedUids,
          updatedAt: serverTimestamp(),
        });
      }

      const inProductionRequests = cardRequests.filter(
        (r) =>
          r.memberId === member.id &&
          r.requestedBy === currentUser.uid &&
          r.status === 'en_production',
      );
      for (const req of inProductionRequests) {
        batch.update(doc(db, 'card_requests', req.id), {
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          updatedAt: serverTimestamp(),
        });
      }

      if (canSyncVerificationDoc) {
        try {
          const verifSnap = await getDoc(doc(db, 'card_verifications', member.qrToken));
          if (verifSnap.exists()) {
            const verifData = verifSnap.data() as {
              ownerUid?: string;
              cardStatus?: string;
              memberStatus?: string;
            };
            if (
              verifData.ownerUid === currentUser.uid &&
              verifData.memberStatus === 'actif' &&
              (verifData.cardStatus === 'non_emise' || verifData.cardStatus === 'a_produire')
            ) {
              batch.update(doc(db, 'card_verifications', member.qrToken), {
                photoUrl: safePhoto,
                memberSignatureUrl: safeSignature,
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch {
          // Ignore verification index sync if legacy verification doc lacks ownerUid
        }
      }

      const logId = `log-photo-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: resubmitRejected ? 'RESOUMISSION_DOSSIER_MEMBRE' : 'MISE_A_JOUR_PHOTO_MEMBRE',
        targetType: 'membre',
        targetId: member.id,
        summary: `${resubmitRejected ? 'Resoumission du dossier et photo' : 'Mise à jour de la photo officielle'} par ${member.lastName} ${member.firstName}.`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: (currentUser.displayName || currentUser.email || 'Adhérent').slice(0, 120),
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });

      await withFirestoreRetry(() => batch.commit());
      setEditingPhotoForId(null);
      const okMsg = resubmitRejected
        ? 'Dossier corrigé et soumis à nouveau à votre délégation avec votre portrait actualisé.'
        : 'Votre photo officielle sur fond gris clair studio a été enregistrée pour votre carte.';
      setFeedback({ type: 'ok', text: okMsg });
      setScreenNotification({
        type: 'success',
        title: resubmitRejected ? 'Dossier resoumis' : 'Portrait mis à jour',
        message: okMsg,
      });
    } catch (error) {
      const friendly = formatFriendlyFirestoreError(error);
      console.error('MonDossier photo update error:', error);
      setFeedback({ type: 'err', text: friendly });
      setScreenNotification({
        type: 'error',
        title: "Échec de l'enregistrement",
        message: friendly,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitCardRequest = async (member: MemberDossier) => {
    const firebaseAuthUser = auth.currentUser;
    const activeUid = firebaseAuthUser?.uid || currentUser?.uid || '';

    if (!currentUser || !activeUid) {
      const msg = 'Votre session a expiré. Veuillez vous reconnecter pour envoyer la demande.';
      setFeedback({ type: 'err', text: msg });
      setScreenNotification({
        type: 'error',
        title: 'Demande non envoyée',
        message: msg,
      });
      return;
    }

    if (member.status === 'rejete') {
      const msg =
        "Votre dossier d'adhésion a été rejeté. Corrigez et resoumettez d'abord votre dossier avant d'envoyer une demande de carte.";
      setFeedback({ type: 'err', text: msg });
      setScreenNotification({
        type: 'error',
        title: 'Dossier rejeté à corriger',
        message: msg,
      });
      return;
    }

    if (member.status === 'radie' || member.status === 'suspendu') {
      const msg =
        "Votre statut syndical ne permet pas l'émission d'une carte. Contactez votre délégation régionale.";
      setFeedback({ type: 'err', text: msg });
      setScreenNotification({
        type: 'error',
        title: 'Demande non autorisée',
        message: msg,
      });
      return;
    }

    const existingOpen = findOpenCardRequestForMember(
      cardRequests.filter((r) => r.memberId === member.id),
      member.id,
    );
    if (existingOpen) {
      const msg = `Une demande de carte (${existingOpen.id}) est déjà en cours de traitement pour ce dossier.`;
      setFeedback({ type: 'err', text: msg });
      setScreenNotification({
        type: 'error',
        title: 'Demande déjà en cours',
        message: msg,
      });
      setRequestModalMemberId(null);
      return;
    }

    const notifyEmail = (requestNotifyEmail.trim() || member.email || currentUser.email || '').slice(
      0,
      160,
    );
    const notifyPhone = (requestNotifyPhone.trim() || member.phone || '').slice(0, 30);

    if (notifyPhone.length < 6) {
      const msg =
        'Veuillez renseigner un numéro WhatsApp / téléphone valide (au moins 6 caractères) pour recevoir la notification.';
      setFeedback({ type: 'err', text: msg });
      setScreenNotification({
        type: 'error',
        title: 'Numéro WhatsApp requis',
        message: msg,
      });
      return;
    }

    setFeedback(null);
    setBusyId(member.id);

    const nowTs = Date.now();
    const requestId = `req-card-${nowTs}`;
    const logId = `log-cardreq-${nowTs}`;
    const safePhoto = sanitizePhotoUrlForFirestore(
      member.photoUrl,
      EDUCATOR_PORTRAITS.maleSenior,
    );
    const safeSignature = sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl);
    const rawFullName = `${member.lastName} ${member.firstName}`.trim();
    const safeFullName =
      (rawFullName.length >= 2 ? rawFullName : 'Membre SYNAPE-CI').slice(0, 160);
    const safeEstablishment =
      (member.establishment || '').trim().length >= 2
        ? member.establishment.trim().slice(0, 140)
        : 'Établissement privé';
    const safeFunctionTitle =
      (member.functionTitle || '').trim().length >= 2
        ? member.functionTitle.trim().slice(0, 80)
        : 'Personnel éducatif';
    const safeActorName =
      (currentUser.displayName || currentUser.email || 'Adhérent').trim().slice(0, 120) ||
      'Adhérent SYNAPE-CI';
    const safeActorRole =
      (currentUser.role || 'membre').trim().length >= 2
        ? (currentUser.role || 'membre').trim().slice(0, 60)
        : 'membre';

    try {
      let liveMember = member;
      try {
        const liveSnap = await getDoc(doc(db, 'members', member.id));
        if (liveSnap.exists()) {
          liveMember = liveSnap.data() as MemberDossier;
        }
      } catch {
        // Fallback to snapshot member in memory if single-doc read fails
      }

      if (liveMember.status === 'rejete' || liveMember.status === 'radie' || liveMember.status === 'suspendu') {
        const msg =
          liveMember.status === 'rejete'
            ? "Votre dossier d'adhésion a été rejeté. Corrigez et resoumettez d'abord votre dossier avant d'envoyer une demande de carte."
            : "Votre statut syndical ne permet pas l'émission d'une carte. Contactez votre délégation régionale.";
        setFeedback({ type: 'err', text: msg });
        setScreenNotification({
          type: 'error',
          title: liveMember.status === 'rejete' ? 'Dossier rejeté à corriger' : 'Demande non autorisée',
          message: msg,
        });
        setBusyId(null);
        return;
      }

      const authMatricule = (liveMember.matricule || '').slice(0, 40);
      const authRegion = (liveMember.region || '').slice(0, 80);
      const authSection = (liveMember.section || '').slice(0, 80);

      const resolvedUids = await resolveAuthorizedUidsForRegion(
        authRegion,
        activeUid,
        Array.isArray(liveMember.authorizedUids) ? liveMember.authorizedUids : [],
        activeRegions,
      );
      const authorizedUids = [
        activeUid,
        ...resolvedUids.filter((id) => typeof id === 'string' && id.trim() && id !== activeUid),
      ].slice(0, 20);

      // 1. Primary write: create the card request document cleanly on its own
      await withFirestoreRetry(() =>
        setDoc(doc(db, 'card_requests', requestId), {
          id: requestId,
          memberId: liveMember.id,
          matricule: authMatricule,
          fullName: safeFullName,
          region: authRegion,
          section: authSection,
          establishment: safeEstablishment,
          functionTitle: safeFunctionTitle,
          photoUrl: safePhoto,
          memberSignatureUrl: safeSignature,
          cardTemplate: requestTemplate,
          requestType,
          status: 'en_attente',
          notes: requestNotes.trim().slice(0, 300),
          rejectionReason: '',
          requestedBy: activeUid,
          authorizedUids,
          processedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // 2. Best-effort secondary writes (never block the user's card request)
      if (
        member.status === 'en_attente' &&
        (notifyPhone !== member.phone || notifyEmail !== member.email)
      ) {
        const pendingMemberPatch: Record<string, unknown> = {
          cardTemplate: requestTemplate,
          cardRequested: true,
          authorizedUids,
          updatedAt: serverTimestamp(),
        };
        if (notifyPhone.length >= 6 && notifyPhone !== member.phone) {
          pendingMemberPatch.phone = notifyPhone;
        }
        if (notifyEmail !== member.email) {
          pendingMemberPatch.email = notifyEmail;
        }
        await updateDoc(doc(db, 'members', member.id), pendingMemberPatch).catch((err) => {
          console.warn('Non-blocking member contact sync skipped:', err);
        });
      }

      await setDoc(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'DEMANDE_CARTE_MEMBRE',
        targetType: 'carte',
        targetId: requestId,
        summary: `Demande de carte (${REQUEST_TYPE_LABELS[requestType]} · ${requestTemplate}) déposée par ${safeFullName}.`.slice(
          0,
          300,
        ),
        actorUid: activeUid,
        actorName: safeActorName.length >= 2 ? safeActorName : 'Adhérent SYNAPE-CI',
        actorRole: safeActorRole,
        region: authRegion,
        createdAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Non-blocking audit log skipped:', err);
      });

      setRequestModalMemberId(null);
      setRequestNotes('');

      const delivery = await dispatchCardRequestNotifications({
        requestId,
        memberName: safeFullName,
        memberEmail: notifyEmail,
        memberPhone: notifyPhone,
        requestType,
        requestTypeLabel: REQUEST_TYPE_LABELS[requestType],
        matricule: authMatricule,
        region: authRegion,
        section: authSection,
        notes: requestNotes.trim(),
        unionName: settings?.acronym || 'SYNAPE-CI',
      });

      const okText = `Votre demande de carte (${REQUEST_TYPE_LABELS[requestType]} · ${requestId}) est bien partie vers votre délégation et l'atelier CR80.`;
      setFeedback({
        type: 'ok',
        text: okText,
      });
      setScreenNotification({
        type: 'success',
        title: 'Demande de carte envoyée avec succès',
        message: okText,
        requestId,
        delivery,
      });
    } catch (error) {
      const friendly = formatFriendlyFirestoreError(error);
      console.error('Card request submission failed:', error);
      setFeedback({ type: 'err', text: friendly });
      setScreenNotification({
        type: 'error',
        title: "La demande de carte n'a pas pu être envoyée",
        message: friendly,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <CardRequestToast
        notification={screenNotification}
        onClose={() => setScreenNotification(null)}
      />

      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
            <Lock className="w-3.5 h-3.5" />
            Espace personnel cloisonné
          </div>
          <h1 className="text-2xl font-bold text-[#111827] tracking-tight">
            Mon dossier, ma photo &amp; ma carte SYNAPE-CI
          </h1>
          <p className="text-sm text-slate-600">
            Fonction actuelle :{' '}
            <strong className="text-slate-900">
              {currentUser ? ROLE_LABELS[currentUser.role] : 'Adhérent'}
            </strong>{' '}
            · Statut du compte :{' '}
            <strong className={isSuspended ? 'text-red-700' : 'text-[#0E7C3A]'}>
              {currentUser?.status === 'actif'
                ? 'Actif'
                : currentUser?.status === 'suspendu'
                  ? 'Suspendu'
                  : 'En attente de validation'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isSuspended && ownMembers.length === 0 && (
            <button
              type="button"
              onClick={onGoToAdhesion}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
            >
              <UserPlus className="w-4 h-4" />
              Déposer mon adhésion
            </button>
          )}
          <button
            type="button"
            onClick={onGoToVerification}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <QrCode className="w-4 h-4 text-[#DF5200]" />
            Vérifier un QR Code
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs sm:text-sm flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0E7C3A]" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#0E7C3A] shrink-0 mt-0.5" />
        <div>
          Pour la protection des données personnelles des adhérents, seuls les responsables dûment
          habilités par le <strong>Secrétaire Général National</strong> accèdent aux dossiers de
          leur périmètre. Votre compte consulte et gère uniquement vos propres informations, votre
          photo d&apos;identité et vos demandes de carte.
        </div>
      </div>

      {ownMembers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="text-base font-bold text-slate-900">
            Aucun dossier d&apos;adhésion personnel enregistré pour ce compte
          </div>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Remplissez le formulaire d&apos;adhésion en ligne pour constituer votre dossier
            numérique unique, envoyer votre photo et déposer votre demande de carte officielle.
          </p>
          {!isSuspended && (
            <button
              type="button"
              onClick={onGoToAdhesion}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
            >
              <UserPlus className="w-4 h-4" />
              Remplir mon dossier d&apos;adhésion
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {ownMembers.map((member) => {
            const memberRequests = cardRequests.filter((r) => r.memberId === member.id);
            const openRequest = findOpenCardRequestForMember(memberRequests, member.id);
            const canEditPhoto =
              !isSuspended &&
              (member.status === 'en_attente' ||
                member.status === 'rejete' ||
                (member.status === 'actif' &&
                  (member.cardStatus === 'non_emise' ||
                    member.cardStatus === 'a_produire' ||
                    member.cardStatus === 'revoquee')));
            const canRequestCard =
              !openRequest && (member.status === 'actif' || member.status === 'en_attente');

            return (
              <div
                key={member.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 space-y-4">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={resolveAssetUrl(member.photoUrl)}
                        alt={`${member.lastName} ${member.firstName}`}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-[#E5E7EB]"
                      />
                      <div className="min-w-0">
                        <div className="text-lg font-bold text-slate-900 truncate">
                          {member.lastName} {member.firstName}
                        </div>
                        <div className="text-xs text-slate-600">
                          {member.functionTitle} · {member.establishment}
                        </div>
                        <div className="text-xs font-mono-tabular text-[#0E7C3A] font-semibold mt-0.5">
                          {member.matricule
                            ? `${member.matricule}${member.status === 'en_attente' ? ' (En attente de validation)' : ''}`
                            : 'Matricule attribué après validation'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-slate-100">
                      <div>
                        <span className="text-slate-500 block">Statut du dossier</span>
                        <MemberStatusText status={member.status} />
                      </div>
                      <div>
                        <span className="text-slate-500 block">État de la carte</span>
                        <CardStatusText status={member.cardStatus} />
                      </div>
                      <div>
                        <span className="text-slate-500 block">Région</span>
                        <span className="font-medium text-slate-900">{member.region}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Section</span>
                        <span className="font-medium text-slate-900">{member.section}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Début d&apos;enseignement &amp; ancienneté</span>
                        <span className="font-mono-tabular font-medium text-slate-900">
                          {member.teachingStartDate || 'Non renseignée'}
                        </span>
                        {member.teachingStartDate && (
                          <span className="block text-[11px] font-semibold text-[#0E7C3A]">
                            {computeTeachingSeniorityLabel(member.teachingStartDate)}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500 block">Nationalité</span>
                        <span className="font-medium text-slate-900">
                          {member.nationality || DEFAULT_NATIONALITY}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Contacts de notification</span>
                        <span className="font-mono-tabular font-medium text-slate-900 block">
                          {member.phone || 'Téléphone non renseigné'}
                        </span>
                        <span className="text-[11px] text-slate-600 truncate block">
                          {member.email || currentUser?.email || 'Email non renseigné'}
                        </span>
                      </div>
                    </div>

                    {member.rejectionReason && member.status === 'rejete' && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                        Motif du rejet : {member.rejectionReason}. Veuillez corriger votre dossier
                        et cliquer sur « Corriger photo, signature &amp; resoumettre » avant de
                        demander une carte.
                      </div>
                    )}

                    {/* Action Buttons for Photo & Card Request */}
                    {!isSuspended && member.status !== 'radie' && member.status !== 'suspendu' && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        {canEditPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              editingPhotoForId === member.id
                                ? setEditingPhotoForId(null)
                                : openPhotoEditor(member)
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Camera className="w-4 h-4 text-[#DF5200]" />
                            {member.status === 'rejete'
                              ? 'Corriger photo, signature & resoumettre'
                              : editingPhotoForId === member.id
                                ? 'Fermer l’éditeur'
                                : 'Modifier ma photo / signature'}
                          </button>
                        )}

                        {canRequestCard && (
                          <button
                            type="button"
                            onClick={() =>
                              requestModalMemberId === member.id
                                ? setRequestModalMemberId(null)
                                : openCardRequestForm(member)
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
                          >
                            <CreditCard className="w-4 h-4" />
                            {member.cardStatus === 'revoquee'
                              ? 'Demander un duplicata / renouvellement'
                              : member.cardStatus === 'produite' || member.cardStatus === 'distribuee'
                                ? 'Demander renouvellement / duplicata'
                                : 'Demander ma carte officielle'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Member Card Requests Timeline */}
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="text-xs font-bold text-slate-700">
                        Suivi de mes demandes de carte ({memberRequests.length})
                      </div>
                      {memberRequests.length === 0 ? (
                        <div className="text-xs text-slate-500">
                          Aucune demande de carte séparée enregistrée pour l&apos;instant. Cliquez
                          sur « Demander ma carte officielle » pour déposer votre demande.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {memberRequests.map((req) => {
                            const badge = REQUEST_STATUS_LABELS[req.status];
                            return (
                              <div
                                key={req.id}
                                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-slate-900">
                                    {REQUEST_TYPE_LABELS[req.requestType]} · Modèle 1 Institutionnel
                                  </div>
                                  {req.notes && (
                                    <div className="text-[11px] text-slate-500">{req.notes}</div>
                                  )}
                                  {req.rejectionReason && req.status === 'rejetee' && (
                                    <div className="text-[11px] text-red-700">
                                      Motif : {req.rejectionReason}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap self-start sm:self-center ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-6 flex justify-center">
                    {(() => {
                      const issuedIso = extractIsoDateFromFirestore(
                        member.validatedAt || member.createdAt,
                      );
                      return (
                        <MemberCard3D
                          data={{
                            matricule: member.matricule,
                            fullName: `${member.lastName} ${member.firstName}`,
                            lastName: member.lastName,
                            firstName: member.firstName,
                            region: member.region,
                            section: member.section,
                            establishment: member.establishment,
                            functionTitle: member.functionTitle,
                            photoUrl:
                              editingPhotoForId === member.id && draftPhoto
                                ? draftPhoto
                                : member.photoUrl,
                            memberSignatureUrl:
                              editingPhotoForId === member.id
                                ? draftMemberSignature
                                : member.memberSignatureUrl,
                            qrToken: member.qrToken,
                            memberStatus: member.status,
                            cardStatus: member.cardStatus,
                            issuedAt: issuedIso,
                            expiresAt: computeCardExpiryDate(
                              issuedIso,
                              settings?.cardValidityYears ?? 3,
                            ),
                            secretaryGeneral: settings?.secretaryGeneral,
                            stampModel: settings?.stampModel,
                            stampConfig: settings?.stampConfig,
                            headquarters: settings?.headquarters,
                            contactPhone: siteConfig?.contactPhone,
                            contactEmail: siteConfig?.contactEmail,
                            contactWebsite: siteConfig?.contactWebsite,
                            unionName: settings?.unionName,
                            acronym: settings?.acronym,
                          }}
                        />
                      );
                    })()}
                  </div>
                </div>

                {/* Inline Portrait Photo Editor (+ Resubmit controls if rejected) */}
                {editingPhotoForId === member.id && (
                  <div className="pt-5 border-t border-slate-200 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Actualiser ma photo d&apos;identité (Fond gris clair automatique)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Importez depuis votre galerie ou prenez une photo directe (selfie ou caméra
                          arrière).
                        </p>
                      </div>
                    </div>

                    {(member.status === 'en_attente' || member.status === 'rejete') && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Téléphone mobile
                          </label>
                          <input
                            value={draftPhone}
                            onChange={(e) => setDraftPhone(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Établissement
                          </label>
                          <input
                            value={draftEstablishment}
                            onChange={(e) => setDraftEstablishment(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Fonction
                          </label>
                          <input
                            value={draftFunctionTitle}
                            onChange={(e) => setDraftFunctionTitle(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Début d&apos;enseignement
                          </label>
                          <input
                            type="date"
                            max={new Date().toISOString().slice(0, 10)}
                            value={draftTeachingStartDate}
                            onChange={(e) => setDraftTeachingStartDate(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                    )}

                    <PortraitSelectorField value={draftPhoto} onChange={setDraftPhoto} />

                    <MemberSignatureField
                      value={draftMemberSignature}
                      onChange={setDraftMemberSignature}
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPhotoForId(null)}
                        className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={busyId === member.id}
                        onClick={() =>
                          handleSavePhotoAndDetails(member, member.status === 'rejete')
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                      >
                        {member.status === 'rejete' ? (
                          <RefreshCw className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {busyId === member.id
                          ? 'Enregistrement...'
                          : member.status === 'rejete'
                            ? 'Enregistrer & resoumettre mon dossier'
                            : 'Enregistrer ma nouvelle photo'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Card Request Form */}
                {requestModalMemberId === member.id && (
                  <div className="pt-5 border-t border-slate-200 space-y-4 bg-slate-50/70 p-4 rounded-xl">
                    <div className="text-sm font-bold text-slate-900">
                      Nouvelle demande de carte officielle SYNAPE-CI
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nature de la demande
                        </label>
                        <select
                          value={requestType}
                          onChange={(e) => setRequestType(e.target.value as CardRequestType)}
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="premiere_carte">Première carte officielle</option>
                          <option value="renouvellement">Renouvellement de carte</option>
                          <option value="duplicata_perte">Duplicata (perte ou détérioration)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Modèle officiel de carte (Recto-Verso complet)
                        </label>
                        <div className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-[#0E7C3A] text-white text-center">
                          Modèle 1 · Institutionnel (Officiel)
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          E-mail de notification *
                        </label>
                        <input
                          type="email"
                          maxLength={160}
                          value={requestNotifyEmail}
                          onChange={(e) => setRequestNotifyEmail(e.target.value)}
                          placeholder="membre@etablissement.ci"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Numéro WhatsApp (notification) *
                        </label>
                        <input
                          maxLength={30}
                          value={requestNotifyPhone}
                          onChange={(e) => setRequestNotifyPhone(e.target.value)}
                          placeholder="+225 07 00 00 00 00"
                          className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Précision pour le retrait ou l&apos;atelier (optionnel)
                      </label>
                      <input
                        maxLength={300}
                        value={requestNotes}
                        onChange={(e) => setRequestNotes(e.target.value)}
                        placeholder="Ex: Retrait auprès de la section Abidjan-Cocody"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRequestModalMemberId(null)}
                        className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={busyId === member.id}
                        onClick={() => handleSubmitCardRequest(member)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {busyId === member.id ? 'Envoi...' : 'Envoyer la demande de carte'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
