import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Printer,
  ShieldOff,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { sanitizeOptionalSignatureUrlForFirestore } from '../../lib/memberFirebaseHelpers';
import { downloadCardSheetPdf, downloadCardSheetPng } from '../../lib/cardPrintExport';
import {
  canRevokeCards,
  scopeCardRequestsForUser,
  scopeMembersForUser,
} from '../../lib/rbac';
import {
  CardRequest,
  CardRequestStatus,
  CardStatus,
  computeCardExpiryDate,
  extractIsoDateFromFirestore,
  MemberDossier,
  PlatformSettings,
  SiteShowcaseConfig,
  UserAccount,
} from '../../types/synapeci';
import {
  CardBackFace,
  CardFrontFace,
  CardTemplateId,
  MemberCard3D,
  MemberCardPrintSheet,
} from '../three/MemberCard3D';
import { CardStatusText } from '../ui/SynapeciCrest';

interface CartesViewProps {
  members: MemberDossier[];
  cardRequests: CardRequest[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  siteConfig: SiteShowcaseConfig | null;
  firebaseEmail?: string | null;
}

export const CartesView: React.FC<CartesViewProps> = ({
  members,
  cardRequests,
  currentUser,
  settings,
  siteConfig,
  firebaseEmail,
}) => {
  const allowRevoke = canRevokeCards(currentUser, firebaseEmail);
  const validatedMembers = useMemo(
    () =>
      scopeMembersForUser(members, currentUser, firebaseEmail).filter(
        (m) => m.status !== 'en_attente' && m.status !== 'rejete' && m.matricule,
      ),
    [members, currentUser, firebaseEmail],
  );

  const scopedRequests = useMemo(
    () => scopeCardRequestsForUser(cardRequests, currentUser, firebaseEmail),
    [cardRequests, currentUser, firebaseEmail],
  );
  const openRequestsCount = useMemo(
    () => scopedRequests.filter((r) => r.status === 'en_attente' || r.status === 'en_production').length,
    [scopedRequests],
  );

  const [leftTab, setLeftTab] = useState<'cards' | 'requests'>('cards');
  const [selectedId, setSelectedId] = useState<string>(validatedMembers[0]?.id || '');
  const [filterCard, setFilterCard] = useState<'TOUTES' | CardStatus>('TOUTES');
  const template: CardTemplateId = 'modele_1';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [modalQrUrl, setModalQrUrl] = useState('');

  const activeList = useMemo(
    () =>
      validatedMembers.filter((m) =>
        filterCard === 'TOUTES' ? true : m.cardStatus === filterCard,
      ),
    [validatedMembers, filterCard],
  );

  const selectedMember =
    activeList.find((m) => m.id === selectedId) || activeList[0] || null;

  const updateCardLifecycle = async (member: MemberDossier, nextCardStatus: CardStatus) => {
    if (!currentUser) return;
    setBusyId(member.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        cardStatus: nextCardStatus,
        cardTemplate: template,
        updatedAt: serverTimestamp(),
      });
      if (member.qrToken) {
        batch.update(doc(db, 'card_verifications', member.qrToken), {
          cardStatus: nextCardStatus,
          cardTemplate: template,
          photoUrl: member.photoUrl,
          memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
          updatedAt: serverTimestamp(),
        });
      }

      const matchingReqStatus: CardRequestStatus | null =
        nextCardStatus === 'produite'
          ? 'prete'
          : nextCardStatus === 'distribuee'
            ? 'remise'
            : nextCardStatus === 'revoquee'
              ? 'rejetee'
              : null;

      if (matchingReqStatus) {
        const linkedRequests = scopedRequests.filter(
          (r) =>
            r.memberId === member.id &&
            r.status !== 'remise' &&
            r.status !== 'rejetee',
        );
        for (const req of linkedRequests) {
          batch.update(doc(db, 'card_requests', req.id), {
            status: matchingReqStatus,
            cardTemplate: template,
            photoUrl: member.photoUrl,
            memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(member.memberSignatureUrl),
            processedBy: currentUser.displayName,
            ...(matchingReqStatus === 'rejetee'
              ? { rejectionReason: 'Carte révoquée par décision syndicale' }
              : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const logId = `log-card-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: `CARTE_${nextCardStatus.toUpperCase()}`,
        targetType: 'carte',
        targetId: member.id,
        summary: `Mise à jour de la carte ${member.matricule} (${member.lastName} ${member.firstName}) -> ${nextCardStatus}.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: member.region,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestTransition = async (req: CardRequest, nextStatus: CardRequestStatus) => {
    if (!currentUser) return;
    setBusyId(req.id);
    const linkedMember = validatedMembers.find((m) => m.id === req.memberId);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'card_requests', req.id), {
        status: nextStatus,
        processedBy: currentUser.displayName,
        ...(nextStatus === 'rejetee'
          ? { rejectionReason: 'Demande non conforme ou photo à reprendre' }
          : {}),
        updatedAt: serverTimestamp(),
      });

      if (linkedMember) {
        const mappedCardStatus: CardStatus | null =
          nextStatus === 'en_production'
            ? 'a_produire'
            : nextStatus === 'prete'
              ? 'produite'
              : nextStatus === 'remise'
                ? 'distribuee'
                : null;
        if (mappedCardStatus) {
          batch.update(doc(db, 'members', linkedMember.id), {
            cardStatus: mappedCardStatus,
            cardTemplate: 'modele_1',
            updatedAt: serverTimestamp(),
          });
          if (linkedMember.qrToken) {
            batch.update(doc(db, 'card_verifications', linkedMember.qrToken), {
              cardStatus: mappedCardStatus,
              cardTemplate: 'modele_1',
              photoUrl: linkedMember.photoUrl,
              memberSignatureUrl: sanitizeOptionalSignatureUrlForFirestore(
                linkedMember.memberSignatureUrl,
              ),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const logId = `log-req-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: `DEMANDE_CARTE_${nextStatus.toUpperCase()}`,
        targetType: 'carte',
        targetId: req.id,
        summary: `Demande de carte ${req.fullName} (${req.requestType}) -> ${nextStatus}.`.slice(
          0,
          300,
        ),
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: req.region,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      if (nextStatus === 'en_production' && linkedMember) {
        handleOpenPrintForMember(linkedMember);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `card_requests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const issuedIsoForSelected = selectedMember
    ? extractIsoDateFromFirestore(selectedMember.validatedAt || selectedMember.createdAt)
    : undefined;

  const previewData = selectedMember
    ? {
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
        issuedAt: issuedIsoForSelected,
        expiresAt: computeCardExpiryDate(issuedIsoForSelected, settings?.cardValidityYears ?? 3),
        secretaryGeneral: settings?.secretaryGeneral,
        stampModel: settings?.stampModel,
        stampConfig: settings?.stampConfig,
        headquarters: settings?.headquarters,
        contactPhone: siteConfig?.contactPhone,
        contactEmail: siteConfig?.contactEmail,
        contactWebsite: siteConfig?.contactWebsite,
        unionName: settings?.unionName,
        acronym: settings?.acronym,
      }
    : null;

  useEffect(() => {
    if (!previewData) {
      setModalQrUrl('');
      return;
    }
    const payload = previewData.qrToken || previewData.matricule || 'SYNAPE-CI-NON-EMISE';
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => setModalQrUrl(url))
      .catch(() => setModalQrUrl(''));
  }, [previewData?.qrToken, previewData?.matricule]);

  const handleOpenPrintStudio = () => {
    setPrintNotice(null);
    setPrintModalOpen(true);
  };

  const handleOpenPrintForMember = (member: MemberDossier) => {
    setSelectedId(member.id);
    if (filterCard !== 'TOUTES' && member.cardStatus !== filterCard) {
      setFilterCard('TOUTES');
    }
    setPrintNotice(null);
    setPrintModalOpen(true);
  };

  const handleNativePrint = () => {
    setPrintNotice(null);
    let printTriggered = false;
    const onBeforePrint = () => {
      printTriggered = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      printTriggered = false;
    }
    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!printTriggered) {
        setPrintNotice(
          "L'aperçu intégré bloque la fenêtre d'impression du navigateur. Utilisez « Télécharger PDF (CR80) » ou « Télécharger PNG (300 DPI) » ci-dessous pour imprimer immédiatement.",
        );
      }
    }, 350);
  };

  const handleDownloadPdf = async () => {
    if (!previewData) return;
    setExporting('pdf');
    setPrintNotice(null);
    try {
      await downloadCardSheetPdf(previewData, template);
    } catch (err) {
      setPrintNotice(
        err instanceof Error ? err.message : 'Erreur lors de la génération du PDF.',
      );
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPng = async () => {
    if (!previewData) return;
    setExporting('png');
    setPrintNotice(null);
    try {
      await downloadCardSheetPng(previewData, template);
    } catch (err) {
      setPrintNotice(
        err instanceof Error ? err.message : 'Erreur lors de la génération du PNG.',
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Cartes — Création et impression
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Atelier 3D de production automatisée CR80 (Modèle 1 Institutionnel)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto">
          {(['TOUTES', 'a_produire', 'produite', 'distribuee', 'revoquee'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterCard(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterCard === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {st === 'TOUTES'
                ? 'Toutes'
                : st === 'a_produire'
                ? 'À produire'
                : st === 'produite'
                ? 'Produites'
                : st === 'distribuee'
                ? 'Distribuées'
                : 'Révoquées'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List: Validated Cards or Card Requests Queue */}
        <div className="no-print lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLeftTab('cards')}
              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                leftTab === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Cartes validées ({activeList.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('requests')}
              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                leftTab === 'requests' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Demandes reçues ({openRequestsCount})
            </button>
          </div>

          {leftTab === 'cards' ? (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {activeList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Aucune carte validée dans cette catégorie.
                </div>
              ) : (
                activeList.map((m) => (
                  <div
                    key={m.id}
                    className={`w-full p-3.5 flex items-center justify-between gap-2.5 transition-colors ${
                      selectedMember?.id === m.id ? 'bg-[#0E7C3A]/10' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(m.id);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <img
                        src={resolveAssetUrl(m.photoUrl)}
                        alt={m.lastName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {m.lastName} {m.firstName}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-500 truncate">
                          {m.matricule}
                        </div>
                      </div>
                    </button>

                    {m.cardStatus === 'a_produire' ? (
                      <button
                        type="button"
                        onClick={() => handleOpenPrintForMember(m)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] rounded-lg shadow-xs shrink-0 transition-colors"
                        title="Ouvrir l'imprimante CR80 pour cette carte à produire"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        À produire · Imprimer
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <CardStatusText status={m.cardStatus} />
                        <button
                          type="button"
                          onClick={() => handleOpenPrintForMember(m)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors"
                          title="Imprimer / Exporter cette carte (CR80)"
                          aria-label={`Imprimer la carte de ${m.lastName} ${m.firstName}`}
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {scopedRequests.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Aucune demande de carte enregistrée pour votre périmètre.
                </div>
              ) : (
                scopedRequests.map((req) => {
                  const linkedMember = validatedMembers.find((m) => m.id === req.memberId);
                  const hasValidatedMember = Boolean(linkedMember);
                  return (
                    <div
                      key={req.id}
                      className="p-3.5 space-y-2.5 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (linkedMember) {
                              setSelectedId(linkedMember.id);
                              if (filterCard !== 'TOUTES' && linkedMember.cardStatus !== filterCard) {
                                setFilterCard('TOUTES');
                              }
                            }
                          }}
                          className="flex items-center gap-3 min-w-0 text-left"
                        >
                          <img
                            src={resolveAssetUrl(req.photoUrl)}
                            alt={req.fullName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-[#E5E7EB]"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {req.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {req.requestType === 'premiere_carte'
                                ? '1ère carte'
                                : req.requestType === 'renouvellement'
                                  ? 'Renouvellement'
                                  : 'Duplicata'}{' '}
                              · Modèle 1 Institutionnel · {req.matricule || 'Adhésion en attente'}
                            </div>
                          </div>
                        </button>
                        <span className="text-[11px] font-semibold text-[#0E7C3A] whitespace-nowrap">
                          {req.status === 'en_attente'
                            ? 'En attente'
                            : req.status === 'en_production'
                              ? 'À produire'
                              : req.status === 'prete'
                                ? 'Prête'
                                : req.status === 'remise'
                                  ? 'Remise'
                                  : 'Rejetée'}
                        </span>
                      </div>

                      {req.notes && <div className="text-[11px] text-slate-600">{req.notes}</div>}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {linkedMember && (
                          <button
                            type="button"
                            onClick={() => handleOpenPrintForMember(linkedMember)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-md"
                          >
                            <Printer className="w-3 h-3" />
                            {req.status === 'en_production' || linkedMember.cardStatus === 'a_produire'
                              ? 'À produire · Imprimer'
                              : 'Imprimer (CR80)'}
                          </button>
                        )}
                        {hasValidatedMember && req.status === 'en_attente' && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleRequestTransition(req, 'en_production')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] rounded-md"
                          >
                            Passer en production
                          </button>
                        )}
                        {hasValidatedMember && req.status === 'en_production' && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleRequestTransition(req, 'prete')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-md"
                          >
                            Marquer prête
                          </button>
                        )}
                        {hasValidatedMember && req.status === 'prete' && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleRequestTransition(req, 'remise')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                          >
                            Confirmer remise
                          </button>
                        )}
                        {!hasValidatedMember && (
                          <span className="text-[11px] text-amber-700">
                            En attente de validation du dossier dans Inscriptions
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right 3D Card Production Studio */}
        <div className="lg:col-span-7 print:col-span-12 bg-white border border-slate-200 print:border-0 rounded-xl p-6 print:p-0 space-y-6">
          {selectedMember && previewData ? (
            <>
              <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">
                    Atelier 3D · Modèle 1 Institutionnel
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedMember.lastName} {selectedMember.firstName}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenPrintStudio}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg shadow-xs"
                  >
                    <Printer className="w-4 h-4 text-[#F97316]" />
                    {selectedMember.cardStatus === 'a_produire'
                      ? 'À produire · Ouvrir imprimante (CR80)'
                      : 'Imprimer / Exporter (CR80)'}
                  </button>
                  {selectedMember.cardStatus === 'a_produire' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMember.id}
                      onClick={() => updateCardLifecycle(selectedMember, 'produite')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] rounded-lg"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Marquer comme produite
                    </button>
                  )}
                  {selectedMember.cardStatus === 'produite' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMember.id}
                      onClick={() => updateCardLifecycle(selectedMember, 'distribuee')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmer remise au membre
                    </button>
                  )}
                  {allowRevoke && selectedMember.cardStatus !== 'revoquee' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMember.id}
                      onClick={() => updateCardLifecycle(selectedMember, 'revoquee')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      Révoquer
                    </button>
                  )}
                </div>
              </div>

              <div className="no-print py-2 flex justify-center">
                <MemberCard3D data={previewData} />
              </div>

              {/* Direct Print & CR80 Export Bar always visible under the card */}
              <div className="no-print bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-2">
                  <Printer className="w-4 h-4 text-[#DF5200]" />
                  <span>Impression &amp; export direct CR80 (85,6 × 53,98 mm)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exporting !== null}
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-60 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5 text-[#DF5200]" />
                    {exporting === 'png' ? 'PNG...' : 'PNG 300 DPI'}
                  </button>
                  <button
                    type="button"
                    disabled={exporting !== null}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {exporting === 'pdf' ? 'PDF...' : 'PDF CR80'}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPrintStudio}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimer
                  </button>
                </div>
              </div>

              <MemberCardPrintSheet data={previewData} template={template} />

              <div className="no-print text-xs text-slate-500 text-center">
                Astuce 3D : cliquez/touchez la carte pour basculer Recto / Verso, ou inspectez les 3 couches de sécurité PVC.
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              Sélectionnez un membre validé pour prévisualiser et produire sa carte officielle.
            </div>
          )}
        </div>
      </div>

      {/* Print & CR80 Export Studio Modal */}
      {printModalOpen && selectedMember && previewData && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
              <div>
                <div className="text-xs font-bold text-[#0E7C3A] uppercase tracking-wider">
                  Planche d&apos;impression officielle CR80 (85,6 × 53,98 mm)
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {previewData.fullName} · {previewData.matricule}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPrintModalOpen(false)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="Fermer l'aperçu d'impression"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {printNotice && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  {printNotice}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 place-items-center bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="space-y-2 w-full max-w-[400px]">
                  <div className="text-xs font-bold text-[#0E7C3A]">RECTO (Face avant)</div>
                  <div className="w-full aspect-[1.586/1] rounded-2xl overflow-hidden border border-slate-300 shadow-sm bg-white">
                    <CardFrontFace
                      data={previewData}
                      qrDataUrl={modalQrUrl}
                      isRevoked={
                        previewData.cardStatus === 'revoquee' ||
                        previewData.memberStatus === 'suspendu' ||
                        previewData.memberStatus === 'radie'
                      }
                      isUnissued={!previewData.matricule || previewData.cardStatus === 'non_emise'}
                      template={template}
                    />
                  </div>
                </div>

                <div className="space-y-2 w-full max-w-[400px]">
                  <div className="text-xs font-bold text-[#DF5200]">VERSO (Face arrière)</div>
                  <div className="w-full aspect-[1.586/1] rounded-2xl overflow-hidden border border-slate-300 shadow-sm bg-white">
                    <CardBackFace
                      data={previewData}
                      qrDataUrl={modalQrUrl}
                      isRevoked={
                        previewData.cardStatus === 'revoquee' ||
                        previewData.memberStatus === 'suspendu' ||
                        previewData.memberStatus === 'radie'
                      }
                      isUnissued={!previewData.matricule || previewData.cardStatus === 'non_emise'}
                      template={template}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500">
                  Modèle actif :{' '}
                  <strong className="text-slate-800">Modèle 1 · Institutionnel</strong>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {selectedMember.cardStatus === 'a_produire' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMember.id}
                      onClick={() => updateCardLifecycle(selectedMember, 'produite')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] disabled:opacity-60 rounded-lg"
                    >
                      <CreditCard className="w-4 h-4" />
                      Marquer comme produite
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={exporting !== null}
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg"
                  >
                    <Download className="w-4 h-4 text-[#DF5200]" />
                    {exporting === 'png' ? 'Génération PNG...' : 'Télécharger PNG (300 DPI)'}
                  </button>

                  <button
                    type="button"
                    disabled={exporting !== null}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                  >
                    <FileText className="w-4 h-4" />
                    {exporting === 'pdf' ? 'Génération PDF...' : 'Télécharger PDF (CR80 A4)'}
                  </button>

                  <button
                    type="button"
                    onClick={handleNativePrint}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg"
                  >
                    <Printer className="w-4 h-4" />
                    Imprimer maintenant
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
