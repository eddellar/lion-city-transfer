import type { ActivePartnerSkill, CharacterId, PartnerSkillDef, PartnerSkillId } from '../types';

export const PARTNER_SKILLS: Record<PartnerSkillId, PartnerSkillDef> = {
  root_magnifier: {
    id: 'root_magnifier',
    owner: 'aisha',
    nameCn: '艾莎 · 词根放大镜',
    nameEn: "Aisha's Root Magnifier",
    tag: 'MORPHOLOGY',
    descCn: '接下来 3 道 Stage 2–3 质证题自动高亮词族词根线索（不计提示扣分）',
    descEn: 'Auto-reveals word-family roots on your next 3 Stage 2–3 prompts with zero Hard penalty.',
    charges: 3,
  },
  kopi_chrono: {
    id: 'kopi_chrono',
    owner: 'weilin',
    nameCn: '林伟 · 冰美式灵感',
    nameEn: "Wei Lin's Kopi Focus",
    tag: 'FOCUS',
    descCn: '自动赠送 2 次免费词族/语境线索（不扣分），本集后续答对连击加分 +25%',
    descEn: 'Auto-reveals 2 free word-family/context clues (zero penalty) + 25% combo score bonus all episode.',
    charges: 2,
  },
  red_pen_shield: {
    id: 'red_pen_shield',
    owner: 'mstan',
    nameCn: '陈老师 · 红笔护盾',
    nameEn: "Ms Tan's Red-Pen Shield",
    tag: 'SHIELD',
    descCn: '抵挡下一次失误而不中断辩论连击（错词仍记入迷雾疑点复查）',
    descEn: 'Absorbs your next mistake without breaking Combo (word still logs in Suspicion Clues).',
    charges: 1,
  },
  listening_focus: {
    id: 'listening_focus',
    owner: 'marcus',
    nameCn: '专心听辨 · 辩台锐耳',
    nameEn: 'Listening Focus Surge',
    tag: 'PAPER 3',
    descCn: '本集后续英式听力与 Stage 3 终极反驳得分额外 +40%',
    descEn: '+40% score bonus on UK Listening & Stage 3 Final Rebuttal strikes.',
    charges: 99,
  },
};

/**
 * Drafts 3 Partner Skill cards for Act 3 (prioritizing the current episode's partner first!).
 */
export function draftPartnerSkills(episodePartner?: CharacterId, count = 3): PartnerSkillDef[] {
  const all = Object.values(PARTNER_SKILLS);
  const partnerCard = episodePartner ? all.find((s) => s.owner === episodePartner) : undefined;
  const others = all.filter((s) => s !== partnerCard);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const combined = partnerCard ? [partnerCard, ...others] : others;
  return combined.slice(0, Math.min(count, combined.length));
}

export function activatePartnerSkill(id: PartnerSkillId): ActivePartnerSkill {
  const def = PARTNER_SKILLS[id];
  return {
    id: def.id,
    owner: def.owner,
    nameCn: def.nameCn,
    nameEn: def.nameEn,
    tag: def.tag,
    remainingCharges: def.charges,
  };
}

/**
 * Retained for compatibility; returns 0 in v2.1 untimed mode (no countdown timers).
 */
export function getSkillBonusTimerMs(_skill: ActivePartnerSkill | null, _stage: 1 | 2 | 3): number {
  return 0;
}

export function getSkillScoreMultiplier(
  skill: ActivePartnerSkill | null,
  audioOnly: boolean,
  stage: 1 | 2 | 3,
): number {
  if (!skill) return 1;
  if (skill.id === 'kopi_chrono') return 1.25;
  if (skill.remainingCharges <= 0) return 1;
  return skill.id === 'listening_focus' && (audioOnly || stage === 3) ? 1.4 : 1;
}

export function tryConsumeRedPenShield(skill: ActivePartnerSkill | null): boolean {
  if (!skill || skill.id !== 'red_pen_shield' || skill.remainingCharges <= 0) return false;
  skill.remainingCharges -= 1;
  return true;
}

export function tryConsumeRootMagnifier(
  skill: ActivePartnerSkill | null,
  stage: 1 | 2 | 3,
): boolean {
  if (!skill || skill.id !== 'root_magnifier' || skill.remainingCharges <= 0 || stage < 2) {
    return false;
  }
  skill.remainingCharges -= 1;
  return true;
}

/**
 * Consumes 1 free Kopi Focus context/word-family clue on Stage 2–3 prompts (up to 2 per episode).
 * The +25% score multiplier stays active for the rest of the episode even after clues are spent.
 */
export function tryConsumeKopiCue(
  skill: ActivePartnerSkill | null,
  stage: 1 | 2 | 3,
): boolean {
  if (!skill || skill.id !== 'kopi_chrono' || skill.remainingCharges <= 0 || stage < 2) {
    return false;
  }
  skill.remainingCharges -= 1;
  return true;
}
