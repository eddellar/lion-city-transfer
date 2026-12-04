/**
 * Cast definitions, backdrops, Bond Lv.1-10 milestones, and 12 dynamic in-duel
 * quips per character for 《狮城转学生：校园大侦探》 (Lion City Transfer Student).
 *
 * Self-contained module (zero external imports, zero external URLs).
 */

export type CharacterId = 'weilin' | 'aisha' | 'marcus' | 'mstan';
export type SpeakerId = CharacterId | 'narrator';
export type EmotionId =
  | 'neutral'
  | 'happy'
  | 'excited'
  | 'smug'
  | 'shocked'
  | 'sweat'
  | 'serious';

export type BackdropId = 'campus' | 'canteen' | 'debate' | 'mrt';

export type VocabCategoryId =
  | 'expository_academic'
  | 'narrative_descriptive'
  | 'tone_attitude'
  | 'summary_paraphrase'
  | 'phrasal_verb'
  | 'collocation'
  | 'confusable_editing'
  | 'uk_convention'
  | 'stem_math'
  | 'stem_physics'
  | 'stem_chem'
  | 'stem_lab_cmd';

export type QuipTrigger =
  | 'onHit'
  | 'onFastCrit'
  | 'onMiss'
  | 'onObjection'
  | 'onBossDefeat';

export interface DialogueLine {
  speaker: SpeakerId;
  emotion: EmotionId;
  cn: string;
  en: string;
}

export interface DuelQuip {
  cn: string;
  en: string;
  emotion: EmotionId;
}

export interface BondMilestone {
  level: number;
  xpRequired: number;
  titleCn: string;
  titleEn: string;
  quoteCn: string;
  quoteEn: string;
  perkCn: string;
  perkEn: string;
}

export interface BackdropDef {
  id: BackdropId;
  nameCn: string;
  nameEn: string;
  assetPath: string;
  moodColor: string;
}

export interface CharacterDef {
  id: CharacterId;
  nameCn: string;
  nameEn: string;
  roleCn: string;
  roleEn: string;
  accentColor: string;
  accentSoft: string;
  avatarPath: string;
  personalityCn: string;
  personalityEn: string;
  signatureSkillCn: string;
  signatureSkillEn: string;
  bondMilestones: readonly BondMilestone[];
  quips: Record<QuipTrigger, readonly DuelQuip[]>;
}

/** Cumulative Bond XP needed to reach Bond Levels 1..10. */
export const BOND_XP_THRESHOLDS: readonly number[] = [
  0, // Lv.1
  100, // Lv.2
  240, // Lv.3
  420, // Lv.4
  650, // Lv.5
  930, // Lv.6
  1260, // Lv.7
  1650, // Lv.8
  2100, // Lv.9
  2600, // Lv.10
];

