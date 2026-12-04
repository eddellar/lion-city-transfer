/**
 * 10 Singapore Secondary 4 campus mystery & debate cases (8 English + 2 always-unlocked
 * STEM Lab mysteries = 30 story episodes) plus dynamic Endless Commission templates
 * (English + STEM) for conquering all 2,750 vocabulary items in
 * 《狮城转学生：校园大侦探》 (Lion City Transfer Student).
 *
 * Self-contained story data (imports only types from ./characters; zero external URLs).
 */

import type {
  BackdropId,
  CharacterId,
  DialogueLine,
  VocabCategoryId,
} from './characters';

export type RecommendedTier =
  | 'Bridge'
  | 'P0'
  | 'P1'
  | 'P2'
  | 'STEM_Math'
  | 'STEM_Physics'
  | 'STEM_Chem'
  | 'STEM_Lab';

export interface CaseEpisodeScript {
  id: string;
  caseId: string;
  caseNumber: number;
  episodeNumber: number;
  isEndless: boolean;
  isStemCase?: boolean;
  alwaysUnlocked?: boolean;
  titleCn: string;
  titleEn: string;
  subtitleCn: string;
  subtitleEn: string;
  bg: BackdropId;
  partner: CharacterId;
  rival: CharacterId;
  rivalHp: number;
  focusCategories: readonly VocabCategoryId[];
  recommendedTier: RecommendedTier;
  rewardCoins: number;
  rewardBondXp: number;
  introLines: readonly DialogueLine[];
  courtIntroLines: readonly DialogueLine[];
  bossIntroLines: readonly DialogueLine[];
  solvedLines: readonly DialogueLine[];
}

export interface CaseChapterDef {
  id: string;
  caseNumber: number;
  isStemCase?: boolean;
  alwaysUnlocked?: boolean;
  titleCn: string;
  titleEn: string;
  taglineCn: string;
  taglineEn: string;
  bg: BackdropId;
  partner: CharacterId;
  rival: CharacterId;
  focusCategories: readonly VocabCategoryId[];
  recommendedTier: RecommendedTier;
  episodesPerCase: 3;
  episodes: readonly CaseEpisodeScript[];
}

export interface EndlessCommissionTemplate {
  templateId: string;
  titleCn: string;
  titleEn: string;
  subtitleCn: string;
  subtitleEn: string;
  bg: BackdropId;
  partner: CharacterId;
  rival: CharacterId;
  rivalHp: number;
  focusCategories: readonly VocabCategoryId[];
  recommendedTier: RecommendedTier;
  rewardCoins: number;
  rewardBondXp: number;
  introLines: readonly DialogueLine[];
  courtIntroLines: readonly DialogueLine[];
  bossIntroLines: readonly DialogueLine[];
  solvedLines: readonly DialogueLine[];
}

