import React, { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Printer, ShieldOff } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { canRevokeCards, scopeMembersForUser } from '../../lib/rbac';
import { CardStatus, MemberDossier, PlatformSettings, UserAccount } from '../../types/synapeci';
import {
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

  const handlePrint = () => {
    window.print();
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
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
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
                    onClick={handlePrint}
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
    </div>
  );
};