export const BACKDROPS: Record<BackdropId, BackdropDef> = {
  campus: {
    id: 'campus',
    nameCn: '鱼尾狮中学 · 校门中庭',
    nameEn: 'Merlion Heights Courtyard',
    assetPath: './assets/art/bg-campus.webp',
    moodColor: '#1e3a5f',
  },
  canteen: {
    id: 'canteen',
    nameCn: '校园食堂与静读角',
    nameEn: 'School Canteen & Study Alcove',
    assetPath: './assets/art/bg-canteen.webp',
    moodColor: '#7c4a1d',
  },
  debate: {
    id: 'debate',
    nameCn: '校际辩论大礼堂',
    nameEn: 'Inter-School Debate Auditorium',
    assetPath: './assets/art/bg-debate.webp',
    moodColor: '#4c1d95',
  },
  mrt: {
    id: 'mrt',
    nameCn: '地铁站台与滨海湾走廊',
    nameEn: 'MRT Concourse & Marina Bay',
    assetPath: './assets/art/bg-mrt.webp',
    moodColor: '#0f5156',
  },
};

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  weilin: {
    id: 'weilin',
    nameCn: '林伟',
    nameEn: 'Wei Lin',
    roleCn: '中四班长 · 校园向导',
    roleEn: 'Sec 4 Class Monitor',
    accentColor: '#22c55e',
    accentSoft: 'rgba(34, 197, 94, 0.18)',
    avatarPath: './assets/art/char-weilin.webp',
    personalityCn:
      '热情靠谱的鱼尾狮中学中四班长。熟知新加坡校园生活与 O-Level 易错坑，总在你最紧张时递来一杯冰 Kopi 并帮你理清思路。',
    personalityEn:
      'Warm, dependable Sec 4 Class Monitor at Merlion Heights Secondary. Always ready with practical Singapore exam tips and an iced kopi.',
    signatureSkillCn: '伟林的咖啡续时',
    signatureSkillEn: "Wei Lin's Kopi Chrono Boost",
    bondMilestones: [
      {
        level: 1,
        xpRequired: BOND_XP_THRESHOLDS[0],
        titleCn: '新同学请多关照',
        titleEn: 'Day-One Guide',
        quoteCn: '刚从国内转来别紧张！从课表到食堂，我在学校罩着你。',
        quoteEn: "Don't stress about settling in—from timetables to canteen stalls, I've got your back.",
        perkCn: '解锁基础校园向导语音与提示',
        perkEn: 'Unlocks campus orientation cues',
      },
      {
        level: 2,
        xpRequired: BOND_XP_THRESHOLDS[1],
        titleCn: '冰咖啡之交',
        titleEn: 'Iced Kopi Buddy',
        quoteCn: '背完这一组词，我请你喝食堂二号摊的冰美禄！',
        quoteEn: 'Finish this vocab set and the next iced Milo at Stall 2 is on me!',
        perkCn: '连击鼓励台词升级',
        perkEn: 'Unlocks cheerful streak banter',
      },
      {
        level: 3,
        xpRequired: BOND_XP_THRESHOLDS[2],
        titleCn: '英式拼写拍档',
        titleEn: 'BrE Spelling Pal',
        quoteCn: '记住口诀：Singapore 考场爱用 -our 和 -ise，细节决定分数！',
        quoteEn: 'Quick rule: keep -our and -ise consistent in Singapore exams—details win marks!',
        perkCn: '解锁英式规范鼓励语录',
        perkEn: 'Unlocks British spelling pep notes',
      },
      {
        level: 4,
        xpRequired: BOND_XP_THRESHOLDS[3],
        titleCn: '放学自习战友',
        titleEn: 'After-School Study Ally',
        quoteCn: '你记短语动词的速度比我们班好多本地生都快，真厉害！',
        quoteEn: 'You pick up phrasal verbs faster than half our local classmates—impressive!',
        perkCn: '解锁自习室纪念档案',
        perkEn: 'Unlocks study-corner keepsake quote',
      },
      {
        level: 5,
        xpRequired: BOND_XP_THRESHOLDS[4],
        titleCn: '默契调查搭档',
        titleEn: 'Trusted Field Partner',
        quoteCn: '每次和你一起跑现场找线索，再棘手的校园谜案都能迎刃而解。',
        quoteEn: 'Whenever we investigate together, even the trickiest campus mystery unravels fast.',
        perkCn: '达成搭档羁绊里程碑（Lv.5）',
        perkEn: 'Reaches Lv.5 Partner Milestone',
      },
      {
        level: 6,
        xpRequired: BOND_XP_THRESHOLDS[5],
        titleCn: '滨海湾志愿队友',
        titleEn: 'Marina Bay Teammate',
        quoteCn: '看滨海湾的晚风多舒服——你的英语进步就像这风景一样亮眼。',
        quoteEn: 'Feel that Marina Bay breeze—your English progress shines just as bright.',
        perkCn: '解锁滨海湾限定对话语录',
        perkEn: 'Unlocks Marina Bay memory quote',
      },
      {
        level: 7,
        xpRequired: BOND_XP_THRESHOLDS[6],
        titleCn: '中四冲刺战友',
        titleEn: 'Sec 4 Sprint Wingman',
        quoteCn: '别怕模拟考！我们把每一个疑点词都清零，上考场就稳了。',
        quoteEn: "Don't fear prelims! Clear every suspicion clue now and we'll cruise through.",
        perkCn: '解锁考前冲刺打气台词',
        perkEn: 'Unlocks exam-sprint encouragement',
      },
      {
        level: 8,
        xpRequired: BOND_XP_THRESHOLDS[7],
        titleCn: '学生会首席顾问',
        titleEn: 'Council Chief Adviser',
        quoteCn: '说真的，要不是你帮我理清思路，我竞选演讲肯定会冷场。',
        quoteEn: "Honestly, without your sharp phrasing, my Student Council speech would've flopped.",
        perkCn: '解锁竞选幕后彩蛋语录',
        perkEn: 'Unlocks Student Council backstage note',
      },
      {
        level: 9,
        xpRequired: BOND_XP_THRESHOLDS[8],
        titleCn: '黄金同桌',
        titleEn: 'Golden Desk-Mate',
        quoteCn: '从樟宜机场到 O-Level 考场，能成为你的同桌是我中四最棒的回忆。',
        quoteEn: 'From Changi arrival to O-Level finals, being your desk-mate made my Sec 4 year.',
        perkCn: '解锁黄金同桌羁绊徽记',
        perkEn: 'Unlocks Golden Desk-Mate memory',
      },
      {
        level: 10,
        xpRequired: BOND_XP_THRESHOLDS[9],
        titleCn: '狮城挚友 · 羁绊满心',
        titleEn: 'Lion City Best Friend',
        quoteCn: '不管以后去哪所 JC 或理工学院，这份并肩查案的默契永远算数！',
        quoteEn: 'Whichever JC or polytechnic comes next, our detective partnership is for life!',
        perkCn: '林伟满级羁绊认证',
        perkEn: 'Max Bond Mastery with Wei Lin',
      },
    ],
    quips: {
      onHit: [
        { cn: '漂亮！这条线索抓得太准了！', en: 'Spot on! You nailed that clue cleanly!', emotion: 'happy' },
        { cn: '稳扎稳打，搭配用得非常地道！', en: 'Solid choice—that phrasing sounds completely natural!', emotion: 'happy' },
        { cn: '就是这个词！现场拼图又多了一块！', en: 'That is the exact word! Another piece clicks in!', emotion: 'excited' },
      ],
      onFastCrit: [
        { cn: '哇，秒答暴击！比食堂抢鸡饭还快！', en: 'Whoa, instant strike—faster than the canteen chicken-rice queue!', emotion: 'excited' },
        { cn: '零犹豫神速破案！这反应太帅了！', en: 'Zero hesitation! That reflex just blew the case open!', emotion: 'excited' },
      ],
      onMiss: [
        { cn: '别慌！先记进迷雾疑点，等会儿我们一起翻盘！', en: "No sweat! Log it in Suspicion Clues—we'll turn it around shortly!", emotion: 'sweat' },
        { cn: '差点就对了！看看红笔提示，下次绝对不踩坑。', en: 'So close! Check the cue and lock in the contrast for next time.', emotion: 'sweat' },
        { cn: '喝口冰水稳住节奏，这题陷阱确实狡猾。', en: 'Take a breath and steady up—that distractor was sneaky.', emotion: 'neutral' },
      ],
      onObjection: [
        { cn: '异议成立！马库斯这下没话说了吧！', en: 'Objection sustained! Try arguing your way out of that, Marcus!', emotion: 'serious' },
        { cn: '证据确凿！你的反驳直接切中要害！', en: 'Watertight evidence! That rebuttal hit right on target!', emotion: 'excited' },
      ],
      onBossDefeat: [
        { cn: '案件告破！走，去食堂买两杯冰美禄庆祝！', en: 'Case closed! Come on, iced Milo at the canteen is on me!', emotion: 'excited' },
        { cn: '太棒了！全班都要为你今天的表现鼓掌！', en: 'Brilliant work! The whole Sec 4 class will be cheering for you!', emotion: 'happy' },
      ],
    },
  },

  aisha: {
    id: 'aisha',
    nameCn: '艾莎',
    nameEn: 'Aisha',
    roleCn: '辩论社长 · 推理智囊',
    roleEn: 'Debate Society Captain',
    accentColor: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.18)',
    avatarPath: './assets/art/char-aisha.webp',
    personalityCn:
      '冷静犀利的辩论社社长。擅长 Paper 2 摘要同义转述与词根拆解，一眼就能看穿对方证词里的逻辑漏洞。',
    personalityEn:
      'Sharp, articulate Debate Captain who excels at Paper 2 paraphrasing, root analysis, and dismantling flawed arguments with calm precision.',
    signatureSkillCn: '艾莎的词根放大镜',
    signatureSkillEn: "Aisha's Root Magnifier",
    bondMilestones: [
      {
        level: 1,
        xpRequired: BOND_XP_THRESHOLDS[0],
        titleCn: '辩论社观察员',
        titleEn: 'Debate Observer',
        quoteCn: '精准的选词就是辩论台上的利刃。让我看看你的推理功底吧。',
        quoteEn: 'Precise diction is a blade on the debate floor. Show me how you reason.',
        perkCn: '解锁艾莎基础逻辑提示',
        perkEn: 'Unlocks logical analysis cues',
      },
      {
        level: 2,
        xpRequired: BOND_XP_THRESHOLDS[1],
        titleCn: '摘要转述学徒',
        titleEn: 'IYOW Apprentice',
        quoteCn: 'Paper 2 摘要绝不照抄原文——换一个精准动词，立省五个词。',
        quoteEn: 'Never lift in Paper 2 Summary—one crisp verb replaces five bloated words.',
        perkCn: '解锁摘要转述技巧语录',
        perkEn: 'Unlocks summary paraphrase tips',
      },
      {
        level: 3,
        xpRequired: BOND_XP_THRESHOLDS[2],
        titleCn: '词根破译者',
        titleEn: 'Root Decoder',
        quoteCn: '看清前缀和词根，哪怕陌生学术词也能瞬间拆解出七成含义。',
        quoteEn: 'Spot the prefix and root, and even an unfamiliar academic term surrenders its meaning.',
        perkCn: '解锁词根分析纪念语录',
        perkEn: 'Unlocks morphology insight quote',
      },
      {
        level: 4,
        xpRequired: BOND_XP_THRESHOLDS[3],
        titleCn: '二辩搭档',
        titleEn: 'Second Speaker Partner',
        quoteCn: '你的语境判断越来越利落了。下一场校际辩论，我想和你搭档。',
        quoteEn: 'Your contextual instinct is razor-sharp now. Partner with me at inter-schools.',
        perkCn: '解锁辩论社席位语录',
        perkEn: 'Unlocks Debate Team roster quote',
      },
      {
        level: 5,
        xpRequired: BOND_XP_THRESHOLDS[4],
        titleCn: '逻辑双星',
        titleEn: 'Twin Strategists',
        quoteCn: '我负责布局，你负责一锤定音——我们俩配合简直天衣无缝。',
        quoteEn: 'I set the premise, you land the decisive strike—our synergy is effortless.',
        perkCn: '达成搭档羁绊里程碑（Lv.5）',
        perkEn: 'Reaches Lv.5 Partner Milestone',
      },
      {
        level: 6,
        xpRequired: BOND_XP_THRESHOLDS[5],
        titleCn: '语气鉴赏专家',
        titleEn: 'Tone Connoisseur',
        quoteCn: '能听出字里行间的讽刺与克制，才算真正读懂了 O-Level 阅读理解。',
        quoteEn: 'Detecting irony and restraint between the lines is true O-Level mastery.',
        perkCn: '解锁阅读语气鉴赏语录',
        perkEn: 'Unlocks tone-reading insight',
      },
      {
        level: 7,
        xpRequired: BOND_XP_THRESHOLDS[6],
        titleCn: '赛场定海神针',
        titleEn: 'Stage Anchor',
        quoteCn: '哪怕只剩十秒钟质询，有你在我身边，我从没慌过。',
        quoteEn: 'Even with ten seconds left in rebuttal, having you beside me keeps me calm.',
        perkCn: '解锁大赛幕后语录',
        perkEn: 'Unlocks tournament calm quote',
      },
      {
        level: 8,
        xpRequired: BOND_XP_THRESHOLDS[7],
        titleCn: '档案室首席侦探',
        titleEn: 'Archive Lead Detective',
        quoteCn: '我们整理的易错词笔记，已经成了辩论社最抢手的镇社之宝。',
        quoteEn: 'Our shared confusables dossier has become the Debate Society prized handbook.',
        perkCn: '解锁辩论社秘籍语录',
        perkEn: 'Unlocks Debate Handbook note',
      },
      {
        level: 9,
        xpRequired: BOND_XP_THRESHOLDS[8],
        titleCn: '全国赛王牌阵容',
        titleEn: 'National Finals Ace',
        quoteCn: '你证明了语言不是障碍，清晰的思考和扎实的词汇才是底气。',
        quoteEn: 'You proved accent never limits brilliance—clarity of thought and vocabulary win.',
        perkCn: '解锁全国赛荣誉纪念',
        perkEn: 'Unlocks National Finals reflection',
      },
      {
        level: 10,
        xpRequired: BOND_XP_THRESHOLDS[9],
        titleCn: '辩坛双璧 · 羁绊满心',
        titleEn: 'Unrivalled Debate Duo',
        quoteCn: '鱼尾狮中学辩论社的最佳拍档——这份荣誉永远刻着我们俩的名字。',
        quoteEn: "Merlion Heights' finest debate duo—this trophy carries both our names forever.",
        perkCn: '艾莎满级羁绊认证',
        perkEn: 'Max Bond Mastery with Aisha',
      },
    ],
    quips: {
      onHit: [
        { cn: '逻辑严密，用词精准无瑕。', en: 'Tight logic and razor-sharp diction.', emotion: 'happy' },
        { cn: '很漂亮的语境判断，继续保持压制！', en: 'Crisp contextual reading—keep the pressure on!', emotion: 'serious' },
        { cn: '完美契合论点，对方防线已经松动了。', en: 'Fits the premise seamlessly—their defence is cracking.', emotion: 'happy' },
      ],
      onFastCrit: [
        { cn: '一针见血！简直是教科书级的反驳速度！', en: 'Surgical strike! Textbook rebuttal tempo!', emotion: 'excited' },
        { cn: '神速锁定关键词，裁判都在频频点头！', en: 'Lightning-fast precision—even the adjudicators are nodding!', emotion: 'excited' },
      ],
      onMiss: [
        { cn: '冷静，先分析干扰项为什么不合语境。', en: 'Stay composed—inspect why that distractor clashes with the stem.', emotion: 'serious' },
        { cn: '记下这个语义陷阱，等会儿质询阶段加倍奉还。', en: "Log this semantic trap; we'll repay it double in rebuttal.", emotion: 'serious' },
        { cn: '细微词义差之毫厘，再看一眼搭配就能破局。', en: 'Nuance turns on inches—check the collocation cue next round.', emotion: 'sweat' },
      ],
      onObjection: [
        { cn: '异议！这条证据彻底击穿了他的前提！', en: 'Objection! That evidence shatters his entire premise!', emotion: 'serious' },
        { cn: '就是现在！用精准词汇给出致命反击！', en: 'Now! Strike straight through the contradiction!', emotion: 'excited' },
      ],
      onBossDefeat: [
        { cn: '完胜！这是一场值得写入社史的精彩逆转。', en: 'Decisive victory! One for the Debate Society chronicles.', emotion: 'excited' },
        { cn: '论点、证据、风度满分——恭喜拿下本案！', en: 'Logic, diction, composure—ten out of ten. Case won!', emotion: 'happy' },
      ],
    },
  },

  marcus: {
    id: 'marcus',
    nameCn: '马库斯',
    nameEn: 'Marcus',
    roleCn: '傲娇劲敌 · 辩论副社长',
    roleEn: 'Tsundere Debate Vice-Captain',
    accentColor: '#f97316',
    accentSoft: 'rgba(249, 115, 22, 0.18)',
    avatarPath: './assets/art/char-marcus.webp',
    personalityCn:
      '爱拍辩论台、嘴硬心软的中四学霸兼副社长。嘴上总嫌弃转学生不够格，实际上比谁都认真帮你在高压交锋里磨练词汇。',
    personalityEn:
      'Dramatic, table-slamming Sec 4 top scorer and Vice-Captain. Talks tough at the lectern, yet secretly respects grit and sharpens your skills.',
    signatureSkillCn: '劲敌高压磨砺',
    signatureSkillEn: "Rival's High-Stakes Gauntlet",
    bondMilestones: [
      {
        level: 1,
        xpRequired: BOND_XP_THRESHOLDS[0],
        titleCn: '不服气的劲敌',
        titleEn: 'Sceptical Rival',
        quoteCn: '哼，转学生？别以为背几页初中单词就能应付中四辩论台！',
        quoteEn: 'Hmph, a transfer student? Basic middle-school vocab will not survive my lectern!',
        perkCn: '开启劲敌交锋档案',
        perkEn: 'Unlocks rival challenge log',
      },
      {
        level: 2,
        xpRequired: BOND_XP_THRESHOLDS[1],
        titleCn: '勉强记住名字',
        titleEn: 'Reluctant Recognition',
        quoteCn: '刚才那记反驳……勉强算及格吧。我才没有手下留情！',
        quoteEn: "That last rebuttal was... passable. Don't think I went easy on you!",
        perkCn: '解锁傲娇吐槽语录',
        perkEn: 'Unlocks tsundere banter',
      },
      {
        level: 3,
        xpRequired: BOND_XP_THRESHOLDS[2],
        titleCn: '拍桌认可的对手',
        titleEn: 'Lectern-Worthy Foe',
        quoteCn: '切，连我的英式拼写陷阱都能躲过去？看来我得拿出真本事了。',
        quoteEn: 'Tch, dodged my British spelling trap too? Fine—I shall get serious.',
        perkCn: '解锁拼写交锋记忆',
        perkEn: 'Unlocks spelling-duel memory',
      },
      {
        level: 4,
        xpRequired: BOND_XP_THRESHOLDS[3],
        titleCn: '食堂暗中递笔记',
        titleEn: 'Secret Note-Dropper',
        quoteCn: '这叠易混词真题是我多印的，才不是特意留给你的，快拿走！',
        quoteEn: "I merely printed extra Editing drills—they aren't specially for you, take them!",
        perkCn: '解锁傲娇赠礼彩蛋',
        perkEn: 'Unlocks secret drill-sheet quote',
      },
      {
        level: 5,
        xpRequired: BOND_XP_THRESHOLDS[4],
        titleCn: '势均力敌的劲敌',
        titleEn: 'Equal Footing',
        quoteCn: '老实说，和你交锋比跟普通对手有意思十倍。下次别输给别人！',
        quoteEn: "Honestly, debating you beats anyone else tenfold. Don't lose to anyone but me!",
        perkCn: '达成劲敌羁绊里程碑（Lv.5）',
        perkEn: 'Reaches Lv.5 Rival Milestone',
      },
      {
        level: 6,
        xpRequired: BOND_XP_THRESHOLDS[5],
        titleCn: '澄清冤屈的战友',
        titleEn: 'Cleared in Court',
        quoteCn: '学生会那次……谢谢你替我找出真凶。我马库斯欠你一个人情！',
        quoteEn: 'Back at the Council trial... thank you for clearing my name. I owe you one!',
        perkCn: '解锁庭审鸣谢语录',
        perkEn: 'Unlocks courtroom gratitude quote',
      },
      {
        level: 7,
        xpRequired: BOND_XP_THRESHOLDS[6],
        titleCn: '特训陪练官',
        titleEn: 'Sparring Partner',
        quoteCn: '明天考模拟卷前，再陪我对练一轮高难词！输的人请喝甘蔗水！',
        quoteEn: 'One more tough vocab round before mock exams—loser buys sugarcane juice!',
        perkCn: '解锁考前特训彩蛋',
        perkEn: 'Unlocks sugarcane-bet banter',
      },
      {
        level: 8,
        xpRequired: BOND_XP_THRESHOLDS[7],
        titleCn: '互相督促的锋芒',
        titleEn: 'Sharpened Steel',
        quoteCn: '因为有你一路追赶，我自己的作文措辞也精进了一大截。',
        quoteEn: 'Chasing your pace pushed my own Continuous Writing diction to a new level.',
        perkCn: '解锁共同进步档案',
        perkEn: 'Unlocks mutual growth quote',
      },
      {
        level: 9,
        xpRequired: BOND_XP_THRESHOLDS[8],
        titleCn: '最信赖的宿敌',
        titleEn: 'Trusted Arch-Rival',
        quoteCn: '如果在 O-Level 考场之外只能选一人守住辩论席，那只能是你。',
        quoteEn: 'If I had to entrust this podium to one classmate, it would only be you.',
        perkCn: '解锁宿敌托付语录',
        perkEn: 'Unlocks podium-trust quote',
      },
      {
        level: 10,
        xpRequired: BOND_XP_THRESHOLDS[9],
        titleCn: '一生之敌 · 羁绊满心',
        titleEn: 'Rivals for Life',
        quoteCn: '哼，别得意！我们的词汇对决才刚刚开始——顶峰再见吧，搭档！',
        quoteEn: "Hmph, don't gloat! Our rivalry is only beginning—see you at Distinction, partner!",
        perkCn: '马库斯满级羁绊认证',
        perkEn: 'Max Bond Mastery with Marcus',
      },
    ],
    quips: {
      onHit: [
        { cn: '唔！居然被你一眼看穿了这句破绽？！', en: 'Gah! You spotted the flaw in my statement already?!', emotion: 'shocked' },
        { cn: '切，少得意，这只是热身题罢了！', en: "Tch, don't gloat—that was merely a warm-up!", emotion: 'smug' },
        { cn: '什、什么？这个词的语境你居然也懂？！', en: 'Wh-what? You even know that register nuance?!', emotion: 'shocked' },
      ],
      onFastCrit: [
        { cn: '呜哇！！反应这么快，你是背完整本词典了吗？！', en: 'Gwaah!! That speed—did you memorise the entire lexicon?!', emotion: 'shocked' },
        { cn: '不可能！我的完美证词怎么会被一秒击碎？！', en: 'Impossible! How did my airtight testimony shatter in one second?!', emotion: 'shocked' },
      ],
      onMiss: [
        { cn: '哼哼，掉进我的词汇陷阱了吧！仔细看语境！', en: 'Heh, walked right into my lexical trap! Read the context!', emotion: 'smug' },
        { cn: '太嫩了！中四考场可容不得半点模糊猜测！', en: 'Too hasty! Sec 4 exams punish fuzzy guesswork!', emotion: 'smug' },
        { cn: '喂，振作点！拿不出真本事可赢不了我！', en: "Hey, focus up! You won't beat me playing half-heartedly!", emotion: 'serious' },
      ],
      onObjection: [
        { cn: '可恶……那声“异议”的气势还真有点像样！', en: 'Drat... that "OBJECTION!" actually packed serious punch!', emotion: 'shocked' },
        { cn: '等等！别把我的论点拆得那么干脆啊！', en: 'Hold it! Stop dismantling my argument so cleanly!', emotion: 'sweat' },
      ],
      onBossDefeat: [
        { cn: '唔……我认输！今天确实是你更胜一筹！', en: 'Urgh... I concede! You genuinely outclassed me today!', emotion: 'shocked' },
        { cn: '哼，干得漂亮……下次辩论赛我一定会赢回来的！', en: "Hmph, well played... I'll reclaim the win next match!", emotion: 'sweat' },
      ],
    },
  },

  mstan: {
    id: 'mstan',
    nameCn: '陈老师',
    nameEn: 'Ms Tan',
    roleCn: 'O-Level 英文导师 · 红笔考官',
    roleEn: 'O-Level English HOD & Mentor',
    accentColor: '#a855f7',
    accentSoft: 'rgba(168, 85, 247, 0.18)',
    avatarPath: './assets/art/char-mstan.webp',
    personalityCn:
      '鱼尾狮中学英文科主任，人称“红笔女王”。对英式拼写、改错和摘要要求一丝不苟，却最欣赏敢于迎难而上的转学生。',
    personalityEn:
      'Head of English at Merlion Heights, famed for her crisp British diction and sharp red pen. Demanding in class, deeply proud of every diligent learner.',
    signatureSkillCn: '陈老师的红笔护盾',
    signatureSkillEn: "Ms Tan's Red-Pen Shield",
    bondMilestones: [
      {
        level: 1,
        xpRequired: BOND_XP_THRESHOLDS[0],
        titleCn: '红笔初印象',
        titleEn: 'First Red-Pen Review',
        quoteCn: '欢迎来到鱼尾狮中学。先把基础打牢，你的潜力远超自己想象。',
        quoteEn: 'Welcome to Merlion Heights. Build firm foundations—your potential runs deep.',
        perkCn: '解锁陈老师红笔诊脉卡',
        perkEn: 'Unlocks Ms Tan Red-Pen cue',
      },
      {
        level: 2,
        xpRequired: BOND_XP_THRESHOLDS[1],
        titleCn: '英式规范入门',
        titleEn: 'Standard English Start',
        quoteCn: '拼写要统一英式，读音要听清重音——这是 1184 试卷的基本功。',
        quoteEn: 'Keep British spelling consistent and note word stress—Syllabus 1184 fundamentals.',
        perkCn: '解锁 1184 考纲要点语录',
        perkEn: 'Unlocks Syllabus 1184 guidance',
      },
      {
        level: 3,
        xpRequired: BOND_XP_THRESHOLDS[2],
        titleCn: '改错鹰眼',
        titleEn: 'Editing Eagle-Eye',
        quoteCn: 'Paper 1 改错十道题，考的就是词形与易混词的冷静分辨。',
        quoteEn: 'Paper 1 Editing rewards calm distinction between look-alike word forms.',
        perkCn: '解锁改错心得语录',
        perkEn: 'Unlocks Paper 1 Editing tip',
      },
      {
        level: 4,
        xpRequired: BOND_XP_THRESHOLDS[3],
        titleCn: '精准用词表扬',
        titleEn: 'Precision Praise',
        quoteCn: '今天这篇作文用词非常克制而准确，红笔几乎无处下笔。',
        quoteEn: 'Measured, precise vocabulary today—my red pen barely had a mark to make.',
        perkCn: '解锁佳作批注语录',
        perkEn: 'Unlocks essay praise note',
      },
      {
        level: 5,
        xpRequired: BOND_XP_THRESHOLDS[4],
        titleCn: '红笔认可的门生',
        titleEn: 'Red-Pen Protégé',
        quoteCn: '从国内初三跨进中四快班并不容易，但你用行动赢得了全科组的敬佩。',
        quoteEn: 'Bridging from China Grade 9 to Sec 4 G3 is steep, yet your grit won our admiration.',
        perkCn: '达成导师羁绊里程碑（Lv.5）',
        perkEn: 'Reaches Lv.5 Mentor Milestone',
      },
      {
        level: 6,
        xpRequired: BOND_XP_THRESHOLDS[5],
        titleCn: '摘要精炼高手',
        titleEn: 'Summary Virtuoso',
        quoteCn: '八十词以内囊括八个得分点，这手“用自己的话转述”已经炉火纯青。',
        quoteEn: 'Eight content points within eighty words—your own-words paraphrasing is stellar.',
        perkCn: '解锁摘要满分评语',
        perkEn: 'Unlocks Paper 2 Summary praise',
      },
      {
        level: 7,
        xpRequired: BOND_XP_THRESHOLDS[6],
        titleCn: '口试风范标杆',
        titleEn: 'Oral Poise Exemplar',
        quoteCn: 'Paper 4 口试讲求自然流畅与得体语域，你现在的表达沉稳大方。',
        quoteEn: 'Paper 4 Oral values poised register and natural collocations—you command both.',
        perkCn: '解锁口试高分秘诀',
        perkEn: 'Unlocks Paper 4 Oral insight',
      },
      {
        level: 8,
        xpRequired: BOND_XP_THRESHOLDS[7],
        titleCn: '模拟考特优生',
        titleEn: 'Prelim Distinction',
        quoteCn: '这份模拟卷的词汇表现，已经稳稳站在 A1 优等线之上。',
        quoteEn: 'This preliminary paper sits comfortably above the A1 Distinction benchmark.',
        perkCn: '解锁优等线评定语录',
        perkEn: 'Unlocks A1 Distinction benchmark',
      },
      {
        level: 9,
        xpRequired: BOND_XP_THRESHOLDS[8],
        titleCn: '鱼尾狮荣耀代表',
        titleEn: 'Merlion Scholar',
        quoteCn: '教书二十年，像你这样每天坚持消灭疑点词的学生屈指可数。',
        quoteEn: 'In twenty years of teaching, few learners clear their leech words so faithfully.',
        perkCn: '解锁师长珍藏寄语',
        perkEn: 'Unlocks heartfelt teacher message',
      },
      {
        level: 10,
        xpRequired: BOND_XP_THRESHOLDS[9],
        titleCn: 'A1 特优传承 · 羁绊满心',
        titleEn: 'A1 Distinction Legacy',
        quoteCn: '你已准备好迎接 O-Level 考场！记住，真正的词汇力是表达思想的自由。',
        quoteEn: 'You are ready for O-Level! Remember: true vocabulary is the freedom to express thought.',
        perkCn: '陈老师满级羁绊认证',
        perkEn: 'Max Bond Mastery with Ms Tan',
      },
    ],
    quips: {
      onHit: [
        { cn: '准确得体，符合 O-Level 优等标准。', en: 'Accurate and idiomatic—meets Distinction standard.', emotion: 'happy' },
        { cn: '非常好，词性与搭配完全无懈可击。', en: 'Excellent—part of speech and collocation are spot on.', emotion: 'happy' },
        { cn: '这一题的细微词义你把握得很稳。', en: 'You handled that subtle semantic nuance with poise.', emotion: 'neutral' },
      ],
      onFastCrit: [
        { cn: '堪称典范！连我的红笔都挑不出一丝瑕疵！', en: 'Exemplary! Not even my red pen can find a single blemish!', emotion: 'excited' },
        { cn: '干净利落！这正是 A1 考生的词汇直觉！', en: 'Crisp and effortless—that is genuine A1 lexical instinct!', emotion: 'excited' },
      ],
      onMiss: [
        { cn: '停一下——看看红笔圈出的语域或词形差别。', en: 'Pause—examine the register or word-form cue circled in red.', emotion: 'serious' },
        { cn: '别急着作答，先对照错因再把疑点彻底攻克。', en: 'Never rush; contrast the trap clearly, then conquer the clue.', emotion: 'serious' },
        { cn: '在练习里暴露盲点是好事，考场上就能稳拿满分。', en: 'Catching a blind spot in practice earns full marks on exam day.', emotion: 'sweat' },
      ],
      onObjection: [
        { cn: '铿锵有力！论据与措辞皆具说服力！', en: 'Incisive and persuasive—formidable command of English!', emotion: 'excited' },
        { cn: '精彩反驳！这就是我期待的思辨表达！', en: 'Splendid rebuttal! Exactly the analytical polish I hoped for!', emotion: 'happy' },
      ],
      onBossDefeat: [
        { cn: '恭喜通过试炼！这枚 A1 红笔印章实至名归！', en: 'Trial passed! You have earned this A1 Red-Pen Distinction Seal!', emotion: 'excited' },
        { cn: '出色极了！去迎接更广阔的狮城舞台吧！', en: 'Outstanding! Step boldly onto every stage awaiting you in Singapore!', emotion: 'happy' },
      ],
    },
  },
};

