import React, { useId } from 'react';
import { OFFICIAL_SG_DEFAULT_NAME, resolveSecretaryGeneralName, resolveStampModel, StampModelId } from '../../types/synapeci';

export interface StampModelMeta {
  id: StampModelId;
  name: string;
  styleLabel: string;
  description: string;
  inkColor: string;
  badgeBg: string;
}

export const STAMP_MODELS_META: StampModelMeta[] = [
  {
    id: 'tampon_1',
    name: 'Modèle 1 · Sceau Circulaire Émeraude',
    styleLabel: 'Double anneau officiel',
    description: 'Cachet rond syndical traditionnel à double filets perlés et étoiles de la République.',
    inkColor: '#0E7C3A',
    badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    id: 'tampon_2',
    name: 'Modèle 2 · Cachet Ovale Bicolore',
    styleLabel: 'Vert & Orange National',
    description: 'Sceau ovale administratif bicolore avec ruban central du Secrétariat Général.',
    inkColor: '#0B6E34',
    badgeBg: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    id: 'tampon_3',
    name: 'Modèle 3 · Sceau Octogonal & Blason',
    styleLabel: 'Encre Bleu Royal',
    description: 'Cachet géométrique octogonal haute sécurité avec écusson et livre ouvert.',
    inkColor: '#1E3A8A',
    badgeBg: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  {
    id: 'tampon_4',
    name: 'Modèle 4 · Tampon Rectangulaire « Visé »',
    styleLabel: 'Cadre Exécutif',
    description: 'Griffe rectangulaire à double bordure chanfreinée portant mention Visé & Approuvé.',
    inkColor: '#065F2C',
    badgeBg: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  {
    id: 'tampon_5',
    name: 'Modèle 5 · Grand Sceau Rosette Prestige',
    styleLabel: 'Rosette Guillochée',
    description: 'Sceau cérémoniel dentelé 24 pointes à encre institutionnelle sombre et or-orange.',
    inkColor: '#111827',
    badgeBg: 'bg-slate-100 text-slate-800 border-slate-300',
  },
];

interface SgSignatureSvgProps {
  name?: string;
  className?: string;
}

/**
 * Calligraphic fountain-pen signature of the Secrétaire Général National (YOBOUE Kouakou).
 */
export const SgSignatureSvg: React.FC<SgSignatureSvgProps> = ({
  name,
  className = 'w-28 h-10',
}) => {
  const displayName = resolveSecretaryGeneralName(name);
  return (
    <svg
      viewBox="0 0 220 74"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Signature du Secrétaire Général National ${displayName}`}
    >
      {/* Initiale calligraphique Y avec boucle descendante et liaison "oboue" */}
      <path
        d="M16 25 C21 12, 31 12, 32 28 C33 40, 44 16, 48 15 C46 34, 38 66, 26 67 C18 68, 22 51, 38 42 C52 34, 58 29, 63 29 C67 29, 64 38, 60 37 C58 36, 63 27, 70 28 C75 29, 75 18, 76 14 C77 20, 74 36, 78 37 C83 38, 86 28, 91 29 C95 30, 94 37, 90 36 C88 35, 93 28, 98 30 C100 33, 98 37, 102 36 C106 35, 108 28, 111 29 C114 30, 112 37, 117 36 C121 35, 125 27, 127 29 C129 31, 125 36, 130 35 C135 34, 140 27, 143 26"
        stroke="#0F2952"
        strokeWidth="2.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Prénom "Kouakou" en écriture cursive fluide */}
      <path
        d="M148 13 C147 23, 144 33, 143 39 M159 14 C153 20, 147 25, 145 27 C150 28, 155 34, 160 35 C164 36, 168 28, 172 29 C175 30, 173 36, 170 35 C169 34, 173 28, 178 30 C180 34, 182 36, 186 30 C189 28, 193 33, 196 31 C200 28, 203 24, 209 22"
        stroke="#0F2952"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Paraphe exécutif soulignant la signature */}
      <path
        d="M28 52 C68 45, 135 42, 198 44 C170 48, 116 53, 88 57"
        stroke="#0F2952"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.88"
      />
      {/* Accent calligraphique final */}
      <path
        d="M126 19 C130 16, 134 15, 137 15"
        stroke="#0F2952"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
};

interface OfficialStampSvgProps {
  model?: StampModelId | string;
  secretaryName?: string;
  className?: string;
}

function buildScallopedCirclePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
): string {
  const cmds: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    cmds.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

/**
 * Renders one of the 5 official SYNAPE-CI stamps in crisp vector SVG.
 */
export const OfficialStampSvg: React.FC<OfficialStampSvgProps> = ({
  model,
  secretaryName,
  className = 'w-20 h-20',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const resolved = resolveStampModel(model);
  const sgDisplay = resolveSecretaryGeneralName(secretaryName || OFFICIAL_SG_DEFAULT_NAME);

  if (resolved === 'tampon_2') {
    // Modèle 2 : Cachet Ovale Bicolore Vert & Orange
    return (
      <svg
        viewBox="0 0 150 100"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Cachet officiel Ovale Bicolore SYNAPE-CI"
      >
        <defs>
          <path id={`t2-top-${uid}`} d="M 22,50 A 53,32 0 0,1 128,50" />
          <path id={`t2-bot-${uid}`} d="M 24,52 A 51,31 0 0,0 126,52" />
        </defs>
        <ellipse cx="75" cy="50" rx="70" ry="44" fill="none" stroke="#0B6E34" strokeWidth="2.8" />
        <ellipse
          cx="75"
          cy="50"
          rx="65"
          ry="39.5"
          fill="none"
          stroke="#0B6E34"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
        <ellipse cx="75" cy="50" rx="46" ry="23" fill="none" stroke="#DF5200" strokeWidth="1.6" />

        <text
          fill="#0B6E34"
          fontSize="8.4"
          fontWeight="800"
          letterSpacing="1.1"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t2-top-${uid}`} startOffset="50%" textAnchor="middle">
            SYNAPE-CI · CÔTE D&apos;IVOIRE
          </textPath>
        </text>

        <text
          fill="#0B6E34"
          fontSize="7.4"
          fontWeight="800"
          letterSpacing="0.9"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t2-bot-${uid}`} startOffset="50%" textAnchor="middle">
            CERTIFIÉ CONFORME
          </textPath>
        </text>

        <rect x="33" y="40" width="84" height="20" rx="4" fill="#FFF7ED" fillOpacity="0.45" stroke="#DF5200" strokeWidth="1.2" />
        <text
          x="75"
          y="49"
          textAnchor="middle"
          fill="#DF5200"
          fontSize="7.5"
          fontWeight="900"
          letterSpacing="0.8"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SG NATIONAL
        </text>
        <text
          x="75"
          y="57.5"
          textAnchor="middle"
          fill="#0B6E34"
          fontSize="6.4"
          fontWeight="800"
          letterSpacing="0.5"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ ABIDJAN ★
        </text>
      </svg>
    );
  }

  if (resolved === 'tampon_3') {
    // Modèle 3 : Sceau Octogonal & Blason Bleu Royal
    return (
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Sceau officiel Octogonal Bleu Royal SYNAPE-CI"
      >
        <defs>
          <path id={`t3-top-${uid}`} d="M 22,60 A 38,38 0 0,1 98,60" />
          <path id={`t3-bot-${uid}`} d="M 20,62 A 40,40 0 0,0 100,62" />
        </defs>
        <polygon
          points="42,8 78,8 112,42 112,78 78,112 42,112 8,78 8,42"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <polygon
          points="44,13 76,13 107,44 107,76 76,107 44,107 13,76 13,44"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="60" r="27" fill="none" stroke="#1E3A8A" strokeWidth="1.4" strokeDasharray="2 2" />

        <text
          fill="#1E3A8A"
          fontSize="7.4"
          fontWeight="800"
          letterSpacing="0.7"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t3-top-${uid}`} startOffset="50%" textAnchor="middle">
            RÉP. CÔTE D&apos;IVOIRE
          </textPath>
        </text>
        <text
          fill="#1E3A8A"
          fontSize="7.3"
          fontWeight="800"
          letterSpacing="0.7"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t3-bot-${uid}`} startOffset="50%" textAnchor="middle">
            SECRÉTAIRE GÉNÉRAL
          </textPath>
        </text>

        {/* Blason central */}
        <path
          d="M46 43 H74 V60 C74 71, 60 79, 60 79 C60 79, 46 71, 46 60 Z"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="1.7"
        />
        <text
          x="60"
          y="55"
          textAnchor="middle"
          fill="#1E3A8A"
          fontSize="7.5"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE
        </text>
        <text
          x="60"
          y="65"
          textAnchor="middle"
          fill="#1E3A8A"
          fontSize="6.8"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ CI ★
        </text>
      </svg>
    );
  }

  if (resolved === 'tampon_4') {
    // Modèle 4 : Tampon Rectangulaire Exécutif « Visé & Approuvé »
    return (
      <svg
        viewBox="0 0 156 92"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Tampon Rectangulaire Visé et Approuvé SYNAPE-CI"
      >
        <rect
          x="5"
          y="5"
          width="146"
          height="82"
          rx="8"
          fill="none"
          stroke="#065F2C"
          strokeWidth="2.8"
        />
        <rect
          x="10"
          y="10"
          width="136"
          height="72"
          rx="5"
          fill="none"
          stroke="#065F2C"
          strokeWidth="1.2"
        />
        <line x1="14" y1="29" x2="142" y2="29" stroke="#065F2C" strokeWidth="1.2" />
        <line x1="14" y1="62" x2="142" y2="62" stroke="#065F2C" strokeWidth="1.2" />

        <text
          x="78"
          y="23"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="8.2"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE-CI · DIRECTION NATIONALE
        </text>

        <text
          x="78"
          y="48"
          textAnchor="middle"
          fill="#DF5200"
          fontSize="11.5"
          fontWeight="900"
          letterSpacing="1"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          VISÉ &amp; APPROUVÉ
        </text>
        <text
          x="78"
          y="57.5"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="6.6"
          fontWeight="700"
          letterSpacing="0.7"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SECRÉTARIAT GÉNÉRAL NATIONAL
        </text>

        <text
          x="78"
          y="75"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="7.4"
          fontWeight="800"
          letterSpacing="0.5"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ {sgDisplay.toUpperCase().slice(0, 22)} ★
        </text>
      </svg>
    );
  }

  if (resolved === 'tampon_5') {
    // Modèle 5 : Grand Sceau Rosette Prestige 24 pointes
    const rosettePath = buildScallopedCirclePath(60, 60, 54, 48, 24);
    return (
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Grand Sceau Rosette Prestige SYNAPE-CI"
      >
        <defs>
          <path id={`t5-top-${uid}`} d="M 20,60 A 40,40 0 0,1 100,60" />
          <path id={`t5-bot-${uid}`} d="M 19,62 A 41,41 0 0,0 101,62" />
        </defs>
        <path d={rosettePath} fill="none" stroke="#111827" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="60" cy="60" r="45" fill="none" stroke="#D94E00" strokeWidth="1.6" />
        <circle cx="60" cy="60" r="28" fill="none" stroke="#111827" strokeWidth="1.8" />
        <circle
          cx="60"
          cy="60"
          r="24.5"
          fill="none"
          stroke="#0E7C3A"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        <text
          fill="#111827"
          fontSize="7.3"
          fontWeight="900"
          letterSpacing="0.9"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t5-top-${uid}`} startOffset="50%" textAnchor="middle">
            SYNAPE-CI · UNION NATIONALE
          </textPath>
        </text>
        <text
          fill="#111827"
          fontSize="7.1"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t5-bot-${uid}`} startOffset="50%" textAnchor="middle">
            SECRÉTAIRE GÉNÉRAL
          </textPath>
        </text>

        <text
          x="60"
          y="53"
          textAnchor="middle"
          fill="#D94E00"
          fontSize="8.5"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ ★ ★
        </text>
        <text
          x="60"
          y="64"
          textAnchor="middle"
          fill="#111827"
          fontSize="8.2"
          fontWeight="900"
          letterSpacing="0.6"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SCEAU SG
        </text>
        <text
          x="60"
          y="73.5"
          textAnchor="middle"
          fill="#0E7C3A"
          fontSize="6.4"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ABIDJAN · CI
        </text>
      </svg>
    );
  }

  // Modèle 1 (défaut) : Sceau Circulaire Double Anneau Émeraude
  return (
    <svg
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Sceau officiel Circulaire Émeraude SYNAPE-CI"
    >
      <defs>
        <path id={`t1-top-${uid}`} d="M 19,60 A 41,41 0 0,1 101,60" />
        <path id={`t1-bot-${uid}`} d="M 18,62 A 42,42 0 0,0 102,62" />
      </defs>
      <circle cx="60" cy="60" r="53" fill="none" stroke="#0E7C3A" strokeWidth="2.8" />
      <circle cx="60" cy="60" r="48.5" fill="none" stroke="#0E7C3A" strokeWidth="1" />
      <circle cx="60" cy="60" r="30" fill="none" stroke="#0E7C3A" strokeWidth="1.8" />
      <circle
        cx="60"
        cy="60"
        r="26.5"
        fill="none"
        stroke="#0E7C3A"
        strokeWidth="1"
        strokeDasharray="1.6 2.4"
      />

      <text
        fill="#0E7C3A"
        fontSize="7.4"
        fontWeight="900"
        letterSpacing="0.9"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        <textPath href={`#t1-top-${uid}`} startOffset="50%" textAnchor="middle">
          SYNAPE-CI · CÔTE D&apos;IVOIRE
        </textPath>
      </text>
      <text
        fill="#0E7C3A"
        fontSize="7.1"
        fontWeight="800"
        letterSpacing="0.7"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        <textPath href={`#t1-bot-${uid}`} startOffset="50%" textAnchor="middle">
          SECRÉTAIRE GÉNÉRAL
        </textPath>
      </text>

      <text x="19" y="62.5" textAnchor="middle" fill="#0E7C3A" fontSize="8" fontWeight="900">
        ★
      </text>
      <text x="101" y="62.5" textAnchor="middle" fill="#0E7C3A" fontSize="8" fontWeight="900">
        ★
      </text>

      <rect x="33" y="51" width="54" height="17" rx="3" fill="none" stroke="#0E7C3A" strokeWidth="1.3" />
      <text
        x="60"
        y="62.5"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="8"
        fontWeight="900"
        letterSpacing="0.8"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        SG NATIONAL
      </text>
      <text
        x="60"
        y="46"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="6.4"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        OFFICIEL
      </text>
      <text
        x="60"
        y="78"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="6.2"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        ABIDJAN
      </text>
    </svg>
  );
};
