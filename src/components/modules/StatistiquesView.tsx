import React from 'react';
import { Download } from 'lucide-react';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import {
  CotisationRecord,
  MemberDossier,
  RegionGeoNode,
  StaffCategory,
} from '../../types/synapeci';

interface StatistiquesViewProps {
  members: MemberDossier[];
  cotisations: CotisationRecord[];
  regions?: RegionGeoNode[];
}

export const StatistiquesView: React.FC<StatistiquesViewProps> = ({
  members,
  cotisations,
  regions,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const total = members.length || 1;

  const byRegion = activeRegions.map((r) => {
    const list = members.filter((m) => m.region === r.name);
    return {
      name: r.name,
      capital: r.capital,
      total: list.length,
      actifs: list.filter((m) => m.status === 'actif').length,
      cartes: list.filter((m) => ['produite', 'distribuee'].includes(m.cardStatus)).length,
    };
  }).sort((a, b) => b.total - a.total);

  const categories: StaffCategory[] = [
    'Enseignant du secondaire',
    'Instituteur / Primaire',
    'Educateur / Préscolaire',
    'Directeur / Fondateur',
    'Personnel administratif',
  ];

  const byCategory = categories.map((cat) => {
    const count = members.filter((m) => m.staffCategory === cat).length;
    return {
      cat,
      count,
      pct: Math.round((count / total) * 100),
    };
  });

  const maxReg = Math.max(1, ...byRegion.map((r) => r.total));

  const exportNationalStats = () => {
    const header = ['Région', 'Chef-lieu', 'Total Membres', 'Actifs', 'Cartes Produites/Distribuées'];
    const rows = byRegion.map((r) => [r.name, r.capital, r.total, r.actifs, r.cartes]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `synapeci-statistiques-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalFcfa = cotisations.reduce((s, c) => s + c.amountFcfa, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Statistiques — Rapports et analyses
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Indicateurs nationaux pour la prise de décision du Bureau Exécutif National
          </p>
        </div>

        <button
          type="button"
          onClick={exportNationalStats}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg self-start whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          Exporter rapport (CSV)
        </button>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Taux de validation</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
            {members.length
              ? Math.round((members.filter((m) => m.status === 'actif').length / members.length) * 100)
              : 0}
            %
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Taux de production cartes</div>
          <div className="text-2xl font-bold text-[#DF5200] font-mono-tabular mt-1">
            {members.length
              ? Math.round(
                  (members.filter((m) => ['produite', 'distribuee'].includes(m.cardStatus)).length /
                    members.length) *
                    100,
                )
              : 0}
            %
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Régions couvertes</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
            {byRegion.filter((r) => r.total > 0).length} / {activeRegions.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Volume cotisations</div>
          <div className="text-2xl font-bold text-[#0E7C3A] font-mono-tabular mt-1">
            {totalFcfa.toLocaleString('fr-FR')} F
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Regional Distribution Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Répartition des adhérents par région
          </h2>
          <div className="space-y-3">
            {byRegion.map((r) => (
              <div key={r.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 truncate">{r.name}</span>
                  <span className="font-mono-tabular text-slate-600 shrink-0 ml-2">
                    {r.total} membre(s) · {r.actifs} actif(s)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0E7C3A] rounded-full transition-all"
                    style={{ width: `${Math.max(4, (r.total / maxReg) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Staff Category Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Répartition par corps de métier
          </h2>
          <div className="divide-y divide-slate-100">
            {byCategory.map((c) => (
              <div key={c.cat} className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-800 font-medium">{c.cat}</span>
                <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                  <span className="text-slate-900 font-bold">{c.count}</span>
                  <span className="text-xs text-slate-500 w-10 text-right">{c.pct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
