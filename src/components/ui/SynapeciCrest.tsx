import React, { useRef, useState } from 'react';
import { CardStatus, MemberStatus } from '../../types/synapeci';
import { resolveAssetUrl } from '../../lib/assetUrl';

export const OFFICIAL_LOGO_URL = resolveAssetUrl('/assets/aistudio/IMG-20260722-WA0184_1__5ca1a1d6.jpg');

export function SynapeciCrest({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <img
      src={OFFICIAL_LOGO_URL}
      alt="Logo officiel SYNAPE-CI"
      referrerPolicy="no-referrer"
      className={`${className} rounded-full object-cover bg-white border border-slate-200 shadow-xs`}
    />
  );
}

/**
 * Interactive 3D perspective container responding to click, hover, and touch tilt.
 */
export function Tactile3DCard({
  children,
  className = '',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const updateTilt = (clientX: number, clientY: number, activeScale = 1.015) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 9;
    const ry = (px - 0.5) * 11;
    setTransform(
      `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(${activeScale},${activeScale},1)`,
    );
    setGlare({ x: px * 100, y: py * 100, opacity: 0.14 });
  };

  const resetTilt = () => {
    setTransform('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
    setGlare({ x: 50, y: 50, opacity: 0 });
  };

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={(e) => updateTilt(e.clientX, e.clientY)}
      onMouseLeave={resetTilt}
      onTouchStart={(e) => {
        if (e.touches[0]) updateTilt(e.touches[0].clientX, e.touches[0].clientY, 0.99);
      }}
      onTouchMove={(e) => {
        if (e.touches[0]) updateTilt(e.touches[0].clientX, e.touches[0].clientY, 0.99);
      }}
      onTouchEnd={resetTilt}
      style={{
        transform,
        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        willChange: 'transform',
      }}
      className={`relative overflow-hidden ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: glare.opacity,
          background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.85), transparent 60%)`,
        }}
      />
      {children}
    </div>
  );
}

export function MemberStatusText({ status }: { status: MemberStatus }) {
  const map: Record<MemberStatus, { label: string; cls: string }> = {
    actif: { label: 'Actif', cls: 'text-emerald-700 font-semibold' },
    en_attente: { label: 'En attente de validation', cls: 'text-amber-700 font-semibold' },
    suspendu: { label: 'Suspendu', cls: 'text-orange-700 font-semibold' },
    radie: { label: 'Radié', cls: 'text-red-700 font-semibold' },
    rejete: { label: 'Rejeté', cls: 'text-slate-500 font-medium' },
  };
  const info = map[status] || { label: status, cls: 'text-slate-700' };
  return <span className={`text-xs ${info.cls}`}>{info.label}</span>;
}

export function CardStatusText({ status }: { status: CardStatus }) {
  const map: Record<CardStatus, { label: string; cls: string }> = {
    non_emise: { label: 'Non émise', cls: 'text-slate-500 font-medium' },
    a_produire: { label: 'À produire', cls: 'text-[#DF5200] font-semibold' },
    produite: { label: 'Produite', cls: 'text-[#111827] font-semibold' },
    distribuee: { label: 'Distribuée', cls: 'text-emerald-700 font-semibold' },
    revoquee: { label: 'Révoquée', cls: 'text-red-700 font-semibold' },
  };
  const info = map[status] || { label: status, cls: 'text-slate-600' };
  return <span className={`text-xs ${info.cls}`}>{info.label}</span>;
}
