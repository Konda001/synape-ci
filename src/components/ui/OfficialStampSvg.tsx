import React, { useId } from 'react';
import {
  getStampFontCss,
  OFFICIAL_SG_DEFAULT_NAME,
  resolveSecretaryGeneralName,
  resolveStampConfig,
  resolveStampModel,
  StampCustomizationConfig,
  StampModelId,
} from '../../types/synapeci';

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

export const STAMP_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: 'Émeraude SYNAPE', hex: '#0E7C3A' },
  { label: 'Vert Forêt', hex: '#065F2C' },
  { label: 'Orange National', hex: '#DF5200' },
  { label: 'Bleu Royal', hex: '#1E3A8A' },
  { label: 'Noir Encre', hex: '#111827' },
  { label: 'Bordeaux Officiel', hex: '#991B1B' },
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
  config?: Partial<StampCustomizationConfig> | null;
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

function splitTopLinesForRect(text: string): [string, string] {
  const clean = text.trim();
  if (clean.length <= 38) return [clean, ''];
  const mid = Math.floor(clean.length / 2);
  let splitIdx = clean.lastIndexOf(' ', mid + 4);
  if (splitIdx < 12) splitIdx = clean.indexOf(' ', mid - 4);
  if (splitIdx === -1) return [clean.slice(0, 38), clean.slice(38)];
  return [clean.slice(0, splitIdx).trim(), clean.slice(splitIdx + 1).trim()];
}

/**
 * Renders one of the 5 official SYNAPE-CI stamps in crisp customizable vector SVG.
 */
