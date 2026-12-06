import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  canRecordCotisations,
  scopeCotisationsForUser,
  scopeMembersForUser,
} from '../../lib/rbac';
import {
  CotisationRecord,
  MemberDossier,
  PlatformSettings,
  UserAccount,
} from '../../types/synapeci';

interface CotisationsViewProps {
  cotisations: CotisationRecord[];
  members: MemberDossier[];
  settings: PlatformSettings | null;
  currentUser: UserAccount | null;
  firebaseEmail?: string | null;
}

export const CotisationsView: React.FC<CotisationsViewProps> = ({
  cotisations,
  members,
  settings,
  currentUser,
  firebaseEmail,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [period, setPeriod] = useState('Année 2026');
  const [amountFcfa, setAmountFcfa] = useState(String(settings?.annualDuesFcfa || 12000));
  const [paymentMethod, setPaymentMethod] =
    useState<CotisationRecord['paymentMethod']>('Orange Money');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings?.annualDuesFcfa !== undefined) {
      setAmountFcfa(String(settings.annualDuesFcfa));
    }
  }, [settings?.annualDuesFcfa]);

  const allowRecord = canRecordCotisations(currentUser, firebaseEmail);
  const scopedCotisations = useMemo(
    () => scopeCotisationsForUser(cotisations, currentUser, firebaseEmail),
    [cotisations, currentUser, firebaseEmail],
  );
  const activeMembers = useMemo(
    () =>
      scopeMembersForUser(members, currentUser, firebaseEmail).filter(
        (m) => m.status === 'actif' && m.matricule,
      ),
    [members, currentUser, firebaseEmail],
  );

  const totalCollected = scopedCotisations.reduce((sum, c) => sum + c.amountFcfa, 0);
  const paidCount = scopedCotisations.filter((c) => c.status === 'paye').length;

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const targetMember = activeMembers.find((m) => m.id === memberId) || activeMembers[0];
    if (!targetMember) return;

    setSaving(true);
    const id = `cot-${Date.now()}`;
    const logId = `log-cot-${Date.now()}`;
    const amount = Number(amountFcfa) || 0;
    const due = settings?.annualDuesFcfa || 12000;
    const status: CotisationRecord['status'] = amount >= due ? 'paye' : 'partiel';

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'cotisations', id), {
        id,
        memberId: targetMember.id,
        memberMatricule: targetMember.matricule,
        memberName: `${targetMember.lastName} ${targetMember.firstName}`,
        region: targetMember.region,
        section: targetMember.section,
        period: period.trim(),
        amountFcfa: amount,
        paymentMethod,
        reference: reference.trim() || `REF-${Date.now()}`,
        status,
        recordedBy: currentUser.uid,
        authorizedUids: [currentUser.uid],
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', logId), {
        id: logId,
        action: 'ENCAISSEMENT_COTISATION',
        targetType: 'cotisation',
        targetId: id,
        summary: `Cotisation de ${amount.toLocaleString('fr-FR')} FCFA enregistrée pour ${targetMember.matricule} (${paymentMethod}).`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        region: targetMember.region,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setReference('');
      setShowForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `cotisations/${id}`);
    } finally {
      setSaving(false);
    }
  };

  if (settings?.cotisationsEnabled === false) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <Wallet className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">
          Module Cotisations actuellement désactivé
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Conformément au cahier des charges, le suivi financier des cotisations peut être activé ou désactivé à tout moment depuis le module Paramètres.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Cotisations — Suivi financier
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Enregistrement des cotisations syndicales et suivi des règlements par région
          </p>
        </div>

        {allowRecord && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            disabled={activeMembers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0E7C3A] hover:bg-[#095E2B] disabled:opacity-50 rounded-lg self-start whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Enregistrer un règlement
          </button>
        )}
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Montant total encaissé</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
            {totalCollected.toLocaleString('fr-FR')} FCFA
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Cotisations soldées</div>
          <div className="text-2xl font-bold text-[#0E7C3A] font-mono-tabular mt-1">
            {paidCount} / {scopedCotisations.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Barème annuel de référence</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
            {(settings?.annualDuesFcfa || 12000).toLocaleString('fr-FR')} FCFA
          </div>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleRecord}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Membre *</label>
            <select
              value={memberId || activeMembers[0]?.id || ''}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.matricule} — {m.lastName} {m.firstName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Période *</label>
            <input
              required
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Montant (FCFA) *
            </label>
            <input
              required
              type="number"
              min={500}
              value={amountFcfa}
              onChange={(e) => setAmountFcfa(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Canal de paiement *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as CotisationRecord['paymentMethod'])
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="Orange Money">Orange Money</option>
              <option value="MTN MoMo">MTN MoMo</option>
              <option value="Wave">Wave</option>
              <option value="Virement">Virement</option>
              <option value="Espèces Section">Espèces Section</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Référence transaction / Reçu *
            </label>
            <input
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex: OM-CI-2026-9941"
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
              {saving ? 'Validation...' : 'Valider le paiement'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Matricule</th>
                <th className="py-3 px-4">Adhérent</th>
                <th className="py-3 px-4">Région</th>
                <th className="py-3 px-4">Période</th>
                <th className="py-3 px-4">Canal &amp; Référence</th>
                <th className="py-3 px-4 text-right">Montant</th>
                <th className="py-3 px-4">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {scopedCotisations.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-slate-900">
                    {c.memberMatricule}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{c.memberName}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{c.region}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{c.period}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {c.paymentMethod} · <span className="font-mono-tabular">{c.reference}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                    {c.amountFcfa.toLocaleString('fr-FR')} FCFA
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    <span
                      className={
                        c.status === 'paye'
                          ? 'text-emerald-700'
                          : c.status === 'partiel'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }
                    >
                      {c.status === 'paye' ? 'À jour' : c.status === 'partiel' ? 'Partiel' : 'En retard'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
