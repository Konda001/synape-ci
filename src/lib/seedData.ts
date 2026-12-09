import {
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { buildCniLockKey } from './memberFirebaseHelpers';
import {
  EDUCATOR_PORTRAITS,
  IVORY_COAST_REGIONS,
  sanitizeRegionsForFirestore,
} from '../data/ivoryCoastRegions';
import { DEFAULT_SITE_SHOWCASE_CONFIG } from '../data/unionContent';
import { buildSequenceLockKey, extractMatriculeSequenceNumber } from '../types/synapeci';

export async function seedNationalRegistry(uid: string, actorName: string): Promise<void> {
  const safeActorName = actorName && actorName.trim().length >= 2 ? actorName.trim() : 'Administrateur National';
  const batch = writeBatch(db);

  // 1. Settings
  const settingsRef = doc(db, 'settings', 'national');
  batch.set(settingsRef, {
    id: 'national',
    unionName: "Syndicat National des Acteurs du Privé de l'Éducation de Côte d'Ivoire",
    acronym: 'SYNAPE-CI',
    headquarters: 'Cocody, Abidjan — Immeuble Éducation Privée',
    secretaryGeneral: 'YOBOUE Kouakou',
    stampModel: 'tampon_1',
    matriculePrefix: 'SYNAPE-CI',
    cardValidityYears: 3,
    annualDuesFcfa: 12000,
    cotisationsEnabled: true,
    strictDuplicateCheck: true,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  // 1b. Public Site Showcase Configuration
  batch.set(doc(db, 'site_config', 'showcase'), {
    ...DEFAULT_SITE_SHOWCASE_CONFIG,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  // 1c. National Regions & DRENA Directory
  batch.set(doc(db, 'regions_config', 'national'), {
    id: 'national',
    regions: sanitizeRegionsForFirestore(IVORY_COAST_REGIONS),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  // 2. Structures (Regions, Sections, Establishments)
  const structures = [
    {
      id: 'str-reg-abj',
      type: 'region',
      name: "District Autonome d'Abidjan",
      code: 'REG-ABJ',
      region: "District Autonome d'Abidjan",
      department: 'Abidjan',
      delegateName: 'KOUAMÉ N\'Guessan Patrick',
      delegateContact: '+225 07 08 42 11 09',
    },
    {
      id: 'str-reg-yam',
      type: 'region',
      name: 'District Autonome de Yamoussoukro',
      code: 'REG-YAM',
      region: 'District Autonome de Yamoussoukro',
      department: 'Yamoussoukro',
      delegateName: 'YAO Adjoua Mireille',
      delegateContact: '+225 05 44 19 20 88',
    },
    {
      id: 'str-reg-gbk',
      type: 'region',
      name: 'Gbêkê (Bouaké)',
      code: 'REG-GBK',
      region: 'Gbêkê',
      department: 'Bouaké',
      delegateName: 'KONÉ Mamadou',
      delegateContact: '+225 01 40 99 12 45',
    },
    {
      id: 'str-reg-spd',
      type: 'region',
      name: 'San-Pédro',
      code: 'REG-SPD',
      region: 'San-Pédro',
      department: 'San-Pédro',
      delegateName: 'ZADI Béatrice',
      delegateContact: '+225 07 58 21 34 76',
    },
    {
      id: 'str-reg-por',
      type: 'region',
      name: 'Poro (Korhogo)',
      code: 'REG-POR',
      region: 'Poro',
      department: 'Korhogo',
      delegateName: 'COULIBALY Seydou',
      delegateContact: '+225 05 77 32 10 19',
    },
    {
      id: 'str-sec-cocody',
      type: 'section',
      name: 'Section Abidjan-Cocody',
      code: 'SEC-ABJ-01',
      region: "District Autonome d'Abidjan",
      department: 'Cocody',
      delegateName: 'KOUASSI Konan Emmanuel',
      delegateContact: '+225 07 09 11 22 33',
    },
    {
      id: 'str-sec-yopougon',
      type: 'section',
      name: 'Section Abidjan-Yopougon',
      code: 'SEC-ABJ-02',
      region: "District Autonome d'Abidjan",
      department: 'Yopougon',
      delegateName: 'DOUMBIA Fatoumata',
      delegateContact: '+225 07 49 65 21 10',
    },
    {
      id: 'str-etab-laureats',
      type: 'etablissement',
      name: 'Groupe Scolaire Les Lauréats de Cocody',
      code: 'ETB-ABJ-104',
      region: "District Autonome d'Abidjan",
      department: 'Cocody',
      delegateName: 'M. BÉDIÉ Arsène',
      delegateContact: '+225 27 22 44 10 20',
    },
    {
      id: 'str-etab-renaissance',
      type: 'etablissement',
      name: 'Collège Privé La Renaissance de Bouaké',
      code: 'ETB-GBK-208',
      region: 'Gbêkê',
      department: 'Bouaké',
      delegateName: 'Mme TRAORÉ Aminata',
      delegateContact: '+225 27 31 63 88 14',
    },
  ];

  for (const s of structures) {
    batch.set(doc(db, 'structures', s.id), {
      ...s,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Members + Public Card Verifications
  const members = [
    {
      id: 'mem-syn-000101',
      matricule: 'SYNAPE-CI-14-00001',
      firstName: 'Konan Emmanuel',
      lastName: 'KOUASSI',
      gender: 'M',
      dateOfBirth: '1984-05-14',
      cniNumber: 'CI01840514992',
      phone: '+225 07 09 11 22 33',
      email: 'k.kouassi@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.maleSenior,
      region: "District Autonome d'Abidjan",
      department: 'Cocody',
      section: 'Section Abidjan-Cocody',
      establishment: 'Groupe Scolaire Les Lauréats de Cocody',
      functionTitle: 'Professeur de Mathématiques',
      teachingStartDate: '2014-10-01',
      staffCategory: 'Enseignant du secondaire',
      status: 'actif',
      cardStatus: 'distribuee',
      qrToken: 'QR-SYNAPE-CI-14-00001',
    },
    {
      id: 'mem-syn-000102',
      matricule: 'SYNAPE-CI-11-00002',
      firstName: 'Aminata épse Diabaté',
      lastName: 'TRAORÉ',
      gender: 'F',
      dateOfBirth: '1981-09-22',
      cniNumber: 'CI01810922441',
      phone: '+225 05 42 78 90 12',
      email: 'a.traore@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
      region: 'Gbêkê',
      department: 'Bouaké',
      section: 'Section Bouaké-Nord',
      establishment: 'Collège Privé La Renaissance de Bouaké',
      functionTitle: 'Directrice des Études',
      teachingStartDate: '2011-09-15',
      staffCategory: 'Directeur / Fondateur',
      status: 'actif',
      cardStatus: 'produite',
      qrToken: 'QR-SYNAPE-CI-11-00002',
    },
    {
      id: 'mem-syn-000103',
      matricule: 'SYNAPE-CI-18-00003',
      firstName: 'Akpa Jean-Marc',
      lastName: 'GNAGNE',
      gender: 'M',
      dateOfBirth: '1988-02-08',
      cniNumber: 'CI01880208773',
      phone: '+225 01 51 23 44 90',
      email: 'jm.gnagne@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.maleProfessor,
      region: 'San-Pédro',
      department: 'San-Pédro',
      section: 'Section San-Pédro Littoral',
      establishment: 'Lycée Technique Privé du Sud-Ouest',
      functionTitle: 'Enseignant de Sciences Physiques',
      teachingStartDate: '2018-01-10',
      staffCategory: 'Enseignant du secondaire',
      status: 'suspendu',
      cardStatus: 'revoquee',
      qrToken: 'QR-SYNAPE-CI-18-00003',
    },
    {
      id: 'mem-syn-000104',
      matricule: 'SYNAPE-CI-16-00004',
      firstName: 'Ahou Clarisse',
      lastName: 'N\'DRI',
      gender: 'F',
      dateOfBirth: '1990-11-30',
      cniNumber: 'CI01901130315',
      phone: '+225 07 79 33 15 04',
      email: 'c.ndri@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
      region: 'District Autonome de Yamoussoukro',
      department: 'Yamoussoukro',
      section: 'Section Yamoussoukro-Centre',
      establishment: 'École Primaire Privée Les Étoiles du Lac',
      functionTitle: 'Institutrice Principale',
      teachingStartDate: '2016-09-20',
      staffCategory: 'Instituteur / Primaire',
      status: 'actif',
      cardStatus: 'a_produire',
      qrToken: 'QR-SYNAPE-CI-16-00004',
    },
    {
      id: 'mem-syn-000105',
      matricule: 'SYNAPE-CI-13-00005',
      firstName: 'Souleymane',
      lastName: 'BAKAYOKO',
      gender: 'M',
      dateOfBirth: '1986-04-19',
      cniNumber: 'CI01860419652',
      phone: '+225 05 04 88 21 67',
      email: 's.bakayoko@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.maleSenior,
      region: 'Poro',
      department: 'Korhogo',
      section: 'Section Korhogo-Savanes',
      establishment: 'Institut Privé du Nord Korhogo',
      functionTitle: 'Économe Principal',
      teachingStartDate: '2013-10-05',
      staffCategory: 'Personnel administratif',
      status: 'actif',
      cardStatus: 'distribuee',
      qrToken: 'QR-SYNAPE-CI-13-00005',
    },
    {
      id: 'mem-syn-000106',
      matricule: 'SYNAPE-CI-19-00006',
      firstName: 'Bénédicte',
      lastName: 'GBAGUIDI',
      gender: 'F',
      dateOfBirth: '1993-07-12',
      cniNumber: 'CI01930712804',
      phone: '+225 07 14 90 55 11',
      email: 'b.gbaguidi@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
      region: 'Haut-Sassandra',
      department: 'Daloa',
      section: 'Section Daloa-Centre',
      establishment: 'Complexe Éducatif Les Palmiers de Daloa',
      functionTitle: 'Éducatrice Préscolaire',
      teachingStartDate: '2019-09-16',
      staffCategory: 'Educateur / Préscolaire',
      status: 'actif',
      cardStatus: 'produite',
      qrToken: 'QR-SYNAPE-CI-19-00006',
    },
    {
      id: 'mem-syn-pending-01',
      matricule: 'SYNAPE-CI-20-00007',
      firstName: 'Gérard Kouadio',
      lastName: 'ASSI',
      gender: 'M',
      dateOfBirth: '1992-03-17',
      cniNumber: 'CI01920317508',
      phone: '+225 07 66 20 84 19',
      email: 'g.assi@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.maleProfessor,
      region: "District Autonome d'Abidjan",
      department: 'Yopougon',
      section: 'Section Abidjan-Yopougon',
      establishment: 'Collège Moderne Privé Fraternité Yopougon',
      functionTitle: 'Professeur d\'Histoire-Géographie',
      teachingStartDate: '2020-09-15',
      staffCategory: 'Enseignant du secondaire',
      status: 'en_attente',
      cardStatus: 'non_emise',
      qrToken: '',
    },
    {
      id: 'mem-syn-pending-02',
      matricule: 'SYNAPE-CI-15-00008',
      firstName: 'Mariam',
      lastName: 'OUATTARA',
      gender: 'F',
      dateOfBirth: '1989-12-05',
      cniNumber: 'CI01891205219',
      phone: '+225 05 91 34 77 02',
      email: 'm.ouattara@synape-ci.org',
      photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
      region: 'Indénié-Djuablin',
      department: 'Abengourou',
      section: 'Section Abengourou-Est',
      establishment: 'Groupe Scolaire Saint-Michel d\'Abengourou',
      functionTitle: 'Fondatrice d\'Établissement',
      teachingStartDate: '2015-10-01',
      staffCategory: 'Directeur / Fondateur',
      status: 'en_attente',
      cardStatus: 'non_emise',
      qrToken: '',
    },
  ];

  for (const m of members) {
    batch.set(doc(db, 'members', m.id), {
      ...m,
      cardTemplate: 'modele_1',
      cardRequested: m.cardStatus === 'a_produire',
      createdBy: uid,
      authorizedUids: [uid],
      validatedBy: m.status !== 'en_attente' ? safeActorName : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const cniKey = buildCniLockKey(m.cniNumber);
    if (cniKey) {
      batch.set(doc(db, 'cni_locks', cniKey), {
        cniKey,
        ownerUid: uid,
        memberId: m.id,
        createdAt: serverTimestamp(),
      });
    }

    const seqNum = extractMatriculeSequenceNumber(m.matricule);
    const seqKey = buildSequenceLockKey(seqNum);
    if (seqKey && seqNum) {
      batch.set(doc(db, 'sequence_locks', seqKey), {
        seqKey,
        sequenceNumber: seqNum,
        memberId: m.id,
        ownerUid: uid,
        createdAt: serverTimestamp(),
      });
    }

    if (m.qrToken && m.matricule) {
      batch.set(doc(db, 'card_verifications', m.qrToken), {
        qrToken: m.qrToken,
        matricule: m.matricule,
        fullName: `${m.lastName} ${m.firstName}`,
        region: m.region,
        section: m.section,
        establishment: m.establishment,
        functionTitle: m.functionTitle,
        photoUrl: m.photoUrl,
        memberStatus: m.status,
        cardStatus: m.cardStatus,
        cardTemplate: 'modele_1',
        ownerUid: uid,
        issuedAt: '2026-01-15',
        expiresAt: '2029-01-15',
        updatedAt: serverTimestamp(),
      });
    }
  }

  // 3b. Initial Officer Routing, Live Public Counter & Sample Card Request
  batch.set(doc(db, 'public_stats', 'member_counter'), {
    id: 'member_counter',
    registeredCount: members.length,
    issuedCount: 6,
    lastSequence: members.length,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'officer_routing', 'national'), {
    id: 'national',
    scopeType: 'national',
    region: 'National',
    uids: [uid],
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'officer_routing', 'card_operators'), {
    id: 'card_operators',
    scopeType: 'card_operators',
    region: 'National',
    uids: [],
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'card_requests', 'req-card-init-01'), {
    id: 'req-card-init-01',
    memberId: 'mem-syn-000104',
    matricule: 'SYNAPE-CI-16-00004',
    fullName: "N'DRI Ahou Clarisse",
    region: 'District Autonome de Yamoussoukro',
    section: 'Section Yamoussoukro-Centre',
    establishment: 'École Primaire Privée Les Étoiles du Lac',
    functionTitle: 'Institutrice Principale',
    photoUrl: EDUCATOR_PORTRAITS.femalePrincipal,
    cardTemplate: 'modele_1',
    requestType: 'premiere_carte',
    status: 'en_attente',
    notes: 'Demande initiale de carte officielle SYNAPE-CI Modèle 1 Institutionnel.',
    rejectionReason: '',
    requestedBy: uid,
    authorizedUids: [uid],
    processedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. Cotisations
  const cotisations = [
    {
      id: 'cot-2026-001',
      memberId: 'mem-syn-000101',
      memberMatricule: 'SYNAPE-CI-14-00001',
      memberName: 'KOUASSI Konan Emmanuel',
      region: "District Autonome d'Abidjan",
      section: 'Section Abidjan-Cocody',
      period: 'Année 2026',
      amountFcfa: 12000,
      paymentMethod: 'Orange Money',
      reference: 'OM-CI-260115-8821',
      status: 'paye',
    },
    {
      id: 'cot-2026-002',
      memberId: 'mem-syn-000102',
      memberMatricule: 'SYNAPE-CI-11-00002',
      memberName: 'TRAORÉ Aminata épse Diabaté',
      region: 'Gbêkê',
      section: 'Section Bouaké-Nord',
      period: 'Année 2026',
      amountFcfa: 12000,
      paymentMethod: 'Wave',
      reference: 'WV-CI-260204-4190',
      status: 'paye',
    },
    {
      id: 'cot-2026-003',
      memberId: 'mem-syn-000104',
      memberMatricule: 'SYNAPE-CI-16-00004',
      memberName: "N'DRI Ahou Clarisse",
      region: 'District Autonome de Yamoussoukro',
      section: 'Section Yamoussoukro-Centre',
      period: 'Année 2026',
      amountFcfa: 6000,
      paymentMethod: 'MTN MoMo',
      reference: 'MOMO-CI-260311-1102',
      status: 'partiel',
    },
    {
      id: 'cot-2026-004',
      memberId: 'mem-syn-000105',
      memberMatricule: 'SYNAPE-CI-13-00005',
      memberName: 'BAKAYOKO Souleymane',
      region: 'Poro',
      section: 'Section Korhogo-Savanes',
      period: 'Année 2026',
      amountFcfa: 12000,
      paymentMethod: 'Espèces Section',
      reference: 'REC-POR-2026-044',
      status: 'paye',
    },
  ];

  for (const c of cotisations) {
    batch.set(doc(db, 'cotisations', c.id), {
      ...c,
      recordedBy: uid,
      authorizedUids: [uid],
      createdAt: serverTimestamp(),
    });
  }

  // 5. Initial Audit Log
  batch.set(doc(db, 'audit_logs', 'log-init-national'), {
    id: 'log-init-national',
    action: 'INITIALISATION_REGISTRE',
    targetType: 'parametre',
    targetId: 'national',
    summary: 'Initialisation du registre numérique national SYNAPE-CI DIGITAL et des structures régionales.',
    actorUid: uid,
    actorName: safeActorName,
    actorRole: 'super_admin',
    region: 'National',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}
