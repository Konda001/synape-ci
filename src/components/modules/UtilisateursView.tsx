import React, { useState } from 'react';
import { History, Lock, Shield, UserCog } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { syncOfficerRoutingDocs } from '../../lib/memberFirebaseHelpers';
import { isFullAccessSgEmail, IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import {
  isSecretaryGeneral,
  ROLE_LABELS,
  ROLE_SCOPE_DESCRIPTIONS,
} from '../../lib/rbac';
import {
  AuditLog,
  CardRequest,
  CotisationRecord,
  MemberDossier,
  StructureUnit,
  UserAccount,
  UserRole,
  UserStatus,
} from '../../types/synapeci';

interface UtilisateursViewProps {
  users: UserAccount[];
  auditLogs: AuditLog[];
  members: MemberDossier[];
  cardRequests: CardRequest[];
  cotisations: CotisationRecord[];
  structures: StructureUnit[];
  currentUser: UserAccount | null;
  firebaseEmail?: string | null;
}

const ASSIGNABLE_ROLES: UserRole[] = [
  'secretaire_general',
  'admin_national',
  'responsable_regional',
  'responsable_section',
  'operateur_cartes',
  'verificateur',
  'membre',
];

export const UtilisateursView: React.FC<UtilisateursViewProps> = ({
  users,
  auditLogs,
  members,
  cardRequests,
  cotisations,
  structures,
  currentUser,
  firebaseEmail,
}) => {
  const [tab, setTab] = useState<'roles' | 'audit'>('roles');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isSg = isSecretaryGeneral(currentUser, firebaseEmail);

  const syncAuthorizedScope = async (
    targetUid: string,
    role: UserRole,
    status: UserStatus,
    assignedRegion: string,
    assignedSection: string,
  ) => {
    const isActive = status === 'actif';
    const updates: { refPath: [string, string]; authorizedUids: string[] }[] = [];

    for (const m of members) {
      const current = Array.isArray(m.authorizedUids) ? m.authorizedUids : [m.createdBy];
      const shouldInclude =
        targetUid === m.createdBy ||
        (isActive &&
          (role === 'secretaire_general' ||
            role === 'super_admin' ||
            role === 'admin_national' ||
            (role === 'responsable_regional' && Boolean(assignedRegion) && m.region === assignedRegion) ||
            (role === 'responsable_section' && Boolean(assignedSection) && m.section === assignedSection) ||
            (role === 'operateur_cartes' && m.status === 'actif')));

      const nextSet = new Set(current.filter((id) => id && id !== targetUid));
      if (shouldInclude) nextSet.add(targetUid);
      const nextList = Array.from(nextSet).slice(0, 20);
      if (nextList.length === 0) nextList.push(m.createdBy);

      const changed =
        nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
      if (changed) {
        updates.push({ refPath: ['members', m.id], authorizedUids: nextList });
      }
    }

    for (const r of cardRequests) {
      const current = Array.isArray(r.authorizedUids) ? r.authorizedUids : [r.requestedBy];
      const shouldInclude =
        targetUid === r.requestedBy ||
        (isActive &&
          (role === 'secretaire_general' ||
            role === 'super_admin' ||
            role === 'admin_national' ||
            role === 'operateur_cartes' ||
            (role === 'responsable_regional' && Boolean(assignedRegion) && r.region === assignedRegion) ||
            (role === 'responsable_section' && Boolean(assignedSection) && r.section === assignedSection)));

      const nextSet = new Set(current.filter((id) => id && id !== targetUid));
      if (shouldInclude) nextSet.add(targetUid);
      const nextList = Array.from(nextSet).slice(0, 20);
      if (nextList.length === 0) nextList.push(r.requestedBy);

      const changed =
        nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
      if (changed) {
        updates.push({ refPath: ['card_requests', r.id], authorizedUids: nextList });
      }
    }

    for (const c of cotisations) {
      const current = Array.isArray(c.authorizedUids) ? c.authorizedUids : [c.recordedBy];
      const shouldInclude =
        targetUid === c.recordedBy ||
        (isActive &&
          (role === 'secretaire_general' ||
            role === 'super_admin' ||
            (role === 'responsable_regional' && Boolean(assignedRegion) && c.region === assignedRegion) ||
            (role === 'responsable_section' && Boolean(assignedSection) && c.section === assignedSection)));

      const nextSet = new Set(current.filter((id) => id && id !== targetUid));
      if (shouldInclude) nextSet.add(targetUid);
      const nextList = Array.from(nextSet).slice(0, 20);
      if (nextList.length === 0) nextList.push(c.recordedBy);

      const changed =
        nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
      if (changed) {
        updates.push({ refPath: ['cotisations', c.id], authorizedUids: nextList });
      }
    }

    for (const s of structures) {
      const current = Array.isArray(s.authorizedUids) ? s.authorizedUids : [];
      const shouldInclude =
        isActive &&
        (role === 'secretaire_general' ||
          role === 'super_admin' ||
          role === 'admin_national' ||
          (role === 'responsable_regional' && Boolean(assignedRegion) && s.region === assignedRegion) ||
          (role === 'responsable_section' && Boolean(assignedRegion) && s.region === assignedRegion));

      const nextSet = new Set(current.filter((id) => id && id !== targetUid));
      if (shouldInclude) nextSet.add(targetUid);
      const nextList = Array.from(nextSet).slice(0, 20);

      const changed =
        nextList.length !== current.length || nextList.some((v, idx) => current[idx] !== v);
      if (changed) {
        updates.push({ refPath: ['structures', s.id], authorizedUids: nextList });
      }
    }

    for (let i = 0; i < updates.length; i += 400) {
      const chunk = updates.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, item.refPath[0], item.refPath[1]), {
          authorizedUids: item.authorizedUids,
          ...(item.refPath[0] !== 'cotisations' ? { updatedAt: serverTimestamp() } : {}),
        });
      }
      await batch.commit();
    }
  };

  const handleRoleUpdate = async (
    target: UserAccount,
    role: UserRole,
    status: UserStatus,
    assignedRegion: string,
    assignedSection: string,
  ) => {
    if (!currentUser || !isSg) return;
    setBusyUid(target.uid);
    setStatusMessage(null);

    const normalizedRegion =
      role === 'secretaire_general' || role === 'super_admin' || role === 'admin_national'
        ? 'National'
        : role === 'responsable_regional' || role === 'responsable_section'
          ? assignedRegion && assignedRegion !== 'National'
            ? assignedRegion
            : IVORY_COAST_REGIONS[0].name
          : '';

    const regionMeta = IVORY_COAST_REGIONS.find((r) => r.name === normalizedRegion);
    const normalizedSection =
      role === 'responsable_section'
        ? regionMeta?.sections.includes(assignedSection)
          ? assignedSection
          : regionMeta?.sections[0] || ''
        : '';

    const logId = `log-usr-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', target.uid), {
        role,
        status,
        assignedRegion: normalizedRegion,
        assignedSection: normalizedSection,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'MODIFICATION_ROLE_UTILISATEUR',
        targetType: 'utilisateur',
        targetId: target.uid,
        summary: `Habilitations mises à jour pour ${target.displayName} : ${ROLE_LABELS[role]}, statut ${status}, périmètre ${normalizedSection || normalizedRegion || 'Personnel'}.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: normalizedRegion || 'National',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await syncAuthorizedScope(
        target.uid,
        role,
        status,
        normalizedRegion,
        normalizedSection,
      );

      const nextUsers = users.map((u) =>
        u.uid === target.uid
          ? {
              ...u,
              role,
              status,
              assignedRegion: normalizedRegion,
              assignedSection: normalizedSection,
            }
          : u,
      );
      await syncOfficerRoutingDocs(nextUsers);

      setStatusMessage(
        `Droits mis à jour pour ${target.displayName} (${ROLE_LABELS[role]} · ${normalizedSection || normalizedRegion || 'Accès personnel'}).`,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  if (!isSg) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <Lock className="w-9 h-9 text-[#DF5200] mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">
          Gestion des rôles réservée au Secrétaire Général National
        </h2>
        <p className="text-sm text-slate-600 max-w-lg mx-auto">
          Seul le Secrétaire Général National détient l&apos;autorité pour attribuer les fonctions
          syndicales, définir les périmètres territoriaux et consulter le journal d&apos;audit
          national.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Utilisateurs — Rôles et permissions
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Seul le Secrétaire Général National attribue les habilitations par fonction et verrouille les accès territoriaux
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === 'roles' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            Comptes &amp; Rôles ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Journal d&apos;audit ({auditLogs.length})
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {statusMessage}
        </div>
      )}

      {tab === 'roles' ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Compte utilisateur</th>
                    <th className="py-3 px-4">Fonction syndicale</th>
                    <th className="py-3 px-4">Région d&apos;affectation</th>
                    <th className="py-3 px-4">Section (si Secrétaire de section)</th>
                    <th className="py-3 px-4">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => {
                    const regionMeta =
                      IVORY_COAST_REGIONS.find((r) => r.name === u.assignedRegion) ||
                      IVORY_COAST_REGIONS[0];
                    const isPrimarySgOrSelf =
                      isFullAccessSgEmail(u.email) ||
                      (u.uid === currentUser?.uid &&
                        (u.role === 'super_admin' || u.role === 'secretaire_general'));

                    return (
                      <tr key={u.uid}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{u.displayName}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={busyUid === u.uid || isPrimarySgOrSelf}
                            value={u.role}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u,
                                e.target.value as UserRole,
                                u.status,
                                u.assignedRegion,
                                u.assignedSection,
                              )
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                          >
                            {u.role === 'super_admin' && (
                              <option value="super_admin">{ROLE_LABELS.super_admin}</option>
                            )}
                            {ASSIGNABLE_ROLES.map((roleKey) => (
                              <option key={roleKey} value={roleKey}>
                                {ROLE_LABELS[roleKey]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          {u.role === 'responsable_regional' || u.role === 'responsable_section' ? (
                            <select
                              disabled={busyUid === u.uid}
                              value={u.assignedRegion || IVORY_COAST_REGIONS[0].name}
                              onChange={(e) =>
                                handleRoleUpdate(
                                  u,
                                  u.role,
                                  u.status,
                                  e.target.value,
                                  u.assignedSection,
                                )
                              }
                              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                            >
                              {IVORY_COAST_REGIONS.map((r) => (
                                <option key={r.code} value={r.name}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-slate-500">
                              {u.role === 'secretaire_general' ||
                              u.role === 'super_admin' ||
                              u.role === 'admin_national'
                                ? 'National (Toutes régions)'
                                : u.role === 'operateur_cartes'
                                  ? 'Atelier cartes validées'
                                  : 'Accès personnel uniquement'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {u.role === 'responsable_section' ? (
                            <select
                              disabled={busyUid === u.uid}
                              value={u.assignedSection || regionMeta.sections[0] || ''}
                              onChange={(e) =>
                                handleRoleUpdate(
                                  u,
                                  u.role,
                                  u.status,
                                  regionMeta.name,
                                  e.target.value,
                                )
                              }
                              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                            >
                              {regionMeta.sections.map((sec) => (
                                <option key={sec} value={sec}>
                                  {sec}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={busyUid === u.uid || isPrimarySgOrSelf}
                            value={u.status}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u,
                                u.role,
                                e.target.value as UserStatus,
                                u.assignedRegion,
                                u.assignedSection,
                              )
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                          >
                            <option value="actif">Actif</option>
                            <option value="en_attente">En attente</option>
                            <option value="suspendu">Suspendu</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* RBAC Matrix Reference */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0E7C3A]" />
              <h3 className="text-sm font-bold text-slate-900">
                Matrice stricte des restrictions par fonction syndicale
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-slate-600">
              {(
                [
                  'secretaire_general',
                  'admin_national',
                  'responsable_regional',
                  'responsable_section',
                  'operateur_cartes',
                  'membre',
                ] as UserRole[]
              ).map((roleKey) => (
                <div
                  key={roleKey}
                  className={`p-3 rounded-lg border ${
                    roleKey === 'secretaire_general'
                      ? 'bg-emerald-50/60 border-[#0E7C3A]/40'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="font-bold text-slate-900 mb-1">{ROLE_LABELS[roleKey]}</div>
                  <p className="leading-relaxed">{ROLE_SCOPE_DESCRIPTIONS[roleKey]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aucune trace d&apos;audit enregistrée pour le moment.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-mono-tabular font-bold text-[#DF5200]">
                    {log.action} · <span className="text-slate-500">{log.targetType}</span>
                  </div>
                  <div className="text-sm text-slate-800">{log.summary}</div>
                </div>
                <div className="text-xs text-slate-500 sm:text-right shrink-0">
                  <div className="font-medium text-slate-700">{log.actorName}</div>
                  <div>
                    {log.actorRole} · {log.region}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