export const CASES: readonly CaseChapterDef[] = [
  // =========================================================================
  // CASE 1: 《樟宜转学生报到日》
  // =========================================================================
  {
    id: 'case-01',
    caseNumber: 1,
    titleCn: '樟宜转学生报到日',
    titleEn: 'First Day at Merlion Heights',
    taglineCn: '刚下樟宜航班就撞上被篡改的迎新课表？用英式拼写与精准搭配打响转学第一战！',
    taglineEn: 'Fresh off the Changi flight, your orientation timetable is tampered with—prove your precision!',
    bg: 'campus',
    partner: 'weilin',
    rival: 'marcus',
    focusCategories: ['expository_academic', 'uk_convention', 'collocation'],
    recommendedTier: 'Bridge',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-01-ep-1',
        caseId: 'case-01',
        caseNumber: 1,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '迷路的新生与篡改课表',
        titleEn: 'The Altered Orientation Timetable',
        subtitleCn: '线索搜集 · 校园报到日',
        subtitleEn: 'Act 1 · Campus Arrival',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 100,
        focusCategories: ['expository_academic', 'uk_convention', 'collocation'],
        recommendedTier: 'Bridge',
        rewardCoins: 45,
        rewardBondXp: 70,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '八月的狮城阳光耀眼。刚从国内初三转入鱼尾狮中学中四的你，手里握着一张奇怪的迎新课表。',
            en: 'August sunlight floods Merlion Heights Secondary. Fresh from Grade 9 in China, you hold a suspicious orientation timetable.',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '嗨，新同学！我是中四一班班长林伟！等等——你的迎新单怎么把“礼堂”写成了“留堂室”？！',
            en: 'Hey, new transfer! I am Wei Lin, Class Monitor! Wait—why does your slip send you to Detention instead of the Hall?!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '而且整张纸全是美式拼写，明显不是陈老师发的！先跟我扫一遍中庭的正式通告，把真证据找齐！',
            en: 'Plus the spelling is all American—definitely not Ms Tan! Let us scan the courtyard notices first and gather real evidence!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '哼，连新加坡课表都看不懂的新生，还想跟上中四快班的英文进度？',
            en: 'Hmph, a transfer who misreads a basic timetable thinks they can survive Sec 4 Express English?',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '马库斯少说风凉话！轮到你出击了——用精准的学术搭配和英式用法反驳他！',
            en: 'Cut the smug talk, Marcus! Your turn—rebut him with crisp academic collocations and British usage!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '有点意思……那接住我最后的质询！看你能不能一口气清掉所有迷雾疑点！',
            en: 'Not bad... now face my final challenge! Let us see you clear every remaining Suspicion Clue!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '就差最后一击了！给他一记响亮的“异议”！',
            en: 'One final strike—hit him with a ringing OBJECTION!',
          },
        ],
        solvedLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '什、什么？这课表真是有人恶作剧偷换的？！……算你反应快！',
            en: 'Wh-what? Someone really swapped your slip as a prank?! ...Fine, quick thinking!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '干得漂亮！不过真正的恶作剧源头还在布告栏附近，我们顺藤摸瓜去查下一条线索！',
            en: 'Brilliant work! The trail leads straight to the CCA noticeboard—on to the next clue!',
          },
        ],
      },
      {
        id: 'case-01-ep-2',
        caseId: 'case-01',
        caseNumber: 1,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '布告栏里的拼写破绽',
        titleEn: 'Spelling Traps on the Noticeboard',
        subtitleCn: '英式规范 · 校园走廊',
        subtitleEn: 'Act 2 · The CCA Corridor',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 110,
        focusCategories: ['uk_convention', 'collocation', 'expository_academic'],
        recommendedTier: 'Bridge',
        rewardCoins: 50,
        rewardBondXp: 75,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '看社团布告栏！这张迎新海报把 programme 写成了 program，还把 colour 漏了字母 u！',
            en: 'Look at the CCA board! This orientation poster wrote "program" for "programme" and dropped the "u" in "colour"!',
          },
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '我最注重新加坡标准英式英语。谁私自张贴这份拼写混乱的通知，必须当场说明。',
            en: 'I insist on consistent Singapore Standard English. Whoever posted this sloppy notice must answer for it.',
          },
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '陈老师，这说不定是新转学生自己打印错了呢？不如当众考考他的英式功底！',
            en: 'Ms Tan, what if the new student printed it wrong themselves? Let us test their British English right now!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '中四考场可不是拼写游乐场！接招吧，转学生！',
            en: 'Sec 4 exams are no spelling playground! Defend yourself, transfer student!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '别怕！你刚才搜集的规范搭配就是最硬的证据！',
            en: 'No worries! Every standard phrase you just gathered is airtight proof!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '唔，居然全答对了？那这道压轴拼写对比题你肯定会犹豫！',
            en: 'Urgh, every single one? Surely this final spelling showdown will trip you up!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '看清字形细节，一鼓作气逆转全场！',
            en: 'Lock onto the exact spelling and turn the whole corridor around!',
          },
        ],
        solvedLines: [
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '出色！英式规范一丝不苟——显然假通知并非出自新同学之手。',
            en: 'Splendid! Immaculate British usage—clearly the forged notice was not your doing.',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '我还顺手在海报背面发现了辩论社打印机的编号！走，去揭开最终真相！',
            en: 'And I spotted the Debate Room printer stamp on the back! Time for the final reveal!',
          },
        ],
      },
      {
        id: 'case-01-ep-3',
        caseId: 'case-01',
        caseNumber: 1,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '开学典礼的华丽逆转',
        titleEn: 'Courtyard Verdict: Welcome Aboard',
        subtitleCn: '终极对决 · 第一章结案',
        subtitleEn: 'Finale · Case 1 Verdict',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 120,
        focusCategories: ['expository_academic', 'collocation', 'uk_convention'],
        recommendedTier: 'Bridge',
        rewardCoins: 70,
        rewardBondXp: 90,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '破案了！印错课表的根本不是恶意针对，而是马库斯昨晚赶着印辩论社招新单时拿错了我方草稿！',
            en: 'Mystery cracked! It was not sabotage—Marcus accidentally grabbed a rough draft sheet while rushing Debate flyers last night!',
          },
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '喂、喂！没有铁证可别乱说！我马库斯怎么可能犯低级拼写失误？！',
            en: 'H-hey! Do not accuse me without proof! As if I would ever print sloppy spelling errors!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '那就用这份完整的词汇证据链，在全班面前给他上一堂难忘的开学第一课！',
            en: 'Then let us present the full chain of vocabulary evidence and deliver an unforgettable Day-One verdict!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '好吧，来一场堂堂正正的词汇交锋！赢了我，我就当众道歉并送你迎新徽章！',
            en: 'Fine—a fair lexical duel! Beat me and I will apologise publicly and hand over your freshman badge!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '一言为定！全力反击，把第一案彻底拿下！',
            en: 'Deal! Unleash everything you learned and close Case 1 in style!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '可恶，你的气势越来越强了……这是我最后的防线！',
            en: 'Drat, your momentum is unstoppable... here is my final defence!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '就是现在——喊出“看招！”，拿下转学第一枚胜绩！',
            en: 'Now—hit him with TAKE THAT and claim your first Merlion Heights victory!',
          },
        ],
        solvedLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '唔……抱歉，昨晚打印机设错了语言包，害你第一天差点迟到。……欢迎加入鱼尾狮中学！',
            en: 'Urgh... sorry, my printer template had the wrong spell-check. ...Welcome to Merlion Heights!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '太燃了！走，中午去食堂庆祝——等等，林叔的鸡饭摊今天怎么排起骚动了？！',
            en: 'Awesome! Let us celebrate at the canteen—wait, why is there a commotion at Uncle Lim’s chicken-rice stall?!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 2: 《食堂消失的秘制食谱》
  // =========================================================================
  {
    id: 'case-02',
    caseNumber: 2,
    titleCn: '食堂消失的秘制食谱',
    titleEn: 'The Missing Canteen Secret Recipe',
    taglineCn: '人气鸡饭摊的秘制辣椒酱食谱神秘失踪！用生动描写词与高频搭配还原食堂真相！',
    taglineEn: "Uncle Lim's legendary chilli-sauce recipe vanished before inspection—decode the sensory clues!",
    bg: 'canteen',
    partner: 'weilin',
    rival: 'marcus',
    focusCategories: ['narrative_descriptive', 'collocation'],
    recommendedTier: 'Bridge',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-02-ep-1',
        caseId: 'case-02',
        caseNumber: 2,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '鸡饭摊的空白菜单',
        titleEn: 'The Silent Chicken-Rice Stall',
        subtitleCn: '感官寻踪 · 校园食堂',
        subtitleEn: 'Act 1 · Canteen Investigation',
        bg: 'canteen',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 110,
        focusCategories: ['narrative_descriptive', 'collocation'],
        recommendedTier: 'Bridge',
        rewardCoins: 50,
        rewardBondXp: 75,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '下课铃刚响，鱼尾狮中学食堂飘满南洋咖啡与斑兰饭香，唯独最受欢迎的林叔鸡饭摊拉下了铁门。',
            en: 'At recess, kopi and pandan aromas fill the canteen—yet Uncle Lim’s famous chicken-rice stall is shuttered.',
          },
          {
            speaker: 'weilin',
            emotion: 'shocked',
            cn: '大事不好！林叔珍藏二十年的秘制辣椒食谱不见了，下午还有卫生与美食评比！',
            en: "Disaster! Uncle Lim's twenty-year secret chilli recipe vanished right before the afternoon food audit!",
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '我们先听听周围同学的生动目击描述，把动作和感官线索一一记下来！',
            en: 'Let us interview eyewitnesses around the stalls and log every vivid action and sensory clue!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '作为食堂巡查委员，我断定这只是摊主自己随手弄丢的。没必要大惊小怪！',
            en: 'As Food-Committee auditor, I conclude it was mere carelessness. No investigation needed!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '才不是呢！目击者分明看到有人匆忙经过柜台——用精准叙事词揭穿草率结论！',
            en: 'Not so fast! Witnesses clearly saw someone rush past—challenge his hasty claim with vivid verbs!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '好啊，你说有可疑动静，那就把现场细节说得滴水不漏给我听！',
            en: 'Fine—if something happened, reconstruct the exact scene without a single sloppy word!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '把林叔的食谱线索牢牢锁死，反击！',
            en: 'Lock down every canteen clue and counter-strike!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '太棒了！一位同学想起刚有一份夹着油渍纸的文件夹被带进了学生检查桌！',
            en: 'Brilliant! A witness just recalled a binder with a chilli-smudged card taken to the audit table!',
          },
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '等、等等……你说的是蓝色封面的检查夹吗？',
            en: 'W-wait... did they say a blue committee binder?',
          },
        ],
      },
      {
        id: 'case-02-ep-2',
        caseId: 'case-02',
        caseNumber: 2,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '油渍账本里的描述线索',
        titleEn: 'Smudges on the Audit Ledger',
        subtitleCn: '细节还原 · 搭配交锋',
        subtitleEn: 'Act 2 · Sensory Reconstruct',
        bg: 'canteen',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 115,
        focusCategories: ['narrative_descriptive', 'collocation'],
        recommendedTier: 'Bridge',
        rewardCoins: 55,
        rewardBondXp: 80,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '桌上飘着一丝熟悉的蒜香和青柠味——食谱纸肯定曾贴在这本评分册旁边！',
            en: 'A faint whiff of garlic and calamansi clings to the table—the recipe card was right beside this ledger!',
          },
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '凭一点气味就想检查委员会档案？按规矩，得先证明你的观察和用词足够严谨！',
            en: 'Inspecting committee files over a faint aroma? Prove your observations are precise first!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '没问题！趁热喝口冰 Kopi-O，我们来把现场动作链拼完整！',
            en: 'Challenge accepted! Sip your iced kopi-o and let us piece the whole timeline together!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '注意你的动词搭配！差一个介词或形容词，证词就站不住脚！',
            en: 'Watch your collocations! One clumsy phrase and your timeline collapses!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '放心，这段时间练的黄金搭配正好派上用场！',
            en: 'No problem—all those golden collocations are ready to shine!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '唔，你描写得简直像亲眼看见一样……接我最后几道追问！',
            en: 'Urgh, your description sounds like an eyewitness replay... answer my final queries!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '打开蓝色文件夹的钥匙就在下一题里！冲！',
            en: 'The key to opening that blue binder is right ahead—go!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '哈哈，找到了！夹页里露出一角写着“独家姜蓉比例”的泛黄卡片！',
            en: 'Haha, bingo! Peeking from the sleeve is a yellowed card titled "Ginger-Chilli Ratio"!',
          },
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '糟了！我早上收走卫生表时，是不是不小心一起扫进夹子里了？！',
            en: 'Oh no! Did I accidentally sweep it inside when collecting the hygiene forms this morning?!',
          },
        ],
      },
      {
        id: 'case-02-ep-3',
        caseId: 'case-02',
        caseNumber: 2,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '香气扑鼻的食堂大逆转',
        titleEn: 'The Golden Chicken-Rice Verdict',
        subtitleCn: '终极复盘 · 第二章结案',
        subtitleEn: 'Finale · Case 2 Verdict',
        bg: 'canteen',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 125,
        focusCategories: ['narrative_descriptive', 'collocation'],
        recommendedTier: 'Bridge',
        rewardCoins: 75,
        rewardBondXp: 95,
        introLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '咳……为了确认这张卡片确实是林叔的原稿而不是旧菜单，咱们得当场核对每一条制作细节！',
            en: 'Ahem... to confirm this card is the genuine recipe and not an old menu, we must verify every detail!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '嘴硬的马库斯还是想再考考你呢！走，用最生动的叙事词汇帮林叔重新开摊！',
            en: 'Classic Marcus—still insisting on one more test! Use crisp descriptive vocab and reopen Uncle Lim’s stall!',
          },
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '整个食堂的同学都围拢过来，等着见证这场美味大逆转。',
            en: 'Half the canteen gathers around, eager to watch the delicious courtroom turnaround.',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '最后一场食堂对决！把经过讲得滴水不漏，我就立刻把卡片双手奉还！',
            en: 'Final canteen showdown! Nail every detail and I will return the card with both hands!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '为了全校最香的海南鸡饭——异议反击！',
            en: 'For the finest Hainanese chicken rice on campus—OBJECTION!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '连热锅翻炒和香气层次都形容得这么传神？！接下最后一轮！',
            en: 'Even the sizzling aroma and exact texture—spot on?! Brace for the final strike!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '收官一击！林叔已经准备好加鸡腿啦！',
            en: 'Finish strong—Uncle Lim already has extra drumstick waiting!',
          },
        ],
        solvedLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '林叔对不起！早上风太大，表格把您的食谱一起卷进我夹子里了。……转学生，谢啦。',
            en: 'Sorry, Uncle Lim! The morning breeze blew it straight into my folder. ...Thanks, transfer.',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '鸡饭摊重新开张啦！咦，辩论社长艾莎怎么神色匆匆地朝我们走过来？',
            en: 'The stall is back open! Hey—why is Debate Captain Aisha hurrying over with a serious look?',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 3: 《图书馆午夜借阅单》
  // =========================================================================
  {
    id: 'case-03',
    caseNumber: 3,
    titleCn: '图书馆午夜借阅单',
    titleEn: 'The Midnight Library Slip',
    taglineCn: '绝版狮城文集离奇失踪，系统竟显示凌晨借出？跟艾莎学会用自己的话拆穿矛盾证词！',
    taglineEn: 'A rare Singapore anthology vanishes at "00:05 AM"—team up with Aisha to paraphrase the truth!',
    bg: 'canteen',
    partner: 'aisha',
    rival: 'marcus',
    focusCategories: ['narrative_descriptive', 'summary_paraphrase'],
    recommendedTier: 'Bridge',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-03-ep-1',
        caseId: 'case-03',
        caseNumber: 3,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '静读角的神秘书签',
        titleEn: 'The Cryptic Study-Alcove Bookmark',
        subtitleCn: '艾莎入队 · 证词初查',
        subtitleEn: 'Act 1 · Aisha Enters',
        bg: 'canteen',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 115,
        focusCategories: ['narrative_descriptive', 'summary_paraphrase'],
        recommendedTier: 'Bridge',
        rewardCoins: 55,
        rewardBondXp: 80,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '你就是破了鸡饭摊迷案的转学生？我是辩论社长艾莎，有件棘手案子需要你的洞察力。',
            en: 'You are the transfer who cracked the canteen case? I am Aisha, Debate Captain—I need your sharp eye.',
          },
          {
            speaker: 'aisha',
            emotion: 'sweat',
            cn: '馆藏的 1998 年新加坡建国文集失踪了，借阅日志却写着凌晨 00:05 由辩论社刷卡借出！',
            en: 'A rare 1998 Singapore heritage anthology is missing, and the log claims our Debate Club checked it out at 00:05 AM!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '半夜学校根本锁门。先搜集静读角的描述线索，准备把冗长证词提炼成核心要点。',
            en: 'The school is locked at midnight. Gather the study-alcove clues so we can distil the witnesses’ claims.',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '记录白纸黑字写着辩论社编号，艾莎！在找到真凭实据前，活动室钥匙得暂时上交！',
            en: 'The log clearly flags the Debate Club ID, Aisha! Hand over the clubroom key until you prove otherwise!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '别被他表面的记录唬住。用精炼的同义转述拆解矛盾点！',
            en: 'Do not be fooled by a glitchy log. Use crisp In-Your-Own-Words phrasing to expose the flaws!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '就算时间古怪，那书到底去哪儿了？接下我关于动线的质询！',
            en: 'Even if the timestamp looks odd, where did the anthology go? Answer my timeline questions!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '直击要害，把午夜幽灵借书的谣言击碎！',
            en: 'Strike cleanly and shatter the midnight-borrower myth!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '干得漂亮！你的总结能力极佳——我们刚发现午间十二点也有人刷过同一台旧扫码枪。',
            en: 'Superb! Your summarising instinct is sharp—someone scanned books at 12:05 PM on that exact old scanner.',
          },
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '慢着……12:05 和 00:05？难不成是十二小时制设置错了？！',
            en: 'Hold on... 12:05 and 00:05? Wait—could the scanner clock be misconfigured?!',
          },
        ],
      },
      {
        id: 'case-03-ep-2',
        caseId: 'case-03',
        caseNumber: 3,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '用自己的话拆穿证词',
        titleEn: 'Paraphrasing Three Conflicting Statements',
        subtitleCn: '摘要转述 · 逻辑比对',
        subtitleEn: 'Act 2 · IYOW Cross-Check',
        bg: 'canteen',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 120,
        focusCategories: ['summary_paraphrase', 'narrative_descriptive'],
        recommendedTier: 'P0',
        rewardCoins: 60,
        rewardBondXp: 85,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '这里有三份目击同学写得又长又绕的口供，就像 O-Level Paper 2 摘要题的原文段落。',
            en: 'We have three wordy witness statements—just like a dense Paper 2 Summary passage.',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '照抄原句会陷入绕圈子；跟我一起把每段话浓缩成一个精准高级词，真相立刻浮出水面！',
            en: 'Lifting long sentences hides the truth—condense each clue into one precise word and watch the pattern emerge!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '口供互相打架，你们怎么证明哪段才是真的？别想含糊过关！',
            en: 'The statements contradict each other—how will you prove which timeline holds?',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '精准转述就是最好的试金石。搭档，交给你主攻！',
            en: 'Precision paraphrasing is the ultimate truth serum. Take the lead, partner!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '居然三言两语就把两页口供梳理清了……那看你如何解释修书推车上的登记空缺！',
            en: 'You distilled two pages into crisp points... now explain the gap on the book-repair trolley!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '证据已经齐备，给他的质疑画上句号！',
            en: 'Every clue aligns—put his doubts to rest!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '完全吻合！中午图书管理员正是推着装满修补书的小推车经过静读角！',
            en: 'A perfect match! The librarian wheeled the restoration trolley past the alcove right at noon!',
          },
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '距离辩论社自证清白，只差最后一步当庭还原！',
            en: 'Only one final showdown stands between the Debate Club and total exoneration.',
          },
        ],
      },
      {
        id: 'case-03-ep-3',
        caseId: 'case-03',
        caseNumber: 3,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '午夜借阅真相大白',
        titleEn: 'The Midnight Timestamp Shattered',
        subtitleCn: '终极复盘 · 第三章结案',
        subtitleEn: 'Finale · Case 3 Verdict',
        bg: 'canteen',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 130,
        focusCategories: ['summary_paraphrase', 'narrative_descriptive'],
        recommendedTier: 'P0',
        rewardCoins: 80,
        rewardBondXp: 100,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '绝版文集安然无恙地躺在图书修补室！原来旧扫码枪把中午 12:05 误记成了凌晨 00:05。',
            en: 'The anthology is safe in the repair room! The ageing scanner logged 12:05 PM as 00:05 AM.',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '口说无凭！当着阅览室老师的面，把整份调查摘要精准呈现出来！',
            en: 'Claims need airtight phrasing! Present the full investigation summary before the teacher-in-charge!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '展现我们新搭档的实力吧，一举洗清辩论社的冤屈！',
            en: 'Show them what our new partnership can do—clear the Debate Society’s name!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '只要漏掉一个关键转述词，我可不会轻易撤回质疑！',
            en: 'Miss one crucial paraphrase and I will not withdraw my objection!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '冷静应战，每一击都精准命中核心词义！',
            en: 'Stay razor-sharp—make every strike count!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '不、不可思议，你的摘要用词竟然比我的底稿还凝练？！',
            en: 'I-incredible—your summary phrasing is tighter than my own notes?!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '最后一步——用完美的“看招！”彻底结案！',
            en: 'Final move—close this mystery with a decisive TAKE THAT!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '辩论社的荣誉保住了！我正式邀请你加入鱼尾狮中学辩论队——下周校际赛就靠你了！',
            en: 'Our club’s honour is restored! Officially welcome to the Debate Team—inter-schools start next week!',
          },
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '哼，先别高兴太早！队内选拔赛的主题可是《AI 进课堂》，礼堂见真章！',
            en: 'Hmph, do not celebrate yet! The selection motion is "AI in Classrooms"—see you in the auditorium!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 4: 《校际辩论赛：AI 进课堂》
  // =========================================================================
  {
    id: 'case-04',
    caseNumber: 4,
    titleCn: '校际辩论赛：AI 进课堂',
    titleEn: 'Inter-School Debate: AI in Classrooms',
    taglineCn: '二辩临阵失声，你临危受命登上大礼堂讲台！用高阶议论文词汇与精准摘要赢下全场！',
    taglineEn: 'Step onto the auditorium podium at the last minute—win the AI education motion with academic precision!',
    bg: 'debate',
    partner: 'aisha',
    rival: 'marcus',
    focusCategories: ['expository_academic', 'summary_paraphrase'],
    recommendedTier: 'P0',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-04-ep-1',
        caseId: 'case-04',
        caseNumber: 4,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '一辩的临阵换将',
        titleEn: 'Last-Minute Call to the Podium',
        subtitleCn: '议论立论 · 辩论大礼堂',
        subtitleEn: 'Act 1 · Opening Constructive',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 120,
        focusCategories: ['expository_academic', 'summary_paraphrase'],
        recommendedTier: 'P0',
        rewardCoins: 60,
        rewardBondXp: 85,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '金色聚光灯洒满校际辩论大礼堂。距离开赛只剩五分钟，原定二辩却突发重感冒失声！',
            en: 'Golden spotlights sweep the debate auditorium. Five minutes to bell, your second speaker loses his voice!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '紧急救场！今天辩题是“中学课堂是否应引入生成式 AI”。你的议论文词汇够稳，跟我上台！',
            en: 'Emergency sub-in! Today’s motion: Generative AI in secondary classrooms. Your academic diction is ready—step up!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '开局先稳住阵脚，把立论核心词和论据要点全部握在手里！',
            en: 'Anchor the opening frame first—lock in our core analytical vocabulary!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '哦？临阵派转学生迎战？AI 只会助长学术惰性，你们正方拿什么辩护？！',
            en: 'Oh, fielding a transfer student? AI merely breeds academic laziness—how can Proposition defend that?!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '反击时刻到了！证明科技在合理引导下能激发而非替代思考！',
            en: 'Counter-argument time! Prove guided technology elevates rather than replaces critical thought!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '有点锋芒！那就接我这套质询连击，看你的立论能不能扛住！',
            en: 'Sharp edge! Now absorb this Point-of-Information volley and hold your ground!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '稳住论点，用清晰的逻辑词汇拿下首局！',
            en: 'Hold the premise and clinch Round 1 with crisp logic!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '台下评委席爆发出掌声！你的开篇立论让全场眼前一亮！',
            en: 'Applause erupts from the adjudicators’ table! Your opening speech electrified the hall!',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '哼，下一轮自由质询才是重头戏。我准备好数据猛攻了！',
            en: 'Hmph, cross-examination next is the real fight. Prepare for my data barrage!',
          },
        ],
      },
      {
        id: 'case-04-ep-2',
        caseId: 'case-04',
        caseNumber: 4,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '数据与论点的针锋相对',
        titleEn: 'Clash of Evidence and Concession',
        subtitleCn: '自由质询 · 深度交锋',
        subtitleEn: 'Act 2 · Cross-Examination Clash',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 130,
        focusCategories: ['expository_academic', 'summary_paraphrase'],
        recommendedTier: 'P0',
        rewardCoins: 65,
        rewardBondXp: 90,
        introLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '反方提出三项调研报告：过度依赖算法会削弱独立写作与信息核查能力！',
            en: 'Opposition cites three studies: blind reliance on algorithms erodes independent writing and verification!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '别硬顶，先“有限让步”再精准反驳——这正是 O-Level 高分议论文和辩论的黄金结构！',
            en: 'Concede the risk, then pivot to structured regulation—the golden blueprint of A1 argumentative essays!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '既然承认存在抄袭风险，你们正方的方案凭什么可行？',
            en: 'If you concede plagiarism risks, why should anyone trust your framework?',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '用简练的摘要转述直指漏洞：工具需要规则，而不是一刀切封禁！',
            en: 'Pinpoint the flaw concisely: tools call for guardrails, not blanket bans!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '可恶，连我的数据前提都被你顺势化用了……顶住最后这波反攻！',
            en: 'Drat, you flipped my own data premise against me... survive this final counter!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '一鼓作气夺下辩论主动权！',
            en: 'Seize full momentum of the auditorium right now!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '太精彩了！连陈老师都在评委席上用红笔打了高分勾！',
            en: 'Magnificent! Even Ms Tan marked a rare crimson tick on her judging sheet!',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '好……那就在决胜结辩里分出真正的胜负吧！',
            en: 'Very well... let the Closing Rebuttal decide the true winner!',
          },
        ],
      },
      {
        id: 'case-04-ep-3',
        caseId: 'case-04',
        caseNumber: 4,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '决胜结辩：人机共生',
        titleEn: 'Closing Rebuttal: Minds Over Machines',
        subtitleCn: '终极结辩 · 第四章结案',
        subtitleEn: 'Finale · Case 4 Verdict',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 140,
        focusCategories: ['expository_academic', 'summary_paraphrase'],
        recommendedTier: 'P0',
        rewardCoins: 85,
        rewardBondXp: 105,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '最后两分钟结辩！把全场的复杂交锋升华成一句掷地有声的结论：AI 是脚手架，思考者永远是人。',
            en: 'Final two-minute rebuttal! Crystallise the clash: AI is a scaffold, never a substitute for human judgement.',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '我使出全力了，转学生！让我听听配得上大礼堂掌声的终极反驳！',
            en: 'I am holding nothing back, transfer! Show me a closing strike worthy of this stage!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '全神贯注——你的每一个学术词都会决定评委手里的冠军票！',
            en: 'Stay locked in—every academic word decides the adjudicators’ final ballot!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '我相信你！打出今天最闪耀的一场辩论！',
            en: 'I believe in you—deliver the brightest debate of the season!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '这股逻辑压迫感……竟然让我完全找不到插话的空隙！',
            en: 'This logical command... I cannot find a single seam to interrupt!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '最后一击——用“看招！”定格全场冠军时刻！',
            en: 'Final strike—seal the auditorium with TAKE THAT!',
          },
        ],
        solvedLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '裁判高举正方胜牌，礼堂响起雷鸣般的掌声！',
            en: 'The judges raise the Proposition ballot as thunderous applause fills the hall!',
          },
          {
            speaker: 'marcus',
            emotion: 'happy',
            cn: '……干得真漂亮。你确实配得上鱼尾狮中学辩论队的席位！',
            en: '...Well fought. You truly earned your seat on Merlion Heights’ Debate Team!',
          },
          {
            speaker: 'weilin',
            emotion: 'sweat',
            cn: '恭喜夺冠！不过急报——周六滨海湾环保志愿活动的净滩物资有一半不翼而飞了！',
            en: 'Congrats on the win! Urgent news though—half our Marina Bay eco-cleanup kits just went missing!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 5: 《滨海湾环保志愿风波》
  // =========================================================================
  {
    id: 'case-05',
    caseNumber: 5,
    titleCn: '滨海湾环保志愿风波',
    titleEn: 'The Marina Bay Eco-Volunteer Mystery',
    taglineCn: '滨海湾净滩活动物资离奇失踪，环保资助岌岌可危！靠短语动词与环境学术词追回真相！',
    taglineEn: 'Half the Marina Bay coastal cleanup kits vanish before audit—track them with phrasal verbs!',
    bg: 'mrt',
    partner: 'weilin',
    rival: 'marcus',
    focusCategories: ['expository_academic', 'phrasal_verb'],
    recommendedTier: 'P0',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-05-ep-1',
        caseId: 'case-05',
        caseNumber: 5,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '消失的海岸净滩物资',
        titleEn: 'Missing Kits at Bayfront',
        subtitleCn: '志愿出动 · 滨海地铁站',
        subtitleEn: 'Act 1 · Bayfront Dispatch',
        bg: 'mrt',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 125,
        focusCategories: ['expository_academic', 'phrasal_verb'],
        recommendedTier: 'P0',
        rewardCoins: 60,
        rewardBondXp: 85,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'sweat',
            cn: '周六一早我们带着中四志愿队赶到海湾舫地铁站，结果环保夹、手套和分类袋整整少了三箱！',
            en: 'We reached Bayfront MRT early for our VIA coastal cleanup—and three crates of tongs and sorting bags vanished!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '社区评审十点就到！先核对志愿者群里的行动指令，尤其是各种易混短语动词！',
            en: 'The community assessor arrives at ten! Let us scan the volunteer logs—watch those tricky phrasal verbs!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '早就说过物流调度得看清字面细节！carry out 还是 call off，你们自己都没对清楚吧？',
            en: 'I warned you logistics depend on exact wording! Did you mix up "carry out" and "call off"?',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '别急着定罪！用准确的环保词汇和短语动词还原派送记录！',
            en: 'Do not jump to blame! Reconstruct the dispatch log with sharp phrasal verbs!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '哦？你说物资是被转运错了出口？把站点交接流程说清楚！',
            en: 'Oh, rerouted to the wrong exit? Prove every handover step right now!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '线索指向滨海堤坝方向，冲破迷雾！',
            en: 'The trail points toward Marina Barrage—break through!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '查到了！货运司机把“B 出口暂存”听成了“堤坝亭卸载”！',
            en: 'Got it! The delivery driver mistook "drop off at Exit B" for "set down at Barrage Pavilion"!',
          },
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '那还等什么，赶紧核对环保清单去接货！',
            en: 'What are we waiting for? Verify the eco-manifest and let us retrieve them!',
          },
        ],
      },
      {
        id: 'case-05-ep-2',
        caseId: 'case-05',
        caseNumber: 5,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '短语动词里的物流迷踪',
        titleEn: 'Tracing the Phrasal-Verb Trail',
        subtitleCn: '交接核验 · 环线追击',
        subtitleEn: 'Act 2 · Logistics Cross-Check',
        bg: 'mrt',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 130,
        focusCategories: ['phrasal_verb', 'expository_academic'],
        recommendedTier: 'P1',
        rewardCoins: 65,
        rewardBondXp: 90,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '站务日志写满了英文短语动词：turn up, run out of, set aside, sort out——一个介词差之千里！',
            en: 'The station log is packed with phrasal verbs—one wrong particle flips the entire trail!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '刚好这也是 O-Level Paper 1 和 Paper 3 听力最爱考的板块，咱们一箭双雕！',
            en: 'Just like O-Level Paper 1 and Listening traps—let us crack the mystery and master them together!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '时间只剩半小时！你要是连签收单上的短语都判错，物资可就真要被退仓了！',
            en: 'Thirty minutes left! Misread one phrasal verb on the receipt and those crates return to depot!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '看我们的！精准区分每一个小品词含义！',
            en: 'Watch us! Pin down every particle with zero guesswork!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '好家伙，连冷门短语动词都被你秒解……最后几栏签收核验接稳了！',
            en: 'Whoa, you even nailed the tricky phrasal verbs... lock in the final handover checks!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '三号储物亭就在前方，拿下这一回合！',
            en: 'Pavilion Locker 3 is right ahead—claim this round!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '三箱净滩物资原封不动全找到了！环保行动立刻全面启动！',
            en: 'All three crates recovered untouched! Coastal cleanup is officially back on track!',
          },
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '别忘了十点还要向社区评委做环保结案陈述——这关我也来把关！',
            en: 'Do not forget the ten o’clock sustainability briefing—I will test your presentation too!',
          },
        ],
      },
      {
        id: 'case-05-ep-3',
        caseId: 'case-05',
        caseNumber: 5,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '绿意重现的滨海逆转',
        titleEn: 'Marina Bay Eco-Grant Victory',
        subtitleCn: '环保陈述 · 第五章结案',
        subtitleEn: 'Finale · Case 5 Verdict',
        bg: 'mrt',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 140,
        focusCategories: ['expository_academic', 'phrasal_verb'],
        recommendedTier: 'P1',
        rewardCoins: 90,
        rewardBondXp: 105,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '微风拂过滨海湾水面，中四同学齐心协力清出整整四十公斤海洋塑料垃圾。',
            en: 'A breeze sweeps Marina Bay as Sec 4 volunteers clear forty kilograms of coastal plastic.',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '评委正在听取我们的可持续发展报告！用最专业的环境词汇和地道短语动词为学校赢下绿色资助金！',
            en: 'The assessors are ready for our sustainability briefing! Win the Green Grant with crisp eco-vocabulary!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '评委最挑剔空泛口号！让我模拟最刁钻的质询，帮你打磨到满分！',
            en: 'Assessors hate empty slogans! Let me throw the toughest mock questions so your pitch hits full marks!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '马库斯嘴上严厉，其实在帮咱们热身呢！全速推进！',
            en: 'Tough exterior, helpful heart—let us smash this briefing!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '环保政策、减塑指标、社区协作全无漏洞……接住最后一问！',
            en: 'Policy, waste metrics, community outreach—airtight! Take my final question!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '为了更干净的狮城海岸——“看招！”收官！',
            en: 'For a cleaner Singapore coastline—finish with TAKE THAT!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '评审当场批准了全额环保资助金！太棒了，你是我们班的福星！',
            en: 'Full eco-grant approved on the spot! You really are our class lucky charm!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '两位先别放松——学校里突然贴满嘲讽林伟竞选学生会的匿名海报，而且所有人都怀疑是马库斯干的！',
            en: 'Hold on, both of you—mocking flyers targeting Wei Lin’s Student Council run popped up overnight, and everyone blames Marcus!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 6: 《学生会竞选谣言真相》
  // =========================================================================
  {
    id: 'case-06',
    caseNumber: 6,
    titleCn: '学生会竞选谣言真相',
    titleEn: 'The Student Council Rumour Trial',
    taglineCn: '匿名海报阴阳怪气抹黑林伟，矛头竟直指马库斯？靠语气鉴赏与改错易混词洗清冤案！',
    taglineEn: 'Sarcastic flyers smear Wei Lin and frame Marcus—expose the true author via tone & Editing traps!',
    bg: 'debate',
    partner: 'aisha',
    rival: 'marcus',
    focusCategories: ['tone_attitude', 'confusable_editing'],
    recommendedTier: 'P1',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-06-ep-1',
        caseId: 'case-06',
        caseNumber: 6,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '阴阳怪气的匿名海报',
        titleEn: 'The Venomous Anonymous Flyers',
        subtitleCn: '语气鉴赏 · 礼堂听证',
        subtitleEn: 'Act 1 · Reading Between the Lines',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 130,
        focusCategories: ['tone_attitude', 'confusable_editing'],
        recommendedTier: 'P1',
        rewardCoins: 65,
        rewardBondXp: 90,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '这些匿名传单表面夸林伟“热情”，实则字字透着轻蔑与讽刺——典型 Paper 2 语气态度题陷阱。',
            en: 'These flyers pretend to praise Wei Lin while dripping with sarcasm—classic Paper 2 tone-and-attitude analysis.',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '更蹊跷的是，传单里藏着好几处低级易混词错误！收集样本，我们查出真正执笔人！',
            en: 'Stranger still, they contain glaring confusable-word slips! Scan the text so we identify the real author!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '哼，全校都以为是我为了赢竞选才贴的传单？我不需要你同情，有本事就拿文字证据说话！',
            en: 'Hmph, the whole school thinks I smeared Wei Lin? Keep your pity—prove it with textual evidence!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '冷静，马库斯！我们正是要通过语气词和文风指纹查明真相！',
            en: 'Calm down, Marcus! Stylistic tone and Editing clues will reveal the real culprit!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '你……真的相信那不是我写的？那就把海报里的语气破绽指出来看看！',
            en: 'You... genuinely doubt I wrote it? Then pinpoint every tone shift in the flyer!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '精准定性作者的真实态度，撕下匿名伪装！',
            en: 'Nail the writer’s exact attitude and rip off the mask!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '看这里！传单把 principle 误写成 principal，把 compliment 错用成 complement！',
            en: 'Look here! The flyer confused "principal" with "principle" and "compliment" with "complement"!',
          },
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '我可是连续三次 Paper 1 改错满分的马库斯，怎么可能写出那种错词？！',
            en: 'I scored ten out of ten on three straight Paper 1 Editing drills—I would never write those slips!',
          },
        ],
      },
      {
        id: 'case-06-ep-2',
        caseId: 'case-06',
        caseNumber: 6,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '语气与易混词的蛛丝马迹',
        titleEn: 'Forensic Paper 1 Editing',
        subtitleCn: '红笔鉴证 · 易混辨析',
        subtitleEn: 'Act 2 · Confusable Fingerprints',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 135,
        focusCategories: ['confusable_editing', 'tone_attitude'],
        recommendedTier: 'P1',
        rewardCoins: 70,
        rewardBondXp: 95,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '听证会即将开始！我们必须逐一标注传单里所有易混词与词形错误，作为铁证呈堂。',
            en: 'The tribunal starts soon! We must catalogue every confusable-word error as forensic proof.',
          },
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '文字习惯最骗不了人。仔细核对每一组形近词与语境情绪，绝不冤枉任何一位同学。',
            en: 'Linguistic fingerprints never lie. Examine every near-lookalike pair with precision so justice prevails.',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '既然你要替我辩护，就别在听证会上掉链子！接受最严苛的模拟交叉质询！',
            en: 'If you are defending me in tribunal, do not slip up! Face my toughest mock cross-examination!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '这大概是马库斯第一次和你站在同一阵线呢！开始鉴证！',
            en: 'First time Marcus is rooting for your defence—let us nail every edit!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '连 affect/effect 和 discreet/discrete 都滴水不漏……最后三处关键鉴证拜托你了！',
            en: 'Flawless on every Editing trap... nail the final three forensic markers!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '锁定幕后造谣者的唯一文字指纹！',
            en: 'Lock down the prankster’s unmistakable linguistic fingerprint!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '比对成功！这四处独特的易混词拼错，与隔壁班宣传委员上周交的旧稿完全一致！',
            en: 'Match confirmed! Those exact four confusable slips match a rival campaign draft from last week!',
          },
          {
            speaker: 'marcus',
            emotion: 'happy',
            cn: '……干得好。走，回大礼堂把整场风波彻底反转！',
            en: '...Brilliant work. Let us march into the auditorium and turn the entire trial around!',
          },
        ],
      },
      {
        id: 'case-06-ep-3',
        caseId: 'case-06',
        caseNumber: 6,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '为对手正名的庭审逆转',
        titleEn: 'Defending the Rival in Tribunal',
        subtitleCn: '庭审大逆转 · 第六章结案',
        subtitleEn: 'Finale · Case 6 Verdict',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 145,
        focusCategories: ['tone_attitude', 'confusable_editing'],
        recommendedTier: 'P1',
        rewardCoins: 95,
        rewardBondXp: 110,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '学生会选举听证会座无虚席。出乎所有人意料，你作为马库斯的辩护侦探站上了证言席！',
            en: 'The tribunal hall is packed. To everyone’s astonishment, you step up as Marcus’s chief defender!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '当庭宣读语气分析与改错对照表！让所有谣言在确凿证据前不攻自破！',
            en: 'Present the tone analysis and Editing comparison—watch every rumour crumble before hard facts!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '把我的清白和竞选公平一起夺回来！让我见识你最锋利的异议！',
            en: 'Clear my name and protect a fair election! Show this hall your sharpest OBJECTION!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '全场目光聚焦——用无懈可击的词汇力还原真相！',
            en: 'All eyes on the podium—deliver an undeniable verdict!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '造谣者已经哑口无言了！给出最后一记“看招！”彻底定案！',
            en: 'The real culprit is speechless! Land one final TAKE THAT to seal the verdict!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '这一击，为信任与公正喝彩！',
            en: 'Strike for truth and fair play!',
          },
        ],
        solvedLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '咳……谢谢你替我洗清冤屈。从今天起，你是我马库斯最认可的对手兼战友！',
            en: 'Ahem... thank you for clearing my name. From today, you are my truest rival and ally!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '竞选回归公平，我们握手言和啦！——等等，艾莎，你手里的全国辩论决赛资料袋呢？！',
            en: 'Fair race restored! —Wait, Aisha, where is the National Finals research dossier?!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 7: 《MRT 晚高峰失物迷局》
  // =========================================================================
  {
    id: 'case-07',
    caseNumber: 7,
    titleCn: 'MRT 晚高峰失物迷局',
    titleEn: 'The Rush-Hour MRT Lost-File Puzzle',
    taglineCn: '全国辩论决赛资料在晚高峰地铁换乘中不翼而飞！用高频短语动词与地道搭配极限寻回！',
    taglineEn: 'Your National Finals dossier vanishes during MRT rush hour—race the interchanges to recover it!',
    bg: 'mrt',
    partner: 'aisha',
    rival: 'marcus',
    focusCategories: ['phrasal_verb', 'collocation'],
    recommendedTier: 'P1',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-07-ep-1',
        caseId: 'case-07',
        caseNumber: 7,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '南北线上的消失公文袋',
        titleEn: 'Vanished on the North-South Line',
        subtitleCn: '晚高峰追踪 · 碧山至多美歌',
        subtitleEn: 'Act 1 · Rush-Hour Trace',
        bg: 'mrt',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 135,
        focusCategories: ['phrasal_verb', 'collocation'],
        recommendedTier: 'P1',
        rewardCoins: 70,
        rewardBondXp: 95,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '傍晚六点半，金色余晖映照在繁忙的新加坡地铁站台。明天一早就是全国中学辩论决赛！',
            en: '6:30 PM sunset glows across the bustling MRT platform. National Debate Finals begin tomorrow morning!',
          },
          {
            speaker: 'aisha',
            emotion: 'shocked',
            cn: '糟了！刚才在碧山站换乘时人潮太挤，装着全部反驳稿的红色资料袋滑脱不见了！',
            en: 'Oh no! During the crush at Bishan interchange, our crimson finals dossier slipped away!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '冷静！先快速梳理每一站乘客和站务员的口头线索，抢在失物转运前定位它！',
            en: 'Stay sharp! Scan every commuter cue and station handover before the lost-property courier leaves!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '我刚坐环线赶来支援！别乱跑，先和我对一遍精准时间线，每个短语动词都别含糊！',
            en: 'I raced over on the Circle Line to help! Before we sprint, verify every phrasal verb on the timeline!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '全队联动！用最利落的短语动词与习惯搭配拼出路线！',
            en: 'Full squad in sync! Map the exact route with razor-sharp collocations!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '列车广播报出了失物特征！接住这组限时快问，确认是不是我们的档案袋！',
            en: 'The station announcement just flagged a found folder! Ace this timed check to confirm it is ours!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '把握分秒，锁定正确站台！',
            en: 'Every second counts—lock onto the right platform!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '好消息！一位好心上班族把红袋子交给了多美歌站的站台督导！',
            en: 'Good news! A kind commuter handed the red folder to the Dhoby Ghaut platform supervisor!',
          },
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '下一班列车两分钟后进站——抓紧上车，我们直奔多美歌！',
            en: 'Next train in two minutes—hop on, straight to Dhoby Ghaut!',
          },
        ],
      },
      {
        id: 'case-07-ep-2',
        caseId: 'case-07',
        caseNumber: 7,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '换乘站的时间线拼图',
        titleEn: 'Interchange Timeline Puzzle',
        subtitleCn: '多线穿梭 · 高速搭配',
        subtitleEn: 'Act 2 · Dhoby Ghaut Sprint',
        bg: 'mrt',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 140,
        focusCategories: ['collocation', 'phrasal_verb'],
        recommendedTier: 'P1',
        rewardCoins: 75,
        rewardBondXp: 100,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'sweat',
            cn: '多美歌站三线交汇，乘客服务中心刚把一批失物按编号归档！',
            en: 'Dhoby Ghaut connects three lines, and the Passenger Service Centre just logged a whole stack of folders!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '必须精准描述袋内提纲的搭配与关键词，工作人员才能立刻核对放行！',
            en: 'We must quote the exact collocations and section titles inside so staff can release the right dossier!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '考验真默契的时候到了！别让我的高速连问把你甩在站台后面！',
            en: 'True teamwork test! Keep pace with my rapid-fire verification drills!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '全速核验，绝不让一个搭配出错！',
            en: 'Full speed—zero collocation slips!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '速度惊人！还差最后四项文件指纹核对，一鼓作气！',
            en: 'Blistering pace! Four final dossier checks left—push through!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '胜利就在检票口对面，冲刺！',
            en: 'Victory is right past the gantry—sprint!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '核对无误！失物清单上的 #407 号红色牛皮袋正是我们的决赛档案！',
            en: 'Verified! Lost-property item #407 is our exact National Finals dossier!',
          },
          {
            speaker: 'marcus',
            emotion: 'happy',
            cn: '服务中心九点关门，走——完成最后签收，把档案安稳带回学校！',
            en: 'Service Centre closes at nine—one final sign-off and our dossier comes home!',
          },
        ],
      },
      {
        id: 'case-07-ep-3',
        caseId: 'case-07',
        caseNumber: 7,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '末班车前的绝地寻回',
        titleEn: 'Recovered Before the Last Train',
        subtitleCn: '全员集结 · 第七章结案',
        subtitleEn: 'Finale · Case 7 Verdict',
        bg: 'mrt',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 150,
        focusCategories: ['phrasal_verb', 'collocation'],
        recommendedTier: 'P2',
        rewardCoins: 100,
        rewardBondXp: 115,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '华灯初上的地铁大厅里，林伟也拎着热腾腾的咖椰吐司和温热饮品赶来会合！',
            en: 'Under glowing concourse lights, Wei Lin arrives with warm kaya toast to join the squad!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '最后一步核验签收！顺便把明早决赛必用的高阶短语动词和搭配再演练一遍！',
            en: 'One last verification sign-off—and a crisp rehearsal of our high-tier phrasal verbs for tomorrow!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '这趟地铁追逐够刺激吧？用最干净利落的回答拿下最终签收！',
            en: 'Thrilling MRT chase, right? Seal the handover with your cleanest streak yet!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '全队齐心，完美收官！',
            en: 'Full squad united—close it flawlessly!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '哪怕在晚高峰高压下你依然稳如泰山——来吧，最后一击！',
            en: 'Rock-steady even under rush-hour pressure—deliver the final strike!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '“看招！”把我们的决赛资料袋稳稳接回手中！',
            en: 'TAKE THAT! Bring our National Finals dossier safely home!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '资料袋失而复得，一页未少！全靠大家齐心协力！',
            en: 'Not a single page missing! Everything came together because of this squad!',
          },
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '辛苦各位侦探了。明天之后就是中四最终模拟大考——准备好迎接我的“O-Level 考官终极试炼”了吗？',
            en: 'Well done, detectives. Next comes Sec 4 Prelims—are you ready for my O-Level Examiner Final Trial?',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 8: 《O-Level 考官终极试炼》
  // =========================================================================
  {
    id: 'case-08',
    caseNumber: 8,
    titleCn: 'O-Level 考官终极试炼',
    titleEn: "The O-Level Examiner's Final Trial",
    taglineCn: '红笔女王陈老师亲自坐镇大礼堂主考席！攻克改错、摘要与英式规范，加冕狮城 A1 侦探！',
    taglineEn: 'Ms Tan takes the Chief Examiner podium—master Editing, Summary IYOW & BrE for Distinction!',
    bg: 'debate',
    partner: 'mstan',
    rival: 'mstan',
    focusCategories: ['confusable_editing', 'summary_paraphrase', 'uk_convention'],
    recommendedTier: 'P2',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-08-ep-1',
        caseId: 'case-08',
        caseNumber: 8,
        episodeNumber: 1,
        isEndless: false,
        titleCn: '红笔降临：改错与英式终考',
        titleEn: 'Crimson Pen: Editing & BrE Mastery',
        subtitleCn: '终极试炼一 · 陈老师主考',
        subtitleEn: 'Trial 1 · Chief Examiner Ms Tan',
        bg: 'debate',
        partner: 'mstan',
        rival: 'mstan',
        rivalHp: 145,
        focusCategories: ['confusable_editing', 'uk_convention'],
        recommendedTier: 'P2',
        rewardCoins: 80,
        rewardBondXp: 105,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '大礼堂聚光灯聚焦主讲台。陈老师轻叩红笔，林伟、艾莎与马库斯齐齐坐在前排为你加油！',
            en: 'Spotlights lock on the grand lectern. Ms Tan taps her red pen as Wei Lin, Aisha, and Marcus cheer from Row 1!',
          },
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '欢迎来到最终章试炼。第一关检验 1184 试卷最见真章的 Paper 1 改错与新加坡标准英式拼写。',
            en: 'Welcome to the Final Trial. Stage 1 tests Syllabus 1184 Paper 1 Editing and Singapore Standard British English.',
          },
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '拿出你一路走来磨砺出的冷静与精准，让我看看转学生的真正蜕变！',
            en: 'Bring every ounce of poise and precision you earned—show me how far you have come!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '红笔已经落纸！辨清每一处易混词与词形陷阱，绝不容许模棱两可。',
            en: 'The red pen is poised! Distinguish every confusable form without hesitation.',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '加油啊搭档！我们在台下全程为你应援！',
            en: 'You have got this, partner! We are cheering from the front row!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '好眼力！现在进入我的高阶改错与拼写压轴质询！',
            en: 'Sharp eye! Now step up to my Distinction-level Editing & BrE gauntlet!',
          },
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '证明你配得上零红笔批注的答卷！',
            en: 'Prove your script deserves zero crimson corrections!',
          },
        ],
        solvedLines: [
          {
            speaker: 'mstan',
            emotion: 'excited',
            cn: '干净利落，满分通过第一关！连最隐蔽的英式规范细节都逃不过你的眼睛。',
            en: 'Crisp and immaculate—Trial 1 cleared! Not even the subtlest British convention slipped past you.',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '接下来是第二关——Paper 2 八十词摘要极限淬炼！',
            en: 'Next up: Trial 2—the 80-word Paper 2 Summary crucible!',
          },
        ],
      },
      {
        id: 'case-08-ep-2',
        caseId: 'case-08',
        caseNumber: 8,
        episodeNumber: 2,
        isEndless: false,
        titleCn: '八十字摘要的极限淬炼',
        titleEn: 'The 80-Word Summary Crucible',
        subtitleCn: '终极试炼二 · 同义转述',
        subtitleEn: 'Trial 2 · In Your Own Words',
        bg: 'debate',
        partner: 'mstan',
        rival: 'mstan',
        rivalHp: 150,
        focusCategories: ['summary_paraphrase', 'confusable_editing'],
        recommendedTier: 'P2',
        rewardCoins: 85,
        rewardBondXp: 110,
        introLines: [
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: 'Paper 2 摘要考的不是死记硬背，而是用最凝练、最准确的自有词汇抓住作者意图。',
            en: 'Paper 2 Summary is never rote copying—it rewards concise, exact paraphrasing in your own words.',
          },
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '把冗长从句浓缩成一个高级动词或形容词，就是跨进 A1 优等线的关键一步。开始！',
            en: 'Distil a wordy clause into one razor-sharp term and step straight into A1 territory. Begin!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '注意每个选项的语域与词义边界——意思差之毫厘，摘要得分就会流失。',
            en: 'Guard every register boundary—drift even slightly in meaning and language marks slip away.',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '发挥我们在图书馆和辩论台练就的转述绝技！',
            en: 'Unleash the IYOW precision we honed in the library and auditorium!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'excited',
            cn: '令人赞叹的精炼度！接住这最后几道高难词义跃迁题！',
            en: 'Remarkable concision! Master these final high-band paraphrase leaps!',
          },
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '喂，别在终点前减速啊！一鼓作气拿下！',
            en: 'Hey, do not slow down before the finish line—crush it!',
          },
        ],
        solvedLines: [
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '妙笔生花！这正是剑桥与新加坡考官最欣赏的精炼英文表达。',
            en: 'Masterfully concise! Precisely the clarity Cambridge and Singapore examiners reward.',
          },
          {
            speaker: 'mstan',
            emotion: 'excited',
            cn: '只剩最后一场毕业加冕战——全校师生都在见证你的高光时刻！',
            en: 'Only the Coronation Trial remains—all of Merlion Heights is watching your finest hour!',
          },
        ],
      },
      {
        id: 'case-08-ep-3',
        caseId: 'case-08',
        caseNumber: 8,
        episodeNumber: 3,
        isEndless: false,
        titleCn: '狮城转学生的毕业加冕',
        titleEn: 'Coronation of the Lion City Detective',
        subtitleCn: '大结局 · O-Level 荣耀加冕',
        subtitleEn: 'Grand Finale · Distinction Seal',
        bg: 'debate',
        partner: 'mstan',
        rival: 'mstan',
        rivalHp: 160,
        focusCategories: ['confusable_editing', 'summary_paraphrase', 'uk_convention'],
        recommendedTier: 'P2',
        rewardCoins: 150,
        rewardBondXp: 150,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '从初抵樟宜机场的忐忑新生，到站在大礼堂中央的王牌侦探，一路走来的每一个词汇都在闪光。',
            en: 'From nervous newcomer off the Changi flight to ace detective centre-stage—every word you mastered shines.',
          },
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '这是主线最终试炼：融合改错、摘要与英式规范，让我为你盖下鱼尾狮中学最高荣誉红笔印章！',
            en: 'The Grand Finale: unite Editing, Summary, and British mastery to earn our highest Red-Pen Distinction Seal!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'serious',
            cn: '全力以赴吧，孩子！展示你征服 O-Level 词汇世界的底气！',
            en: 'Give it everything! Show your mastery of the O-Level English lexicon!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '林伟、艾莎、马库斯全员应援——拿下最终胜利！',
            en: 'Wei Lin, Aisha, and Marcus cheering together—claim the grand crown!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'mstan',
            emotion: 'excited',
            cn: '毫无破绽的表现！用最后一记震彻礼堂的“看招！”，迎接属于你的 A1 荣耀！',
            en: 'Flawless command! Deliver one final auditorium-shaking TAKE THAT for A1 Distinction!',
          },
          {
            speaker: 'marcus',
            emotion: 'happy',
            cn: '去摘下那枚印章吧，狮城大侦探！',
            en: 'Go claim that seal, Lion City Detective!',
          },
        ],
        solvedLines: [
          {
            speaker: 'mstan',
            emotion: 'excited',
            cn: '主线全部告破！我郑重授予你“鱼尾狮 O-Level 荣誉侦探印章”——你已经拥有直面考场的实力！',
            en: 'All eight cases solved! I proudly award you the Merlion O-Level Distinction Seal—you are exam-ready!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '而且我们的旅程还没结束——“无尽校园特别委托”已正式解锁，向 2,150 词全图鉴进发吧！',
            en: 'And the adventure continues—Endless Campus Commissions are now unlocked to conquer all 2,150 words!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '走！今晚去海湾边喝冰甘蔗汁庆祝，明天继续并肩刷词！',
            en: 'Come on! Sugarcane juice by the bay tonight, and fresh cases together tomorrow!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 9 (STEM — Always Unlocked): 《物理实验室失窃的透镜》
  // =========================================================================
  {
    id: 'case-09',
    caseNumber: 9,
    isStemCase: true,
    alwaysUnlocked: true,
    titleCn: '物理实验室失窃的透镜',
    titleEn: 'The Stolen Converging Lens',
    taglineCn: '物理二号实验室的凸透镜失踪、折射率记录竟被篡改？用物理+数学+实验英文指令词当堂破案！',
    taglineEn: 'A converging lens vanishes from Physics Lab 2 and the refractive-index log is altered—crack the STEM clues!',
    bg: 'campus',
    partner: 'weilin',
    rival: 'marcus',
    focusCategories: ['stem_physics', 'stem_math', 'stem_lab_cmd'],
    recommendedTier: 'STEM_Physics',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-09-ep-1',
        caseId: 'case-09',
        caseNumber: 9,
        episodeNumber: 1,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '折射率实验台的神秘空白',
        titleEn: 'Missing Lens at Optics Bench 2',
        subtitleCn: 'STEM 物理×实验 · 随时畅玩',
        subtitleEn: 'STEM Act 1 · Physics Lab 2',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 115,
        focusCategories: ['stem_physics', 'stem_lab_cmd', 'stem_math'],
        recommendedTier: 'STEM_Physics',
        rewardCoins: 65,
        rewardBondXp: 85,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '科学楼二层警铃未响，却传出骚动——明天就要考 O-Level 物理实验，光学台上的凸透镜竟不翼而飞！',
            en: 'Commotion breaks out in Science Block Level 2—one day before Physics Practical, the converging lens vanished!',
          },
          {
            speaker: 'weilin',
            emotion: 'shocked',
            cn: '大事不好！不仅凸透镜不见了，实验台上的折射率（refractive index）和焦距记录也被涂改过！',
            en: 'Big trouble! Not only is the converging lens gone, the refractive-index and focal-length log was altered!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '你在国内初中数理化底子超强，只是英文术语还在适应！跟我一起听读物理与实验指令词，把现场线索全捞出来！',
            en: 'Your Science foundations are rock-solid—you just need the English terms! Let us scan every Physics & Lab clue!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '哼，连 converging lens 和 diverging lens 都还没分熟的转学生，也敢接物理实验室的案子？',
            en: 'Hmph, can a newcomer tell a converging lens from a diverging one in English under pressure?',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '别小看理科高手的实力！听清英音术语，一记精准“异议”让他闭嘴！',
            en: 'Never underestimate a Science ace! Nail the English terms and hit him with OBJECTION!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '居然连折射角、虚像和视差误差都反应这么快？！接住我最后几道实验原理追问！',
            en: 'Parallax error, virtual image, angle of refraction—all spot on?! Face my final optical checks!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '光学台下的关键纸条就在眼前，一鼓作气拿下！',
            en: 'The hidden bench slip is right in reach—finish strong!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '破译成功！台面上留下的焦距数值全是负数——有人把凸透镜和凹透镜推车调换了！',
            en: 'Cracked it! The focal readings left behind belong to a diverging lens—the lab trays were swapped!',
          },
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '等等，实验报告纸上的斜率（gradient）图像也对不上！去核对坐标轴数据！',
            en: 'Wait—the gradient plotted on the lab graph does not match either! Check the coordinates!',
          },
        ],
      },
      {
        id: 'case-09-ep-2',
        caseId: 'case-09',
        caseNumber: 9,
        episodeNumber: 2,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '坐标图上的斜率陷阱',
        titleEn: 'The Gradient Trap on Graph Paper',
        subtitleCn: 'STEM 数学×物理 · 图像解码',
        subtitleEn: 'STEM Act 2 · Graph & Equations',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 125,
        focusCategories: ['stem_math', 'stem_physics', 'stem_lab_cmd'],
        recommendedTier: 'STEM_Math',
        rewardCoins: 70,
        rewardBondXp: 90,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '看这张坐标图：截距（y-intercept）、最佳拟合直线（best-fit line）和有效数字全藏着玄机！',
            en: 'Look at this plot: the y-intercept, line of best fit, and significant figures hide a clear pattern!',
          },
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: 'E-Math 和 A-Math 的核心英文术语都在这儿了——把英文题干瞬间映射回你滚瓜烂熟的公式！',
            en: 'Every core E-Math & A-Math term is right here—link each English cue to the formula you already master!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '数学题不怕你不会算，就怕你看错 sketch、hence 和 factorise 的英文要求！',
            en: 'Calculation is easy—misreading "sketch", "hence", or "factorise" is where O-Level marks vanish!',
          },
          {
            speaker: 'weilin',
            emotion: 'serious',
            cn: '没问题！精准读懂每一道数学与物理英文题干，反击他！',
            en: 'No sweat—decode every Math & Physics command term cleanly and strike back!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '连二次方程判别式、矢量合成和斜率推导都滴水不漏？！接下压轴数据质询！',
            en: 'Discriminant, resultant vector, gradient proof—all flawless?! Take my final data challenge!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '锁定备品柜编号，彻底揭开透镜去向！',
            en: 'Pinpoint the exact storage cabinet and solve the switch!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'happy',
            cn: '算出来了！根据截距反推，真正的 15 cm 凸透镜被误放进了隔壁力学实验箱 #4B！',
            en: 'Solved! The intercept points straight to Mechanics Crate #4B next door—our 15 cm converging lens is inside!',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '别高兴太早！实验技术员马上回来清点，我们得用规范英文汇报完整排查过程！',
            en: 'Not done yet! The lab technician returns any minute—present the full English findings cleanly!',
          },
        ],
      },
      {
        id: 'case-09-ep-3',
        caseId: 'case-09',
        caseNumber: 9,
        episodeNumber: 3,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '焦点归位：物理实验室大逆转',
        titleEn: 'Back in Focus: Physics Lab Verdict',
        subtitleCn: 'STEM 终局 · 第九章结案',
        subtitleEn: 'STEM Finale · Case 9 Verdict',
        bg: 'campus',
        partner: 'weilin',
        rival: 'marcus',
        rivalHp: 135,
        focusCategories: ['stem_physics', 'stem_math', 'stem_lab_cmd'],
        recommendedTier: 'STEM_Physics',
        rewardCoins: 95,
        rewardBondXp: 110,
        introLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '凸透镜完好无损地找回来了！原来是上一节中三实验班收器材时看错焦距标签，放进了隔壁托盘。',
            en: 'The converging lens is back intact! A Sec 3 class misread the focal-length tag when packing up.',
          },
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '最后一步——完成整份英文实验复核与 SEAB 指令词问答，证明你明天物理数学全稳了！',
            en: 'Final step—ace the full English lab debrief and SEAB command-word drill to prove you are exam-ready!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '物理、数学、实验指令全混合出击！别被任何专业英文读音难住！',
            en: 'Physics, Math, and Lab commands combined—let no British STEM pronunciation catch you off guard!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '稳住节奏，帮全班保住明天的物理实操课！',
            en: 'Steady focus—save tomorrow’s Physics practical for the whole class!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '听英音就能秒答公式和原理……你真的把中英数理化打通了！',
            en: 'Matching British lecture terms straight to concepts on ear... you bridged the STEM gap!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '焦点完美重合——打出“看招！”收官！',
            en: 'Sharp focus locked—finish with TAKE THAT!',
          },
        ],
        solvedLines: [
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '物理实验室危机彻底解除！实验老师夸我们中英文记录比标准答案还整齐！',
            en: 'Physics Lab crisis solved! The teacher praised our lab sheet as neater than the marking scheme!',
          },
          {
            speaker: 'aisha',
            emotion: 'shocked',
            cn: '刚解完物理案就来急报——化学滴定室的试剂全在考前莫名其妙变成了粉红色！快来帮忙！',
            en: 'Urgent call from the Chemistry lab—the titration flasks just turned bright pink before Practical Exam!',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CASE 10 (STEM — Always Unlocked): 《化学滴定室的神秘变色》
  // =========================================================================
  {
    id: 'case-10',
    caseNumber: 10,
    isStemCase: true,
    alwaysUnlocked: true,
    titleCn: '化学滴定室的神秘变色',
    titleEn: 'The Mystery of the Titration Colour Shift',
    taglineCn: '化学实验考前，B 排滴定锥形瓶全莫名变成粉红！靠化学+实验+数学英文术语揪出幕后原因！',
    taglineEn: 'Titration flasks turn bright pink prematurely before Practical—crack the Chemistry & Lab terms!',
    bg: 'debate',
    partner: 'aisha',
    rival: 'marcus',
    focusCategories: ['stem_chem', 'stem_lab_cmd', 'stem_math'],
    recommendedTier: 'STEM_Chem',
    episodesPerCase: 3,
    episodes: [
      {
        id: 'case-10-ep-1',
        caseId: 'case-10',
        caseNumber: 10,
        episodeNumber: 1,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '滴定管里的反常粉红',
        titleEn: 'The Premature Pink Burette',
        subtitleCn: 'STEM 化学×实验 · 随时畅玩',
        subtitleEn: 'STEM Act 1 · Titration Bench',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 120,
        focusCategories: ['stem_chem', 'stem_lab_cmd'],
        recommendedTier: 'STEM_Chem',
        rewardCoins: 65,
        rewardBondXp: 85,
        introLines: [
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '化学实验室里，玻璃滴定管（burette）整齐排列。可刚滴入指示剂，一整排锥形瓶竟瞬间泛起刺眼粉红！',
            en: 'In Chemistry Lab 1, glass burettes stand lined up—yet every conical flask in Row B flashes vivid pink at once!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '酸碱中和（neutralisation）还没开始就变色，说明溶液成分或仪器润洗出了大问题！',
            en: 'Colour shift before neutralisation even begins means contaminated glassware or swapped reagents!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '我们先把试剂瓶标签上的化学英文词和仪器名称逐一核对，绝不漏掉半个离子！',
            en: 'Let us scan every Chemistry term, reagent label, and apparatus name—leave no ion unchecked!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'smug',
            cn: '分得清 precipitate、filtrate、alkali 和 exothermic 吗？化学听错一个英文词，整管实验就得重做！',
            en: 'Can you keep precipitate, filtrate, alkali, and exothermic straight? One slip ruins the entire titration!',
          },
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '化学规律全球通用，只要打通英文术语，你比谁都敏锐！反驳他！',
            en: 'Chemistry laws are universal—once the English terms click, nobody matches your speed! Rebut him!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '连氧化还原、共价键和同系物都能秒认？！接我最后几道滴定现象质询！',
            en: 'Redox, covalent bonding, homologous series—instant recall?! Face my final titration checks!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '用严谨的化学观察词一举锁定变色真因！',
            en: 'Pin down the colour-change culprit with surgical chemical terms!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '找到了！酚酞（phenolphthalein）遇碱变粉红——B 排标着“稀盐酸”的试剂瓶里装的竟是氢氧化钠！',
            en: 'Found it! Phenolphthalein turns pink in alkali—the bottle labelled dilute acid actually holds sodium hydroxide!',
          },
          {
            speaker: 'marcus',
            emotion: 'shocked',
            cn: '什么？！那摩尔浓度（molar concentration）和稀释比例全得重新核算！',
            en: 'What?! Then every molar concentration and dilution step has to be recalculated!',
          },
        ],
      },
      {
        id: 'case-10-ep-2',
        caseId: 'case-10',
        caseNumber: 10,
        episodeNumber: 2,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '摩尔浓度与指令词的较量',
        titleEn: 'Moles, Stoichiometry & Command Words',
        subtitleCn: 'STEM 化学×数学×指令词',
        subtitleEn: 'STEM Act 2 · Stoichiometry Audit',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 130,
        focusCategories: ['stem_chem', 'stem_math', 'stem_lab_cmd'],
        recommendedTier: 'STEM_Lab',
        rewardCoins: 75,
        rewardBondXp: 95,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'serious',
            cn: '看 SEAB 实验考卷的指令词：state、deduce、suggest、hence calculate——每个词决定不同的踩分点！',
            en: 'Watch SEAB command words—state, deduce, suggest, hence calculate—each demands a distinct exam answer!',
          },
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '结合化学计量比和数学比例演算，我们立刻就能证明标签是在哪一步被贴反的！',
            en: 'Pair stoichiometry with ratio calculations and we will pinpoint the exact moment the labels swapped!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '别把 state 和 explain 混为一谈，也别把 limiting reactant 和 excess reactant 看反！接招！',
            en: 'Do not confuse "state" with "explain", or "limiting" with "excess" reactant! Defend your proof!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '搭档，展现你在化学计量与指令词上的零误差掌控力！',
            en: 'Partner, show zero-error precision on stoichiometry and SEAB commands!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'sweat',
            cn: '连误差分析、控制变量和摩尔比全被你拆穿了……接住最后三道高能指令题！',
            en: 'Control variables, percentage yield, mole ratios—every single one?! Handle the final three drills!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '离揪出贴错标签的真相只剩一步！',
            en: 'One strike away from exposing the mislabelled batch!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'happy',
            cn: '计算结果完全吻合！准备室昨天新配的 0.1 mol/dm³ 碱液与酸液标签在防潮柜里贴反了！',
            en: 'The stoichiometry matches 100%! Yesterday’s 0.1 mol/dm³ acid and alkali labels were swapped on the rack!',
          },
          {
            speaker: 'narrator',
            emotion: 'neutral',
            cn: '离开考只剩十五分钟，必须在实验评议室完成最终复核并更换全套安全试剂！',
            en: 'Fifteen minutes to bell—clear the final Chemistry hearing so safe reagents reach every bench!',
          },
        ],
      },
      {
        id: 'case-10-ep-3',
        caseId: 'case-10',
        caseNumber: 10,
        episodeNumber: 3,
        isEndless: false,
        isStemCase: true,
        alwaysUnlocked: true,
        titleCn: '中和反应：滴定室真相大白',
        titleEn: 'Neutralised: The Chemistry Lab Verdict',
        subtitleCn: 'STEM 终局 · 第十章结案',
        subtitleEn: 'STEM Finale · Case 10 Verdict',
        bg: 'debate',
        partner: 'aisha',
        rival: 'marcus',
        rivalHp: 145,
        focusCategories: ['stem_chem', 'stem_lab_cmd', 'stem_math'],
        recommendedTier: 'STEM_Chem',
        rewardCoins: 110,
        rewardBondXp: 120,
        introLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '所有证据齐备！只要当庭用标准英式化学术语（neutralise, colour, vapour, aluminium）说清事故链路，全排试剂就能立刻重置！',
            en: 'All proof is locked! Present the chain in crisp British Chemistry English so every bench gets fresh reagents!',
          },
          {
            speaker: 'marcus',
            emotion: 'happy',
            cn: '干脆利落拿下这一战吧——你现在听懂新加坡数理化英文课已经完全不在话下了！',
            en: 'Bring this home cleanly—Singapore STEM lectures and O-Level papers will never intimidate you again!',
          },
        ],
        courtIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'serious',
            cn: '化学、实验安全、指令词全开火！交出配得上实验满分的最终陈述！',
            en: 'Chemistry, Lab safety, and SEAB commands at full power—deliver a distinction-grade verdict!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '让这场神秘变色案在完美中和中收官！',
            en: 'Bring this titration mystery to a spotless endpoint!',
          },
        ],
        bossIntroLines: [
          {
            speaker: 'marcus',
            emotion: 'excited',
            cn: '零失误到达滴定终点！用最响亮的“看招！”宣布真相大白！',
            en: 'Exact endpoint reached with zero overshoot! Seal the case with TAKE THAT!',
          },
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '一滴定音，完美结案！',
            en: 'One final drop—case closed!',
          },
        ],
        solvedLines: [
          {
            speaker: 'aisha',
            emotion: 'excited',
            cn: '试剂全部换新，化学实操考准时顺利开考！恭喜拿下全部 STEM 实验室推理大案！',
            en: 'Fresh reagents placed just in time for Practical Exam! Both STEM Lab mysteries solved!',
          },
          {
            speaker: 'mstan',
            emotion: 'happy',
            cn: '无论是英语 1184 还是数理化 O-Level 英文术语，你都已经建立了真正属于自己的双语思维桥梁！',
            en: 'Across English 1184 and O-Level STEM alike, you have built a rock-solid bilingual bridge!',
          },
          {
            speaker: 'weilin',
            emotion: 'excited',
            cn: '以后在实验室和课堂听全英文讲课，咱们都是全班最稳的理科大侦探啦！',
            en: 'From lectures to lab benches, we are the sharpest STEM detectives in Sec 4!',
          },
        ],
      },
    ],
  },
];

