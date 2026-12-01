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
    name: 'Modèle 4 · Tampon Rectangulaire Officiel',
    styleLabel: 'Cadre Exécutif',
    description: 'Griffe rectangulaire à double bordure portant la dénomination complète et SYNAPE-CI au centre.',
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
 * Authentic handwritten signature of the Secrétaire Général National (YOBOUE Kouakou).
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
      {/* Trait horizontal traversant (gauche -> droite) */}
      <path
        d="M11 36.2 C72 36.8, 144 35.4, 209 33.2"
        stroke="#19369E"
        strokeWidth="2.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Boucle supérieure, descente en S, boucle ovale inférieure et paraphe droit */}
      <path
        d="M126 18.5 C115 11.8, 102 7.5, 97 7.2 C96 8.2, 114 21, 125.5 35.2 C133 44.5, 134.8 53, 131.5 59.5 C127.8 66.2, 117 69, 107 67.2 C96 65, 89 56.8, 91.8 49.2 C94 43.2, 101.5 40.5, 114 41.8 C131 43.5, 155 47.4, 178.5 51.2"
        stroke="#19369E"
        strokeWidth="2.65"
        strokeLinecap="round"
        strokeLinejoin="round"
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

const FULL_UNION_STAMP_TITLE =
  "Syndicat National des Acteurs du Privé de l'Education en Côte d'Ivoire";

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
        viewBox="0 0 156 106"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Cachet officiel Ovale Bicolore SYNAPE-CI"
      >
        <defs>
          <path id={`t2-top-${uid}`} d="M 22,67 A 61,35 0 1,1 134,67" />
          <path id={`t2-bot-${uid}`} d="M 28,72 A 57,33 0 0,0 128,72" />
        </defs>
        <ellipse cx="78" cy="53" rx="73" ry="47" fill="none" stroke="#0B6E34" strokeWidth="2.8" />
        <ellipse
          cx="78"
          cy="53"
          rx="68"
          ry="42"
          fill="none"
          stroke="#0B6E34"
          strokeWidth="1.15"
          strokeDasharray="3 2"
        />
        <ellipse cx="78" cy="53" rx="46" ry="23" fill="none" stroke="#DF5200" strokeWidth="1.5" />

        <text
          fill="#0B6E34"
          fontSize="4.65"
          fontWeight="800"
          letterSpacing="0.12"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t2-top-${uid}`} startOffset="50%" textAnchor="middle">
            {FULL_UNION_STAMP_TITLE}
          </textPath>
        </text>

        <text
          fill="#0B6E34"
          fontSize="6"
          fontWeight="800"
          letterSpacing="0.5"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t2-bot-${uid}`} startOffset="50%" textAnchor="middle">
            ★ SECRÉTAIRE GÉNÉRAL ★
          </textPath>
        </text>

        <rect
          x="34"
          y="41"
          width="88"
          height="23"
          rx="4"
          fill="none"
          stroke="#DF5200"
          strokeWidth="1.3"
        />
        <text
          x="78"
          y="53.5"
          textAnchor="middle"
          fill="#DF5200"
          fontSize="10.2"
          fontWeight="900"
          letterSpacing="0.8"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE-CI
        </text>
        <text
          x="78"
          y="61.5"
          textAnchor="middle"
          fill="#0B6E34"
          fontSize="5.4"
          fontWeight="800"
          letterSpacing="0.6"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SG NATIONAL · ABIDJAN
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
          <path id={`t3-top-${uid}`} d="M 28.6,86.3 A 41,41 0 1,1 91.4,86.3" />
          <path id={`t3-bot-${uid}`} d="M 27,85 A 42,42 0 0,0 93,85" />
        </defs>
        <polygon
          points="40,6 80,6 114,40 114,80 80,114 40,114 6,80 6,40"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <polygon
          points="42,11 78,11 109,42 109,78 78,109 42,109 11,78 11,42"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="60" r="29" fill="none" stroke="#1E3A8A" strokeWidth="1.4" strokeDasharray="2 2" />

        <text
          fill="#1E3A8A"
          fontSize="4.45"
          fontWeight="800"
          letterSpacing="0.1"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t3-top-${uid}`} startOffset="50%" textAnchor="middle">
            {FULL_UNION_STAMP_TITLE}
          </textPath>
        </text>
        <text
          fill="#1E3A8A"
          fontSize="5.8"
          fontWeight="800"
          letterSpacing="0.45"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t3-bot-${uid}`} startOffset="50%" textAnchor="middle">
            ★ SECRÉTAIRE GÉNÉRAL ★
          </textPath>
        </text>

        {/* Blason central élargi */}
        <path
          d="M39 42 H81 V60 C81 72, 60 80, 60 80 C60 80, 39 72, 39 60 Z"
          fill="none"
          stroke="#1E3A8A"
          strokeWidth="1.7"
        />
        <text
          x="60"
          y="56.5"
          textAnchor="middle"
          fill="#1E3A8A"
          fontSize="7.4"
          fontWeight="900"
          letterSpacing="0.3"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE-CI
        </text>
        <text
          x="60"
          y="67.5"
          textAnchor="middle"
          fill="#1E3A8A"
          fontSize="5.8"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ SG ★
        </text>
      </svg>
    );
  }

  if (resolved === 'tampon_4') {
    // Modèle 4 : Tampon Rectangulaire Exécutif
    return (
      <svg
        viewBox="0 0 166 98"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Tampon Rectangulaire Officiel SYNAPE-CI"
      >
        <rect
          x="5"
          y="5"
          width="156"
          height="88"
          rx="8"
          fill="none"
          stroke="#065F2C"
          strokeWidth="2.8"
        />
        <rect
          x="10"
          y="10"
          width="146"
          height="78"
          rx="5"
          fill="none"
          stroke="#065F2C"
          strokeWidth="1.2"
        />
        <line x1="14" y1="34" x2="152" y2="34" stroke="#065F2C" strokeWidth="1.2" />
        <line x1="14" y1="68" x2="152" y2="68" stroke="#065F2C" strokeWidth="1.2" />

        <text
          x="83"
          y="20.5"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="5.9"
          fontWeight="800"
          letterSpacing="0.2"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          Syndicat National des Acteurs du Privé
        </text>
        <text
          x="83"
          y="29"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="5.9"
          fontWeight="800"
          letterSpacing="0.2"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          de l&apos;Education en Côte d&apos;Ivoire
        </text>

        <text
          x="83"
          y="52"
          textAnchor="middle"
          fill="#DF5200"
          fontSize="14.5"
          fontWeight="900"
          letterSpacing="1.2"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE-CI
        </text>
        <text
          x="83"
          y="62.5"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="6.1"
          fontWeight="800"
          letterSpacing="0.6"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SECRÉTARIAT GÉNÉRAL NATIONAL
        </text>

        <text
          x="83"
          y="80.5"
          textAnchor="middle"
          fill="#065F2C"
          fontSize="7.2"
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
    const rosettePath = buildScallopedCirclePath(60, 60, 55, 49, 24);
    return (
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Grand Sceau Rosette Prestige SYNAPE-CI"
      >
        <defs>
          <path id={`t5-top-${uid}`} d="M 29.4,85.6 A 40,40 0 1,1 90.6,85.6" />
          <path id={`t5-bot-${uid}`} d="M 27.8,84.4 A 41,41 0 0,0 92.2,84.4" />
        </defs>
        <path d={rosettePath} fill="none" stroke="#111827" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="60" cy="60" r="46" fill="none" stroke="#D94E00" strokeWidth="1.5" />
        <circle cx="60" cy="60" r="29" fill="none" stroke="#111827" strokeWidth="1.8" />
        <circle
          cx="60"
          cy="60"
          r="25.5"
          fill="none"
          stroke="#0E7C3A"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        <text
          fill="#111827"
          fontSize="4.4"
          fontWeight="800"
          letterSpacing="0.08"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t5-top-${uid}`} startOffset="50%" textAnchor="middle">
            {FULL_UNION_STAMP_TITLE}
          </textPath>
        </text>
        <text
          fill="#111827"
          fontSize="5.8"
          fontWeight="800"
          letterSpacing="0.4"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          <textPath href={`#t5-bot-${uid}`} startOffset="50%" textAnchor="middle">
            ★ SECRÉTAIRE GÉNÉRAL ★
          </textPath>
        </text>

        <text
          x="60"
          y="50.5"
          textAnchor="middle"
          fill="#D94E00"
          fontSize="7.5"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ★ ★ ★
        </text>
        <text
          x="60"
          y="63"
          textAnchor="middle"
          fill="#111827"
          fontSize="8.6"
          fontWeight="900"
          letterSpacing="0.4"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SYNAPE-CI
        </text>
        <text
          x="60"
          y="74"
          textAnchor="middle"
          fill="#0E7C3A"
          fontSize="5.8"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          SG NATIONAL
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
        <path id={`t1-top-${uid}`} d="M 28.6,86.3 A 41,41 0 1,1 91.4,86.3" />
        <path id={`t1-bot-${uid}`} d="M 27,85 A 42,42 0 0,0 93,85" />
      </defs>
      <circle cx="60" cy="60" r="54" fill="none" stroke="#0E7C3A" strokeWidth="2.8" />
      <circle cx="60" cy="60" r="49.5" fill="none" stroke="#0E7C3A" strokeWidth="1" />
      <circle cx="60" cy="60" r="30.5" fill="none" stroke="#0E7C3A" strokeWidth="1.8" />
      <circle
        cx="60"
        cy="60"
        r="27"
        fill="none"
        stroke="#0E7C3A"
        strokeWidth="1"
        strokeDasharray="1.6 2.4"
      />

      <text
        fill="#0E7C3A"
        fontSize="4.5"
        fontWeight="800"
        letterSpacing="0.1"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        <textPath href={`#t1-top-${uid}`} startOffset="50%" textAnchor="middle">
          {FULL_UNION_STAMP_TITLE}
        </textPath>
      </text>
      <text
        fill="#0E7C3A"
        fontSize="5.8"
        fontWeight="800"
        letterSpacing="0.45"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        <textPath href={`#t1-bot-${uid}`} startOffset="50%" textAnchor="middle">
          ★ SECRÉTAIRE GÉNÉRAL ★
        </textPath>
      </text>

      <rect x="31" y="51" width="58" height="18" rx="3" fill="none" stroke="#0E7C3A" strokeWidth="1.35" />
      <text
        x="60"
        y="63"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="8.6"
        fontWeight="900"
        letterSpacing="0.45"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        SYNAPE-CI
      </text>
      <text
        x="60"
        y="46"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="5.8"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        OFFICIEL
      </text>
      <text
        x="60"
        y="78.5"
        textAnchor="middle"
        fill="#0E7C3A"
        fontSize="5.6"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        SG NATIONAL
      </text>
    </svg>
  );
};
