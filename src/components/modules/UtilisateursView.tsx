import React, { useState } from 'react';
import { History, Shield, UserCog } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { AuditLog, UserAccount, UserRole, UserStatus } from '../../types/synapeci';

interface UtilisateursViewProps {
  users: UserAccount[];
  auditLogs: AuditLog[];
  currentUser: UserAccount | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Administrateur National',
  admin_national: 'Administrateur National',
  secretaire_general: 'Secrétaire Général National',
  responsable_regional: 'Délégué Régional',
  responsable_section: 'Secrétaire de Section',
  operateur_cartes: 'Opérateur Cartes & QR',
  verificateur: 'Vérificateur',
};

export const UtilisateursView: React.FC<UtilisateursViewProps> = ({
  users,
  auditLogs,
  currentUser,
}) => {
  const [tab, setTab] = useState<'roles' | 'audit'>('roles');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const isAdmin =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'admin_national' ||
    currentUser?.role === 'secretaire_general';

  const handleRoleUpdate = async (
    target: UserAccount,
    role: UserRole,
    status: UserStatus,
    assignedRegion: string,
  ) => {
    if (!currentUser || !isAdmin) return;
    setBusyUid(target.uid);
    const logId = `log-usr-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', target.uid), {
        role,
        status,
        assignedRegion,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'MODIFICATION_ROLE_UTILISATEUR',
        targetType: 'utilisateur',
        targetId: target.uid,
        summary: `Droits mis à jour pour ${target.displayName} : rôle ${role}, statut ${status}, région ${assignedRegion || 'Nationale'}.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: assignedRegion || 'National',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Utilisateurs — Rôles et permissions
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Contrôle d&apos;accès territorial (RBAC) et journal immuable de traçabilité nationale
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

      {tab === 'roles' ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Responsable</th>
                    <th className="py-3 px-4">Rôle</th>
                    <th className="py-3 px-4">Périmètre régional</th>
                    <th className="py-3 px-4">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{u.displayName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <select
                            disabled={busyUid === u.uid}
                            value={u.role}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u,
                                e.target.value as UserRole,
                                u.status,
                                u.assignedRegion,
                              )
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            {Object.entries(ROLE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-slate-700">
                            {ROLE_LABELS[u.role]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <select
                            disabled={busyUid === u.uid}
                            value={u.assignedRegion}
                            onChange={(e) =>
                              handleRoleUpdate(u, u.role, u.status, e.target.value)
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="National">National (Toutes régions)</option>
                            {IVORY_COAST_REGIONS.map((r) => (
                              <option key={r.code} value={r.name}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-600">{u.assignedRegion || 'National'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <select
                            disabled={busyUid === u.uid}
                            value={u.status}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u,
                                u.role,
                                e.target.value as UserStatus,
                                u.assignedRegion,
                              )
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="actif">Actif</option>
                            <option value="en_attente">En attente</option>
                            <option value="suspendu">Suspendu</option>
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">{u.status}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RBAC Matrix Reference */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-[#0E7C3A]" />
              <h3 className="text-sm font-bold text-slate-900">
                Matrice des habilitations SYNAPE-CI DIGITAL
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <div className="font-semibold text-slate-900 mb-1">Bureau Exécutif National</div>
                Super Admin &amp; Admin National : accès national complet, validation, révocation, gestion des rôles et configuration.
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <div className="font-semibold text-slate-900 mb-1">Délégués Régionaux &amp; Sections</div>
                Accès cloisonné à leur région ou section d&apos;affectation pour l&apos;enrôlement et le contrôle de proximité.
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <div className="font-semibold text-slate-900 mb-1">Opérateurs &amp; Vérificateurs</div>
                Production des cartes CR80 validées et contrôle d&apos;authenticité par QR Code sur le terrain.
              </div>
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
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-mono-tabular font-bold text-[#DF5200]">
                    {log.action} · <span className="text-slate-500">{log.targetType}</span>
                  </div>
                  <div className="text-sm text-slate-800">{log.summary}</div>
                </div>
                <div className="text-xs text-slate-500 sm:text-right shrink-0">
                  <div className="font-medium text-slate-700">{log.actorName}</div>
                  <div>{log.actorRole} · {log.region}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
