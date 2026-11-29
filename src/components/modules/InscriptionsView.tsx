import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, UserPlus, XCircle } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { resolveAssetUrl } from '../../lib/assetUrl';
import {
  canEnrollMembers,
  canValidateDossiers,
  scopeMembersForUser,
} from '../../lib/rbac';
import { EDUCATOR_PORTRAITS, IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { MemberDossier, PlatformSettings, StaffCategory, UserAccount } from '../../types/synapeci';

interface InscriptionsViewProps {
  members: MemberDossier[];
  currentUser: UserAccount | null;
  settings: PlatformSettings | null;
  firebaseEmail?: string | null;
}

export const InscriptionsView: React.FC<InscriptionsViewProps> = ({
  members,
  currentUser,
  settings,
  firebaseEmail,
}) => {
  const isRegionLocked =
    currentUser?.role === 'responsable_regional' || currentUser?.role === 'responsable_section';
  const isSectionLocked = currentUser?.role === 'responsable_section';
  const defaultRegion =
    isRegionLocked && currentUser?.assignedRegion
      ? currentUser.assignedRegion
      : IVORY_COAST_REGIONS[0].name;
  const defaultRegionMeta =
    IVORY_COAST_REGIONS.find((r) => r.name === defaultRegion) || IVORY_COAST_REGIONS[0];

  const [subTab, setSubTab] = useState<'queue' | 'new'>('queue');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [dateOfBirth, setDateOfBirth] = useState('1988-06-15');
  const [cniNumber, setCniNumber] = useState('');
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
  const [staffCategory, setStaffCategory] = useState<StaffCategory>('Enseignant du secondaire');
  const [photoChoice, setPhotoChoice] = useState<string>(EDUCATOR_PORTRAITS.maleSenior);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const selectedRegionMeta = useMemo(
    () => IVORY_COAST_REGIONS.find((r) => r.name === region) || IVORY_COAST_REGIONS[0],
    [region],
  );

  // Real-time anti-duplicate check
  const duplicateMatch = useMemo(() => {
    const cleanCni = cniNumber.trim().toUpperCase();
    const cleanPhone = phone.replace(/\s+/g, '');
    const cleanEmail = email.trim().toLowerCase();
    return members.find(
      (m) =>
        (cleanCni.length >= 4 && m.cniNumber.toUpperCase() === cleanCni) ||
        (cleanPhone.length >= 8 && m.phone.replace(/\s+/g, '') === cleanPhone) ||
        (cleanEmail.length >= 5 && m.email.toLowerCase() === cleanEmail),
    );
  }, [members, cniNumber, phone, email]);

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
    const meta = IVORY_COAST_REGIONS.find((r) => r.name === nextReg);
    if (meta) {
      setDepartment(meta.departments[0] || meta.capital);
      setSection(meta.sections[0] || `Section ${meta.capital}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setFeedback(null);

    if (settings?.strictDuplicateCheck !== false && duplicateMatch) {
      setFeedback({
        type: 'err',
        text: `Doublon détecté : ${duplicateMatch.lastName} ${duplicateMatch.firstName} (${duplicateMatch.matricule || 'En attente'}) utilise déjà ce numéro CNI, téléphone ou email.`,
      });
      return;
    }

    setSubmitting(true);
    const memberId = `mem-${Date.now()}`;
    const logId = `log-ins-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'members', memberId), {
        id: memberId,
        matricule: '',
        firstName: firstName.trim(),
        lastName: lastName.trim().toUpperCase(),
        gender,
        dateOfBirth,
        cniNumber: cniNumber.trim().toUpperCase(),
        phone: phone.trim(),
        email: email.trim(),
        photoUrl: photoChoice,
        region,
        department,
        section,
        establishment: establishment.trim(),
        functionTitle: functionTitle.trim(),
        staffCategory,
        status: 'en_attente',
        cardStatus: 'non_emise',
        qrToken: '',
        createdBy: currentUser.uid,
        authorizedUids: [currentUser.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'DEPOT_ADHESION',
        targetType: 'membre',
        targetId: memberId,
        summary: `Nouvelle demande d'adhésion enregistrée pour ${lastName.toUpperCase()} ${firstName} (${region}).`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setFirstName('');
      setLastName('');
      setCniNumber('');
      setPhone('');
      setEmail('');
      setEstablishment('');
      setFunctionTitle('');
      setFeedback({
        type: 'ok',
        text: "Dossier d'adhésion enregistré en attente de validation. Aucune carte ne sera produite avant contrôle.",
      });
      setSubTab('queue');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `members/${memberId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleValidate = async (member: MemberDossier) => {
    if (!currentUser) return;
    setProcessingId(member.id);
    const prefix = settings?.matriculePrefix || 'SYN-CI';
    const year = new Date().getFullYear();
    const seq = String(Math.floor(100000 + Math.random() * 899999));
    const matricule = `${prefix}-${year}-${seq}`;
    const qrToken = `QR-${matricule}`;

    const today = new Date();
    const expiry = new Date(today);
    expiry.setFullYear(today.getFullYear() + (settings?.cardValidityYears || 3));

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        status: 'actif',
        cardStatus: 'a_produire',
        matricule,
        qrToken,
        validatedBy: currentUser.displayName,
        validatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'card_verifications', qrToken), {
        qrToken,
        matricule,
        fullName: `${member.lastName} ${member.firstName}`,
        region: member.region,
        section: member.section,
        establishment: member.establishment,
        functionTitle: member.functionTitle,
        photoUrl: member.photoUrl,
        memberStatus: 'actif',
        cardStatus: 'a_produire',
        issuedAt: today.toISOString().slice(0, 10),
        expiresAt: expiry.toISOString().slice(0, 10),
        updatedAt: serverTimestamp(),
      });

      const logId = `log-val-${Date.now()}`;
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'VALIDATION_ADHESION',
        targetType: 'membre',
        targetId: member.id,
        summary: `Validation du dossier ${member.lastName} ${member.firstName} · Attribution du matricule permanent ${matricule}.`,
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
      setProcessingId(null);
    }
  };

  const handleReject = async (member: MemberDossier) => {
    if (!currentUser) return;
    setProcessingId(member.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', member.id), {
        status: 'rejete',
        cardStatus: 'non_emise',
        rejectionReason: 'Dossier non conforme ou pièces manquantes',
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
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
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
                      CNI : {m.cniNumber} · Tél : {m.phone} · {m.region} / {m.section}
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
                placeholder="Ex: CI01880208773"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              />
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
                {IVORY_COAST_REGIONS.map((r) => (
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
          </div>

          {/* Photo ID Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Portrait officiel d&apos;identification
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {[
                { label: 'Portrait A', url: EDUCATOR_PORTRAITS.maleSenior },
                { label: 'Portrait B', url: EDUCATOR_PORTRAITS.femalePrincipal },
                { label: 'Portrait C', url: EDUCATOR_PORTRAITS.maleProfessor },
              ].map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => setPhotoChoice(p.url)}
                  className={`flex items-center gap-2 p-1.5 pr-3 rounded-lg border text-xs font-medium transition-colors ${
                    photoChoice === p.url
                      ? 'border-[#0E7C3A] bg-[#0E7C3A]/10 text-[#0E7C3A]'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <img
                    src={p.url}
                    alt={p.label}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-cover"
                  />
                  {p.label}
                </button>
              ))}
            </div>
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
