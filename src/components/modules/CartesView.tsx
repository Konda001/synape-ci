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
import { downloadCardSheetPdf, downloadCardSheetPng } from '../../lib/cardPrintExport';
import { canRevokeCards, scopeMembersForUser } from '../../lib/rbac';
import { CardStatus, MemberDossier, PlatformSettings, UserAccount } from '../../types/synapeci';
import {
  CardBackFace,
  CardFrontFace,
  CardTemplateId,
  MemberCard3D,
  MemberCardPrintSheet,
  getSavedCardTemplate,
  saveCardTemplate,
} from '../three/MemberCard3D';
import { CardStatusText } from '../ui/SynapeciCrest';

interface CartesViewProps {
  members: MemberDossier[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  firebaseEmail?: string | null;
}

export const CartesView: React.FC<CartesViewProps> = ({
  members,
  currentUser,
  settings,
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

  const [selectedId, setSelectedId] = useState<string>(validatedMembers[0]?.id || '');
  const [filterCard, setFilterCard] = useState<'TOUTES' | CardStatus>('TOUTES');
  const [template, setTemplate] = useState<CardTemplateId>(getSavedCardTemplate);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [modalQrUrl, setModalQrUrl] = useState('');

  const handleTemplateChange = (next: CardTemplateId) => {
    setTemplate(next);
    saveCardTemplate(next);
  };

  const activeList = useMemo(
    () =>
      validatedMembers.filter((m) =>
        filterCard === 'TOUTES' ? true : m.cardStatus === filterCard,
      ),
    [validatedMembers, filterCard],
  );

  const selectedMember =
    validatedMembers.find((m) => m.id === selectedId) || activeList[0] || null;

  const updateCardLifecycle = async (member: MemberDossier, nextCardStatus: CardStatus) => {
    if (!currentUser) return;
    setBusyId(member.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        cardStatus: nextCardStatus,
        updatedAt: serverTimestamp(),
      });
      if (member.qrToken) {
        batch.update(doc(db, 'card_verifications', member.qrToken), {
          cardStatus: nextCardStatus,
          updatedAt: serverTimestamp(),
        });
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

  const previewData = selectedMember
    ? {
        matricule: selectedMember.matricule,
        fullName: `${selectedMember.lastName} ${selectedMember.firstName}`,
        region: selectedMember.region,
        section: selectedMember.section,
        establishment: selectedMember.establishment,
        functionTitle: selectedMember.functionTitle,
        photoUrl: selectedMember.photoUrl,
        qrToken: selectedMember.qrToken,
        memberStatus: selectedMember.status,
        cardStatus: selectedMember.cardStatus,
        secretaryGeneral: settings?.secretaryGeneral,
        headquarters: settings?.headquarters,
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
            Atelier 3D de production automatisée avec 2 modèles officiels recto-verso CR80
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
        {/* Left List */}
        <div className="no-print lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {activeList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aucune carte validée dans cette catégorie.
            </div>
          ) : (
            activeList.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`w-full text-left p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  selectedMember?.id === m.id ? 'bg-[#0E7C3A]/10' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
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
                    <div className="text-xs font-mono-tabular text-slate-500">{m.matricule}</div>
                  </div>
                </div>
                <CardStatusText status={m.cardStatus} />
              </button>
            ))
          )}
        </div>

        {/* Right 3D Card Production Studio */}
        <div className="lg:col-span-7 print:col-span-12 bg-white border border-slate-200 print:border-0 rounded-xl p-6 print:p-0 space-y-6">
          {selectedMember && previewData ? (
            <>
              <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">
                    Atelier 3D · {template === 'modele_1' ? 'Modèle 1 Institutionnel' : 'Modèle 2 Vert & Orange'}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedMember.lastName} {selectedMember.firstName}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedMember.cardStatus === 'a_produire' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMember.id}
                      onClick={() => updateCardLifecycle(selectedMember, 'produite')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#DF5200] hover:bg-[#C24600] rounded-lg"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      Révoquer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenPrintStudio}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimer (CR80)
                  </button>
                </div>
              </div>

              <div className="no-print py-2 flex justify-center">
                <MemberCard3D
                  data={previewData}
                  template={template}
                  onTemplateChange={handleTemplateChange}
                />
              </div>

              <MemberCardPrintSheet data={previewData} template={template} />

              <div className="no-print text-xs text-slate-500 text-center">
                Astuce 3D : choisissez entre le Modèle 1 et le Modèle 2, cliquez/touchez la carte pour basculer Recto / Verso, ou inspectez les 3 couches de sécurité PVC.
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
                  <strong className="text-slate-800">
                    {template === 'modele_1' ? 'Modèle 1 · Institutionnel' : 'Modèle 2 · Vert & Orange'}
                  </strong>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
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
