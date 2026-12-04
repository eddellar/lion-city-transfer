/**
 * Anime Visual Novel Character Portrait Renderer & Manga Emotion FX Rig
 * for 《狮城转学生：校园大侦探》 (Lion City Transfer Student).
 *
 * Uses transparent chroma-keyed cel-shaded WebP character cutouts paired with
 * pixel-locked animated inline-SVG Ace Attorney / manga emotion overlays.
 * Self-contained module: zero external imports, zero external URLs.
 */

export type CharacterArtId = 'weilin' | 'aisha' | 'marcus' | 'mstan';

export type CharacterEmotion =
  | 'neutral'
  | 'happy'
  | 'excited'
  | 'smug'
  | 'shocked'
  | 'sweat'
  | 'serious'
  | 'thinking'
  | 'determined'
  | 'proud'
  | 'strict';

export interface CharacterRenderOptions {
  talking?: boolean;
  flip?: boolean;
  className?: string;
  uid?: string;
}

export interface CharacterArtMeta {
  id: CharacterArtId;
  nameCn: string;
  nameEn: string;
  assetPath: string;
  accent: string;
  accentGlow: string;
  /** Anchor coordinates inside the 360x440 portrait coordinate space. */
  headCx: number;
  browY: number;
  eyeY: number;
  cheekLeftX: number;
  cheekRightX: number;
  cheekY: number;
  templeX: number;
  templeY: number;
  glintX: number;
  glintY: number;
}

export const CHARACTER_ART_IDS: readonly CharacterArtId[] = [
  'weilin',
  'aisha',
  'marcus',
  'mstan',
];

export const CHARACTER_EMOTIONS: readonly CharacterEmotion[] = [
  'neutral',
  'happy',
  'excited',
  'smug',
  'shocked',
  'sweat',
  'serious',
  'thinking',
  'determined',
  'proud',
  'strict',
];

export const CHARACTER_ART_META: Record<CharacterArtId, CharacterArtMeta> = {
  weilin: {
    id: 'weilin',
    nameCn: '林伟',
    nameEn: 'Wei Lin',
    assetPath: './assets/art/char-weilin.webp',
    accent: '#22C55E',
    accentGlow: '#86EFAC',
    headCx: 180,
    browY: 88,
    eyeY: 112,
    cheekLeftX: 146,
    cheekRightX: 214,
    cheekY: 132,
    templeX: 244,
    templeY: 84,
    glintX: 214,
    glintY: 105,
  },
  aisha: {
    id: 'aisha',
    nameCn: '艾莎',
    nameEn: 'Aisha',
    assetPath: './assets/art/char-aisha.webp',
    accent: '#38BDF8',
    accentGlow: '#BAE6FD',
    headCx: 168,
    browY: 108,
    eyeY: 134,
    cheekLeftX: 136,
    cheekRightX: 200,
    cheekY: 158,
    templeX: 232,
    templeY: 102,
    glintX: 196,
    glintY: 126,
  },
  marcus: {
    id: 'marcus',
    nameCn: '马库斯',
    nameEn: 'Marcus',
    assetPath: './assets/art/char-marcus.webp',
    accent: '#F97316',
    accentGlow: '#FDBA74',
    headCx: 172,
    browY: 94,
    eyeY: 120,
    cheekLeftX: 142,
    cheekRightX: 204,
    cheekY: 146,
    templeX: 234,
    templeY: 94,
    glintX: 198,
    glintY: 114,
  },
  mstan: {
    id: 'mstan',
    nameCn: '陈老师',
    nameEn: 'Ms Tan',
    assetPath: './assets/art/char-mstan.webp',
    accent: '#A855F7',
    accentGlow: '#E9D5FF',
    headCx: 176,
    browY: 98,
    eyeY: 124,
    cheekLeftX: 144,
    cheekRightX: 210,
    cheekY: 148,
    templeX: 238,
    templeY: 96,
    glintX: 208,
    glintY: 118,
  },
};

