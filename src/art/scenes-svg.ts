/**
 * Widescreen Singapore Anime Visual Novel Backdrop Renderer
 * for 《狮城转学生：校园大侦探》 (Lion City Transfer Student).
 *
 * Wraps the four 1280x720 Makoto Shinkai / Ace Attorney WebP Singapore scenes
 * inside responsive SVG stages with subtle atmospheric lighting overlays
 * (drifting sunbeams, sunlit dust motes, sweeping courtroom spotlights,
 * twilight stars & golden sunset flare).
 * Self-contained module: zero external imports, zero external URLs.
 */

export type SceneArtId = 'campus' | 'canteen' | 'debate' | 'mrt';

export interface SceneArtMeta {
  id: SceneArtId;
  nameCn: string;
  nameEn: string;
  assetPath: string;
  ambientHex: string;
}

export const SCENE_ART_IDS: readonly SceneArtId[] = [
  'campus',
  'canteen',
  'debate',
  'mrt',
];

export const SCENE_ART_META: Record<SceneArtId, SceneArtMeta> = {
  campus: {
    id: 'campus',
    nameCn: '鱼尾狮中学 · 阳光中庭',
    nameEn: 'Merlion Heights Courtyard',
    assetPath: './assets/art/bg-campus.webp',
    ambientHex: '#38BDF8',
  },
  canteen: {
    id: 'canteen',
    nameCn: '校园食堂 · 热带中庭',
    nameEn: 'Singapore School Canteen',
    assetPath: './assets/art/bg-canteen.webp',
    ambientHex: '#F59E0B',
  },
  debate: {
    id: 'debate',
    nameCn: '校际辩论大礼堂 · 质询法庭',
    nameEn: 'Debate Auditorium Courtroom',
    assetPath: './assets/art/bg-debate.webp',
    ambientHex: '#FBBF24',
  },
  mrt: {
    id: 'mrt',
    nameCn: '滨海湾日落高架地铁站',
    nameEn: 'Golden-Hour MRT Skywalk',
    assetPath: './assets/art/bg-mrt.webp',
    ambientHex: '#FB7185',
  },
};

let sceneUidSeq = 0;

function normalizeSceneId(id: string): SceneArtId {
  if (id === 'campus' || id === 'canteen' || id === 'debate' || id === 'mrt') {
    return id;
  }
  return 'campus';
}