/** The 8 core English O-Level story cases (Cases 1..8). */
export const ENGLISH_CASES: readonly CaseChapterDef[] = CASES.filter(
  (c) => !c.isStemCase,
);

/** The 2 always-unlocked STEM Lab Mystery cases (Cases 9..10). */
export const STEM_CASES: readonly CaseChapterDef[] = CASES.filter(
  (c) => Boolean(c.isStemCase),
);

/** Flat ordered list of all 30 story episodes across Cases 1..10. */
export const ALL_STORY_EPISODES: readonly CaseEpisodeScript[] = CASES.flatMap(
  (c) => c.episodes,
);

/** Flat ordered list of the 24 English story episodes (Cases 1..8). */
export const ENGLISH_STORY_EPISODES: readonly CaseEpisodeScript[] =
  ENGLISH_CASES.flatMap((c) => c.episodes);

/** Flat ordered list of the 6 STEM story episodes (Cases 9..10). */
export const STEM_STORY_EPISODES: readonly CaseEpisodeScript[] =
  STEM_CASES.flatMap((c) => c.episodes);

/**
 * 6 rotating post-Case-8 Endless Commission templates covering all 8 lexical
 * categories, all 4 Singapore backdrops, and all companions so learners can
 * keep playing lively story-flavoured runs until all 2,150 words are mastered.
 */