let uidSeq = 0;

function normalizeCharId(id: string): CharacterArtId {
  if (id === 'weilin' || id === 'aisha' || id === 'marcus' || id === 'mstan') {
    return id;
  }
  return 'weilin';
}

function normalizeEmotion(emotion?: string): CharacterEmotion {
  switch (emotion) {
    case 'neutral':
    case 'happy':
    case 'excited':
    case 'smug':
    case 'shocked':
    case 'sweat':
    case 'serious':
    case 'thinking':
    case 'determined':
    case 'proud':
    case 'strict':
      return emotion;
    default:
      return 'neutral';
  }
}

function sparkleStar(cx: number, cy: number, r: number, fill: string, stroke = '#182038'): string {
  const ir = +(r * 0.28).toFixed(1);
  return `<path d="M${cx} ${cy - r} L${cx + ir} ${cy - ir} L${cx + r} ${cy} L${cx + ir} ${cy + ir} L${cx} ${cy + r} L${cx - ir} ${cy + ir} L${cx - r} ${cy} L${cx - ir} ${cy - ir} Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

function buildBackAura(meta: CharacterArtMeta, emotion: CharacterEmotion, p: string): string {
  const cx = meta.headCx;
  switch (emotion) {
    case 'happy':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="220" rx="152" ry="170" fill="url(#${p}haloWarm)" opacity="0.62"/>
      </g>`;

    case 'excited': {
      const rays: string[] = [];
      for (let i = 0; i < 12; i += 1) {
        const deg = -160 + i * 14.5;
        const rad = (deg * Math.PI) / 180;
        const x1 = +(cx + Math.cos(rad) * 108).toFixed(1);
        const y1 = +(155 + Math.sin(rad) * 108).toFixed(1);
        const x2 = +(cx + Math.cos(rad) * 188).toFixed(1);
        const y2 = +(155 + Math.sin(rad) * 188).toFixed(1);
        const w = i % 2 === 0 ? 5.5 : 3;
        const col = i % 2 === 0 ? '#FBBF24' : '#FB7185';
        rays.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="0.72"/>`);
      }
      return `<g class="vn-fx-aura vn-fx-pulse" style="transform-box:fill-box;transform-origin:center">
        <ellipse cx="${cx}" cy="195" rx="166" ry="180" fill="url(#${p}haloGold)" opacity="0.78"/>
        ${rays.join('')}
      </g>`;
    }

    case 'proud': {
      const rays: string[] = [];
      for (let i = 0; i < 10; i += 1) {
        const deg = -165 + i * 18.2;
        const rad = (deg * Math.PI) / 180;
        const x1 = +(cx + Math.cos(rad) * 116).toFixed(1);
        const y1 = +(170 + Math.sin(rad) * 116).toFixed(1);
        const x2 = +(cx + Math.cos(rad) * 182).toFixed(1);
        const y2 = +(170 + Math.sin(rad) * 182).toFixed(1);
        rays.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FDE68A" stroke-width="4" stroke-linecap="round" opacity="0.58"/>`);
      }
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="200" rx="164" ry="180" fill="url(#${p}haloGold)" opacity="0.74"/>
        ${rays.join('')}
      </g>`;
    }

    case 'determined':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="220" rx="162" ry="185" fill="url(#${p}haloFire)" opacity="0.72"/>
        <g class="vn-fx-rise" opacity="0.62">
          <path d="M44 430 L56 175 L64 430 Z" fill="#F59E0B"/>
          <path d="M80 430 L90 120 L97 430 Z" fill="#FB7185"/>
          <path d="M266 430 L274 130 L283 430 Z" fill="#F59E0B"/>
          <path d="M298 430 L308 182 L318 430 Z" fill="#FB7185"/>
        </g>
      </g>`;

    case 'shocked':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="190" rx="168" ry="180" fill="url(#${p}haloShock)" opacity="0.78"/>
        <path d="M18 140 L68 122 L38 78 L96 86 L82 26 L134 54 L168 8 L206 52 L262 24 L250 82 L312 72 L286 118 L344 134 L298 164 L334 206 L284 214" fill="none" stroke="#E0F2FE" stroke-width="3.2" stroke-linejoin="round" opacity="0.55"/>
      </g>`;

    case 'smug':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="215" rx="154" ry="172" fill="url(#${p}haloAccent)" opacity="0.55"/>
        <g opacity="0.28" stroke="#FDE68A" stroke-width="2.5" stroke-linecap="round">
          <line x1="28" y1="88" x2="96" y2="28"/>
          <line x1="24" y1="114" x2="108" y2="40"/>
          <line x1="252" y1="74" x2="328" y2="18"/>
        </g>
      </g>`;

    case 'serious':
    case 'strict': {
      const col = emotion === 'strict' ? '#F43F5E' : '#38BDF8';
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="215" rx="158" ry="178" fill="url(#${p}haloCool)" opacity="0.62"/>
        <g opacity="0.4" stroke="${col}" stroke-width="2.2" stroke-linecap="round">
          <line x1="34" y1="42" x2="34" y2="230"/>
          <line x1="50" y1="76" x2="50" y2="290"/>
          <line x1="312" y1="68" x2="312" y2="284"/>
          <line x1="328" y1="36" x2="328" y2="220"/>
        </g>
      </g>`;
    }

    case 'thinking':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="210" rx="150" ry="168" fill="url(#${p}haloCool)" opacity="0.5"/>
      </g>`;

    case 'sweat':
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="205" rx="148" ry="164" fill="url(#${p}haloCool)" opacity="0.48"/>
      </g>`;

    case 'neutral':
    default:
      return `<g class="vn-fx-aura">
        <ellipse cx="${cx}" cy="228" rx="146" ry="164" fill="url(#${p}haloAccent)" opacity="0.34"/>
      </g>`;
  }
}

function buildFaceAndMangaFx(meta: CharacterArtMeta, emotion: CharacterEmotion, p: string): string {
  const { headCx, browY, eyeY, cheekLeftX, cheekRightX, cheekY, templeX, templeY, glintX, glintY } = meta;

  switch (emotion) {
    case 'neutral':
      return `<g class="vn-fx-neutral">
        <g class="vn-blink" style="transform-box:fill-box;transform-origin:center" opacity="0.42">
          <circle cx="${glintX}" cy="${eyeY - 4}" r="2.2" fill="#FFFFFF"/>
          <circle cx="${headCx - (glintX - headCx)}" cy="${eyeY - 4}" r="2.2" fill="#FFFFFF"/>
        </g>
      </g>`;

    case 'happy':
      return `<g class="vn-fx-happy">
        <!-- Warm anime cheek blush -->
        <g opacity="0.52">
          <ellipse cx="${cheekLeftX}" cy="${cheekY}" rx="17" ry="8.5" fill="url(#${p}blushGrad)"/>
          <ellipse cx="${cheekRightX}" cy="${cheekY}" rx="17" ry="8.5" fill="url(#${p}blushGrad)"/>
          <g stroke="#FB7185" stroke-width="1.5" stroke-linecap="round" opacity="0.65">
            <line x1="${cheekLeftX - 7}" y1="${cheekY + 2}" x2="${cheekLeftX - 3}" y2="${cheekY - 3}"/>
            <line x1="${cheekLeftX - 1}" y1="${cheekY + 2}" x2="${cheekLeftX + 3}" y2="${cheekY - 3}"/>
            <line x1="${cheekRightX - 4}" y1="${cheekY + 2}" x2="${cheekRightX}" y2="${cheekY - 3}"/>
            <line x1="${cheekRightX + 2}" y1="${cheekY + 2}" x2="${cheekRightX + 6}" y2="${cheekY - 3}"/>
          </g>
        </g>
        <!-- Floating golden anime sparkles -->
        <g class="vn-fx-float" style="transform-box:fill-box;transform-origin:center">
          ${sparkleStar(58, 96, 15, '#FDE047')}
          ${sparkleStar(302, 78, 17, '#FBBF24')}
          ${sparkleStar(292, 168, 11, '#FEF08A')}
          ${sparkleStar(66, 186, 10, '#FDE68A')}
          <circle cx="88" cy="60" r="4" fill="#FDE047" stroke="#182038" stroke-width="1.4"/>
          <circle cx="272" cy="46" r="3.5" fill="#FB7185" stroke="#182038" stroke-width="1.3"/>
        </g>
      </g>`;

    case 'excited':
      return `<g class="vn-fx-excited">
        <!-- Rosy energetic cheeks -->
        <g opacity="0.46">
          <ellipse cx="${cheekLeftX}" cy="${cheekY}" rx="16" ry="8" fill="url(#${p}blushGrad)"/>
          <ellipse cx="${cheekRightX}" cy="${cheekY}" rx="16" ry="8" fill="url(#${p}blushGrad)"/>
        </g>
        <!-- Eureka stars & comic excitement bursts -->
        <g class="vn-fx-pop" style="transform-box:fill-box;transform-origin:center">
          ${sparkleStar(54, 72, 18, '#FDE047')}
          ${sparkleStar(304, 68, 20, '#FBBF24')}
          ${sparkleStar(282, 142, 12, '#FB7185')}
          ${sparkleStar(74, 152, 11, '#38BDF8')}
          <!-- Comic double-flash marks -->
          <path d="M294 102 L322 92 M298 114 L328 112" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
          <path d="M64 104 L36 94 M60 116 L30 114" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
        </g>
      </g>`;

    case 'proud':
      return `<g class="vn-fx-proud">
        <g class="vn-fx-float" style="transform-box:fill-box;transform-origin:center">
          ${sparkleStar(64, 86, 16, '#FDE047')}
          ${sparkleStar(298, 72, 18, '#FBBF24')}
          ${sparkleStar(288, 160, 11, '#FFFBEB')}
          ${sparkleStar(76, 168, 10, '#FDE68A')}
          <!-- Subtle golden laurels / victory gleam -->
          <path d="M${headCx - 38} 20 Q${headCx} 8 ${headCx + 38} 20" fill="none" stroke="#FBBF24" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
          ${sparkleStar(headCx, 14, 9, '#FEF08A')}
        </g>
      </g>`;

    case 'smug':
      return `<g class="vn-fx-smug">
        <!-- Iconic anime diagonal lens/eye glint -->
        <g class="vn-fx-glint" style="transform-box:fill-box;transform-origin:center">
          <path d="M${glintX} ${glintY - 22} L${glintX + 4} ${glintY - 4} L${glintX + 22} ${glintY} L${glintX + 4} ${glintY + 4} L${glintX} ${glintY + 22} L${glintX - 4} ${glintY + 4} L${glintX - 22} ${glintY} L${glintX - 4} ${glintY - 4} Z" fill="#FFFFFF" stroke="#F59E0B" stroke-width="1.2"/>
        </g>
        <!-- Cool smug manga accent ticks -->
        <g stroke="#FBBF24" stroke-width="3.2" stroke-linecap="round" opacity="0.88">
          <path d="M274 62 L296 44"/>
          <path d="M286 78 L314 68"/>
          <path d="M282 96 L306 94"/>
        </g>
      </g>`;

    case 'shocked':
      return `<g class="vn-fx-shocked">
        <!-- Iconic Ace Attorney forehead dread gloom & vertical shadow lines -->
        <g opacity="0.82">
          <rect x="${headCx - 56}" y="${browY - 34}" width="112" height="54" rx="22" fill="url(#${p}gloomGrad)"/>
          <g stroke="#0F172A" stroke-width="2" stroke-linecap="round" opacity="0.65">
            <line x1="${headCx - 40}" y1="${browY - 26}" x2="${headCx - 40}" y2="${browY + 6}"/>
            <line x1="${headCx - 26}" y1="${browY - 30}" x2="${headCx - 26}" y2="${browY + 10}"/>
            <line x1="${headCx - 12}" y1="${browY - 31}" x2="${headCx - 12}" y2="${browY + 8}"/>
            <line x1="${headCx + 4}" y1="${browY - 31}" x2="${headCx + 4}" y2="${browY + 10}"/>
            <line x1="${headCx + 18}" y1="${browY - 29}" x2="${headCx + 18}" y2="${browY + 7}"/>
            <line x1="${headCx + 32}" y1="${browY - 25}" x2="${headCx + 32}" y2="${browY + 5}"/>
          </g>
        </g>
        <!-- Jagged comic shock bolts on both temples -->
        <g class="vn-fx-pop" style="transform-box:fill-box;transform-origin:center">
          <path d="M44 108 L76 92 L62 76 L96 66" fill="none" stroke="#FDE047" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M44 108 L76 92 L62 76 L96 66" fill="none" stroke="#182038" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M316 106 L284 90 L298 74 L264 64" fill="none" stroke="#FDE047" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M316 106 L284 90 L298 74 L264 64" fill="none" stroke="#182038" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Flying cyan-blue anime panic sweat drops -->
        <g class="vn-fx-drop" style="transform-box:fill-box;transform-origin:center">
          <path d="M${templeX + 18} ${templeY + 2} C${templeX + 32} ${templeY + 18} ${templeX + 30} ${templeY + 38} ${templeX + 18} ${templeY + 38} C${templeX + 6} ${templeY + 38} ${templeX + 4} ${templeY + 18} ${templeX + 18} ${templeY + 2} Z" fill="url(#${p}sweatGrad)" stroke="#182038" stroke-width="2.2"/>
          <path d="M${templeX + 13} ${templeY + 20} Q${templeX + 12} ${templeY + 28} ${templeX + 16} ${templeY + 31}" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>

          <path d="M${headCx - 92} ${templeY + 16} C${headCx - 104} ${templeY + 28} ${headCx - 100} ${templeY + 42} ${headCx - 91} ${templeY + 42} C${headCx - 82} ${templeY + 42} ${headCx - 80} ${templeY + 28} ${headCx - 92} ${templeY + 16} Z" fill="url(#${p}sweatGrad)" stroke="#182038" stroke-width="2"/>
          <circle cx="${templeX + 40}" cy="${templeY + 34}" r="4.5" fill="#67E8F9" stroke="#182038" stroke-width="1.6"/>
        </g>
      </g>`;

    case 'sweat':
      return `<g class="vn-fx-sweat">
        <!-- Subtle nervous upper-brow blue wash -->
        <rect x="${headCx - 48}" y="${browY - 26}" width="96" height="32" rx="16" fill="url(#${p}gloomGrad)" opacity="0.34"/>
        <!-- Iconic glistening blue manga sweat drop -->
        <g class="vn-fx-drop" style="transform-box:fill-box;transform-origin:center">
          <path d="M${templeX + 10} ${templeY - 4} C${templeX + 26} ${templeY + 18} ${templeX + 24} ${templeY + 44} ${templeX + 10} ${templeY + 44} C${templeX - 4} ${templeY + 44} ${templeX - 6} ${templeY + 18} ${templeX + 10} ${templeY - 4} Z" fill="url(#${p}sweatGrad)" stroke="#182038" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M${templeX + 4} ${templeY + 20} Q${templeX + 3} ${templeY + 31} ${templeX + 8} ${templeY + 35}" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/>
          <circle cx="${templeX + 14}" cy="${templeY + 34}" r="2.2" fill="#E0F2FE"/>
          <!-- Small secondary droplet -->
          <circle cx="${templeX + 28}" cy="${templeY + 48}" r="4" fill="#67E8F9" stroke="#182038" stroke-width="1.6"/>
        </g>
      </g>`;

    case 'thinking':
      return `<g class="vn-fx-thinking">
        <!-- Detective deduction thought bubble -->
        <g class="vn-fx-float" style="transform-box:fill-box;transform-origin:center">
          <circle cx="${templeX + 24}" cy="${templeY + 22}" r="4.5" fill="#FFFDF8" stroke="#182038" stroke-width="2"/>
          <circle cx="${templeX + 36}" cy="${templeY + 8}" r="6.5" fill="#FFFDF8" stroke="#182038" stroke-width="2"/>
          <rect x="${templeX + 24}" y="${Math.max(12, templeY - 42)}" width="54" height="38" rx="16" fill="#FFFDF8" stroke="#182038" stroke-width="2.4"/>
          <text x="${templeX + 51}" y="${Math.max(12, templeY - 42) + 27}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-size="24" font-weight="900" fill="#0284C7">?</text>
        </g>
      </g>`;

    case 'determined':
      return `<g class="vn-fx-determined">
        <!-- Intense fighting-spirit rim sparks -->
        <g class="vn-fx-pop" style="transform-box:fill-box;transform-origin:center">
          <path d="M42 132 L78 118 M48 150 L74 144" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
          <path d="M318 132 L282 118 M312 150 L286 144" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
          ${sparkleStar(glintX, glintY, 13, '#FEF08A', '#EA580C')}
        </g>
      </g>`;

    case 'strict':
      return `<g class="vn-fx-strict">
        <!-- Red-pen examiner dramatic glasses/eye flash + crimson emphasis ticks -->
        <g class="vn-fx-glint" style="transform-box:fill-box;transform-origin:center">
          <path d="M${glintX} ${glintY - 20} L${glintX + 3.5} ${glintY - 3.5} L${glintX + 20} ${glintY} L${glintX + 3.5} ${glintY + 3.5} L${glintX} ${glintY + 20} L${glintX - 3.5} ${glintY + 3.5} L${glintX - 20} ${glintY} L${glintX - 3.5} ${glintY - 3.5} Z" fill="#FFFFFF" stroke="#E11D48" stroke-width="1.3"/>
        </g>
        <g class="vn-fx-pop" style="transform-box:fill-box;transform-origin:center">
          <path d="M286 44 L292 78 M302 48 L302 80" stroke="#E11D48" stroke-width="5.5" stroke-linecap="round"/>
          <circle cx="292" cy="90" r="3.4" fill="#E11D48"/>
          <circle cx="302" cy="92" r="3.4" fill="#E11D48"/>
        </g>
      </g>`;

    case 'serious':
      return `<g class="vn-fx-serious">
        <!-- Crisp dramatic anime rim-light arc & focused aura -->
        <g class="vn-blink" style="transform-box:fill-box;transform-origin:center" opacity="0.55">
          <circle cx="${glintX}" cy="${eyeY - 3}" r="2.4" fill="#E0F2FE"/>
        </g>
        <path d="M46 66 L72 66 L72 92" fill="none" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
        <path d="M314 66 L288 66 L288 92" fill="none" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
      </g>`;
  }
}

function buildTalkingWave(meta: CharacterArtMeta, talking: boolean): string {
  if (!talking) return '';
  const x = meta.headCx + 94;
  const y = meta.cheekY + 46;
  return `<g class="vn-talking" style="transform-box:fill-box;transform-origin:center" aria-hidden="true">
    <rect x="${x}" y="${y - 10}" width="5" height="20" rx="2.5" fill="${meta.accentGlow}" stroke="#182038" stroke-width="1.4"/>
    <rect x="${x + 9}" y="${y - 16}" width="5" height="32" rx="2.5" fill="${meta.accent}" stroke="#182038" stroke-width="1.4"/>
    <rect x="${x + 18}" y="${y - 8}" width="5" height="16" rx="2.5" fill="${meta.accentGlow}" stroke="#182038" stroke-width="1.4"/>
  </g>`;
}

function buildInlineAnimationCss(emotion: CharacterEmotion, talking: boolean): string {
  const rules: string[] = [
    '.vn-fx-breathe{animation:vnFxBreathe 3.4s ease-in-out infinite}',
    '@keyframes vnFxBreathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.4px)}}',
  ];

  if (talking) {
    rules.push(
      '.vn-fx-talk-bob{animation:vnFxTalkBob 240ms ease-in-out infinite alternate}',
      '@keyframes vnFxTalkBob{from{transform:translateY(0)}to{transform:translateY(-3.2px)}}',
    );
  }

  if (emotion === 'happy' || emotion === 'proud' || emotion === 'thinking') {
    rules.push(
      '.vn-fx-float{animation:vnFxFloat 2.1s ease-in-out infinite alternate}',
      '@keyframes vnFxFloat{from{transform:translateY(2px) scale(0.96)}to{transform:translateY(-5px) scale(1.04)}}',
    );
  }

  if (emotion === 'excited' || emotion === 'determined' || emotion === 'strict' || emotion === 'shocked') {
    rules.push(
      '.vn-fx-pop{animation:vnFxPop 520ms ease-in-out infinite alternate}',
      '@keyframes vnFxPop{from{transform:scale(0.94)}to{transform:scale(1.07)}}',
    );
  }

  if (emotion === 'excited') {
    rules.push(
      '.vn-fx-pulse{animation:vnFxPulse 1.1s ease-in-out infinite alternate}',
      '@keyframes vnFxPulse{from{opacity:0.78;transform:scale(0.98)}to{opacity:1;transform:scale(1.03)}}',
    );
  }

  if (emotion === 'shocked') {
    rules.push(
      '.vn-fx-shock-shake{animation:vnFxShock 180ms ease-in-out infinite}',
      '@keyframes vnFxShock{0%,100%{transform:translate(0,0)}25%{transform:translate(-3px,1.5px)}75%{transform:translate(3px,-1px)}}',
    );
  }

  if (emotion === 'shocked' || emotion === 'sweat') {
    rules.push(
      '.vn-fx-drop{animation:vnFxDrop 1.4s ease-in-out infinite}',
      '@keyframes vnFxDrop{0%{transform:translateY(-3px);opacity:0.85}65%{transform:translateY(6px);opacity:1}100%{transform:translateY(8px);opacity:0.78}}',
    );
  }

  if (emotion === 'smug' || emotion === 'strict') {
    rules.push(
      '.vn-fx-glint{animation:vnFxGlint 1.8s ease-in-out infinite}',
      '@keyframes vnFxGlint{0%,100%{transform:scale(0.76) rotate(0deg);opacity:0.7}50%{transform:scale(1.18) rotate(16deg);opacity:1}}',
    );
  }

  if (emotion === 'determined') {
    rules.push(
      '.vn-fx-rise{animation:vnFxRise 0.85s ease-in-out infinite alternate}',
      '@keyframes vnFxRise{from{transform:translateY(6px);opacity:0.5}to{transform:translateY(-8px);opacity:0.75}}',
    );
  }

  rules.push('@media(prefers-reduced-motion:reduce){*{animation:none!important}}');
  return `<style>${rules.join('')}</style>`;
}

function getPortraitFilterStyle(emotion: CharacterEmotion): string {
  switch (emotion) {
    case 'shocked':
      return ' style="filter:saturate(0.84) contrast(1.08) brightness(0.97)"';
    case 'serious':
    case 'strict':
      return ' style="filter:contrast(1.07) saturate(0.95)"';
    case 'excited':
    case 'proud':
      return ' style="filter:brightness(1.05) saturate(1.08)"';
    case 'happy':
      return ' style="filter:brightness(1.03) saturate(1.05)"';
    case 'determined':
      return ' style="filter:contrast(1.06) saturate(1.08)"';
    default:
      return '';
  }
}

/**
 * Render an expressive cel-shaded Anime Visual Novel character portrait
 * (`viewBox="0 0 360 440"`) backed by transparent `.webp` cutouts and
 * animated inline-SVG Ace Attorney manga overlays.
 */
export function renderCharacterSvg(
  id: CharacterArtId,
  emotion: CharacterEmotion = 'neutral',
  options?: CharacterRenderOptions,
): string {
  const safeId = normalizeCharId(id);
  const safeEmo = normalizeEmotion(emotion);
  const meta = CHARACTER_ART_META[safeId];
  const talking = Boolean(options?.talking);
  const flip = Boolean(options?.flip);
  const extraClass = options?.className ? ` ${options.className.trim()}` : '';
  const p = options?.uid ? `${options.uid}_` : `ch${++uidSeq}_`;

  const motionClass =
    safeEmo === 'shocked'
      ? 'vn-fx-shock-shake'
      : talking
        ? 'vn-fx-talk-bob'
        : 'vn-fx-breathe';

  const flipOpen = flip ? '<g transform="translate(360,0) scale(-1,1)">' : '<g>';
  const filterAttr = getPortraitFilterStyle(safeEmo);

  return `<svg class="vn-char-rig vn-char-svg vn-char-${safeId} vn-emo-${safeEmo}${talking ? ' is-talking' : ''}${flip ? ' is-flipped' : ''}${extraClass}" viewBox="0 0 360 440" role="img" aria-label="${meta.nameCn} (${meta.nameEn}) - ${safeEmo}">
  ${buildInlineAnimationCss(safeEmo, talking)}
  <defs>
    <radialGradient id="${p}haloAccent" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="${meta.accentGlow}" stop-opacity="0.72"/>
      <stop offset="55%" stop-color="${meta.accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${meta.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}haloWarm" cx="50%" cy="45%" r="54%">
      <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.88"/>
      <stop offset="55%" stop-color="#FB7185" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#FB7185" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}haloGold" cx="50%" cy="44%" r="56%">
      <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.95"/>
      <stop offset="48%" stop-color="#FBBF24" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}haloFire" cx="50%" cy="54%" r="56%">
      <stop offset="0%" stop-color="#FDE047" stop-opacity="0.82"/>
      <stop offset="52%" stop-color="#F97316" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#E11D48" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}haloShock" cx="50%" cy="46%" r="56%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.58"/>
      <stop offset="56%" stop-color="#312E81" stop-opacity="0.36"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}haloCool" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="#7DD3FC" stop-opacity="0.52"/>
      <stop offset="58%" stop-color="#1E3A8A" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}blushGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FB7185" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#FB7185" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${p}gloomGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1E1B4B" stop-opacity="0.72"/>
      <stop offset="68%" stop-color="#312E81" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#312E81" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${p}sweatGrad" x1="25%" y1="10%" x2="75%" y2="95%">
      <stop offset="0%" stop-color="#E0F2FE"/>
      <stop offset="45%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#0284C7"/>
    </linearGradient>
  </defs>
  ${flipOpen}
    <g class="${motionClass}">
      ${buildBackAura(meta, safeEmo, p)}
      <image href="${meta.assetPath}" x="15" y="0" width="330" height="440" preserveAspectRatio="xMidYMax meet"${filterAttr}/>
      ${buildFaceAndMangaFx(meta, safeEmo, p)}
      ${buildTalkingWave(meta, talking)}
    </g>
  </g>
</svg>`;
}

/** Alias preserving both `renderCharacterSvg` and `renderCharacterPortrait` contracts. */
export const renderCharacterPortrait = renderCharacterSvg;
