import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  computeDefaultRegionCoords3d,
  isFullAccessSgEmail,
  IVORY_COAST_REGIONS,
  sanitizeRegionsForFirestore,
} from '../../data/ivoryCoastRegions';
import {
  assignUserRoleAndSync,
  cascadeRegionAndDrenaRenames,
  getRegionRoutingDocId,
  syncOfficerRoutingDocs,
} from '../../lib/memberFirebaseHelpers';
import { ROLE_LABELS } from '../../lib/rbac';
import {
  CardRequest,
  CotisationRecord,
  DrenaOfficerAssignment,
  MemberDossier,
  RegionGeoNode,
  StructureUnit,
  UserAccount,
  UserRole,
  UserStatus,
} from '../../types/synapeci';

interface RegionsAdminPanelProps {
  regions: RegionGeoNode[];
  users: UserAccount[];
  members: MemberDossier[];
  cardRequests: CardRequest[];
  cotisations: CotisationRecord[];
  structures: StructureUnit[];
  currentUser: UserAccount | null;
  hasFullSgAccess: boolean;
}

interface EditableRegionDraft {
  originalName: string;
  originalCode: string;
  code: string;
  name: string;
  capital: string;
  departmentsText: string;
  drenas: { originalName: string; name: string; officerName: string; officerPhone: string }[];
  coords3d: [number, number];
  regionalOfficerName: string;
  regionalOfficerPhone: string;
  regionalOfficerUid?: string;
}

const OFFICER_APPOINTMENT_ROLES: UserRole[] = [
  'admin_national',
  'responsable_regional',
  'responsable_section',
  'operateur_cartes',
  'verificateur',
  'membre',
];

function toEditableDraft(r: RegionGeoNode): EditableRegionDraft {
  return {
    originalName: r.name,
    originalCode: r.code,
    code: r.code,
    name: r.name,
    capital: r.capital,
    departmentsText: r.departments.join(', '),
    drenas: r.sections.map((sec) => ({
      originalName: sec,
      name: sec,
      officerName: r.drenaOfficers?.[sec]?.name || '',
      officerPhone: r.drenaOfficers?.[sec]?.phone || '',
    })),
    coords3d: r.coords3d,
    regionalOfficerName: r.regionalOfficerName || '',
    regionalOfficerPhone: r.regionalOfficerPhone || '',
    regionalOfficerUid: r.regionalOfficerUid,
  };
}