export const ENDLESS_COMMISSIONS: readonly EndlessCommissionTemplate[] = [
  {
    templateId: 'endless-academic-brief',
    titleCn: '特别委托：议论文锋芒加练',
    titleEn: 'Special Commission: Expository Edge',
    subtitleCn: '无尽委托 · 学术议论 × 摘要转述',
    subtitleEn: 'Endless · Academic & Summary',
    bg: 'debate',
    partner: 'aisha',
    rival: 'marcus',
    rivalHp: 145,
    focusCategories: ['expository_academic', 'summary_paraphrase'],
    recommendedTier: 'P0',
    rewardCoins: 75,
    rewardBondXp: 85,
    introLines: [
      {
        speaker: 'aisha',
        emotion: 'happy',
        cn: '新的校际辩论模拟题到了！这轮主打高分议论文与摘要核心词。',
        en: 'Fresh inter-school debate prompt just landed! Academic & summary precision on deck.',
      },
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '稳步扩大你的 2,150 词图鉴，走吧，搭档！',
        en: 'Let us push your 2,150-word mastery even higher, partner!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'smug',
        cn: '别以为通关主线就能松懈！来接我新准备的高阶论点质询！',
        en: 'Cleared the main story? Do not get rusty—handle my new high-band counterarguments!',
      },
      {
        speaker: 'aisha',
        emotion: 'serious',
        cn: '精准出击，用词汇压制全场！',
        en: 'Strike cleanly and command the floor!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'sweat',
        cn: '手感还这么烫？！接住我最后几记压轴追问！',
        en: 'Still this sharp?! Survive my closing barrage!',
      },
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '一记“看招！”干净收尾！',
        en: 'Close it clean with TAKE THAT!',
      },
    ],
    solvedLines: [
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '特别委托圆满完成！你的学术词汇掌握度又迈进一大步！',
        en: 'Commission cleared! Your academic mastery just surged upward!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '痛快！下次加练我再换套更难的题单！',
        en: 'Great match! I will bring an even sharper set next round!',
      },
    ],
  },
  {
    templateId: 'endless-canteen-story',
    titleCn: '特别委托：食堂奇闻速记',
    titleEn: 'Special Commission: Canteen Chronicles',
    subtitleCn: '无尽委托 · 生动叙事 × 黄金搭配',
    subtitleEn: 'Endless · Narrative & Collocation',
    bg: 'canteen',
    partner: 'weilin',
    rival: 'marcus',
    rivalHp: 140,
    focusCategories: ['narrative_descriptive', 'collocation'],
    recommendedTier: 'Bridge',
    rewardCoins: 75,
    rewardBondXp: 85,
    introLines: [
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '校刊《鱼尾狮之声》急征生动校园特写！刚好顺便巩固叙事动词与自然搭配！',
        en: 'The Merlion Chronicle needs a vivid campus feature—perfect for sharpening narrative verbs & collocations!',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '先来一杯冰 Kopi 提神，马上开工！',
        en: 'Grab an iced kopi and let us dive right in!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'smug',
        cn: '叙事作文最忌干巴巴的流水账！让我审核你的用词画面感！',
        en: 'Flat storytelling loses marks fast—let me audit your descriptive punch!',
      },
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '用鲜活的画面词让他心服口服！',
        en: 'Win him over with vivid imagery!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'shocked',
        cn: '写得也太传神了吧！接下终审最后几题！',
        en: 'That imagery practically leaps off the page! Final editorial check!',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '完美定稿，冲呀！',
        en: 'Lock in the final draft—go!',
      },
    ],
    solvedLines: [
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '头版头条预定！又一批生动词汇牢牢收入囊中！',
        en: 'Front-page headline secured—another batch of vivid words mastered!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '不错，这篇特写连我都要给满分。',
        en: 'Solid—even I have to give this feature full marks.',
      },
    ],
  },
  {
    templateId: 'endless-mrt-phrasal',
    titleCn: '特别委托：地铁通勤短语特训',
    titleEn: 'Special Commission: MRT Phrasal Sprint',
    subtitleCn: '无尽委托 · 短语动词 × 情景搭配',
    subtitleEn: 'Endless · Phrasal Verbs & Collocations',
    bg: 'mrt',
    partner: 'weilin',
    rival: 'marcus',
    rivalHp: 145,
    focusCategories: ['phrasal_verb', 'collocation'],
    recommendedTier: 'P1',
    rewardCoins: 80,
    rewardBondXp: 90,
    introLines: [
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '放学搭地铁回家也别闲着！来一局四分钟高能短语动词速刷委托！',
        en: 'Ride home on the MRT with a brisk four-minute phrasal-verb sprint!',
      },
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '每次消灭几个易混小品词，听力口试都能更顺畅！',
        en: 'Every phrasal verb mastered boosts both Listening and Oral fluency!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'serious',
        cn: '进站前分出胜负！看谁对短语动词的反应更快更准！',
        en: 'Settle this before the next station! Who nails phrasal verbs faster?',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '稳准狠，全速出击！',
        en: 'Fast and accurate—full speed ahead!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'sweat',
        cn: '列车快到终点站了，这是最后一组连环考验！',
        en: 'Approaching the interchange—handle this final sequence!',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '到站前绝杀！',
        en: 'Clinch it before the doors open!',
      },
    ],
    solvedLines: [
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '漂亮到站！四分钟高效刷词任务达成！',
        en: 'Right on time! Four-minute express sprint complete!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '明天放学再比一局！',
        en: 'Rematch after school tomorrow!',
      },
    ],
  },
  {
    templateId: 'endless-tone-detective',
    titleCn: '特别委托：阅读语气鉴赏会',
    titleEn: 'Special Commission: Tone & Nuance Lab',
    subtitleCn: '无尽委托 · 语气态度 × 精微词义',
    subtitleEn: 'Endless · Tone & Attitude',
    bg: 'campus',
    partner: 'aisha',
    rival: 'marcus',
    rivalHp: 150,
    focusCategories: ['tone_attitude', 'narrative_descriptive'],
    recommendedTier: 'P1',
    rewardCoins: 80,
    rewardBondXp: 90,
    introLines: [
      {
        speaker: 'aisha',
        emotion: 'serious',
        cn: 'Paper 2 区分 A1 与 B3 的分水岭，就是能否读懂作者隐含的态度与情绪。',
        en: 'The dividing line between A1 and B3 in Paper 2 is reading subtle writer attitude.',
      },
      {
        speaker: 'aisha',
        emotion: 'happy',
        cn: '这趟校园委托专攻语气态度词，一起练出火眼金睛！',
        en: 'This commission targets tone and attitude nuance—let us sharpen that instinct!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'smug',
        cn: '嘲讽、克制、惋惜、冷漠……这些细微差别可不好糊弄！',
        en: 'Sarcastic, restrained, wistful, aloof—no bluffing past these nuances!',
      },
      {
        speaker: 'aisha',
        emotion: 'serious',
        cn: '抓住字面背后的弦外之音，一举击破！',
        en: 'Read between every line and strike!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'shocked',
        cn: '连这么微妙的褒贬色彩都能秒辨？！接最后一轮！',
        en: 'Spotted that razor-thin connotation instantly?! Final round!',
      },
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '精准定调，完美落幕！',
        en: 'Pin down the final tone and seal the win!',
      },
    ],
    solvedLines: [
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '漂亮！Paper 2 态度推理题以后都是你的送分题！',
        en: 'Superb! Paper 2 tone questions will feel effortless from now on!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '确实犀利，我服气。',
        en: 'Truly razor-sharp—credit where it is due.',
      },
    ],
  },
  {
    templateId: 'endless-redpen-clinic',
    titleCn: '特别委托：红笔女王纠错诊所',
    titleEn: 'Special Commission: Red-Pen Clinic',
    subtitleCn: '无尽委托 · 易混改错 × 英式规范',
    subtitleEn: 'Endless · Editing & UK Conventions',
    bg: 'campus',
    partner: 'mstan',
    rival: 'mstan',
    rivalHp: 155,
    focusCategories: ['confusable_editing', 'uk_convention'],
    recommendedTier: 'P2',
    rewardCoins: 90,
    rewardBondXp: 95,
    introLines: [
      {
        speaker: 'mstan',
        emotion: 'happy',
        cn: '欢迎来到陈老师的红笔精修诊所！今天专挑最容易丢分的易混词和英式拼写。',
        en: 'Welcome to Ms Tan’s Red-Pen Clinic! Today we polish confusable Editing traps and British spelling.',
      },
      {
        speaker: 'mstan',
        emotion: 'serious',
        cn: '把每一个小坑提前填平，正式考场就能零失误！',
        en: 'Fill every tiny trap now so exam day runs error-free!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'mstan',
        emotion: 'serious',
        cn: '红笔准备好了——向我展示滴水不漏的准确性！',
        en: 'Red pen ready—show me watertight accuracy!',
      },
      {
        speaker: 'mstan',
        emotion: 'happy',
        cn: '沉住气，看清每一个词尾与词性。',
        en: 'Stay composed and check every suffix and part of speech.',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'mstan',
        emotion: 'excited',
        cn: '非常稳健！通过最后几道优等精修题即可拿满分印章！',
        en: 'Remarkably steady! Clear these closing Distinction edits for the gold stamp!',
      },
      {
        speaker: 'mstan',
        emotion: 'serious',
        cn: '最后一击，精益求精！',
        en: 'Final strike—aim for perfection!',
      },
    ],
    solvedLines: [
      {
        speaker: 'mstan',
        emotion: 'excited',
        cn: '零红笔满分通关！继续保持这份严谨与热爱！',
        en: 'Zero red-pen marks—spotless pass! Keep this discipline shining!',
      },
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '陈老师都笑得合不拢嘴啦，真厉害！',
        en: 'Ms Tan is beaming with pride—awesome job!',
      },
    ],
  },
  {
    templateId: 'endless-grand-mixed',
    titleCn: '特别委托：狮城全科巅峰演练',
    titleEn: 'Special Commission: Lion City Grand Gauntlet',
    subtitleCn: '无尽委托 · 八大考纲全覆盖',
    subtitleEn: 'Endless · Full O-Level Mix',
    bg: 'debate',
    partner: 'mstan',
    rival: 'marcus',
    rivalHp: 160,
    focusCategories: [
      'expository_academic',
      'summary_paraphrase',
      'tone_attitude',
      'confusable_editing',
    ],
    recommendedTier: 'P2',
    rewardCoins: 95,
    rewardBondXp: 100,
    introLines: [
      {
        speaker: 'mstan',
        emotion: 'excited',
        cn: '全员到齐的综合巅峰特训！横跨所有考纲题型，向 2,150 词全制霸发起冲击！',
        en: 'Full-squad Grand Gauntlet! Every exam skill united as you march toward all 2,150 words!',
      },
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '这局奖励丰厚，羁绊和金币一起涨！上吧！',
        en: 'Big Bond XP and Campus Coins on the line—let us roll!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'excited',
        cn: '全科混合对决才最过瘾！拿出你全部实力来接招吧！',
        en: 'A full-spectrum duel—now we are talking! Bring everything you have!',
      },
      {
        speaker: 'mstan',
        emotion: 'serious',
        cn: '保持从容节奏，展现狮城大侦探的巅峰风采！',
        en: 'Hold your poise and shine like a true Lion City Detective!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'shocked',
        cn: '全题型无死角压制？！最后的反驳决胜开始了！',
        en: 'Total command across every category?! Final showdown begins!',
      },
      {
        speaker: 'mstan',
        emotion: 'excited',
        cn: '打出压轴一击——“看招！”',
        en: 'Unleash the closing strike—TAKE THAT!',
      },
    ],
    solvedLines: [
      {
        speaker: 'mstan',
        emotion: 'excited',
        cn: '巅峰演练圆满告捷！你离 2,150 词全精通又近了一大步！',
        en: 'Grand Gauntlet conquered! Another giant leap toward mastering all 2,150 words!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '畅快淋漓！随时欢迎再来切磋！',
        en: 'Exhilarating match—rematch whenever you are ready!',
      },
    ],
  },
];