export const CHARACTER_LIST: readonly CharacterDef[] = [
  CHARACTERS.weilin,
  CHARACTERS.aisha,
  CHARACTERS.marcus,
  CHARACTERS.mstan,
];

/** Compute Bond level (1..10) and progress toward next level from cumulative XP. */
export function getBondLevelInfo(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number | null;
  progressRatio: number;
  milestone: BondMilestone;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = BOND_XP_THRESHOLDS.length - 1; i >= 0; i -= 1) {
    if (safeXp >= BOND_XP_THRESHOLDS[i]) {
      idx = i;
      break;
    }
  }
  const level = idx + 1;
  const floorXp = BOND_XP_THRESHOLDS[idx];
  const nextLevelXp =
    idx + 1 < BOND_XP_THRESHOLDS.length ? BOND_XP_THRESHOLDS[idx + 1] : null;
  const progressRatio =
    nextLevelXp === null
      ? 1
      : Math.min(1, Math.max(0, (safeXp - floorXp) / (nextLevelXp - floorXp)));

  return {
    level,
    currentXp: safeXp,
    nextLevelXp,
    progressRatio,
    milestone: CHARACTERS.weilin.bondMilestones[idx],
  };
}

/** Retrieve the character-specific Bond milestone for a given Bond XP value. */
export function getCharacterBondMilestone(
  charId: CharacterId,
  xp: number,
): { level: number; milestone: BondMilestone; nextLevelXp: number | null; progressRatio: number } {
  const base = getBondLevelInfo(xp);
  const milestone = CHARACTERS[charId].bondMilestones[base.level - 1];
  return {
    level: base.level,
    milestone,
    nextLevelXp: base.nextLevelXp,
    progressRatio: base.progressRatio,
  };
}

/** Pick an expressive dynamic quip for a character and trigger event. */
export function pickCharacterQuip(
  charId: CharacterId,
  trigger: QuipTrigger,
  seed = 0,
): DuelQuip {
  const pool = CHARACTERS[charId].quips[trigger];
  const index = Math.abs(Math.floor(seed)) % pool.length;
  return pool[index];
}
