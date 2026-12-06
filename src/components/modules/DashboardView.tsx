import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CreditCard,
  Database,
  MapPin,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import {
  AuditLog,
  CotisationRecord,
  MemberDossier,
  NavSectionId,
  PlatformSettings,
  RegionGeoNode,
  StructureUnit,
} from '../../types/synapeci';
import { NationalTerritorial3D } from '../three/NationalTerritorial3D';
import { MemberStatusText, Tactile3DCard } from '../ui/SynapeciCrest';

interface DashboardViewProps {
  members: MemberDossier[];
  structures: StructureUnit[];
  cotisations: CotisationRecord[];
  auditLogs: AuditLog[];
  settings: PlatformSettings | null;
  regions?: RegionGeoNode[];
  onNavigate: (tab: NavSectionId) => void;
  onSeedDatabase?: () => Promise<void>;
  isAdmin: boolean;
  seeding: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  members,
  structures,
  cotisations,
  auditLogs,
  settings,
  regions,
  onNavigate,
  onSeedDatabase,
  isAdmin,
  seeding,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const [selectedRegion, setSelectedRegion] = useState<string>(activeRegions[0].name);

  useEffect(() => {
    if (activeRegions.length > 0 && !activeRegions.some((r) => r.name === selectedRegion)) {
      setSelectedRegion(activeRegions[0].name);
    }
  }, [activeRegions, selectedRegion]);

  const totalMembers = members.length;
  const activeMembers = members.filter((m) => m.status === 'actif').length;
  const pendingMembers = members.filter((m) => m.status === 'en_attente').length;
  const issuedCards = members.filter((m) =>
    ['produite', 'distribuee'].includes(m.cardStatus),
  ).length;
  const totalFcfa = cotisations.reduce((acc, c) => acc + c.amountFcfa, 0);

  const regionMembers = members.filter((m) => m.region === selectedRegion);
  const regionActive = regionMembers.filter((m) => m.status === 'actif').length;
  const regionStructures = structures.filter((s) => s.region === selectedRegion);
  const regionMeta = activeRegions.find((r) => r.name === selectedRegion) || activeRegions[0];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Tableau de bord national
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Vue consolidée du registre numérique SYNAPE-CI sur l&apos;ensemble du territoire ivoirien
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isAdmin && members.length === 0 && onSeedDatabase && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDatabase}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Initialisation...' : 'Initialiser le registre national'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('inscriptions')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-lg transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Nouvelle adhésion
          </button>
        </div>
      </div>

      {/* KPI Strip — Tactile 3D Tilt Cards with Tabular Numerals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Tactile3DCard
          onClick={() => onNavigate('membres')}
          className="bg-white border border-slate-200 rounded-xl p-4"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Membres enregistrés</span>
            <Users className="w-4 h-4 text-[#111827]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono-tabular">
            {totalMembers}
          </div>
          <div className="mt-1 text-xs text-slate-500">Base nationale unique</div>
        </Tactile3DCard>

        <Tactile3DCard
          onClick={() => onNavigate('membres')}
          className="bg-white border border-slate-200 rounded-xl p-4"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Membres actifs</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono-tabular">
            {activeMembers}
          </div>
          <div className="mt-1 text-xs text-slate-500">Dossiers validés</div>
        </Tactile3DCard>

        <Tactile3DCard
          onClick={() => onNavigate('inscriptions')}
          className="bg-white border border-slate-200 rounded-xl p-4"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Demandes en attente</span>
            <ShieldCheck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 font-mono-tabular">
            {pendingMembers}
          </div>
          <div className="mt-1 text-xs text-slate-500">Contrôle &amp; validation</div>
        </Tactile3DCard>

        <Tactile3DCard
          onClick={() => onNavigate('cartes')}
          className="bg-white border border-slate-200 rounded-xl p-4"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Cartes produites</span>
            <CreditCard className="w-4 h-4 text-[#DF5200]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono-tabular">
            {issuedCards}
          </div>
          <div className="mt-1 text-xs text-slate-500">QR Code actif</div>
        </Tactile3DCard>

        <Tactile3DCard
          onClick={() => onNavigate('cotisations')}
          className="bg-white border border-slate-200 rounded-xl p-4"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Cotisations (FCFA)</span>
            <MapPin className="w-4 h-4 text-orange-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono-tabular">
            {settings?.cotisationsEnabled === false
              ? 'Désactivé'
              : totalFcfa.toLocaleString('fr-FR')}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {settings?.cotisationsEnabled === false ? 'Module inactif' : 'Recettes enregistrées'}
          </div>
        </Tactile3DCard>
      </div>

      {/* 3D Interactive Côte d'Ivoire Territorial Hub + Regional Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8">
          <NationalTerritorial3D
            members={members}
            regions={activeRegions}
            selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion}
          />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs font-semibold text-[#DF5200]">
                  Inspecteur régional interactif
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{selectedRegion}</h2>
                {regionMeta && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chef-lieu : {regionMeta.capital} · Code : {regionMeta.code}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <div className="text-xs text-slate-500">Adhérents</div>
                <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                  {regionMembers.length}
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <div className="text-xs text-slate-500">Actifs</div>
                <div className="text-xl font-bold text-emerald-700 font-mono-tabular mt-0.5">
                  {regionActive}
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Sélection rapide de région
              </div>
              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7C3A]"
              >
                {activeRegions.map((r) => (
                  <option key={r.code} value={r.name}>
                    {r.name} ({r.capital})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                DRENA &amp; délégations rattachées ({regionStructures.length})
              </div>
              {regionMeta && (
                <div className="text-xs text-slate-600 leading-relaxed">
                  {regionMeta.sections.join(' · ')}
                </div>
              )}
              {regionMeta?.regionalOfficerName && (
                <div className="text-xs text-slate-700 pt-1">
                  Délégué régional : <strong>{regionMeta.regionalOfficerName}</strong>
                  {regionMeta.regionalOfficerPhone ? ` · ${regionMeta.regionalOfficerPhone}` : ''}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('structures')}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Gérer les structures régionales
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Split: Recent Submissions & Traceability Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Derniers dossiers d&apos;adhésion
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inscriptions')}
              className="text-xs font-semibold text-[#0E7C3A] hover:underline"
            >
              Voir tout
            </button>
          </div>
          {members.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Aucun dossier enregistré pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {members.slice(0, 5).map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {m.lastName} {m.firstName}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {m.establishment} · {m.region}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <MemberStatusText status={m.status} />
                    <div className="text-[11px] font-mono-tabular text-slate-500">
                      {m.matricule || 'En attente'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Journal de traçabilité nationale
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('utilisateurs')}
              className="text-xs font-semibold text-[#0E7C3A] hover:underline"
            >
              Historique complet
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Les opérations critiques apparaîtront ici en temps réel.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800">{log.action}</div>
                    <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">{log.summary}</div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-slate-500">
                    <div>{log.actorName}</div>
                    <div>{log.region}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