/** 2 rotating STEM Endless Commission templates for conquering all 600 STEM terms. */
export const STEM_ENDLESS_COMMISSIONS: readonly EndlessCommissionTemplate[] = [
  {
    templateId: 'endless-stem-phys-math',
    titleCn: 'STEM 特训：数理核心与实验指令',
    titleEn: 'STEM Commission: Math, Physics & Lab Sprint',
    subtitleCn: 'STEM 无尽特训 · 数学 × 物理 × 指令词',
    subtitleEn: 'Endless STEM · Math, Physics & Lab',
    bg: 'campus',
    partner: 'weilin',
    rival: 'marcus',
    rivalHp: 145,
    focusCategories: ['stem_math', 'stem_physics', 'stem_lab_cmd'],
    recommendedTier: 'STEM_Physics',
    rewardCoins: 85,
    rewardBondXp: 90,
    introLines: [
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '新一组新加坡中四数学+物理全英文听读特训单到了！4 分钟高效打通课堂术语！',
        en: 'Fresh Sec 4 Math & Physics English drill ready—four minutes to sharpen lecture listening!',
      },
      {
        speaker: 'weilin',
        emotion: 'happy',
        cn: '听清英音重音、抓准公式关键词，马上开工！',
        en: 'Catch the British pronunciation, lock onto the concept—let us roll!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'smug',
        cn: '数理混合速刷可不给慢慢查词典的时间！接稳了！',
        en: 'No dictionary pauses in a Math-Physics blitz—stay sharp!',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '用你扎实的理科直觉秒杀英文题干！',
        en: 'Pair your Science instinct with crisp English terms!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'sweat',
        cn: '这数理词汇转化速度太惊人了……接住最后几道综合推导！',
        en: 'Blistering bilingual STEM speed... handle these closing items!',
      },
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '一记“看招！”完美收官！',
        en: 'Close it out with TAKE THAT!',
      },
    ],
    solvedLines: [
      {
        speaker: 'weilin',
        emotion: 'excited',
        cn: '数理特训大捷！离 600 个 O-Level STEM 术语全精通又进一步！',
        en: 'Math & Physics sprint cleared—another big step toward all 600 STEM terms!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '干得漂亮，下次换化学和实验专题再战！',
        en: 'Well done—Chemistry & Lab sprint next round!',
      },
    ],
  },
  {
    templateId: 'endless-stem-chem-lab',
    titleCn: 'STEM 特训：化学反应与实验规范',
    titleEn: 'STEM Commission: Chemistry & Practical Drill',
    subtitleCn: 'STEM 无尽特训 · 化学 × 实验 × 数学',
    subtitleEn: 'Endless STEM · Chem, Lab & Math',
    bg: 'debate',
    partner: 'aisha',
    rival: 'marcus',
    rivalHp: 150,
    focusCategories: ['stem_chem', 'stem_lab_cmd', 'stem_math'],
    recommendedTier: 'STEM_Chem',
    rewardCoins: 90,
    rewardBondXp: 95,
    introLines: [
      {
        speaker: 'aisha',
        emotion: 'happy',
        cn: '化学 6092 与 SEAB 考场指令词专项加练开启！英式拼写和离子反应一次扫清！',
        en: 'Chemistry 6092 & SEAB command-word sprint unlocked—British spelling and reactions in one sweep!',
      },
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '保持清醒，把每一个实验动词与试剂名牢牢刻进长期记忆！',
        en: 'Stay focused and lock every reagent and command verb into long-term memory!',
      },
    ],
    courtIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'serious',
        cn: '氧化、还原、聚合、中和……听清读音别选反啦！',
        en: 'Oxidation, reduction, polymerisation, neutralisation—watch every trap!',
      },
      {
        speaker: 'aisha',
        emotion: 'serious',
        cn: '精准辨析概念对比，一击制胜！',
        en: 'Contrast every pair cleanly and strike!',
      },
    ],
    bossIntroLines: [
      {
        speaker: 'marcus',
        emotion: 'shocked',
        cn: '连有机化学同分异构体和滴定误差词都秒答？！最后几道接稳！',
        en: 'Isomers and titration errors on instant recall?! Take the closing volley!',
      },
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '精准抵达实验终点，拿下胜利！',
        en: 'Exact endpoint—claim the win!',
      },
    ],
    solvedLines: [
      {
        speaker: 'aisha',
        emotion: 'excited',
        cn: '化学与实验指令特训满分通关！600 STEM 词库攻克度再创新高！',
        en: 'Chemistry & Lab drill aced! Your 600-term STEM mastery climbs even higher!',
      },
      {
        speaker: 'marcus',
        emotion: 'happy',
        cn: '越来越像全能学霸了，明天继续加练！',
        en: 'True all-rounder energy—same time tomorrow!',
      },
    ],
  },
];