export const RegionsAdminPanel: React.FC<RegionsAdminPanelProps> = ({
  regions,
  users,
  members,
  cardRequests,
  cotisations,
  structures,
  currentUser,
  hasFullSgAccess,
}) => {
  const [expandedRegionCode, setExpandedRegionCode] = useState<string | null>(
    regions[0]?.code || null,
  );
  const [editingDraft, setEditingDraft] = useState<EditableRegionDraft | null>(null);
  const [newDrenaInput, setNewDrenaInput] = useState('');
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [confirmResetDefault, setConfirmResetDefault] = useState(false);

  // Add New Region Form State
  const [showAddRegionForm, setShowAddRegionForm] = useState(false);
  const [newRegName, setNewRegName] = useState('');
  const [newRegCode, setNewRegCode] = useState('');
  const [newRegCapital, setNewRegCapital] = useState('');
  const [newRegDepartments, setNewRegDepartments] = useState('');
  const [newRegDrenas, setNewRegDrenas] = useState('');
  const [newRegOfficerName, setNewRegOfficerName] = useState('');
  const [newRegOfficerPhone, setNewRegOfficerPhone] = useState('');

  // Officer appointment selectors inside Region / DRENA
  const [selectedRegionalCandidateUid, setSelectedRegionalCandidateUid] = useState<string>('');
  const [drenaCandidateUidByRow, setDrenaCandidateUidByRow] = useState<Record<string, string>>({});

  // Global Officer Nomination Form (any role: Regional, DRENA, Admin National, Card Operator, Verifier)
  const [globalNomUid, setGlobalNomUid] = useState<string>('');
  const [globalNomRole, setGlobalNomRole] = useState<UserRole>('responsable_regional');
  const [globalNomRegion, setGlobalNomRegion] = useState<string>(regions[0]?.name || '');
  const [globalNomSection, setGlobalNomSection] = useState<string>(regions[0]?.sections[0] || '');

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (regions.length === 0) return;
    if (!regions.some((r) => r.name === globalNomRegion)) {
      setGlobalNomRegion(regions[0].name);
      setGlobalNomSection(regions[0].sections[0] || '');
    } else {
      const reg = regions.find((r) => r.name === globalNomRegion);
      if (reg && !reg.sections.includes(globalNomSection)) {
        setGlobalNomSection(reg.sections[0] || '');
      }
    }
  }, [regions, globalNomRegion, globalNomSection]);

  const appointableUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !isFullAccessSgEmail(u.email) &&
          !(
            u.uid === currentUser?.uid &&
            (u.role === 'super_admin' || u.role === 'secretaire_general')
          ),
      ),
    [users, currentUser?.uid],
  );

  useEffect(() => {
    if (!globalNomUid && appointableUsers.length > 0) {
      setGlobalNomUid(appointableUsers[0].uid);
    }
    if (!selectedRegionalCandidateUid && appointableUsers.length > 0) {
      setSelectedRegionalCandidateUid(appointableUsers[0].uid);
    }
  }, [appointableUsers, globalNomUid, selectedRegionalCandidateUid]);

  const totalDrenas = useMemo(
    () => regions.reduce((sum, r) => sum + r.sections.length, 0),
    [regions],
  );
  const activeOfficers = useMemo(
    () => users.filter((u) => u.status === 'actif' && u.role !== 'membre'),
    [users],
  );

  const openEditorForRegion = (reg: RegionGeoNode) => {
    if (expandedRegionCode === reg.code && editingDraft?.originalCode === reg.code) {
      setExpandedRegionCode(null);
      setEditingDraft(null);
      return;
    }
    setExpandedRegionCode(reg.code);
    setEditingDraft(toEditableDraft(reg));
    setNewDrenaInput('');
    setConfirmDeleteCode(null);
  };

  const persistRegionsDirectory = async (
    nextRegionsRaw: RegionGeoNode[],
    auditSummary: string,
    regionRenames: Record<string, string> = {},
    drenaRenames: Record<string, string> = {},
    deletedRoutingIds: string[] = [],
  ): Promise<RegionGeoNode[]> => {
    if (!currentUser || !hasFullSgAccess) return regions;
    const sanitized = sanitizeRegionsForFirestore(nextRegionsRaw);
    const logId = `log-reg-${Date.now()}`;
    const safeActor = (currentUser.displayName || currentUser.email || 'Secrétaire Général')
      .trim()
      .slice(0, 120);

    const batch = writeBatch(db);
    batch.set(doc(db, 'regions_config', 'national'), {
      id: 'national',
      regions: sanitized,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      action: 'GESTION_REGIONS_DRENA',
      targetType: 'parametre',
      targetId: 'regions_national',
      summary: auditSummary.slice(0, 300),
      actorUid: currentUser.uid,
      actorName: safeActor.length >= 2 ? safeActor : 'Secrétaire Général',
      actorRole: currentUser.role,
      region: 'National',
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    let cascadedCount = 0;
    if (Object.keys(regionRenames).length > 0 || Object.keys(drenaRenames).length > 0) {
      cascadedCount = await cascadeRegionAndDrenaRenames({
        regionRenames,
        drenaRenames,
        members,
        cardRequests,
        structures,
        cotisations,
        users,
        nextRegions: sanitized,
      });
    } else {
      await syncOfficerRoutingDocs(users, sanitized);
    }

    for (const scopeId of deletedRoutingIds) {
      try {
        await deleteDoc(doc(db, 'officer_routing', scopeId));
      } catch {
        // Ignore if doc didn't exist
      }
    }

    if (cascadedCount > 0) {
      setFeedback({
        type: 'ok',
        text: `${auditSummary} (${cascadedCount} dossier(s)/affectation(s) mis à jour automatiquement).`,
      });
    } else {
      setFeedback({ type: 'ok', text: auditSummary });
    }

    return sanitized;
  };

  const handleSaveEditedRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft || !hasFullSgAccess) return;
    setFeedback(null);

    const trimmedName = editingDraft.name.trim();
    const trimmedCode = editingDraft.code.trim().toUpperCase();
    const trimmedCapital = editingDraft.capital.trim();

    if (trimmedName.length < 2 || trimmedCode.length < 2 || trimmedCapital.length < 2) {
      setFeedback({
        type: 'err',
        text: 'Le nom de la région, le code et le chef-lieu doivent contenir au moins 2 caractères.',
      });
      return;
    }

    const duplicateOther = regions.find(
      (r) =>
        r.code !== editingDraft.originalCode &&
        (r.name.toLowerCase() === trimmedName.toLowerCase() || r.code === trimmedCode),
    );
    if (duplicateOther) {
      setFeedback({
        type: 'err',
        text: `Une autre région porte déjà ce nom ou ce code (${duplicateOther.name} · ${duplicateOther.code}).`,
      });
      return;
    }

    const cleanedDrenas = editingDraft.drenas
      .map((d) => ({ ...d, name: d.name.trim() }))
      .filter((d) => d.name.length >= 2);
    if (cleanedDrenas.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Chaque région doit comporter au moins une DRENA / Section syndicale.',
      });
      return;
    }

    const departments = editingDraft.departmentsText
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (departments.length === 0) {
      departments.push(trimmedCapital);
    }

    const drenaOfficers: Record<string, DrenaOfficerAssignment> = {};
    const drenaRenames: Record<string, string> = {};
    for (const d of cleanedDrenas) {
      if (d.originalName && d.originalName !== d.name) {
        drenaRenames[d.originalName] = d.name;
      }
      if (d.officerName.trim()) {
        drenaOfficers[d.name] = {
          name: d.officerName.trim(),
          ...(d.officerPhone.trim() ? { phone: d.officerPhone.trim() } : {}),
        };
      }
    }

    const regionRenames: Record<string, string> = {};
    if (editingDraft.originalName !== trimmedName) {
      regionRenames[editingDraft.originalName] = trimmedName;
    }

    const updatedNode: RegionGeoNode = {
      code: trimmedCode,
      name: trimmedName,
      capital: trimmedCapital,
      departments,
      sections: Array.from(new Set(cleanedDrenas.map((d) => d.name))),
      coords3d: editingDraft.coords3d,
      ...(editingDraft.regionalOfficerName.trim()
        ? { regionalOfficerName: editingDraft.regionalOfficerName.trim() }
        : {}),
      ...(editingDraft.regionalOfficerPhone.trim()
        ? { regionalOfficerPhone: editingDraft.regionalOfficerPhone.trim() }
        : {}),
      ...(editingDraft.regionalOfficerUid
        ? { regionalOfficerUid: editingDraft.regionalOfficerUid }
        : {}),
      ...(Object.keys(drenaOfficers).length > 0 ? { drenaOfficers } : {}),
    };

    const nextRegions = regions.map((r) =>
      r.code === editingDraft.originalCode ? updatedNode : r,
    );

    setBusyKey(`save-${editingDraft.originalCode}`);
    try {
      const saved = await persistRegionsDirectory(
        nextRegions,
        `Région « ${trimmedName} » (${updatedNode.sections.length} DRENA/sections) enregistrée avec succès.`,
        regionRenames,
        drenaRenames,
      );
      const refreshed = saved.find((r) => r.code === updatedNode.code) || updatedNode;
      setExpandedRegionCode(refreshed.code);
      setEditingDraft(toEditableDraft(refreshed));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'regions_config/national');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddNewRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasFullSgAccess) return;
    setFeedback(null);

    const name = newRegName.trim();
    const code = newRegCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const capital = newRegCapital.trim();
    if (name.length < 2 || code.length < 2 || capital.length < 2) {
      setFeedback({
        type: 'err',
        text: 'Veuillez renseigner un nom, un code (min. 2 car.) et un chef-lieu.',
      });
      return;
    }

    if (
      regions.some(
        (r) => r.name.toLowerCase() === name.toLowerCase() || r.code === code,
      )
    ) {
      setFeedback({
        type: 'err',
        text: 'Une région avec ce nom ou ce code existe déjà.',
      });
      return;
    }

    const departments = newRegDepartments
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (departments.length === 0) departments.push(capital);

    const sections = newRegDrenas
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (sections.length === 0) sections.push(`DRENA ${capital}`);

    const createdNode: RegionGeoNode = {
      code,
      name,
      capital,
      departments,
      sections,
      coords3d: computeDefaultRegionCoords3d(regions.length),
      ...(newRegOfficerName.trim() ? { regionalOfficerName: newRegOfficerName.trim() } : {}),
      ...(newRegOfficerPhone.trim() ? { regionalOfficerPhone: newRegOfficerPhone.trim() } : {}),
    };

    setBusyKey('add-region');
    try {
      await persistRegionsDirectory(
        [...regions, createdNode],
        `Nouvelle région « ${name} » (${code}) ajoutée avec ${sections.length} DRENA/section(s).`,
      );
      setNewRegName('');
      setNewRegCode('');
      setNewRegCapital('');
      setNewRegDepartments('');
      setNewRegDrenas('');
      setNewRegOfficerName('');
      setNewRegOfficerPhone('');
      setShowAddRegionForm(false);
      setExpandedRegionCode(createdNode.code);
      setEditingDraft(toEditableDraft(createdNode));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'regions_config/national');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRegion = async (reg: RegionGeoNode) => {
    if (!hasFullSgAccess || regions.length <= 1) return;
    setFeedback(null);
    setBusyKey(`del-${reg.code}`);
    try {
      const nextRegions = regions.filter((r) => r.code !== reg.code);
      const routingId = getRegionRoutingDocId(reg.name, regions);
      await persistRegionsDirectory(
        nextRegions,
        `Région « ${reg.name} » (${reg.code}) supprimée du répertoire territorial.`,
        {},
        {},
        [routingId],
      );
      setConfirmDeleteCode(null);
      if (expandedRegionCode === reg.code) {
        setExpandedRegionCode(nextRegions[0]?.code || null);
        setEditingDraft(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'regions_config/national');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetDefaultRegions = async () => {
    if (!hasFullSgAccess) return;
    setBusyKey('reset-regions');
    setFeedback(null);
    try {
      await persistRegionsDirectory(
        IVORY_COAST_REGIONS,
        'Répertoire des 10 pôles régionaux et DRENA restauré aux valeurs initiales.',
      );
      setConfirmResetDefault(false);
      setExpandedRegionCode(IVORY_COAST_REGIONS[0].code);
      setEditingDraft(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'regions_config/national');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAppointOrRevokeOfficer = async (params: {
    targetUid: string;
    role: UserRole;
    status?: UserStatus;
    assignedRegion: string;
    assignedSection: string;
    labelAction: string;
  }) => {
    if (!currentUser || !hasFullSgAccess) return;
    const target = users.find((u) => u.uid === params.targetUid);
    if (!target) return;

    setBusyKey(`officer-${target.uid}`);
    setFeedback(null);
    try {
      const { normalizedRegion, normalizedSection } = await assignUserRoleAndSync({
        actor: currentUser,
        target,
        role: params.role,
        status: params.status || 'actif',
        assignedRegion: params.assignedRegion,
        assignedSection: params.assignedSection,
        regions,
        users,
        members,
        cardRequests,
        cotisations,
        structures,
      });

      // Keep region node's named regional/DRENA focal info synchronized when appointing
      if (params.role === 'responsable_regional' && normalizedRegion) {
        const nextRegions = regions.map((r) =>
          r.name === normalizedRegion
            ? {
                ...r,
                regionalOfficerName: target.displayName,
                regionalOfficerUid: target.uid,
              }
            : r,
        );
        await persistRegionsDirectory(
          nextRegions,
          `${target.displayName} nommé(e) Délégué(e) Régional(e) de ${normalizedRegion}.`,
        );
      } else if (params.role === 'responsable_section' && normalizedRegion && normalizedSection) {
        const nextRegions = regions.map((r) =>
          r.name === normalizedRegion
            ? {
                ...r,
                drenaOfficers: {
                  ...(r.drenaOfficers || {}),
                  [normalizedSection]: {
                    ...(r.drenaOfficers?.[normalizedSection] || {}),
                    name: target.displayName,
                    uid: target.uid,
                  },
                },
              }
            : r,
        );
        await persistRegionsDirectory(
          nextRegions,
          `${target.displayName} nommé(e) Responsable DRENA/Section pour ${normalizedSection} (${normalizedRegion}).`,
        );
      } else {
        setFeedback({
          type: 'ok',
          text: `${params.labelAction} : ${target.displayName} (${ROLE_LABELS[params.role]}).`,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
    } finally {
      setBusyKey(null);
    }
  };

  const globalNomRegionMeta = useMemo(
    () => regions.find((r) => r.name === globalNomRegion) || regions[0],
    [regions, globalNomRegion],
  );

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header & Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#0E7C3A]" />
            Gestion territoriale — Régions, DRENA / Sections &amp; Responsables
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Modifiez les noms de régions et DRENA, ajoutez ou supprimez des territoires et nommez ou
            retirez les responsables régionaux, DRENA et nationaux. Les changements s&apos;appliquent
            partout en temps réel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono-tabular text-slate-700">
            <strong>{regions.length}</strong> région(s) · <strong>{totalDrenas}</strong> DRENA/sections ·{' '}
            <strong>{activeOfficers.length}</strong> responsable(s) actif(s)
          </div>

          {hasFullSgAccess && (
            <>
              <button
                type="button"
                onClick={() => setShowAddRegionForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter une région
              </button>

              {!confirmResetDefault ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetDefault(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Défaut
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                  <span className="text-[11px] text-amber-900 font-medium">Restaurer ?</span>
                  <button
                    type="button"
                    disabled={busyKey === 'reset-regions'}
                    onClick={handleResetDefaultRegions}
                    className="px-2 py-1 text-[11px] font-bold bg-amber-600 text-white rounded"
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetDefault(false)}
                    className="px-2 py-1 text-[11px] text-slate-700 hover:bg-amber-100 rounded"
                  >
                    Non
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add New Region Form */}
      {showAddRegionForm && hasFullSgAccess && (
        <form
          onSubmit={handleAddNewRegion}
          className="bg-white border-2 border-[#0E7C3A]/30 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#0E7C3A]" />
              Créer une nouvelle région / district SYNAPE-CI
            </h3>
            <button
              type="button"
              onClick={() => setShowAddRegionForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Fermer
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom de la région *
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={newRegName}
                onChange={(e) => setNewRegName(e.target.value)}
                placeholder="Ex: Cavally"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Code pôle (2-10 car.) *
              </label>
              <input
                required
                minLength={2}
                maxLength={16}
                value={newRegCode}
                onChange={(e) => setNewRegCode(e.target.value.toUpperCase())}
                placeholder="Ex: CAV"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chef-lieu de région *
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={newRegCapital}
                onChange={(e) => setNewRegCapital(e.target.value)}
                placeholder="Ex: Guiglo"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Départements (séparés par virgule)
              </label>
              <input
                value={newRegDepartments}
                onChange={(e) => setNewRegDepartments(e.target.value)}
                placeholder="Ex: Guiglo, Bloléquin, Toulépleu"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                DRENA / Sections (séparées par virgule)
              </label>
              <input
                value={newRegDrenas}
                onChange={(e) => setNewRegDrenas(e.target.value)}
                placeholder="Ex: DRENA Guiglo, Section Bloléquin"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Délégué régional
                </label>
                <input
                  maxLength={120}
                  value={newRegOfficerName}
                  onChange={(e) => setNewRegOfficerName(e.target.value)}
                  placeholder="Nom complet"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact délégué
                </label>
                <input
                  maxLength={40}
                  value={newRegOfficerPhone}
                  onChange={(e) => setNewRegOfficerPhone(e.target.value)}
                  placeholder="+225 07..."
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddRegionForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busyKey === 'add-region'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
            >
              <Save className="w-3.5 h-3.5" />
              {busyKey === 'add-region' ? 'Création...' : 'Créer la région'}
            </button>
          </div>
        </form>
      )}

      {/* Regions Accordion & Editor Cards */}
      <div className="space-y-3">
        {regions.map((reg) => {
          const isExpanded = expandedRegionCode === reg.code && editingDraft?.originalCode === reg.code;
          const regMembersCount = members.filter((m) => m.region === reg.name).length;
          const regRegionalOfficers = users.filter(
            (u) => u.status === 'actif' && u.role === 'responsable_regional' && u.assignedRegion === reg.name,
          );
          const regSectionOfficers = users.filter(
            (u) => u.status === 'actif' && u.role === 'responsable_section' && u.assignedRegion === reg.name,
          );

          return (
            <div
              key={reg.code}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              {/* Region Header Row */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[11px] font-mono-tabular font-bold rounded bg-emerald-50 text-[#0E7C3A] border border-emerald-200">
                      {reg.code}
                    </span>
                    <h3 className="text-sm font-bold text-[#111827]">{reg.name}</h3>
                    <span className="text-xs text-slate-500">· Chef-lieu : {reg.capital}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      <strong>{reg.sections.length}</strong> DRENA/section(s)
                    </span>
                    <span>
                      <strong>{regMembersCount}</strong> adhérent(s)
                    </span>
                    <span>
                      Délégué régional :{' '}
                      <strong className="text-slate-800">
                        {regRegionalOfficers.length > 0
                          ? regRegionalOfficers.map((u) => u.displayName).join(', ')
                          : reg.regionalOfficerName || 'Non désigné'}
                      </strong>
                    </span>
                    {regSectionOfficers.length > 0 && (
                      <span className="text-[#0E7C3A]">
                        {regSectionOfficers.length} resp. DRENA actif(s)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasFullSgAccess && (
                    <button
                      type="button"
                      onClick={() => openEditorForRegion(reg)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                        isExpanded
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Modifier / DRENA &amp; Responsables
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}

                  {hasFullSgAccess && regions.length > 1 && (
                    confirmDeleteCode === reg.code ? (
                      <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                        <span className="text-[11px] font-medium text-red-800">
                          Supprimer {reg.code} ?
                        </span>
                        <button
                          type="button"
                          disabled={busyKey === `del-${reg.code}`}
                          onClick={() => handleDeleteRegion(reg)}
                          className="px-2 py-0.5 text-[11px] font-bold bg-red-600 text-white rounded"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCode(null)}
                          className="px-2 py-0.5 text-[11px] text-slate-700 hover:bg-red-100 rounded"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCode(reg.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                        title="Supprimer cette région"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Expanded Region + DRENA + Officers Editor */}
              {isExpanded && editingDraft && (
                <form
                  onSubmit={handleSaveEditedRegion}
                  className="border-t border-slate-200 bg-[#F8FAF9] p-5 space-y-5"
                >
                  {/* 1. Region Identity & Departments */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nom de la région *
                      </label>
                      <input
                        required
                        minLength={2}
                        maxLength={80}
                        value={editingDraft.name}
                        onChange={(e) =>
                          setEditingDraft((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Code *
                      </label>
                      <input
                        required
                        minLength={2}
                        maxLength={16}
                        value={editingDraft.code}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, code: e.target.value.toUpperCase() } : prev,
                          )
                        }
                        className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Chef-lieu *
                      </label>
                      <input
                        required
                        minLength={2}
                        maxLength={80}
                        value={editingDraft.capital}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, capital: e.target.value } : prev,
                          )
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Départements / Communes rattachés (séparés par des virgules)
                      </label>
                      <input
                        value={editingDraft.departmentsText}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, departmentsText: e.target.value } : prev,
                          )
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* 2. Regional Officer (Named + Linked Account Nomination/Removal) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-[#111827] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#0E7C3A]" />
                      Responsable / Délégué Régional ({reg.name})
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Nom affiché du Délégué Régional
                        </label>
                        <input
                          maxLength={120}
                          value={editingDraft.regionalOfficerName}
                          onChange={(e) =>
                            setEditingDraft((prev) =>
                              prev ? { ...prev, regionalOfficerName: e.target.value } : prev,
                            )
                          }
                          placeholder="Nom complet du responsable régional"
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Téléphone du Délégué Régional
                        </label>
                        <input
                          maxLength={40}
                          value={editingDraft.regionalOfficerPhone}
                          onChange={(e) =>
                            setEditingDraft((prev) =>
                              prev ? { ...prev, regionalOfficerPhone: e.target.value } : prev,
                            )
                          }
                          placeholder="+225 07..."
                          className="w-full px-3 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    {/* Linked Active Regional Officer Accounts */}
                    <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {regRegionalOfficers.length === 0 ? (
                          <span className="text-xs text-slate-500">
                            Aucun compte Google nommé Délégué Régional pour cette région.
                          </span>
                        ) : (
                          regRegionalOfficers.map((off) => (
                            <span
                              key={off.uid}
                              className="inline-flex items-center gap-2 px-2.5 py-1 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg"
                            >
                              <span>{off.displayName}</span>
                              <button
                                type="button"
                                disabled={busyKey === `officer-${off.uid}`}
                                onClick={() =>
                                  handleAppointOrRevokeOfficer({
                                    targetUid: off.uid,
                                    role: 'membre',
                                    assignedRegion: '',
                                    assignedSection: '',
                                    labelAction: 'Mandat régional retiré',
                                  })
                                }
                                className="text-red-600 hover:text-red-800"
                                title="Retirer ce responsable régional"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>

                      {appointableUsers.length > 0 && (
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedRegionalCandidateUid}
                            onChange={(e) => setSelectedRegionalCandidateUid(e.target.value)}
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white max-w-[220px]"
                          >
                            {appointableUsers.map((u) => (
                              <option key={u.uid} value={u.uid}>
                                {u.displayName} ({ROLE_LABELS[u.role]})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedRegionalCandidateUid || Boolean(busyKey)}
                            onClick={() =>
                              handleAppointOrRevokeOfficer({
                                targetUid: selectedRegionalCandidateUid,
                                role: 'responsable_regional',
                                assignedRegion: reg.name,
                                assignedSection: '',
                                labelAction: 'Délégué Régional nommé',
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Nommer
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 3. DRENA / Sections Management inside this Region */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#111827] flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#DF5200]" />
                        DRENA / Sections syndicales de la région ({editingDraft.drenas.length})
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Renommer une DRENA met automatiquement à jour les membres et responsables liés
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {editingDraft.drenas.map((drena, idx) => {
                        const rowKey = `${reg.code}-drena-${idx}`;
                        const appointedHere = regSectionOfficers.filter(
                          (u) => u.assignedSection === drena.originalName || u.assignedSection === drena.name,
                        );
                        const selectedCandUid =
                          drenaCandidateUidByRow[rowKey] || appointableUsers[0]?.uid || '';

                        return (
                          <div
                            key={rowKey}
                            className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                              <div className="md:col-span-5">
                                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Nom de la DRENA / Section
                                </label>
                                <input
                                  required
                                  minLength={2}
                                  maxLength={80}
                                  value={drena.name}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditingDraft((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.drenas];
                                      next[idx] = { ...next[idx], name: val };
                                      return { ...prev, drenas: next };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                                />
                              </div>

                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Responsable DRENA (nom)
                                </label>
                                <input
                                  maxLength={120}
                                  value={drena.officerName}
                                  placeholder="Optionnel"
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditingDraft((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.drenas];
                                      next[idx] = { ...next[idx], officerName: val };
                                      return { ...prev, drenas: next };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                                />
                              </div>

                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Contact DRENA
                                </label>
                                <input
                                  maxLength={40}
                                  value={drena.officerPhone}
                                  placeholder="+225..."
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditingDraft((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.drenas];
                                      next[idx] = { ...next[idx], officerPhone: val };
                                      return { ...prev, drenas: next };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                                />
                              </div>

                              <div className="md:col-span-1 flex justify-end pt-3 md:pt-0">
                                <button
                                  type="button"
                                  disabled={editingDraft.drenas.length <= 1}
                                  onClick={() =>
                                    setEditingDraft((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            drenas: prev.drenas.filter((_, i) => i !== idx),
                                          }
                                        : prev,
                                    )
                                  }
                                  className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg disabled:opacity-30"
                                  title="Supprimer cette DRENA / Section"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Appointed DRENA User Accounts + Appoint Controls */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {appointedHere.length === 0 ? (
                                  <span className="text-[11px] text-slate-500">
                                    Aucun compte nommé sur cette DRENA
                                  </span>
                                ) : (
                                  appointedHere.map((off) => (
                                    <span
                                      key={off.uid}
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium bg-white border border-emerald-200 text-emerald-900 rounded-md"
                                    >
                                      <span>{off.displayName}</span>
                                      <button
                                        type="button"
                                        disabled={busyKey === `officer-${off.uid}`}
                                        onClick={() =>
                                          handleAppointOrRevokeOfficer({
                                            targetUid: off.uid,
                                            role: 'membre',
                                            assignedRegion: '',
                                            assignedSection: '',
                                            labelAction: 'Mandat DRENA retiré',
                                          })
                                        }
                                        className="text-red-600 hover:text-red-800"
                                        title="Retirer ce responsable DRENA"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))
                                )}
                              </div>

                              {appointableUsers.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={selectedCandUid}
                                    onChange={(e) =>
                                      setDrenaCandidateUidByRow((prev) => ({
                                        ...prev,
                                        [rowKey]: e.target.value,
                                      }))
                                    }
                                    className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white max-w-[180px]"
                                  >
                                    {appointableUsers.map((u) => (
                                      <option key={u.uid} value={u.uid}>
                                        {u.displayName}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={!selectedCandUid || Boolean(busyKey)}
                                    onClick={() =>
                                      handleAppointOrRevokeOfficer({
                                        targetUid: selectedCandUid,
                                        role: 'responsable_section',
                                        assignedRegion: reg.name,
                                        assignedSection: drena.originalName || drena.name,
                                        labelAction: 'Responsable DRENA nommé',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0E7C3A] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded"
                                  >
                                    <UserPlus className="w-3 h-3" />
                                    Nommer DRENA
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Add DRENA / Section Input */}
                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={newDrenaInput}
                        onChange={(e) => setNewDrenaInput(e.target.value)}
                        placeholder="Nouvelle DRENA ou section (ex: DRENA Bouaké 2)"
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = newDrenaInput.trim();
                          if (val.length < 2) return;
                          setEditingDraft((prev) => {
                            if (!prev) return prev;
                            if (prev.drenas.some((d) => d.name.toLowerCase() === val.toLowerCase())) {
                              return prev;
                            }
                            return {
                              ...prev,
                              drenas: [
                                ...prev.drenas,
                                { originalName: val, name: val, officerName: '', officerPhone: '' },
                              ],
                            };
                          });
                          setNewDrenaInput('');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ajouter cette DRENA / Section
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedRegionCode(null);
                        setEditingDraft(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      Fermer
                    </button>
                    <button
                      type="submit"
                      disabled={busyKey === `save-${editingDraft.originalCode}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-60 rounded-lg"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {busyKey === `save-${editingDraft.originalCode}`
                        ? 'Enregistrement...'
                        : 'Enregistrer cette région & DRENA'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {/* Global Officers Nomination & Withdrawal Card (Regional, DRENA, National & Other Roles) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#DF5200]" />
              Nommer ou retirer des responsables (Régions, DRENA &amp; autres fonctions)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Désignez ou retirez les responsables régionaux, responsables DRENA/section,
              administrateurs nationaux, opérateurs de cartes et vérificateurs.
            </p>
          </div>
        </div>

        {hasFullSgAccess && appointableUsers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-[#F8FAF9] border border-slate-200 items-end">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Compte utilisateur
              </label>
              <select
                value={globalNomUid}
                onChange={(e) => setGlobalNomUid(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {appointableUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Fonction à attribuer
              </label>
              <select
                value={globalNomRole}
                onChange={(e) => setGlobalNomRole(e.target.value as UserRole)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {OFFICER_APPOINTMENT_ROLES.map((rk) => (
                  <option key={rk} value={rk}>
                    {ROLE_LABELS[rk]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Région</label>
              <select
                disabled={
                  globalNomRole !== 'responsable_regional' &&
                  globalNomRole !== 'responsable_section'
                }
                value={globalNomRegion}
                onChange={(e) => {
                  const nextReg = e.target.value;
                  setGlobalNomRegion(nextReg);
                  const found = regions.find((r) => r.name === nextReg);
                  setGlobalNomSection(found?.sections[0] || '');
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
              >
                {regions.map((r) => (
                  <option key={r.code} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                DRENA / Section
              </label>
              <select
                disabled={globalNomRole !== 'responsable_section'}
                value={globalNomSection}
                onChange={(e) => setGlobalNomSection(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
              >
                {(globalNomRegionMeta?.sections || []).map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                disabled={!globalNomUid || Boolean(busyKey)}
                onClick={() =>
                  handleAppointOrRevokeOfficer({
                    targetUid: globalNomUid,
                    role: globalNomRole,
                    assignedRegion: globalNomRegion,
                    assignedSection: globalNomSection,
                    labelAction:
                      globalNomRole === 'membre'
                        ? 'Responsabilité retirée'
                        : 'Responsable nommé',
                  })
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#F97316]" />
                Appliquer
              </button>
            </div>
          </div>
        )}

        {/* Active Appointed Officers List */}
        {activeOfficers.length === 0 ? (
          <p className="text-xs text-slate-500">
            Aucun responsable syndical actif enregistré pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeOfficers.map((u) => {
              const isProtectedSg =
                isFullAccessSgEmail(u.email) ||
                (u.uid === currentUser?.uid &&
                  (u.role === 'super_admin' || u.role === 'secretaire_general'));

              return (
                <div
                  key={u.uid}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">
                      {u.displayName}{' '}
                      <span className="font-normal text-slate-500">({u.email})</span>
                    </div>
                    <div className="text-slate-600">
                      <span className="font-semibold text-[#0E7C3A]">{ROLE_LABELS[u.role]}</span>
                      {(u.assignedSection || u.assignedRegion) && (
                        <span>
                          {' '}
                          · {u.assignedSection ? `${u.assignedSection} (${u.assignedRegion})` : u.assignedRegion}
                        </span>
                      )}
                    </div>
                  </div>

                  {hasFullSgAccess && !isProtectedSg && (
                    <button
                      type="button"
                      disabled={busyKey === `officer-${u.uid}`}
                      onClick={() =>
                        handleAppointOrRevokeOfficer({
                          targetUid: u.uid,
                          role: 'membre',
                          assignedRegion: '',
                          assignedSection: '',
                          labelAction: 'Responsable retiré',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg self-start sm:self-auto shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Retirer le mandat
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
