import React from 'react';
import { Lock, QrCode, ShieldCheck, UserPlus } from 'lucide-react';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { ROLE_LABELS } from '../../lib/rbac';
import { MemberDossier, PlatformSettings, UserAccount } from '../../types/synapeci';
import { MemberCard3D } from '../three/MemberCard3D';
import { CardStatusText, MemberStatusText } from '../ui/SynapeciCrest';

interface MonDossierViewProps {
  ownMembers: MemberDossier[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  onGoToAdhesion: () => void;
  onGoToVerification: () => void;
}

export const MonDossierView: React.FC<MonDossierViewProps> = ({
  ownMembers,
  currentUser,
  settings,
  onGoToAdhesion,
  onGoToVerification,
}) => {
  const isSuspended = currentUser?.status === 'suspendu';

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0E7C3A]">
            <Lock className="w-3.5 h-3.5" />
            Espace personnel cloisonné
          </div>
          <h1 className="text-2xl font-bold text-[#111827] tracking-tight">
            Mon dossier adhérent SYNAPE-CI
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
          {!isSuspended && (
            <button
              type="button"
              onClick={onGoToAdhesion}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
            >
              <UserPlus className="w-4 h-4" />
              Déposer une adhésion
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

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#0E7C3A] shrink-0 mt-0.5" />
        <div>
          Pour la protection des données personnelles des adhérents, seuls les responsables dûment
          habilités par le <strong>Secrétaire Général National</strong> accèdent aux dossiers de
          leur périmètre. Votre compte consulte uniquement vos propres informations.
        </div>
      </div>

      {ownMembers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="text-base font-bold text-slate-900">
            Aucun dossier d&apos;adhésion personnel enregistré pour ce compte
          </div>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Remplissez le formulaire d&apos;adhésion en ligne pour constituer votre dossier
            numérique unique et obtenir votre matricule SYNAPE-CI après validation.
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
          {ownMembers.map((member) => (
            <div
              key={member.id}
              className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
            >
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={resolveAssetUrl(member.photoUrl)}
                    alt={`${member.lastName} ${member.firstName}`}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-lg font-bold text-slate-900 truncate">
                      {member.lastName} {member.firstName}
                    </div>
                    <div className="text-xs text-slate-600">
                      {member.functionTitle} · {member.establishment}
                    </div>
                    <div className="text-xs font-mono-tabular text-[#0E7C3A] font-semibold mt-0.5">
                      {member.matricule || 'Matricule attribué après validation'}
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
                </div>

                {member.rejectionReason && member.status === 'rejete' && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                    Motif du rejet : {member.rejectionReason}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 flex justify-center">
                <MemberCard3D
                  data={{
                    matricule: member.matricule,
                    fullName: `${member.lastName} ${member.firstName}`,
                    region: member.region,
                    section: member.section,
                    establishment: member.establishment,
                    functionTitle: member.functionTitle,
                    photoUrl: member.photoUrl,
                    qrToken: member.qrToken,
                    memberStatus: member.status,
                    cardStatus: member.cardStatus,
                    secretaryGeneral: settings?.secretaryGeneral,
                    headquarters: settings?.headquarters,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