/** Build a concrete playable English Endless Commission episode (1-indexed: 1, 2, 3...). */
export function buildEndlessEpisode(commissionNumber: number): CaseEpisodeScript {
  const num = Math.max(1, Math.floor(commissionNumber));
  const tpl = ENDLESS_COMMISSIONS[(num - 1) % ENDLESS_COMMISSIONS.length];
  return {
    id: `endless-${num}`,
    caseId: 'endless',
    caseNumber: 11,
    episodeNumber: num,
    isEndless: true,
    isStemCase: false,
    titleCn: `${tpl.titleCn} #${num}`,
    titleEn: `${tpl.titleEn} #${num}`,
    subtitleCn: tpl.subtitleCn,
    subtitleEn: tpl.subtitleEn,
    bg: tpl.bg,
    partner: tpl.partner,
    rival: tpl.rival,
    rivalHp: tpl.rivalHp,
    focusCategories: tpl.focusCategories,
    recommendedTier: tpl.recommendedTier,
    rewardCoins: tpl.rewardCoins,
    rewardBondXp: tpl.rewardBondXp,
    introLines: tpl.introLines,
    courtIntroLines: tpl.courtIntroLines,
    bossIntroLines: tpl.bossIntroLines,
    solvedLines: tpl.solvedLines,
  };
}