function buildSceneOverlay(id: SceneArtId, p: string): { defs: string; css: string; layer: string } {
  switch (id) {
    case 'campus':
      return {
        defs: `
          <linearGradient id="${p}sunRay" x1="85%" y1="0%" x2="25%" y2="100%">
            <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.34"/>
            <stop offset="55%" stop-color="#FEF3C7" stop-opacity="0.1"/>
            <stop offset="100%" stop-color="#FEF3C7" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="${p}sunBloom" cx="84%" cy="8%" r="44%">
            <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.46"/>
            <stop offset="50%" stop-color="#FDE68A" stop-opacity="0.12"/>
            <stop offset="100%" stop-color="#FDE68A" stop-opacity="0"/>
          </radialGradient>`,
        css: `
          .vn-sc-ray{animation:vnScRay 6.5s ease-in-out infinite alternate}
          .vn-sc-mote{animation:vnScMote 7s ease-in-out infinite alternate}
          @keyframes vnScRay{from{opacity:0.62}to{opacity:0.96}}
          @keyframes vnScMote{from{transform:translate(0,0)}to{transform:translate(18px,-14px)}}`,
        layer: `
          <rect x="0" y="0" width="1280" height="720" fill="url(#${p}sunBloom)"/>
          <g class="vn-sc-ray">
            <polygon points="880,0 1120,0 740,720 490,720" fill="url(#${p}sunRay)"/>
            <polygon points="1090,0 1260,0 980,720 820,720" fill="url(#${p}sunRay)" opacity="0.72"/>
          </g>
          <g class="vn-sc-mote" fill="#FFFBEB" opacity="0.62">
            <circle cx="380" cy="210" r="3.2"/>
            <circle cx="560" cy="145" r="2.6"/>
            <circle cx="710" cy="260" r="3.6"/>
            <circle cx="860" cy="180" r="2.8"/>
            <circle cx="940" cy="310" r="2.4"/>
            <circle cx="490" cy="340" r="2.8"/>
          </g>`,
      };

    case 'canteen':
      return {
        defs: `
          <linearGradient id="${p}warmShaft" x1="72%" y1="0%" x2="36%" y2="100%">
            <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.28"/>
            <stop offset="65%" stop-color="#FDE68A" stop-opacity="0.08"/>
            <stop offset="100%" stop-color="#FDE68A" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="${p}steamFade" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </linearGradient>`,
        css: `
          .vn-sc-warm{animation:vnScWarm 7s ease-in-out infinite alternate}
          .vn-sc-steam{animation:vnScSteam 4.8s ease-in-out infinite alternate}
          @keyframes vnScWarm{from{opacity:0.65}to{opacity:0.95}}
          @keyframes vnScSteam{from{transform:translateY(6px);opacity:0.35}to{transform:translateY(-10px);opacity:0.68}}`,
        layer: `
          <g class="vn-sc-warm">
            <polygon points="720,40 990,40 720,720 430,720" fill="url(#${p}warmShaft)"/>
          </g>
          <g class="vn-sc-steam" fill="none" stroke="url(#${p}steamFade)" stroke-width="5" stroke-linecap="round">
            <path d="M210 420 Q198 380 214 348"/>
            <path d="M236 426 Q248 390 232 356"/>
            <path d="M412 432 Q402 396 416 368"/>
          </g>`,
      };

    case 'debate':
      return {
        defs: `
          <linearGradient id="${p}spotBeam" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.34"/>
            <stop offset="62%" stop-color="#F59E0B" stop-opacity="0.1"/>
            <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="${p}courtVig" cx="50%" cy="44%" r="64%">
            <stop offset="48%" stop-color="#0F172A" stop-opacity="0"/>
            <stop offset="100%" stop-color="#020617" stop-opacity="0.48"/>
          </radialGradient>`,
        css: `
          .vn-sc-spot-l{animation:vnScSpotL 5.6s ease-in-out infinite alternate;transform-origin:340px 0px}
          .vn-sc-spot-r{animation:vnScSpotR 5.6s ease-in-out infinite alternate;transform-origin:940px 0px}
          .vn-sc-dust{animation:vnScDust 6.4s ease-in-out infinite alternate}
          @keyframes vnScSpotL{from{opacity:0.65;transform:rotate(-1.8deg)}to{opacity:0.95;transform:rotate(1.6deg)}}
          @keyframes vnScSpotR{from{opacity:0.95;transform:rotate(1.6deg)}to{opacity:0.65;transform:rotate(-1.8deg)}}
          @keyframes vnScDust{from{transform:translateY(4px)}to{transform:translateY(-10px)}}`,
        layer: `
          <g class="vn-sc-spot-l">
            <polygon points="240,0 440,0 560,720 120,720" fill="url(#${p}spotBeam)"/>
          </g>
          <g class="vn-sc-spot-r">
            <polygon points="840,0 1040,0 1160,720 720,720" fill="url(#${p}spotBeam)"/>
          </g>
          <g class="vn-sc-dust" fill="#FEF3C7" opacity="0.52">
            <circle cx="310" cy="215" r="2.8"/>
            <circle cx="420" cy="310" r="2.2"/>
            <circle cx="880" cy="235" r="3"/>
            <circle cx="965" cy="328" r="2.2"/>
            <circle cx="640" cy="180" r="2.2"/>
          </g>
          <rect x="0" y="0" width="1280" height="720" fill="url(#${p}courtVig)"/>`,
      };

    case 'mrt':
      return {
        defs: `
          <radialGradient id="${p}sunsetFlare" cx="56%" cy="62%" r="36%">
            <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.44"/>
            <stop offset="38%" stop-color="#FB923C" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#FB923C" stop-opacity="0"/>
          </radialGradient>`,
        css: `
          .vn-sc-flare{animation:vnScFlare 4.6s ease-in-out infinite alternate}
          .vn-sc-star{animation:vnScStar 3.2s ease-in-out infinite alternate}
          @keyframes vnScFlare{from{opacity:0.64}to{opacity:1}}
          @keyframes vnScStar{from{opacity:0.35}to{opacity:0.95}}`,
        layer: `
          <rect class="vn-sc-flare" x="0" y="0" width="1280" height="720" fill="url(#${p}sunsetFlare)"/>
          <g class="vn-sc-star" fill="#FFFBEB">
            <circle cx="910" cy="64" r="2.4"/>
            <circle cx="1040" cy="96" r="2.8"/>
            <circle cx="1152" cy="52" r="2.2"/>
            <circle cx="1210" cy="128" r="2.5"/>
            <circle cx="842" cy="118" r="1.9"/>
            <circle cx="988" cy="156" r="2"/>
          </g>`,
      };
  }
}

/**
 * Render a responsive 16:9 Singapore anime backdrop stage
 * (`viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"`).
 */
export function renderSceneSvg(id: SceneArtId): string {
  const safeId = normalizeSceneId(id);
  const meta = SCENE_ART_META[safeId];
  const p = `sc${++sceneUidSeq}_`;
  const overlay = buildSceneOverlay(safeId, p);

  return `<svg class="vn-scene-stage vn-scene-svg vn-scene-${safeId}" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${meta.nameCn} (${meta.nameEn})">
  <style>${overlay.css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>
  <defs>${overlay.defs}</defs>
  <image href="${meta.assetPath}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
  ${overlay.layer}
</svg>`;
}

/** Alias preserving both `renderSceneSvg` and `renderSceneStage` contracts. */
export const renderSceneStage = renderSceneSvg;
