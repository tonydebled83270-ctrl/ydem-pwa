import type { Equipement } from '@/types'

/* ── Logo Ydem réutilisable ─────────────────────────────── */
function YdemLogo({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  return (
    <g>
      <text x={cx} y={cy} fill="#3FA0D6" fontSize={18 * s} fontWeight="900"
        fontStyle="italic" fontFamily="Georgia,serif" textAnchor="middle">{`Ydem`}</text>
      <ellipse cx={cx + 5 * s} cy={cy - 5 * s} rx={46 * s} ry={10 * s}
        fill="none" stroke="#3FA0D6" strokeWidth={1.8 * s} opacity="0.7"
        transform={`rotate(-6,${cx + 5 * s},${cy - 5 * s})`} />
    </g>
  )
}

/* ══════════════════════════════════════════════════════════
   CONTENEUR 10 PIEDS + 2 TRÉMIES INOX
   Vue de côté — les trémies sont aussi hautes que le corps
══════════════════════════════════════════════════════════ */
export function ConteneurSVG() {
  return (
    <svg viewBox="0 0 320 235" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id="ctn-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id="ctn-inox" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="45%" stopColor="#adb8c4" />
          <stop offset="100%" stopColor="#72869a" />
        </linearGradient>
        <linearGradient id="ctn-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <filter id="ctn-sh" x="-5%" y="-5%" width="110%" height="115%">
          <feDropShadow dx="1" dy="3" stdDeviation="3" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* Ombre sol */}
      <ellipse cx="160" cy="231" rx="154" ry="6" fill="#000" opacity="0.22" />

      {/* ═══ TRÉMIE GAUCHE (inox, sur toit) ═══ */}
      <g filter="url(#ctn-sh)">
        <rect x="16" y="8" width="114" height="96" fill="url(#ctn-inox)" stroke="#546e7a" strokeWidth="1.5" />
        {/* reflet gauche */}
        <rect x="16" y="8" width="22" height="96" fill="#fff" opacity="0.13" />
        {/* lignes tôle */}
        <line x1="16" y1="40" x2="130" y2="40" stroke="#546e7a" strokeWidth="0.8" />
        <line x1="16" y1="72" x2="130" y2="72" stroke="#546e7a" strokeWidth="0.8" />
        {/* rebord haut */}
        <rect x="12" y="2" width="122" height="9" fill="#8fa5b5" stroke="#546e7a" strokeWidth="1.2" />
        {/* tube entrée abrasif */}
        <rect x="48" y="0" width="38" height="5" fill="#6b8fa0" stroke="#546e7a" strokeWidth="1" />
        {/* partie conique basse */}
        <polygon points="16,104 130,104 110,134 36,134" fill="url(#ctn-cone)" stroke="#546e7a" strokeWidth="1.5" />
        <polygon points="16,104 130,104 110,134 36,134" fill="#000" opacity="0.07" />
        {/* vanne sortie */}
        <rect x="50" y="134" width="46" height="13" fill="#546e7a" rx="2" stroke="#455a64" strokeWidth="1.5" />
        <rect x="43" y="143" width="60" height="7" fill="#455a64" rx="2" />
        {/* pieds sur toit */}
        <rect x="18" y="148" width="15" height="9" fill="#455a64" rx="1" />
        <rect x="113" y="148" width="15" height="9" fill="#455a64" rx="1" />
      </g>

      {/* ═══ TRÉMIE DROITE (inox, sur toit) ═══ */}
      <g filter="url(#ctn-sh)">
        <rect x="178" y="8" width="114" height="96" fill="url(#ctn-inox)" stroke="#546e7a" strokeWidth="1.5" />
        <rect x="178" y="8" width="22" height="96" fill="#fff" opacity="0.13" />
        <line x1="178" y1="40" x2="292" y2="40" stroke="#546e7a" strokeWidth="0.8" />
        <line x1="178" y1="72" x2="292" y2="72" stroke="#546e7a" strokeWidth="0.8" />
        <rect x="174" y="2" width="122" height="9" fill="#8fa5b5" stroke="#546e7a" strokeWidth="1.2" />
        <rect x="210" y="0" width="38" height="5" fill="#6b8fa0" stroke="#546e7a" strokeWidth="1" />
        <polygon points="178,104 292,104 272,134 198,134" fill="url(#ctn-cone)" stroke="#546e7a" strokeWidth="1.5" />
        <polygon points="178,104 292,104 272,134 198,134" fill="#000" opacity="0.07" />
        <rect x="212" y="134" width="46" height="13" fill="#546e7a" rx="2" stroke="#455a64" strokeWidth="1.5" />
        <rect x="205" y="143" width="60" height="7" fill="#455a64" rx="2" />
        <rect x="180" y="148" width="15" height="9" fill="#455a64" rx="1" />
        <rect x="275" y="148" width="15" height="9" fill="#455a64" rx="1" />
      </g>

      {/* ═══ CORPS CONTENEUR 10 PIEDS ═══ */}
      <rect x="5" y="155" width="310" height="8" fill="#8fa5b5" stroke="#546e7a" strokeWidth="1" />
      <rect x="5" y="155" width="310" height="3" fill="#b0c4d4" />

      <rect x="5" y="162" width="310" height="64" fill="url(#ctn-body)"
        stroke="#90a4ae" strokeWidth="1.5" filter="url(#ctn-sh)" />

      {/* bande bleue Ydem */}
      <rect x="5" y="162" width="310" height="11" fill="#3FA0D6" />
      <rect x="5" y="162" width="310" height="3" fill="#60bde8" opacity="0.45" />

      {/* corrugations verticales */}
      {[40, 76, 112, 148, 184, 220, 256, 292].map(x => (
        <g key={x}>
          <line x1={x} y1="173" x2={x} y2="226" stroke="#90a4ae" strokeWidth="1.1" opacity="0.5" />
          <line x1={x + 2} y1="173" x2={x + 2} y2="226" stroke="#fff" strokeWidth="0.4" opacity="0.2" />
        </g>
      ))}

      {/* logo Ydem */}
      <YdemLogo cx={128} cy={205} s={0.95} />

      {/* zone porte (2 vantaux droite) */}
      <rect x="226" y="173" width="86" height="53" fill="#d8e6f0" opacity="0.65" stroke="#90a4ae" strokeWidth="1" />
      <line x1="269" y1="173" x2="269" y2="226" stroke="#64748b" strokeWidth="1.5" />
      <rect x="222" y="188" width="7" height="26" fill="#64748b" rx="2" />
      <rect x="229" y="195" width="20" height="8" fill="#90a4ae" rx="2" />
      <rect x="264" y="188" width="7" height="26" fill="#64748b" rx="2" />
      <rect x="264" y="195" width="20" height="8" fill="#90a4ae" rx="2" />

      {/* corner castings ISO */}
      {[[5, 162], [297, 162], [5, 210], [297, 210]].map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width="18" height="16" fill="#546e7a" rx="3" stroke="#455a64" strokeWidth="1" />
          <ellipse cx={x + 9} cy={y + 6} rx="4" ry="3" fill="#37474f" />
        </g>
      ))}

      {/* longeron bas */}
      <rect x="5" y="226" width="310" height="5" fill="#64748b" rx="1" />
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   TRÉMIE INOX (standalone)
══════════════════════════════════════════════════════════ */
function TremieSVG() {
  return (
    <svg viewBox="0 0 130 185" width="100%" style={{ maxWidth: 130 }} aria-hidden="true">
      <defs>
        <linearGradient id="tr-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="50%" stopColor="#aab5c4" />
          <stop offset="100%" stopColor="#72869a" />
        </linearGradient>
      </defs>
      <ellipse cx="65" cy="181" rx="54" ry="5" fill="#000" opacity="0.18" />
      <rect x="10" y="12" width="110" height="8" fill="#8fa5b5" stroke="#546e7a" strokeWidth="1.5" rx="2" />
      <rect x="18" y="4" width="94" height="10" fill="#6b8fa0" rx="2" stroke="#546e7a" strokeWidth="1" />
      <rect x="10" y="19" width="110" height="94" fill="url(#tr-g)" stroke="#546e7a" strokeWidth="1.5" />
      <rect x="10" y="19" width="24" height="94" fill="#fff" opacity="0.12" />
      <line x1="10" y1="50" x2="120" y2="50" stroke="#546e7a" strokeWidth="0.8" />
      <line x1="10" y1="82" x2="120" y2="82" stroke="#546e7a" strokeWidth="0.8" />
      <polygon points="10,113 120,113 100,148 30,148" fill="#8fa5b5" stroke="#546e7a" strokeWidth="1.5" />
      <polygon points="10,113 120,113 100,148 30,148" fill="#000" opacity="0.08" />
      <rect x="38" y="148" width="54" height="14" fill="#546e7a" rx="2" stroke="#455a64" strokeWidth="1.5" />
      <rect x="32" y="158" width="66" height="8" fill="#455a64" rx="2" />
      <rect x="50" y="166" width="30" height="18" fill="#546e7a" rx="2" stroke="#37474f" strokeWidth="1.5" />
      <text x="65" y="78" fill="#546e7a" fontSize="9" textAnchor="middle"
        fontFamily="sans-serif" fontWeight="700">INOX</text>
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   COMPRESSEUR 12/235 YDEM — remorque simple essieu
══════════════════════════════════════════════════════════ */
function CompresseurYdemSVG() {
  return (
    <svg viewBox="0 0 305 162" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id="cy-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id="cy-low" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8fa5b5" />
          <stop offset="100%" stopColor="#607d8b" />
        </linearGradient>
        <radialGradient id="cy-tyre" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#4b5563" />
          <stop offset="100%" stopColor="#111827" />
        </radialGradient>
        <radialGradient id="cy-hub" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#b0bec9" />
          <stop offset="100%" stopColor="#455a64" />
        </radialGradient>
        <filter id="cy-sh" x="-5%" y="-5%" width="115%" height="120%">
          <feDropShadow dx="1" dy="2" stdDeviation="2.5" floodOpacity="0.28" />
        </filter>
      </defs>

      <ellipse cx="152" cy="159" rx="136" ry="5" fill="#000" opacity="0.2" />

      {/* barre traction */}
      <rect x="5" y="118" width="24" height="4" fill="#455a64" rx="1" />
      <circle cx="7" cy="120" r="5.5" fill="#37474f" stroke="#263238" strokeWidth="1.5" />

      {/* châssis */}
      <rect x="27" y="115" width="256" height="7" fill="#607d8b" rx="2" />

      {/* béquille avant */}
      <rect x="44" y="122" width="6" height="14" fill="#546e7a" />
      <rect x="40" y="134" width="14" height="4" fill="#455a64" rx="1" />

      {/* corps bas */}
      <rect x="27" y="95" width="256" height="22" fill="url(#cy-low)" rx="2" />

      {/* corps principal */}
      <rect x="27" y="30" width="256" height="67" fill="url(#cy-body)"
        rx="5" stroke="#b0bec9" strokeWidth="1" filter="url(#cy-sh)" />

      {/* capot avant */}
      <rect x="27" y="30" width="58" height="67" fill="#d8e4ee" rx="5" />
      <rect x="31" y="30" width="54" height="67" fill="#d8e4ee" />
      <rect x="33" y="42" width="44" height="28" fill="#b8cad8" rx="3" stroke="#8fa5b5" strokeWidth="1" />
      <circle cx="55" cy="86" r="4.5" fill="#78909c" stroke="#546e7a" strokeWidth="1" />

      {/* logo Ydem */}
      <YdemLogo cx={164} cy={68} s={1.02} />

      {/* grille ventilation droite */}
      <rect x="248" y="34" width="31" height="59" fill="#607d8b" rx="3" stroke="#546e7a" strokeWidth="1" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
        <rect key={i} x="250" y={38 + i * 6.8} width="27" height="3.8" fill="#455a64" rx="1" />
      ))}

      {/* sorties air dessus */}
      <rect x="90" y="22" width="17" height="10" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />
      <rect x="116" y="22" width="17" height="10" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />
      <rect x="94" y="16" width="10" height="8" fill="#607d8b" rx="1" />
      <rect x="120" y="16" width="10" height="8" fill="#607d8b" rx="1" />

      {/* roues */}
      {[84, 216].map(cx => (
        <g key={cx}>
          <circle cx={cx} cy={124} r={27} fill="url(#cy-tyre)" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx={cx} cy={124} r={20} fill="none" stroke="#374151" strokeWidth="1.5" />
          <circle cx={cx} cy={124} r={12} fill="url(#cy-hub)" />
          <circle cx={cx} cy={124} r={4.5} fill="#263238" />
          {[0, 51.4, 102.8, 154.2, 205.7, 257.1].map(a => (
            <circle key={a}
              cx={cx + 8 * Math.cos((a * Math.PI) / 180)}
              cy={124 + 8 * Math.sin((a * Math.PI) / 180)}
              r={1.8} fill="#607d8b" />
          ))}
        </g>
      ))}
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   COMPRESSEUR COMPAIR YDEM — double essieu
══════════════════════════════════════════════════════════ */
function CompresseurCompairSVG() {
  return (
    <svg viewBox="0 0 315 170" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id="cca-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="60%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#9eb3c0" />
        </linearGradient>
        <linearGradient id="cca-low" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8fa8b5" />
          <stop offset="100%" stopColor="#5a7a8a" />
        </linearGradient>
        <radialGradient id="cca-hub" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#b0bec9" />
          <stop offset="100%" stopColor="#455a64" />
        </radialGradient>
        <filter id="cca-sh" x="-5%" y="-5%" width="115%" height="120%">
          <feDropShadow dx="1" dy="2" stdDeviation="2.5" floodOpacity="0.28" />
        </filter>
      </defs>

      <ellipse cx="157" cy="167" rx="142" ry="5" fill="#000" opacity="0.2" />

      {/* barre traction */}
      <rect x="5" y="127" width="22" height="4" fill="#455a64" rx="1" />
      <circle cx="7" cy="129" r="5.5" fill="#37474f" stroke="#263238" strokeWidth="1.5" />

      {/* châssis double essieu */}
      <rect x="25" y="124" width="268" height="7" fill="#607d8b" rx="2" />

      {/* corps bas */}
      <rect x="25" y="102" width="268" height="25" fill="url(#cca-low)" rx="2" />

      {/* corps principal — plus haut */}
      <rect x="25" y="24" width="268" height="80" fill="url(#cca-body)"
        rx="6" stroke="#b0bec9" strokeWidth="1.2" filter="url(#cca-sh)" />

      {/* capot avant */}
      <rect x="25" y="24" width="56" height="80" fill="#d5e2ec" rx="6" />
      <rect x="29" y="24" width="52" height="80" fill="#d5e2ec" />
      <rect x="31" y="38" width="42" height="30" fill="#b5c8d8" rx="3" stroke="#8fa5b5" strokeWidth="1" />
      <circle cx="52" cy="90" r="4.5" fill="#78909c" stroke="#546e7a" strokeWidth="1" />

      {/* logo Ydem */}
      <YdemLogo cx={170} cy={72} s={1.05} />

      {/* tuyau sortie sur le toit */}
      <rect x="96" y="14" width="18" height="12" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />
      <ellipse cx="105" cy="14" rx="9" ry="4" fill="#607d8b" />
      <rect x="128" y="14" width="18" height="12" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />
      <ellipse cx="137" cy="14" rx="9" ry="4" fill="#607d8b" />

      {/* grille ventilation droite */}
      <rect x="252" y="28" width="37" height="74" fill="#607d8b" rx="3" stroke="#546e7a" strokeWidth="1" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => (
        <rect key={i} x="254" y={32 + i * 7.5} width="33" height="4" fill="#455a64" rx="1" />
      ))}

      {/* double essieu — 4 roues */}
      {[72, 100, 200, 228].map(cx => (
        <g key={cx}>
          <circle cx={cx} cy={133} r={24} fill="#1f2937" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx={cx} cy={133} r={17} fill="none" stroke="#374151" strokeWidth="1.5" />
          <circle cx={cx} cy={133} r={10} fill="url(#cca-hub)" />
          <circle cx={cx} cy={133} r={4} fill="#263238" />
          {[0, 60, 120, 180, 240, 300].map(a => (
            <circle key={a}
              cx={cx + 6.5 * Math.cos((a * Math.PI) / 180)}
              cy={133 + 6.5 * Math.sin((a * Math.PI) / 180)}
              r={1.5} fill="#607d8b" />
          ))}
        </g>
      ))}
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   COMPRESSEUR 10/105 — skid fixe (pas de roues)
══════════════════════════════════════════════════════════ */
function CompresseurSkidSVG() {
  return (
    <svg viewBox="0 0 245 132" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id="csk-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="60%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#9eb3c0" />
        </linearGradient>
        <filter id="csk-sh" x="-5%" y="-5%" width="115%" height="120%">
          <feDropShadow dx="1" dy="2" stdDeviation="2" floodOpacity="0.25" />
        </filter>
      </defs>

      <ellipse cx="122" cy="129" rx="112" ry="5" fill="#000" opacity="0.2" />

      {/* skid — cadre plat */}
      <rect x="8" y="108" width="228" height="10" fill="#546e7a" rx="2" stroke="#455a64" strokeWidth="1" />
      <rect x="8" y="108" width="44" height="16" fill="#455a64" rx="2" />
      <rect x="192" y="108" width="44" height="16" fill="#455a64" rx="2" />
      {[20, 58, 165, 202].map(x => (
        <rect key={x} x={x} y={122} width={14} height={5} fill="#37474f" rx="1" />
      ))}

      {/* corps bas */}
      <rect x="12" y="88" width="220" height="22" fill="#8fa5b5" rx="2" />

      {/* corps principal compact */}
      <rect x="12" y="22" width="220" height="68" fill="url(#csk-body)"
        rx="5" stroke="#b0bec9" strokeWidth="1.2" filter="url(#csk-sh)" />

      {/* capot avant */}
      <rect x="12" y="22" width="50" height="68" fill="#d5e2ec" rx="5" />
      <rect x="16" y="22" width="46" height="68" fill="#d5e2ec" />
      <rect x="18" y="34" width="38" height="24" fill="#b5c8d8" rx="3" />
      <circle cx="37" cy="78" r="4" fill="#78909c" stroke="#546e7a" strokeWidth="1" />

      {/* logo Ydem */}
      <YdemLogo cx={136} cy={60} s={0.88} />

      {/* grille */}
      <rect x="196" y="26" width="32" height="60" fill="#607d8b" rx="3" />
      {[0, 1, 2, 3, 4, 5, 6].map(i => (
        <rect key={i} x="198" y={30 + i * 7.5} width="28" height="4" fill="#455a64" rx="1" />
      ))}

      {/* sorties air */}
      <rect x="72" y="14" width="16" height="10" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />
      <rect x="95" y="14" width="16" height="10" fill="#8fa5b5" rx="2" stroke="#607d8b" strokeWidth="1" />

      {/* label */}
      <text x="122" y="101" fill="#90a4ae" fontSize="8" textAnchor="middle"
        fontFamily="sans-serif" fontWeight="700">10/105 — SKID FIXE</text>
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   SABLEUSE CLEMCO 200 L
══════════════════════════════════════════════════════════ */
function SableuseSVG() {
  return (
    <svg viewBox="0 0 118 218" width="100%" style={{ maxWidth: 118 }} aria-hidden="true">
      <defs>
        <linearGradient id="sb-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8aab88" />
          <stop offset="100%" stopColor="#4a6c4a" />
        </linearGradient>
        <linearGradient id="sb-cone" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6b8f6b" />
          <stop offset="100%" stopColor="#3d5e3d" />
        </linearGradient>
        <radialGradient id="sb-wheel" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#b91c1c" />
          <stop offset="100%" stopColor="#450a0a" />
        </radialGradient>
        <filter id="sb-sh" x="-10%" y="-5%" width="125%" height="115%">
          <feDropShadow dx="1" dy="2" stdDeviation="2.5" floodOpacity="0.3" />
        </filter>
      </defs>

      <ellipse cx="59" cy="214" rx="52" ry="5" fill="#000" opacity="0.2" />

      {/* couvercle bombé */}
      <ellipse cx="59" cy="42" rx="40" ry="8" fill="#8aab88" stroke="#4a6c4a" strokeWidth="1.5" />
      <ellipse cx="59" cy="39" rx="36" ry="6" fill="#9aba98" opacity="0.55" />
      <circle cx="59" cy="42" r="7" fill="#546e7a" stroke="#455a64" strokeWidth="1" />
      <circle cx="59" cy="42" r="3" fill="#37474f" />

      {/* corps cylindrique */}
      <rect x="19" y="42" width="80" height="92" fill="url(#sb-body)"
        stroke="#4a6c4a" strokeWidth="1.5" filter="url(#sb-sh)" />
      <rect x="19" y="42" width="15" height="92" fill="#fff" opacity="0.11" />
      <rect x="19" y="42" width="80" height="9" fill="#9aba98" opacity="0.3" />

      {/* badge Clemco */}
      <rect x="26" y="60" width="66" height="28" fill="#1a3d1a" rx="4" stroke="#0d260d" strokeWidth="1.5" />
      <rect x="27" y="61" width="64" height="11" fill="#2d6a2d" rx="3" />
      <text x="59" y="70" fill="#fff" fontSize="8.5" fontWeight="900"
        textAnchor="middle" fontFamily="sans-serif">CLEMCO</text>
      <text x="59" y="82" fill="#86efac" fontSize="6.5" textAnchor="middle"
        fontFamily="sans-serif">INTERNATIONAL</text>

      {/* 200L */}
      <text x="59" y="118" fill="#c4e8c4" fontSize="14" fontWeight="900"
        textAnchor="middle" fontFamily="sans-serif">200 L</text>

      {/* tuyau flexible côté droit */}
      <path d="M99,88 Q116,80 113,66 Q110,56 103,54"
        fill="none" stroke="#455a64" strokeWidth="5" strokeLinecap="round" />
      <circle cx="103" cy="54" r="5" fill="#546e7a" stroke="#37474f" strokeWidth="1" />

      {/* partie conique */}
      <polygon points="19,134 99,134 82,164 36,164" fill="url(#sb-cone)"
        stroke="#4a6c4a" strokeWidth="1.5" />
      <polygon points="19,134 99,134 82,164 36,164" fill="#000" opacity="0.1" />

      {/* vanne sortie */}
      <rect x="42" y="164" width="34" height="13" fill="#455a64" rx="2" stroke="#37474f" strokeWidth="1.5" />
      <rect x="36" y="173" width="46" height="7" fill="#37474f" rx="2" />
      <rect x="47" y="180" width="22" height="7" fill="#ca8a04" rx="2" />

      {/* cadre pieds */}
      <line x1="28" y1="164" x2="22" y2="202" stroke="#37474f" strokeWidth="4" strokeLinecap="round" />
      <line x1="90" y1="164" x2="96" y2="202" stroke="#37474f" strokeWidth="4" strokeLinecap="round" />
      <line x1="22" y1="200" x2="30" y2="200" stroke="#37474f" strokeWidth="2.5" />
      <line x1="88" y1="200" x2="96" y2="200" stroke="#37474f" strokeWidth="2.5" />

      {/* roues rouges */}
      {[[22, 200], [96, 200]].map(([cx, cy], i) => (
        <g key={i}>
          <circle cx={cx} cy={cy} r={12} fill="url(#sb-wheel)" stroke="#7f1d1d" strokeWidth="2" />
          <circle cx={cx} cy={cy} r={6.5} fill="#991b1b" />
          <circle cx={cx} cy={cy} r={3} fill="#450a0a" />
          {[0, 72, 144, 216, 288].map(a => (
            <line key={a}
              x1={cx + 3 * Math.cos((a * Math.PI) / 180)}
              y1={cy + 3 * Math.sin((a * Math.PI) / 180)}
              x2={cx + 8.5 * Math.cos((a * Math.PI) / 180)}
              y2={cy + 8.5 * Math.sin((a * Math.PI) / 180)}
              stroke="#7f1d1d" strokeWidth="1.5" />
          ))}
        </g>
      ))}
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   DÉPOUSSIÉREUR 7,5 KW — tour verte à manches filtrantes
══════════════════════════════════════════════════════════ */
function Depoussiereur75SVG() {
  return (
    <svg viewBox="0 0 142 218" width="100%" style={{ maxWidth: 142 }} aria-hidden="true">
      <defs>
        <linearGradient id="d75-cab" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4d7a4d" />
          <stop offset="100%" stopColor="#2a4a2a" />
        </linearGradient>
        <linearGradient id="d75-bag" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5a8f5a" />
          <stop offset="100%" stopColor="#3a5e3a" />
        </linearGradient>
        <filter id="d75-sh" x="-5%" y="-5%" width="115%" height="115%">
          <feDropShadow dx="1" dy="2" stdDeviation="2.5" floodOpacity="0.3" />
        </filter>
      </defs>

      <ellipse cx="71" cy="214" rx="62" ry="5" fill="#000" opacity="0.2" />

      {/* ═══ 6 MANCHES FILTRANTES ═══ */}
      {[14, 33, 52, 71, 90, 109].map((x, i) => (
        <g key={i}>
          <rect x={x} y="6" width="14" height="80" fill="url(#d75-bag)" rx="7" stroke="#2a4a2a" strokeWidth="1.2" />
          <rect x={x} y="6" width="5" height="80" fill="#fff" opacity="0.09" style={{ borderRadius: '7px 0 0 7px' }} />
          <ellipse cx={x + 7} cy="6" rx="7" ry="3.5" fill="#6a9f6a" stroke="#2a4a2a" strokeWidth="1" />
          <line x1={x} y1="28" x2={x + 14} y2="28" stroke="#2a4a2a" strokeWidth="0.8" />
          <line x1={x} y1="54" x2={x + 14} y2="54" stroke="#2a4a2a" strokeWidth="0.8" />
          {/* collier de fixation bas */}
          <rect x={x - 2} y={82} width={18} height={5} fill="#1a3d1a" rx="2" />
        </g>
      ))}

      {/* plaque de montage */}
      <rect x="10" y="85" width="122" height="10" fill="#1a3d1a" stroke="#0d260d" strokeWidth="1.5" />

      {/* ═══ CORPS CABINET ═══ */}
      <rect x="10" y="94" width="122" height="92" fill="url(#d75-cab)"
        rx="4" stroke="#2a4a2a" strokeWidth="1.5" filter="url(#d75-sh)" />
      <rect x="10" y="94" width="22" height="92" fill="#fff" opacity="0.08" />

      {/* panneau de contrôle */}
      <rect x="16" y="102" width="52" height="38" fill="#1a3d1a" rx="3" stroke="#0d260d" strokeWidth="1" />
      <circle cx="27" cy="115" r="5" fill="#22c55e" stroke="#15803d" strokeWidth="1.5" />
      <circle cx="27" cy="115" r="2.5" fill="#86efac" />
      <circle cx="42" cy="115" r="5" fill="#f59e0b" stroke="#d97706" strokeWidth="1.5" />
      <circle cx="57" cy="115" r="5" fill="#ef4444" stroke="#dc2626" strokeWidth="1.5" />
      <rect x="20" y="126" width="40" height="8" fill="#15803d" rx="3" />
      <text x="40" y="133" fill="#fff" fontSize="6" textAnchor="middle" fontFamily="sans-serif">MARCHE</text>

      {/* boîtier électrique droite */}
      <rect x="74" y="102" width="50" height="38" fill="#0d260d" rx="3" stroke="#1a3d1a" strokeWidth="1" />
      {[84, 96, 108].map(x => (
        <line key={x} x1={x} y1="106" x2={x} y2="136" stroke="#475569" strokeWidth="1.2" />
      ))}

      {/* label puissance */}
      <text x="71" y="162" fill="#86efac" fontSize="12" fontWeight="900"
        textAnchor="middle" fontFamily="sans-serif">7,5 KW</text>

      {/* ═══ TRÉMIE COLLECTE ═══ */}
      <polygon points="10,186 132,186 112,208 30,208" fill="#1a3d1a" stroke="#0d260d" strokeWidth="1.5" />
      <polygon points="10,186 132,186 112,208 30,208" fill="#000" opacity="0.12" />
      <rect x="46" y="208" width="50" height="8" fill="#2a4a2a" rx="2" stroke="#0d260d" strokeWidth="1" />
      <rect x="56" y="211" width="30" height="5" fill="#0d260d" rx="1" />

      {/* pieds */}
      <rect x="10" y="200" width="20" height="12" fill="#1a3d1a" rx="2" />
      <rect x="112" y="200" width="20" height="12" fill="#1a3d1a" rx="2" />
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   DÉPOUSSIÉREUR 22 KW — industriel sur remorque bleue
   Caractéristique : grosse gaine ronde d'aspiration
══════════════════════════════════════════════════════════ */
function Depoussiereur22SVG() {
  return (
    <svg viewBox="0 0 300 198" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id="d22-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id="d22-remorque" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#1e40af" />
        </linearGradient>
        <radialGradient id="d22-tyre" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#374151" />
          <stop offset="100%" stopColor="#111827" />
        </radialGradient>
        <filter id="d22-sh" x="-5%" y="-5%" width="115%" height="120%">
          <feDropShadow dx="1" dy="2" stdDeviation="2.5" floodOpacity="0.28" />
        </filter>
      </defs>

      <ellipse cx="150" cy="195" rx="142" ry="5" fill="#000" opacity="0.22" />

      {/* ═══ REMORQUE BLEUE ═══ */}
      <rect x="8" y="160" width="278" height="22" fill="url(#d22-remorque)"
        rx="4" stroke="#1e40af" strokeWidth="1.5" />
      {[80, 160, 240].map(x => (
        <line key={x} x1={x} y1="160" x2={x} y2="182" stroke="#1e40af" strokeWidth="1" />
      ))}
      <rect x="4" y="165" width="10" height="4" fill="#1e3a8a" />
      <circle cx="5" cy="167" r="4.5" fill="#1e3a8a" stroke="#1e40af" strokeWidth="1" />

      {/* roues remorque */}
      {[60, 212].map(cx => (
        <g key={cx}>
          <circle cx={cx} cy={174} r={20} fill="url(#d22-tyre)" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx={cx} cy={174} r={13} fill="none" stroke="#374151" strokeWidth="1.5" />
          <circle cx={cx} cy={174} r={7} fill="#4b5563" />
          <circle cx={cx} cy={174} r={3} fill="#1f2937" />
          {[0, 60, 120, 180, 240, 300].map(a => (
            <circle key={a}
              cx={cx + 5 * Math.cos((a * Math.PI) / 180)}
              cy={174 + 5 * Math.sin((a * Math.PI) / 180)}
              r={1.5} fill="#6b7280" />
          ))}
        </g>
      ))}

      {/* ═══ CORPS PRINCIPAL BLANC ═══ */}
      <rect x="12" y="52" width="210" height="110" fill="url(#d22-body)"
        rx="5" stroke="#94a3b8" strokeWidth="1.5" filter="url(#d22-sh)" />
      <rect x="12" y="52" width="210" height="15" fill="#fff" opacity="0.4" />

      {/* panneau gauche contrôle */}
      <rect x="18" y="62" width="64" height="46" fill="#d1d5db" rx="3" stroke="#9ca3af" strokeWidth="1" />
      <rect x="20" y="64" width="60" height="14" fill="#94a3b8" rx="2" />
      <text x="50" y="74" fill="#fff" fontSize="7" textAnchor="middle"
        fontFamily="sans-serif" fontWeight="700">DONALDSON</text>
      <circle cx="28" cy="90" r="5" fill="#22c55e" stroke="#15803d" strokeWidth="1" />
      <circle cx="44" cy="90" r="5" fill="#f59e0b" stroke="#d97706" strokeWidth="1" />
      <circle cx="60" cy="90" r="5" fill="#ef4444" stroke="#dc2626" strokeWidth="1" />
      <rect x="22" y="100" width="54" height="5" fill="#9ca3af" rx="1" />

      {/* grilles aération corps */}
      <rect x="88" y="60" width="126" height="94" fill="#d1d5db" rx="2" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => (
        <line key={i} x1="90" y1={64 + i * 9} x2="212" y2={64 + i * 9}
          stroke="#94a3b8" strokeWidth="1.2" />
      ))}
      {[0, 1, 2, 3].map(i => (
        <line key={i} x1={100 + i * 30} y1="60" x2={100 + i * 30} y2="154"
          stroke="#9ca3af" strokeWidth="0.8" />
      ))}

      {/* label */}
      <text x="112" y="145" fill="#64748b" fontSize="12" fontWeight="900"
        textAnchor="middle" fontFamily="sans-serif">22 KW</text>

      {/* ═══ GAINE ASPIRATION RONDE — très caractéristique ═══ */}
      {/* corps de la gaine horizontal */}
      <rect x="220" y="82" width="56" height="32" fill="#94a3b8" rx="16" stroke="#64748b" strokeWidth="1.5" />
      {/* embout entrée */}
      <ellipse cx="276" cy="98" rx="18" ry="16" fill="#8fa5b5" stroke="#64748b" strokeWidth="1.5" />
      <ellipse cx="276" cy="98" rx="13" ry="11" fill="#64748b" />
      <ellipse cx="276" cy="98" rx="8" ry="7" fill="#475569" />
      {/* coude montée vers le haut */}
      <path d="M252,82 Q260,36 248,16 Q242,6 232,4"
        fill="none" stroke="#94a3b8" strokeWidth="20" strokeLinecap="round" />
      <path d="M252,82 Q260,36 248,16 Q242,6 232,4"
        fill="none" stroke="#64748b" strokeWidth="14" strokeLinecap="round" />
      <path d="M252,82 Q260,36 248,16 Q242,6 232,4"
        fill="none" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
      {/* chapeau sortie */}
      <ellipse cx="232" cy="4" rx="10" ry="5" fill="#475569" stroke="#334155" strokeWidth="1.5" />
      <ellipse cx="232" cy="2" rx="8" ry="3" fill="#334155" />

      {/* trémie collecte bas */}
      <polygon points="12,162 222,162 200,182 34,182"
        fill="#b0bec9" stroke="#94a3b8" strokeWidth="1.5" />
      <polygon points="12,162 222,162 200,182 34,182" fill="#000" opacity="0.08" />
      <rect x="88" y="182" width="60" height="8" fill="#9ca3af" rx="2" />

      {/* pieds */}
      <rect x="14" y="154" width="20" height="10" fill="#94a3b8" rx="2" />
      <rect x="200" y="154" width="20" height="10" fill="#94a3b8" rx="2" />
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   MINI SVGs pour la page de suivi (sans dégradé → pas de
   conflit d'ID quand affichés en plusieurs exemplaires)
══════════════════════════════════════════════════════════ */
export function SableuseMiniSVG({ active = false }: { active?: boolean }) {
  const body = active ? '#5a8f5a' : '#4a6a72'
  const dark  = active ? '#2d5a2d' : '#2d4a52'
  return (
    <svg viewBox="0 0 60 108" width={52} height={93} aria-hidden="true">
      <ellipse cx="30" cy="21" rx="20" ry="5" fill={body} stroke={dark} strokeWidth="1.2"/>
      <circle cx="30" cy="21" r="4" fill="#546e7a" stroke="#37474f" strokeWidth="0.8"/>
      <rect x="10" y="21" width="40" height="44" fill={body} stroke={dark} strokeWidth="1.2"/>
      <rect x="10" y="21" width="8" height="44" fill="#fff" opacity="0.09"/>
      <rect x="14" y="30" width="32" height="13" fill="#1a3d1a" rx="2.5"/>
      <text x="30" y="40" fill="#fff" fontSize="5" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">CLEMCO</text>
      <text x="30" y="56" fill={active ? '#c4e8c4' : '#94a3b8'} fontSize="7" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">200 L</text>
      <polygon points="10,65 50,65 40,82 20,82" fill={dark} stroke={dark} strokeWidth="1.2"/>
      <rect x="22" y="82" width="16" height="6" fill="#546e7a" rx="1.5"/>
      <line x1="17" y1="82" x2="12" y2="100" stroke="#37474f" strokeWidth="3" strokeLinecap="round"/>
      <line x1="43" y1="82" x2="48" y2="100" stroke="#37474f" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="12" cy="100" r="6" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1.5"/>
      <circle cx="12" cy="100" r="2.5" fill="#7f1d1d"/>
      <circle cx="48" cy="100" r="6" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1.5"/>
      <circle cx="48" cy="100" r="2.5" fill="#7f1d1d"/>
    </svg>
  )
}

export function CompresseurMiniSVG() {
  /* Compresseur 12/235 TRAK — remorque simple essieu, vue de côté */
  return (
    <svg viewBox="0 0 158 80" width={126} height={64} aria-hidden="true">
      {/* Barre de traction */}
      <rect x="0" y="34" width="20" height="4" fill="#78909c" rx="2"/>
      <circle cx="2.5" cy="36" r="4" fill="#455a64" stroke="#37474f" strokeWidth="1.2"/>

      {/* Carrosserie — bande grise basse */}
      <rect x="18" y="37" width="132" height="14" fill="#78909c" rx="0"/>
      {/* Carrosserie — corps blanc */}
      <rect x="18" y="8" width="132" height="30" fill="#f1f5f9"/>
      {/* Bordure générale */}
      <rect x="18" y="8" width="132" height="43" fill="none" stroke="#9ca3af" strokeWidth="1.5" rx="3"/>

      {/* Grille de ventilation (côté droit) */}
      <rect x="134" y="10" width="14" height="28" fill="#607d8b" rx="2"/>
      {[0,1,2,3].map(i=>(
        <rect key={i} x="135" y={14+i*5} width="12" height="2.5" fill="#455a64" rx="1"/>
      ))}

      {/* Tuyau d'échappement */}
      <rect x="122" y="1" width="5" height="9" fill="#78909c" rx="2"/>
      <ellipse cx="124.5" cy="2" rx="3.5" ry="1.5" fill="#455a64"/>

      {/* Logo Ydem */}
      <text x="74" y="27" fill="#3FA0D6" fontSize="14" fontWeight="900" fontStyle="italic" textAnchor="middle" fontFamily="Georgia,serif">Ydem</text>
      <ellipse cx="74" cy="32" rx="26" ry="3.5" fill="none" stroke="#3FA0D6" strokeWidth="1.5"/>

      {/* Essieu */}
      <rect x="44" y="51" width="72" height="3" fill="#455a64"/>

      {/* Roue gauche */}
      <circle cx="58" cy="67" r="13" fill="#1f2937" stroke="#111827" strokeWidth="1.5"/>
      <circle cx="58" cy="67" r="5.5" fill="#374151"/>
      {[0,1,2,3,4,5].map(i=>{
        const a=i*Math.PI/3
        return <line key={i} x1={58+Math.cos(a)*3} y1={67+Math.sin(a)*3} x2={58+Math.cos(a)*5} y2={67+Math.sin(a)*5} stroke="#94a3b8" strokeWidth="1.2"/>
      })}
      <circle cx="58" cy="67" r="2.5" fill="#1f2937"/>

      {/* Roue droite */}
      <circle cx="102" cy="67" r="13" fill="#1f2937" stroke="#111827" strokeWidth="1.5"/>
      <circle cx="102" cy="67" r="5.5" fill="#374151"/>
      {[0,1,2,3,4,5].map(i=>{
        const a=i*Math.PI/3
        return <line key={i} x1={102+Math.cos(a)*3} y1={67+Math.sin(a)*3} x2={102+Math.cos(a)*5} y2={67+Math.sin(a)*5} stroke="#94a3b8" strokeWidth="1.2"/>
      })}
      <circle cx="102" cy="67" r="2.5" fill="#1f2937"/>
    </svg>
  )
}

export function DepoussiereurMiniSVG() {
  /* Dépoussiéreur 22 KW Donaldson — caisson blanc, filtres cartouche en haut, turbine centrifuge à droite, châssis bleu */
  return (
    <svg viewBox="0 0 130 96" width={110} height={82} aria-hidden="true">
      {/* Châssis bleu (pieds) */}
      <rect x="6" y="82" width="88" height="6" fill="#3FA0D6" rx="1.5"/>
      <rect x="10" y="70" width="5" height="14" fill="#2d8cbf"/>
      <rect x="26" y="70" width="5" height="14" fill="#2d8cbf"/>
      <rect x="54" y="70" width="5" height="14" fill="#2d8cbf"/>
      <rect x="74" y="70" width="5" height="14" fill="#2d8cbf"/>

      {/* Corps principal — caisson blanc */}
      <rect x="4" y="32" width="86" height="40" fill="#f1f5f9" rx="3" stroke="#9ca3af" strokeWidth="1.5"/>
      {/* Reflet latéral */}
      <rect x="4" y="32" width="12" height="40" fill="#fff" opacity="0.45" rx="3"/>

      {/* Filtres cartouche en haut (7 cylindres verticaux) */}
      {[0,1,2,3,4,5,6].map(i=>(
        <g key={i}>
          <rect x={7+i*12} y="6" width="9" height="28" fill="#d1d5db" rx="4.5" stroke="#9ca3af" strokeWidth="0.9"/>
          <ellipse cx={11.5+i*12} cy="6" rx="4.5" ry="2.2" fill="#e5e7eb" stroke="#9ca3af" strokeWidth="0.9"/>
          <ellipse cx={11.5+i*12} cy="33" rx="4.5" ry="2.2" fill="#b0bac6" stroke="#9ca3af" strokeWidth="0.9"/>
        </g>
      ))}
      {/* Barre supérieure reliant les filtres */}
      <rect x="4" y="31" width="86" height="4" fill="#9ca3af"/>

      {/* Logo Ydem */}
      <text x="44" y="56" fill="#3FA0D6" fontSize="10" fontWeight="900" fontStyle="italic" textAnchor="middle" fontFamily="Georgia,serif">Ydem</text>
      <ellipse cx="44" cy="60" rx="18" ry="2.5" fill="none" stroke="#3FA0D6" strokeWidth="1.3"/>

      {/* Panneau de commande (bas droite du caisson) */}
      <rect x="60" y="42" width="22" height="22" fill="#e2e8f0" rx="2" stroke="#9ca3af" strokeWidth="1"/>
      <circle cx="68" cy="50" r="3" fill="#22c55e" stroke="#15803d" strokeWidth="0.8"/>
      <circle cx="76" cy="50" r="3" fill="#dc2626" stroke="#991b1b" strokeWidth="0.8"/>
      <rect x="63" y="56" width="15" height="3" fill="#94a3b8" rx="1"/>

      {/* Turbine centrifuge (côté droit) — boîtier en escargot */}
      <circle cx="111" cy="54" r="18" fill="#d1d5db" stroke="#9ca3af" strokeWidth="1.5"/>
      <circle cx="111" cy="54" r="10" fill="#b0bac6" stroke="#94a3b8" strokeWidth="1"/>
      <circle cx="111" cy="54" r="5" fill="#78909c"/>
      <circle cx="111" cy="54" r="2" fill="#455a64"/>
      {/* Pale de turbine (traits rayonnants) */}
      {[0,1,2,3,4,5,6,7].map(i=>{
        const a=i*Math.PI/4
        return <line key={i} x1={111+Math.cos(a)*5} y1={54+Math.sin(a)*5} x2={111+Math.cos(a)*9} y2={54+Math.sin(a)*9} stroke="#78909c" strokeWidth="1.5"/>
      })}
      {/* Gaine de sortie de la turbine (vers le bas) */}
      <rect x="104" y="70" width="14" height="12" fill="#d1d5db" stroke="#9ca3af" strokeWidth="1"/>
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   TRÉMIE MINI — icône hopper inox pour les cartes
══════════════════════════════════════════════════════════ */
export function TremieMiniSVG() {
  return (
    <svg viewBox="0 0 60 90" width={34} height={51} aria-hidden="true">
      {/* tube entrée abrasif */}
      <rect x="20" y="0" width="20" height="5" fill="#6b8fa0" stroke="#546e7a" strokeWidth="0.8" rx="1"/>
      {/* rebord supérieur */}
      <rect x="4" y="4" width="52" height="5" fill="#8fa5b5" stroke="#546e7a" strokeWidth="0.9" rx="1"/>
      {/* corps inox */}
      <rect x="4" y="8" width="52" height="40" fill="#d1d5db" stroke="#9ca3af" strokeWidth="1"/>
      {/* reflet latéral */}
      <rect x="4" y="8" width="10" height="40" fill="#fff" opacity="0.22"/>
      {/* lignes tôle */}
      <line x1="4" y1="21" x2="56" y2="21" stroke="#9ca3af" strokeWidth="0.7"/>
      <line x1="4" y1="34" x2="56" y2="34" stroke="#9ca3af" strokeWidth="0.7"/>
      {/* label INOX */}
      <text x="30" y="30" fill="#9ca3af" fontSize="7" fontWeight="700" textAnchor="middle" fontFamily="sans-serif">INOX</text>
      {/* partie conique */}
      <polygon points="4,48 56,48 44,65 16,65" fill="#aab5c4" stroke="#9ca3af" strokeWidth="1"/>
      {/* vanne sortie */}
      <rect x="20" y="65" width="20" height="7" fill="#6b7280" rx="1.5" stroke="#4b5563" strokeWidth="0.8"/>
      {/* pieds */}
      <rect x="6"  y="72" width="6" height="9" fill="#546e7a" rx="1"/>
      <rect x="48" y="72" width="6" height="9" fill="#546e7a" rx="1"/>
      {/* base */}
      <rect x="4" y="81" width="52" height="3" fill="#455a64" rx="1"/>
      {/* ombre sol */}
      <ellipse cx="30" cy="87" rx="26" ry="3" fill="#000" opacity="0.10"/>
    </svg>
  )
}

/* ══════════════════════════════════════════════════════════
   CATALOGUE CONFIG
══════════════════════════════════════════════════════════ */
type EqType = Equipement['type']

interface TypeInfo {
  label: string
  description: string
  flotte: string
  color: string
  modeles: { nom: string; svg: React.ReactNode; tag: string }[]
}

const CATALOGUE: Record<EqType, TypeInfo> = {
  conteneur: {
    label: 'Conteneur',
    description: "Ateliers mobiles de sablage. Chaque conteneur embarque 2 trémies inox sur le toit qui alimentent les sableuses par gravité.",
    flotte: 'Flotte : 2 conteneurs',
    color: '#3FA0D6',
    modeles: [
      { nom: 'Conteneur Ydem 10 pieds', svg: <ConteneurSVG />, tag: '2 trémies inox montées sur le toit' },
    ],
  },
  compresseur: {
    label: 'Compresseur',
    description: "Compresseurs diesel produisant l'air comprimé pour les sableuses. Modèles sur remorque (mobiles) ou sur skid (fixe).",
    flotte: 'Flotte : 4× 12/235 · 1× Compair · 1× 10/105',
    color: '#3b82f6',
    modeles: [
      { nom: 'Atlas Copco 12/235', svg: <CompresseurYdemSVG />, tag: '4 unités — remorque simple essieu' },
      { nom: 'Compair', svg: <CompresseurCompairSVG />, tag: '1 unité — remorque double essieu' },
      { nom: '10/105', svg: <CompresseurSkidSVG />, tag: '1 unité — skid fixe' },
    ],
  },
  tremie: {
    label: 'Trémie',
    description: "Trémies inox fixées sur le toit des conteneurs. Remplies d'abrasif, elles alimentent les sableuses par gravité via un tuyau flexible.",
    flotte: 'Flotte : 2 conteneurs × 2 trémies',
    color: '#f59e0b',
    modeles: [
      { nom: 'Trémie inox conteneur', svg: <TremieSVG />, tag: 'Inox — sur toit conteneur 10 pieds' },
    ],
  },
  sableuse: {
    label: 'Sableuse',
    description: "Cuves à pression Clemco 200 L. La cuve pressurisée projette le mélange air/abrasif sur la surface à traiter via une lance.",
    flotte: 'Flotte : 12 sableuses Clemco 200 L',
    color: '#8b5cf6',
    modeles: [
      { nom: 'Clemco 200 L', svg: <SableuseSVG />, tag: '12 unités — roues rouges' },
    ],
  },
  'depoussiéreur': {
    label: 'Dépoussiéreur',
    description: "Filtrent les poussières générées pendant le sablage. Le 22 KW est un modèle industriel Donaldson sur remorque bleue avec grosse gaine d'aspiration ; les 7,5 KW sont des tours à manches filtrantes.",
    flotte: 'Flotte : 1× 22 KW · 8× 7,5 KW',
    color: '#14b8a6',
    modeles: [
      { nom: '22 KW Donaldson Torit', svg: <Depoussiereur22SVG />, tag: '1 unité — remorque bleue, gaine ronde' },
      { nom: '7,5 KW tour à manches', svg: <Depoussiereur75SVG />, tag: '8 unités — armoire verte' },
    ],
  },
}

/* ══════════════════════════════════════════════════════════
   COMPOSANT PRINCIPAL
══════════════════════════════════════════════════════════ */
export function EquipementIllustration({ type }: { type: EqType }) {
  const cfg = CATALOGUE[type]
  if (!cfg) return null

  return (
    <div style={{
      background: '#1e293b',
      borderRadius: '0.85rem',
      padding: '1rem',
      border: `1px solid ${cfg.color}40`,
      marginBottom: '0.5rem',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: cfg.color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Référence visuelle
        </span>
        <span style={{ fontSize: '0.72rem', color: '#64748b', background: '#0f172a', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
          {cfg.flotte}
        </span>
      </div>

      <p style={{ margin: '0 0 0.85rem', fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.5 }}>
        {cfg.description}
      </p>

      <div style={{ display: 'flex', gap: '0.75rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
        {cfg.modeles.map(m => (
          <div key={m.nom} style={{
            flexShrink: 0,
            background: '#0f172a',
            borderRadius: '0.65rem',
            padding: '0.75rem',
            border: '1px solid #334155',
            minWidth: 180,
            maxWidth: 260,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 110 }}>
              {m.svg}
            </div>
            <p style={{ margin: '0.5rem 0 0.15rem', fontSize: '0.78rem', fontWeight: 700, color: '#e2e8f0', textAlign: 'center' }}>
              {m.nom}
            </p>
            <p style={{ margin: 0, fontSize: '0.68rem', color: '#64748b', textAlign: 'center' }}>
              {m.tag}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
