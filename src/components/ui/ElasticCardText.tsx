import React, { useLayoutEffect, useRef, useState } from 'react';

interface ElasticCardTextProps {
  text: string;
  className?: string;
  align?: 'left' | 'center' | 'right';
}

interface ElasticLayoutStyle {
  letterSpacing: string;
  transform: string;
  fontSize?: string;
}

const DEFAULT_STYLE: ElasticLayoutStyle = {
  letterSpacing: '0em',
  transform: 'scaleX(1)',
};

/**
 * Dynamically adapts character spacing, horizontal stretch/compression,
 * and subtle font scaling so short labels expand gracefully across available
 * card space while long values compact neatly so every word stays 100% visible.
 */
export const ElasticCardText: React.FC<ElasticCardTextProps> = ({
  text,
  className = '',
  align = 'left',
}) => {
  const containerRef = useRef<HTMLSpanElement>(null);
  const mirrorRef = useRef<HTMLSpanElement>(null);
  const [layoutStyle, setLayoutStyle] = useState<ElasticLayoutStyle>(DEFAULT_STYLE);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const mirror = mirrorRef.current;
    if (!container || !mirror) return;

    const computeLayout = () => {
      const avail = container.clientWidth - 2;
      if (avail <= 10 || !text) {
        setLayoutStyle(DEFAULT_STYLE);
        return;
      }

      mirror.style.fontSize = '';
      mirror.style.letterSpacing = '0px';

      const computed = window.getComputedStyle(mirror);
      const baseFontSize = parseFloat(computed.fontSize) || 12;
      const naturalWidth = mirror.scrollWidth;

      if (naturalWidth <= 0) {
        setLayoutStyle(DEFAULT_STYLE);
        return;
      }

      if (naturalWidth > avail) {
        // Long text: bring characters closer first, then smoothly compress horizontally
        const excess = naturalWidth - avail;
        const charGaps = Math.max(1, text.length - 1);
        const lsEm = Math.max(-0.048, -((excess / (charGaps * baseFontSize)) * 0.55));
        mirror.style.letterSpacing = `${lsEm.toFixed(4)}em`;
        const afterLsWidth = mirror.scrollWidth;

        if (afterLsWidth <= avail) {
          setLayoutStyle({
            letterSpacing: `${lsEm.toFixed(4)}em`,
            transform: 'scaleX(1)',
          });
        } else {
          const neededScale = avail / afterLsWidth;
          if (neededScale >= 0.75) {
            setLayoutStyle({
              letterSpacing: `${lsEm.toFixed(4)}em`,
              transform: `scaleX(${neededScale.toFixed(4)})`,
            });
          } else {
            const fontScale = Math.max(0.72, neededScale / 0.76);
            const scaledPx = baseFontSize * fontScale;
            mirror.style.fontSize = `${scaledPx.toFixed(2)}px`;
            const afterFontWidth = mirror.scrollWidth;
            const finalScale = Math.min(1, avail / Math.max(1, afterFontWidth));
            setLayoutStyle({
              letterSpacing: `${lsEm.toFixed(4)}em`,
              fontSize: `${scaledPx.toFixed(2)}px`,
              transform: `scaleX(${finalScale.toFixed(4)})`,
            });
          }
        }
      } else {
        // Short/medium text: gently expand character spacing & width to occupy free space
        const slack = avail - naturalWidth;
        const charGaps = Math.max(1, text.length - 1);
        const targetBonus = Math.min(slack * 0.72, naturalWidth * 0.48);
        const lsEm = Math.min(0.13, (targetBonus * 0.65) / (charGaps * baseFontSize));
        mirror.style.letterSpacing = `${lsEm.toFixed(4)}em`;
        const afterLsWidth = mirror.scrollWidth;
        const remaining = Math.max(0, avail - afterLsWidth);
        const maxScale = avail / Math.max(1, afterLsWidth);
        const stretch = Math.min(
          maxScale,
          Math.min(1.08, 1 + (remaining * 0.25) / Math.max(1, afterLsWidth)),
        );

        setLayoutStyle({
          letterSpacing: `${lsEm.toFixed(4)}em`,
          transform: `scaleX(${Math.max(1, stretch).toFixed(4)})`,
        });
      }

      mirror.style.fontSize = '';
      mirror.style.letterSpacing = '0px';
    };

    computeLayout();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => computeLayout());
      observer.observe(container);
      return () => observer.disconnect();
    }
    return undefined;
  }, [text]);

  const justifyClass =
    align === 'right'
      ? 'justify-end text-right'
      : align === 'center'
        ? 'justify-center text-center'
        : 'justify-start text-left';

  const originStyle =
    align === 'right' ? 'right center' : align === 'center' ? 'center center' : 'left center';

  return (
    <span
      ref={containerRef}
      className={`relative flex-1 min-w-0 overflow-hidden inline-flex items-baseline ${justifyClass} ${className}`}
    >
      <span
        ref={mirrorRef}
        aria-hidden="true"
        className="invisible absolute left-0 top-0 whitespace-nowrap pointer-events-none select-none"
      >
        {text}
      </span>
      <span
        className="inline-block whitespace-nowrap"
        style={{
          ...layoutStyle,
          transformOrigin: originStyle,
        }}
      >
        {text}
      </span>
    </span>
  );
};