/** Build a concrete playable STEM Endless Commission episode (1-indexed: endless-stem-1, ...). */
export function buildStemEndlessEpisode(commissionNumber: number): CaseEpisodeScript {
  const num = Math.max(1, Math.floor(commissionNumber));
  const tpl = STEM_ENDLESS_COMMISSIONS[(num - 1) % STEM_ENDLESS_COMMISSIONS.length];
  return {
    id: `endless-stem-${num}`,
    caseId: 'endless-stem',
    caseNumber: 12,
    episodeNumber: num,
    isEndless: true,
    isStemCase: true,
    alwaysUnlocked: true,
    titleCn: `${tpl.titleCn} #${num}`,
    titleEn: `${tpl.titleEn} #${num}`,
    subtitleCn: tpl.subtitleCn,
    subtitleEn: tpl.subtitleEn,
    bg: tpl.bg,
    partner: tpl.partner,
    rival: tpl.rival,
    rivalHp: tpl.rivalHp,
    focusCategories: tpl.focusCategories,
    recommendedTier: tpl.recommendedTier,
    rewardCoins: tpl.rewardCoins,
    rewardBondXp: tpl.rewardBondXp,
    introLines: tpl.introLines,
    courtIntroLines: tpl.courtIntroLines,
    bossIntroLines: tpl.bossIntroLines,
    solvedLines: tpl.solvedLines,
  };
}

