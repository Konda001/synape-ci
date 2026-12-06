import { DrenaOfficerAssignment, RegionGeoNode, RegionsConfig } from '../types/synapeci';
import { resolveAssetUrl } from '../lib/assetUrl';

export const SECRETARY_GENERAL_EMAIL = 'synape.ci2025@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'knpremier1@gmail.com';
export const FULL_ACCESS_SG_EMAILS: readonly string[] = [
  SECRETARY_GENERAL_EMAIL,
  BOOTSTRAPPED_ADMIN_EMAIL,
];

export function isFullAccessSgEmail(email?: string | null): boolean {
  if (!email) return false;
  return FULL_ACCESS_SG_EMAILS.includes(email.trim().toLowerCase());
}

export const EDUCATOR_PORTRAITS = {
  maleSenior: resolveAssetUrl('/src/assets/images/avatar_educator_1_1795806204851.jpg'),
  femalePrincipal: resolveAssetUrl('/src/assets/images/avatar_educator_2_1795806205688.jpg'),
  maleProfessor: resolveAssetUrl('/src/assets/images/avatar_educator_3_1795806206440.jpg'),
};

export const IVORY_COAST_REGIONS: RegionGeoNode[] = [
  {
    code: 'ABJ',
    name: 'District Autonome d\'Abidjan',
    capital: 'Abidjan',
    departments: ['Cocody', 'Yopougon', 'Abobo', 'Plateau-Marcory', 'Koumassi-Port-Bouët'],
    sections: ['Section Abidjan-Cocody', 'Section Abidjan-Yopougon', 'Section Abidjan-Abobo', 'Section Abidjan-Sud'],
    coords3d: [1.35, 1.85],
  },
  {
    code: 'YAM',
    name: 'District Autonome de Yamoussoukro',
    capital: 'Yamoussoukro',
    departments: ['Yamoussoukro', 'Attiégouakro'],
    sections: ['Section Yamoussoukro-Centre'],
    coords3d: [0.05, 0.35],
  },
  {
    code: 'GBK',
    name: 'Gbêkê',
    capital: 'Bouaké',
    departments: ['Bouaké', 'Béoumi', 'Sakassou', 'Botro'],
    sections: ['Section Bouaké-Nord', 'Section Bouaké-Sud'],
    coords3d: [0.15, -0.65],
  },
  {
    code: 'SPD',
    name: 'San-Pédro',
    capital: 'San-Pédro',
    departments: ['San-Pédro', 'Tabou'],
    sections: ['Section San-Pédro Littoral'],
    coords3d: [-1.85, 2.05],
  },
  {
    code: 'POR',
    name: 'Poro',
    capital: 'Korhogo',
    departments: ['Korhogo', 'Sinématiali', 'Dikodougou'],
    sections: ['Section Korhogo-Savanes'],
    coords3d: [-0.25, -2.05],
  },
  {
    code: 'HSA',
    name: 'Haut-Sassandra',
    capital: 'Daloa',
    departments: ['Daloa', 'Issia', 'Vavoua'],
    sections: ['Section Daloa-Centre', 'Section Issia'],
    coords3d: [-1.15, 0.3],
  },
  {
    code: 'TON',
    name: 'Tonkpi',
    capital: 'Man',
    departments: ['Man', 'Danané', 'Biankouma'],
    sections: ['Section Man-Montagnes'],
    coords3d: [-2.2, -0.45],
  },
  {
    code: 'IND',
    name: 'Indénié-Djuablin',
    capital: 'Abengourou',
    departments: ['Abengourou', 'Agnibilékrou'],
    sections: ['Section Abengourou-Est'],
    coords3d: [1.95, 0.25],
  },
  {
    code: 'GOH',
    name: 'Gôh',
    capital: 'Gagnoa',
    departments: ['Gagnoa', 'Oumé'],
    sections: ['Section Gagnoa-Centre'],
    coords3d: [-0.55, 1.15],
  },
  {
    code: 'GON',
    name: 'Gontougo',
    capital: 'Bondoukou',
    departments: ['Bondoukou', 'Tanda'],
    sections: ['Section Bondoukou-Nord-Est'],
    coords3d: [2.15, -1.2],
  },
];

export function computeDefaultRegionCoords3d(index: number): [number, number] {
  const angle = (index * 2.39996) % (Math.PI * 2);
  const radius = Math.min(2.15, 0.75 + (index % 7) * 0.22);
  const x = Number((Math.cos(angle) * radius).toFixed(2));
  const z = Number((Math.sin(angle) * radius).toFixed(2));
  return [x, z];
}