export const OfficialStampSvg: React.FC<OfficialStampSvgProps> = ({
  model,
  secretaryName,
  config,
  className = 'w-20 h-20',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const resolved = resolveStampModel(model);
  const cfg = resolveStampConfig(resolved, config);
  const sgDisplay = resolveSecretaryGeneralName(secretaryName || OFFICIAL_SG_DEFAULT_NAME);
  const fontCss = getStampFontCss(cfg.fontFamily);
  const fw = cfg.fontWeight;
  const fs = (base: number) => Number((base * cfg.fontScale).toFixed(2));

  const cleanBottom = cfg.bottomTitleText.replace(/★/g, '').trim();
  const bottomDisplay = cleanBottom
    ? cfg.showOrnaments
      ? `★ ${cleanBottom} ★`
      : cleanBottom
    : '';

  if (resolved === 'tampon_2') {
    // Modèle 2 : Cachet Ovale Bicolore
    return (
      <svg
        viewBox="0 0 156 106"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label={`Cachet officiel Ovale SYNAPE-CI (${sgDisplay})`}
      >
        <defs>
          <path id={`t2-top-${uid}`} d="M 22,67 A 61,35 0 1,1 134,67" />
          <path id={`t2-bot-${uid}`} d="M 28,72 A 57,33 0 0,0 128,72" />
        </defs>

        {cfg.showOuterBorder && (
          <>
            <ellipse
              cx="78"
              cy="53"
              rx="73"
              ry="47"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="2.8"
            />
            <ellipse
              cx="78"
              cy="53"
              rx="68"
              ry="42"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="1.15"
              strokeDasharray="3 2"
            />
          </>
        )}

        {cfg.showInnerBorder && (
          <>
            <ellipse
              cx="78"
              cy="53"
              rx="46"
              ry="23"
              fill="none"
              stroke={cfg.secondaryColor}
              strokeWidth="1.5"
            />
            <rect
              x="34"
              y="41"
              width="88"
              height="23"
              rx="4"
              fill="none"
              stroke={cfg.secondaryColor}
              strokeWidth="1.3"
            />
          </>
        )}

        {cfg.showTopTitle && cfg.topTitleText && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(4.65)}
            fontWeight={fw}
            letterSpacing="0.12"
            fontFamily={fontCss}
          >
            <textPath href={`#t2-top-${uid}`} startOffset="50%" textAnchor="middle">
              {cfg.topTitleText}
            </textPath>
          </text>
        )}

        {cfg.showBottomTitle && bottomDisplay && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(6)}
            fontWeight={fw}
            letterSpacing="0.5"
            fontFamily={fontCss}
          >
            <textPath href={`#t2-bot-${uid}`} startOffset="50%" textAnchor="middle">
              {bottomDisplay}
            </textPath>
          </text>
        )}

        {cfg.showOrnaments && (
          <>
            <text
              x="22"
              y="55.5"
              textAnchor="middle"
              fill={cfg.secondaryColor}
              fontSize="7"
              fontFamily={fontCss}
            >
              ★
            </text>
            <text
              x="134"
              y="55.5"
              textAnchor="middle"
              fill={cfg.secondaryColor}
              fontSize="7"
              fontFamily={fontCss}
            >
              ★
            </text>
          </>
        )}

        {cfg.showCenterTitle && cfg.centerTitleText && (
          <text
            x="78"
            y="53.5"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize={fs(10.2)}
            fontWeight={fw === '700' ? '800' : '900'}
            letterSpacing="0.8"
            fontFamily={fontCss}
          >
            {cfg.centerTitleText}
          </text>
        )}

        {cfg.showCenterSubtitle && cfg.centerSubtitleText && (
          <text
            x="78"
            y="61.5"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(5.2)}
            fontWeight={fw}
            letterSpacing="0.5"
            fontFamily={fontCss}
          >
            {cfg.centerSubtitleText}
          </text>
        )}
      </svg>
    );
  }

  if (resolved === 'tampon_3') {
    // Modèle 3 : Sceau Octogonal & Blason
    return (
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label={`Sceau officiel Octogonal SYNAPE-CI (${sgDisplay})`}
      >
        <defs>
          <path id={`t3-top-${uid}`} d="M 28.6,86.3 A 41,41 0 1,1 91.4,86.3" />
          <path id={`t3-bot-${uid}`} d="M 27,85 A 42,42 0 0,0 93,85" />
        </defs>

        {cfg.showOuterBorder && (
          <>
            <polygon
              points="40,6 80,6 114,40 114,80 80,114 40,114 6,80 6,40"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon
              points="42,11 78,11 109,42 109,78 78,109 42,109 11,78 11,42"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </>
        )}

        {cfg.showInnerBorder && (
          <>
            <circle
              cx="60"
              cy="60"
              r="29"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="1.4"
              strokeDasharray="2 2"
            />
            <path
              d="M39 42 H81 V60 C81 72, 60 80, 60 80 C60 80, 39 72, 39 60 Z"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="1.7"
            />
          </>
        )}

        {cfg.showTopTitle && cfg.topTitleText && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(4.45)}
            fontWeight={fw}
            letterSpacing="0.1"
            fontFamily={fontCss}
          >
            <textPath href={`#t3-top-${uid}`} startOffset="50%" textAnchor="middle">
              {cfg.topTitleText}
            </textPath>
          </text>
        )}

        {cfg.showBottomTitle && bottomDisplay && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(5.8)}
            fontWeight={fw}
            letterSpacing="0.45"
            fontFamily={fontCss}
          >
            <textPath href={`#t3-bot-${uid}`} startOffset="50%" textAnchor="middle">
              {bottomDisplay}
            </textPath>
          </text>
        )}

        {cfg.showCenterTitle && cfg.centerTitleText && (
          <text
            x="60"
            y="56.5"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize={fs(7.4)}
            fontWeight={fw === '700' ? '800' : '900'}
            letterSpacing="0.3"
            fontFamily={fontCss}
          >
            {cfg.centerTitleText}
          </text>
        )}

        {cfg.showCenterSubtitle && cfg.centerSubtitleText && (
          <text
            x="60"
            y="66.5"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(4.7)}
            fontWeight={fw}
            fontFamily={fontCss}
          >
            {cfg.centerSubtitleText}
          </text>
        )}

        {cfg.showOrnaments && (
          <text
            x="60"
            y="74.5"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize="5.4"
            fontWeight={fw}
            fontFamily={fontCss}
          >
            ★ ★
          </text>
        )}
      </svg>
    );
  }

  if (resolved === 'tampon_4') {
    // Modèle 4 : Tampon Rectangulaire Exécutif
    const [topL1, topL2] = splitTopLinesForRect(cfg.topTitleText);
    return (
      <svg
        viewBox="0 0 166 98"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label={`Tampon Rectangulaire Officiel SYNAPE-CI (${sgDisplay})`}
      >
        {cfg.showOuterBorder && (
          <>
            <rect
              x="5"
              y="5"
              width="156"
              height="88"
              rx="8"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="2.8"
            />
            <rect
              x="10"
              y="10"
              width="146"
              height="78"
              rx="5"
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="1.2"
            />
          </>
        )}

        {cfg.showInnerBorder && (
          <>
            <line x1="14" y1="34" x2="152" y2="34" stroke={cfg.primaryColor} strokeWidth="1.2" />
            <line x1="14" y1="68" x2="152" y2="68" stroke={cfg.primaryColor} strokeWidth="1.2" />
          </>
        )}

        {cfg.showTopTitle && topL1 && (
          <>
            <text
              x="83"
              y={topL2 ? '20.5' : '25'}
              textAnchor="middle"
              fill={cfg.primaryColor}
              fontSize={fs(5.8)}
              fontWeight={fw}
              letterSpacing="0.2"
              fontFamily={fontCss}
            >
              {topL1}
            </text>
            {topL2 && (
              <text
                x="83"
                y="29"
                textAnchor="middle"
                fill={cfg.primaryColor}
                fontSize={fs(5.8)}
                fontWeight={fw}
                letterSpacing="0.2"
                fontFamily={fontCss}
              >
                {topL2}
              </text>
            )}
          </>
        )}

        {cfg.showOrnaments && (
          <>
            <text x="23" y="51" textAnchor="middle" fill={cfg.primaryColor} fontSize="8" fontFamily={fontCss}>
              ★
            </text>
            <text x="143" y="51" textAnchor="middle" fill={cfg.primaryColor} fontSize="8" fontFamily={fontCss}>
              ★
            </text>
          </>
        )}

        {cfg.showCenterTitle && cfg.centerTitleText && (
          <text
            x="83"
            y="52"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize={fs(13.8)}
            fontWeight={fw === '700' ? '800' : '900'}
            letterSpacing="1"
            fontFamily={fontCss}
          >
            {cfg.centerTitleText}
          </text>
        )}

        {cfg.showCenterSubtitle && cfg.centerSubtitleText && (
          <text
            x="83"
            y="62.5"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(5.8)}
            fontWeight={fw}
            letterSpacing="0.5"
            fontFamily={fontCss}
          >
            {cfg.centerSubtitleText}
          </text>
        )}

        {cfg.showBottomTitle && bottomDisplay && (
          <text
            x="83"
            y="80.5"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(7)}
            fontWeight={fw}
            letterSpacing="0.5"
            fontFamily={fontCss}
          >
            {bottomDisplay}
          </text>
        )}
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
        aria-label={`Grand Sceau Rosette Prestige SYNAPE-CI (${sgDisplay})`}
      >
        <defs>
          <path id={`t5-top-${uid}`} d="M 29.4,85.6 A 40,40 0 1,1 90.6,85.6" />
          <path id={`t5-bot-${uid}`} d="M 27.8,84.4 A 41,41 0 0,0 92.2,84.4" />
        </defs>

        {cfg.showOuterBorder && (
          <>
            <path
              d={rosettePath}
              fill="none"
              stroke={cfg.primaryColor}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="60" r="46" fill="none" stroke={cfg.secondaryColor} strokeWidth="1.5" />
          </>
        )}

        {cfg.showInnerBorder && (
          <>
            <circle cx="60" cy="60" r="29" fill="none" stroke={cfg.primaryColor} strokeWidth="1.8" />
            <circle
              cx="60"
              cy="60"
              r="25.5"
              fill="none"
              stroke={cfg.secondaryColor}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          </>
        )}

        {cfg.showTopTitle && cfg.topTitleText && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(4.4)}
            fontWeight={fw}
            letterSpacing="0.08"
            fontFamily={fontCss}
          >
            <textPath href={`#t5-top-${uid}`} startOffset="50%" textAnchor="middle">
              {cfg.topTitleText}
            </textPath>
          </text>
        )}

        {cfg.showBottomTitle && bottomDisplay && (
          <text
            fill={cfg.primaryColor}
            fontSize={fs(5.8)}
            fontWeight={fw}
            letterSpacing="0.4"
            fontFamily={fontCss}
          >
            <textPath href={`#t5-bot-${uid}`} startOffset="50%" textAnchor="middle">
              {bottomDisplay}
            </textPath>
          </text>
        )}

        {cfg.showOrnaments && (
          <text
            x="60"
            y="50.5"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize="7.5"
            fontWeight="900"
            fontFamily={fontCss}
          >
            ★ ★ ★
          </text>
        )}

        {cfg.showCenterTitle && cfg.centerTitleText && (
          <text
            x="60"
            y="63"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(8.6)}
            fontWeight={fw === '700' ? '800' : '900'}
            letterSpacing="0.4"
            fontFamily={fontCss}
          >
            {cfg.centerTitleText}
          </text>
        )}

        {cfg.showCenterSubtitle && cfg.centerSubtitleText && (
          <text
            x="60"
            y="74"
            textAnchor="middle"
            fill={cfg.secondaryColor}
            fontSize={fs(5.6)}
            fontWeight={fw}
            fontFamily={fontCss}
          >
            {cfg.centerSubtitleText}
          </text>
        )}
      </svg>
    );
  }

  // Modèle 1 (défaut) : Sceau Circulaire Double Anneau
  return (
    <svg
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Sceau officiel Circulaire SYNAPE-CI (${sgDisplay})`}
    >
      <defs>
        <path id={`t1-top-${uid}`} d="M 28.6,86.3 A 41,41 0 1,1 91.4,86.3" />
        <path id={`t1-bot-${uid}`} d="M 27,85 A 42,42 0 0,0 93,85" />
      </defs>

      {cfg.showOuterBorder && (
        <>
          <circle cx="60" cy="60" r="54" fill="none" stroke={cfg.primaryColor} strokeWidth="2.8" />
          <circle cx="60" cy="60" r="49.5" fill="none" stroke={cfg.primaryColor} strokeWidth="1" />
        </>
      )}

      {cfg.showInnerBorder && (
        <>
          <circle cx="60" cy="60" r="30.5" fill="none" stroke={cfg.primaryColor} strokeWidth="1.8" />
          <circle
            cx="60"
            cy="60"
            r="27"
            fill="none"
            stroke={cfg.primaryColor}
            strokeWidth="1"
            strokeDasharray="1.6 2.4"
          />
          <rect
            x="31"
            y="51"
            width="58"
            height="18"
            rx="3"
            fill="none"
            stroke={cfg.secondaryColor}
            strokeWidth="1.35"
          />
        </>
      )}

      {cfg.showTopTitle && cfg.topTitleText && (
        <text
          fill={cfg.primaryColor}
          fontSize={fs(4.5)}
          fontWeight={fw}
          letterSpacing="0.1"
          fontFamily={fontCss}
        >
          <textPath href={`#t1-top-${uid}`} startOffset="50%" textAnchor="middle">
            {cfg.topTitleText}
          </textPath>
        </text>
      )}

      {cfg.showBottomTitle && bottomDisplay && (
        <text
          fill={cfg.primaryColor}
          fontSize={fs(5.8)}
          fontWeight={fw}
          letterSpacing="0.45"
          fontFamily={fontCss}
        >
          <textPath href={`#t1-bot-${uid}`} startOffset="50%" textAnchor="middle">
            {bottomDisplay}
          </textPath>
        </text>
      )}

      {cfg.showOrnaments && (
        <>
          <text
            x="60"
            y="46"
            textAnchor="middle"
            fill={cfg.primaryColor}
            fontSize={fs(5.8)}
            fontWeight={fw}
            fontFamily={fontCss}
          >
            OFFICIEL
          </text>
          <text x="19" y="62.5" textAnchor="middle" fill={cfg.secondaryColor} fontSize="6" fontFamily={fontCss}>
            ★
          </text>
          <text x="101" y="62.5" textAnchor="middle" fill={cfg.secondaryColor} fontSize="6" fontFamily={fontCss}>
            ★
          </text>
        </>
      )}

      {cfg.showCenterTitle && cfg.centerTitleText && (
        <text
          x="60"
          y="63"
          textAnchor="middle"
          fill={cfg.secondaryColor}
          fontSize={fs(8.6)}
          fontWeight={fw === '700' ? '800' : '900'}
          letterSpacing="0.45"
          fontFamily={fontCss}
        >
          {cfg.centerTitleText}
        </text>
      )}

      {cfg.showCenterSubtitle && cfg.centerSubtitleText && (
        <text
          x="60"
          y="78.5"
          textAnchor="middle"
          fill={cfg.primaryColor}
          fontSize={fs(5.4)}
          fontWeight={fw}
          fontFamily={fontCss}
        >
          {cfg.centerSubtitleText}
        </text>
      )}
    </svg>
  );
};