/** Find a story case chapter by its ID ('case-01'..'case-10'). */
export function getCaseById(caseId: string): CaseChapterDef | undefined {
  return CASES.find((c) => c.id === caseId);
}

/** Find any story episode ('case-01-ep-1'..'case-10-ep-3') or build an endless one ('endless-1' / 'endless-stem-1'). */
export function getEpisodeById(episodeId: string): CaseEpisodeScript | undefined {
  const storyHit = ALL_STORY_EPISODES.find((ep) => ep.id === episodeId);
  if (storyHit) return storyHit;
  const stemMatch = /^endless-stem-(\d+)$/.exec(episodeId);
  if (stemMatch) {
    return buildStemEndlessEpisode(Number(stemMatch[1]));
  }
  const match = /^endless-(\d+)$/.exec(episodeId);
  if (match) {
    return buildEndlessEpisode(Number(match[1]));
  }
  return undefined;
}

/**
 * Determine the next recommended episode from a list of completed episode IDs.
 * - Default (`stemOnly: false`): steps through English Cases 1..8 (24 episodes), then rotates English Endless Commissions.
 * - `stemOnly: true`: steps through STEM Cases 9..10 (6 episodes), then rotates STEM Endless Commissions.
 */
export function getNextRecommendedEpisode(
  completedEpisodeIds: readonly string[],
  options?: { stemOnly?: boolean },
): CaseEpisodeScript {
  const done = new Set(completedEpisodeIds);
  if (options?.stemOnly) {
    for (const ep of STEM_STORY_EPISODES) {
      if (!done.has(ep.id)) return ep;
    }
    let maxStemEndless = 0;
    for (const id of completedEpisodeIds) {
      const m = /^endless-stem-(\d+)$/.exec(id);
      if (m) maxStemEndless = Math.max(maxStemEndless, Number(m[1]));
    }
    return buildStemEndlessEpisode(maxStemEndless + 1);
  }

  for (const ep of ENGLISH_STORY_EPISODES) {
    if (!done.has(ep.id)) return ep;
  }
  let maxEndless = 0;
  for (const id of completedEpisodeIds) {
    const m = /^endless-(\d+)$/.exec(id);
    if (m) maxEndless = Math.max(maxEndless, Number(m[1]));
  }
  return buildEndlessEpisode(maxEndless + 1);
}

/** Return solved case IDs across all 10 cases (Cases 1..10). */
export function getSolvedCaseIds(completedEpisodeIds: readonly string[]): string[] {
  const done = new Set(completedEpisodeIds);
  return CASES.filter((c) => c.episodes.every((ep) => done.has(ep.id))).map((c) => c.id);
}

/** Return solved English main-story case IDs (Cases 1..8). */
export function getSolvedEnglishCaseIds(completedEpisodeIds: readonly string[]): string[] {
  const done = new Set(completedEpisodeIds);
  return ENGLISH_CASES.filter((c) => c.episodes.every((ep) => done.has(ep.id))).map((c) => c.id);
}

/** Return solved STEM Lab Mystery case IDs (Cases 9..10). */
export function getSolvedStemCaseIds(completedEpisodeIds: readonly string[]): string[] {
  const done = new Set(completedEpisodeIds);
  return STEM_CASES.filter((c) => c.episodes.every((ep) => done.has(ep.id))).map((c) => c.id);
}