export function sanitizeRegionsForFirestore(regions: RegionGeoNode[]): RegionGeoNode[] {
  const cleaned: RegionGeoNode[] = [];
  for (let i = 0; i < regions.length && i < 60; i++) {
    const r = regions[i];
    const name = (r.name || '').trim().slice(0, 80);
    if (name.length < 2) continue;
    const capital = ((r.capital || '').trim() || name).slice(0, 80);
    const rawCode = (r.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16);
    const code =
      rawCode.length >= 2
        ? rawCode
        : (
            name
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/[^a-zA-Z0-9]/g, '')
              .toUpperCase()
              .slice(0, 4) || `RG${i + 1}`
          ).padEnd(2, 'X');

    const departments = Array.from(
      new Set(
        (Array.isArray(r.departments) ? r.departments : [])
          .map((d) => String(d || '').trim().slice(0, 80))
          .filter((d) => d.length >= 2),
      ),
    ).slice(0, 40);
    if (departments.length === 0) departments.push(capital);

    const sections = Array.from(
      new Set(
        (Array.isArray(r.sections) ? r.sections : [])
          .map((s) => String(s || '').trim().slice(0, 80))
          .filter((s) => s.length >= 2),
      ),
    ).slice(0, 40);
    if (sections.length === 0) sections.push(`DRENA ${capital}`);

    const rawCoords = Array.isArray(r.coords3d) && r.coords3d.length === 2 ? r.coords3d : null;
    const cx =
      rawCoords && typeof rawCoords[0] === 'number' && Number.isFinite(rawCoords[0])
        ? Math.max(-2.5, Math.min(2.5, Number(rawCoords[0].toFixed(2))))
        : computeDefaultRegionCoords3d(i)[0];
    const cz =
      rawCoords && typeof rawCoords[1] === 'number' && Number.isFinite(rawCoords[1])
        ? Math.max(-2.4, Math.min(2.4, Number(rawCoords[1].toFixed(2))))
        : computeDefaultRegionCoords3d(i)[1];

    const node: RegionGeoNode = {
      code,
      name,
      capital: capital.length >= 2 ? capital : name,
      departments,
      sections,
      coords3d: [cx, cz],
    };

    if (typeof r.regionalOfficerName === 'string' && r.regionalOfficerName.trim()) {
      node.regionalOfficerName = r.regionalOfficerName.trim().slice(0, 120);
    }
    if (typeof r.regionalOfficerPhone === 'string' && r.regionalOfficerPhone.trim()) {
      node.regionalOfficerPhone = r.regionalOfficerPhone.trim().slice(0, 40);
    }
    if (typeof r.regionalOfficerUid === 'string' && r.regionalOfficerUid.trim()) {
      node.regionalOfficerUid = r.regionalOfficerUid.trim().slice(0, 128);
    }
    if (r.drenaOfficers && typeof r.drenaOfficers === 'object') {
      const cleanOfficers: Record<string, DrenaOfficerAssignment> = {};
      for (const sec of sections) {
        const entry = r.drenaOfficers[sec];
        if (entry && typeof entry.name === 'string' && entry.name.trim()) {
          const item: DrenaOfficerAssignment = {
            name: entry.name.trim().slice(0, 120),
          };
          if (typeof entry.phone === 'string' && entry.phone.trim()) {
            item.phone = entry.phone.trim().slice(0, 40);
          }
          if (typeof entry.uid === 'string' && entry.uid.trim()) {
            item.uid = entry.uid.trim().slice(0, 128);
          }
          cleanOfficers[sec] = item;
        }
      }
      if (Object.keys(cleanOfficers).length > 0) {
        node.drenaOfficers = cleanOfficers;
      }
    }

    cleaned.push(node);
  }
  return cleaned.length > 0 ? cleaned : IVORY_COAST_REGIONS;
}

export function resolveActiveRegions(regionsConfig?: RegionsConfig | null): RegionGeoNode[] {
  if (!regionsConfig || !Array.isArray(regionsConfig.regions) || regionsConfig.regions.length === 0) {
    return IVORY_COAST_REGIONS;
  }
  return sanitizeRegionsForFirestore(regionsConfig.regions);
}

export const PUBLIC_DEMO_VERIFICATION_CARDS = [
  {
    qrToken: 'QR-SYNAPE-CI-260115-14-00001',
    matricule: 'SYNAPE-CI-260115-14-00001',
    fullName: 'KOUASSI Konan Emmanuel',
    region: 'District Autonome d\'Abidjan',
    section: 'Section Abidjan-Cocody',
    establishment: 'Groupe Scolaire Les Lauréats de Cocody',
    functionTitle: 'Professeur de Mathématiques',
    photoUrl: EDUCATOR_PORTRAITS.maleSenior,
    memberStatus: 'actif' as const,
    cardStatus: 'distribuee' as const,
    issuedAt: '2026-01-15',
    expiresAt: '2029-01-15',
  },
  {
    qrToken: 'QR-SYNAPE-CI-260204-11-00002',
    matricule: 'SYNAPE-CI-260204-11-00002',
    fullName: 'TRAORÉ Aminata épse Diabaté',
    region: 'Gbêkê',
    section: 'Section Bouaké-Nord',
    establishment: 'Collège Privé La Renaissance de Bouaké',
    functionTitle: 'Directrice des Études',
    photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
    memberStatus: 'actif' as const,
    cardStatus: 'produite' as const,
    issuedAt: '2026-02-04',
    expiresAt: '2029-02-04',
  },
  {
    qrToken: 'QR-SYNAPE-CI-251112-18-00003',
    matricule: 'SYNAPE-CI-251112-18-00003',
    fullName: 'GNAGNE Akpa Jean-Marc',
    region: 'San-Pédro',
    section: 'Section San-Pédro Littoral',
    establishment: 'Lycée Technique Privé du Sud-Ouest',
    functionTitle: 'Enseignant de Sciences Physiques',
    photoUrl: EDUCATOR_PORTRAITS.maleProfessor,
    memberStatus: 'suspendu' as const,
    cardStatus: 'revoquee' as const,
    issuedAt: '2025-11-12',
    expiresAt: '2028-11-12',
  },
];
