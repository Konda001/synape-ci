import React, { useEffect, useState } from 'react';
import { Building2, Map, Plus } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  canCreateStructures,
  scopeMembersForUser,
  scopeStructuresForUser,
} from '../../lib/rbac';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { MemberDossier, RegionGeoNode, StructureUnit, UserAccount } from '../../types/synapeci';

interface StructuresViewProps {
  structures: StructureUnit[];
  members: MemberDossier[];
  regions?: RegionGeoNode[];
  currentUser: UserAccount | null;
  firebaseEmail?: string | null;
}

export const StructuresView: React.FC<StructuresViewProps> = ({
  structures,
  members,
  regions,
  currentUser,
  firebaseEmail,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const isRegionLocked =
    currentUser?.role === 'responsable_regional' || currentUser?.role === 'responsable_section';
  const allowCreate = canCreateStructures(currentUser, firebaseEmail);
  const [filterType, setFilterType] = useState<'tous' | 'region' | 'section' | 'etablissement'>('tous');
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<'region' | 'section' | 'etablissement'>('section');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [region, setRegion] = useState(
    isRegionLocked && currentUser?.assignedRegion
      ? currentUser.assignedRegion
      : activeRegions[0].name,
  );
  const [department, setDepartment] = useState('');
  const [delegateName, setDelegateName] = useState('');
  const [delegateContact, setDelegateContact] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeRegions.length === 0) return;
    if (isRegionLocked && currentUser?.assignedRegion) {
      if (region !== currentUser.assignedRegion) {
        setRegion(currentUser.assignedRegion);
      }
      return;
    }
    if (!activeRegions.some((r) => r.name === region)) {
      setRegion(activeRegions[0].name);
    }
  }, [activeRegions, region, isRegionLocked, currentUser?.assignedRegion]);

  const scopedStructures = scopeStructuresForUser(structures, currentUser, firebaseEmail);
  const scopedMembers = scopeMembersForUser(members, currentUser, firebaseEmail);
  const visible = scopedStructures.filter((s) => (filterType === 'tous' ? true : s.type === filterType));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setSaving(true);
    const id = `str-${Date.now()}`;
    const logId = `log-str-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'structures', id), {
        id,
        type,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        region,
        department: department.trim() || region,
        delegateName: delegateName.trim(),
        delegateContact: delegateContact.trim(),
        createdBy: currentUser.uid,
        authorizedUids: [currentUser.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'CREATION_STRUCTURE',
        targetType: 'structure',
        targetId: id,
        summary: `Ajout de la structure (${type}) : ${name.trim()} (${region}).`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setName('');
      setCode('');
      setDepartment('');
      setDelegateName('');
      setDelegateContact('');
      setShowForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `structures/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Structures — Régions et sections
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Maillage territorial du SYNAPE-CI, délégations régionales et établissements rattachés
          </p>
        </div>

        {allowCreate && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            Nouvelle structure
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Type *</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'region' | 'section' | 'etablissement')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="region">Région / District</option>
              <option value="section">Section syndicale</option>
              <option value="etablissement">Établissement privé</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Libellé *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Section Abidjan-Marcory"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Code *</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ex: SEC-ABJ-04"
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Région de rattachement *
            </label>
            <select
              disabled={isRegionLocked}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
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
              Responsable syndical / Fondateur
            </label>
            <input
              value={delegateName}
              onChange={(e) => setDelegateName(e.target.value)}
              placeholder="Nom complet du responsable"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact</label>
            <input
              value={delegateContact}
              onChange={(e) => setDelegateContact(e.target.value)}
              placeholder="+225 07..."
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium bg-slate-100 rounded-lg"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer la structure'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(['tous', 'region', 'section', 'etablissement'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filterType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t === 'tous'
              ? 'Toutes'
              : t === 'region'
              ? 'Régions'
              : t === 'section'
              ? 'Sections'
              : 'Établissements'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map((s) => {
          const linkedCount = scopedMembers.filter(
            (m) => m.region === s.region && (s.type === 'region' || m.section === s.name || m.establishment === s.name),
          ).length;

          return (
            <div
              key={s.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-[#DF5200] capitalize">{s.type}</span>
                  <span className="font-mono-tabular">{s.code}</span>
                </div>
                <div className="text-base font-bold text-slate-900 flex items-start gap-2">
                  {s.type === 'etablissement' ? (
                    <Building2 className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  ) : (
                    <Map className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  )}
                  <span>{s.name}</span>
                </div>
                <div className="text-xs text-slate-500">
                  {s.region} · {s.department}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 truncate">
                    {s.delegateName || 'Délégué à désigner'}
                  </div>
                  <div className="text-slate-500 font-mono-tabular">{s.delegateContact}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-slate-900 font-mono-tabular">
                    {linkedCount}
                  </div>
                  <div className="text-[11px] text-slate-500">adhérent(s)</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
