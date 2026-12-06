import { NavSectionId, SiteShowcaseConfig, StaffCategory } from '../types/synapeci';

export interface InstitutionalContact {
  phone: string;
  email: string;
  website: string;
  headquarters: string;
  motto: string;
}

export const SYNAPECI_INSTITUTIONAL_CONTACT: InstitutionalContact = {
  phone: '07 52 52 52 52',
  email: 'contact@synape-ci.org',
  website: 'www.synape-ci.org',
  headquarters: 'Cocody, Abidjan — République de Côte d\'Ivoire',
  motto: 'Défense · Dignité · Solidarité',
};

export const SHOWCASE_IMAGE_PRESETS = [
  {
    label: 'Équipe pédagogique (16:9)',
    url: '/src/assets/images/hero_education_ivory_coast_1795820936976.jpg',
  },
  {
    label: 'Assemblée nationale des délégués',
    url: '/src/assets/images/gallery_assembly_synapeci_1795820936596.jpg',
  },
  {
    label: 'Enseignement secondaire en classe',
    url: '/src/assets/images/gallery_classroom_science_1795820937971.jpg',
  },
  {
    label: 'Direction et administration scolaire',
    url: '/src/assets/images/gallery_admin_leadership_1795820937468.jpg',
  },
];

export const DEFAULT_SITE_SHOWCASE_CONFIG: Omit<SiteShowcaseConfig, 'updatedBy' | 'updatedAt'> = {
  id: 'showcase',
  heroTitle: "La maison numérique des acteurs du privé de l'éducation de Côte d'Ivoire",
  heroSubtitle:
    "Découvrez les missions du SYNAPE-CI, déposez votre demande d'adhésion en ligne, vérifiez instantanément l'authenticité d'une carte par QR Code et accédez à la plateforme syndicale centralisée SYNAPE-CI DIGITAL.",
  heroBannerUrl: '/src/assets/images/hero_education_ivory_coast_1795820936976.jpg',
  heroBannerCaption:
    "Concertation des enseignants et cadres pédagogiques du privé pour la valorisation de la profession en Côte d'Ivoire.",
  galleryTitle: "La vie du syndicat et nos établissements en images",
  gallerySubtitle:
    'Actions de terrain, assemblées régionales et engagement quotidien dans les établissements privés sur toute l’étendue du territoire.',
  galleryImage1Url: '/src/assets/images/gallery_assembly_synapeci_1795820936596.jpg',
  galleryImage1Title: 'Assemblée nationale des délégués',
  galleryImage1Caption:
    'Coordination des secrétaires de section et délégués régionaux autour des priorités sociales et juridiques.',
  galleryImage2Url: '/src/assets/images/gallery_classroom_science_1795820937971.jpg',
  galleryImage2Title: 'Excellence pédagogique en classe',
  galleryImage2Caption:
    'Accompagnement des enseignants du secondaire, du primaire et du préscolaire dans tout le réseau privé.',
  galleryImage3Url: '/src/assets/images/gallery_admin_leadership_1795820937468.jpg',
  galleryImage3Title: 'Gouvernance & encadrement scolaire',
  galleryImage3Caption:
    'Appui réglementaire et médiation auprès des directions d’établissements et du personnel administratif.',
  announcementText:
    'Campagne nationale 2026 d’identification numérique et de renouvellement des cartes officielles CR80 ouverte dans toutes les sections.',
  contactPhone: '07 52 52 52 52',
  contactEmail: 'contact@synape-ci.org',
  contactWebsite: 'www.synape-ci.org',
};

export const SMS_TEMPLATES = [
  {
    id: 'ag',
    title: 'Convocation Assemblée Générale',
    body: 'SYNAPE-CI : Cher(e) adhérent(e), le Secrétariat Général National vous convie à l’Assemblée Générale nationale ce samedi à 09h. Munissez-vous de votre carte de membre.',
  },
  {
    id: 'cotisation',
    title: 'Rappel cotisation annuelle',
    body: 'SYNAPE-CI : Rappel amical de règlement de la cotisation syndicale annuelle (12 000 FCFA) auprès de votre section ou via Mobile Money. Défense · Dignité · Solidarité.',
  },
  {
    id: 'carte',
    title: 'Disponibilité carte de membre',
    body: 'SYNAPE-CI : Votre carte officielle de membre CR80 avec QR Code est disponible auprès de votre délégué régional. Présentez votre CNI pour le retrait.',
  },
];

export interface MissionPillar {
  index: string;
  title: string;
  summary: string;
  outcome: string;
}

