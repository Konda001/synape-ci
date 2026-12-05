import { RegionGeoNode } from '../types/synapeci';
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

export const PUBLIC_DEMO_VERIFICATION_CARDS = [
  {
    qrToken: 'QR-SYNAPE-CI-260115-00101-2014',
    matricule: 'SYNAPE-CI-260115-00101-2014',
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
    qrToken: 'QR-SYNAPE-CI-260204-00102-2011',
    matricule: 'SYNAPE-CI-260204-00102-2011',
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
    qrToken: 'QR-SYNAPE-CI-251112-00103-2018',
    matricule: 'SYNAPE-CI-251112-00103-2018',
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