export const SYNAPECI_MISSIONS: MissionPillar[] = [
  {
    index: '01',
    title: 'Assistance et Protection des membres',
    summary:
      'Accompagnement individuel et collectif de tout personnel privé de l’éducation nationale face aux litiges professionnels et administratifs.',
    outcome: 'Dossier syndical suivi du niveau section jusqu’au Bureau Exécutif National.',
  },
  {
    index: '02',
    title: 'Information et Représentation nationale',
    summary:
      'Porte-voix officiel auprès des ministères de tutelle, des DRENA et des fondateurs d’établissements privés sur l’ensemble du territoire.',
    outcome: 'Présence structurée dans les districts autonomes et régions de Côte d’Ivoire.',
  },
  {
    index: '03',
    title: 'Soutien juridique en cas de besoin',
    summary:
      'Appui réglementaire, médiation contractuelle et orientation juridique réservés aux adhérents à jour identifiés par leur carte officielle.',
    outcome: 'Vérification instantanée du statut actif par matricule permanent et QR Code.',
  },
  {
    index: '04',
    title: 'Identification numérique et traçabilité',
    summary:
      'Unification des adhésions dans un registre centralisé anti-doublon produisant des cartes CR80 officielles après contrôle strict.',
    outcome: '1 membre = 1 dossier numérique unique = 1 identifiant permanent.',
  },
];

export const ENROLLMENT_STEPS = [
  {
    step: '01',
    title: 'Dépôt du dossier numérique',
    description:
      'Le candidat ou le délégué saisit l’état civil, le numéro CNI, l’établissement privé et la région d’exercice.',
  },
  {
    step: '02',
    title: 'Contrôle anti-doublon et validation',
    description:
      'Les responsables vérifient l’unicité CNI/téléphone/email et valident la conformité. Aucune carte n’est émise avant cette étape.',
  },
  {
    step: '03',
    title: 'Attribution du matricule permanent',
    description:
      'Le système génère un identifiant national unique (SYNAPE-CI-AAMMJJ-AA-XXXXX) et un jeton cryptographique QR.',
  },
  {
    step: '04',
    title: 'Édition CR80 et contrôle terrain',
    description:
      'La carte officielle (Modèle 1 Institutionnel) est imprimée et vérifiable instantanément par scan QR Code.',
  },
];

export const STAFF_CATEGORIES_INFO: {
  category: StaffCategory;
  scope: string;
}[] = [
  {
    category: 'Enseignant du secondaire',
    scope: 'Collèges et lycées privés d’enseignement général et technique',
  },
  {
    category: 'Instituteur / Primaire',
    scope: 'Écoles primaires privées laïques et confessionnelles',
  },
  {
    category: 'Educateur / Préscolaire',
    scope: 'Maternelles, jardins d’enfants et centres de petite enfance',
  },
  {
    category: 'Directeur / Fondateur',
    scope: 'Chefs d’établissement, directeurs des études et promoteurs',
  },
  {
    category: 'Personnel administratif',
    scope: 'Économes, surveillants généraux, secrétaires et intendants',
  },
];

export const PLATFORM_MODULES_OVERVIEW: {
  id: NavSectionId;
  title: string;
  subtitle: string;
  purpose: string;
}[] = [
  {
    id: 'dashboard',
    title: 'Tableau de bord',
    subtitle: 'Vue nationale',
    purpose: 'Effectifs consolidés, carte 3D de Côte d’Ivoire et journal en temps réel.',
  },
  {
    id: 'membres',
    title: 'Membres',
    subtitle: 'Base nationale',
    purpose: 'Registre unique filtrable par région, statut actif/suspendu/radié et dossier 3D.',
  },
  {
    id: 'inscriptions',
    title: 'Inscriptions',
    subtitle: 'Demandes et validations',
    purpose: 'Enrôlement contrôlé, détection des doublons et attribution du matricule.',
  },
  {
    id: 'cartes',
    title: 'Cartes',
    subtitle: 'Création et impression',
    purpose: 'Atelier 3D officiel recto-verso (Modèle 1 Institutionnel) et impression CR80.',
  },
  {
    id: 'verification',
    title: 'Vérification',
    subtitle: 'Contrôle QR Code',
    purpose: 'Scan caméra, import d’image QR ou recherche par matricule SYNAPE-CI.',
  },
  {
    id: 'structures',
    title: 'Structures',
    subtitle: 'Régions et sections',
    purpose: 'Maillage des délégations régionales, sections et établissements privés.',
  },
  {
    id: 'cotisations',
    title: 'Cotisations',
    subtitle: 'Suivi financier',
    purpose: 'Encaissements Mobile Money, virements, reçus de section et soldes annuels.',
  },
  {
    id: 'statistiques',
    title: 'Statistiques',
    subtitle: 'Rapports et analyses',
    purpose: 'Répartition territoriale, corps de métier et export CSV décisionnel.',
  },
  {
    id: 'utilisateurs',
    title: 'Utilisateurs',
    subtitle: 'Rôles et permissions',
    purpose: 'Habilitations RBAC cloisonnées et journal d’audit immuable.',
  },
  {
    id: 'parametres',
    title: 'Paramètres',
    subtitle: 'Configuration',
    purpose: 'Édition du site vitrine, communication SMS aux membres et barème national.',
  },
];
