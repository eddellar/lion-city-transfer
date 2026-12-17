# 🦁 狮城转学生：校园大侦探（Lion City Transfer Student）

[![CI](https://github.com/eddellar/lion-city-transfer/actions/workflows/ci.yml/badge.svg)](https://github.com/eddellar/lion-city-transfer/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/eddellar/lion-city-transfer?label=Portable%20ZIP)](https://github.com/eddellar/lion-city-transfer/releases/latest)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-blue.svg)](./LICENSE)
[![Art & Audio License: CC BY-NC-SA 4.0](https://img.shields.io/badge/Art%20%26%20Audio-CC%20BY--NC--SA%204.0-orange.svg)](./LICENSE-CONTENT)
[![Lexical Data: CC BY-SA 4.0](https://img.shields.io/badge/Lexical%20Data-CC%20BY--SA%204.0-green.svg)](./public/data/DATA_LICENSE.md)

专为 **中国初三毕业 → 新加坡中四（GCE O-Level）** 转学生打造的二次元校园推理 ×《逆转裁判》风格词汇闯关游戏。全面覆盖 **英语科（1184）+ 数理化 STEM（E-Math 4052 / A-Math 4049 / Physics 6091 / Chemistry 6092）** 共 **2,750 个高频词**，100% 离线内置英式真人发音、FSRS-5 遗忘曲线、无倒计时沉浸节奏、每日背诵单词统计看板、图书馆全拼复习中心与 6 首全新助学轻音乐。

> **English Overview:** *Lion City Transfer Student* is a zero-external-dependency, offline-first anime visual novel and Ace Attorney–style courtroom vocabulary game built for students transitioning from China Grade 9 to Singapore Secondary 4 (GCE O-Level English 1184 & STEM subjects). It bundles **2,750 British-English words**, **28 offline UK voice sprites (`en-GB-SoniaNeural`)**, **6 stereo memory-aid light music loops**, an **FSRS-5 spaced-repetition engine**, a **Daily Vocabulary Recitation Stats dashboard** (14-day stacked chart + 30-day calendar), and a dedicated **Library Review Center** (flashcards, blank manual spelling with LCS diff, focused drills, and UK audio immersion).

---

## 🚀 立即开始 / Quick Play

- **🌐 在线试玩（手机 & 电脑浏览器即开即玩，本地自动存档）**：
  👉 **https://lion.edde.top**
  *(过渡期并行保留旧入口 `https://lion-city-transfer.eddellarus.workers.dev` 供导出本地存档；手机端可在 Safari / Chrome 选择「添加到主屏幕」，全屏当作 App 使用。)*
- **📦 Windows 免安装绿色便携版（免装 Node.js，解压即玩，U 盘带走 `userdata/save.json` 进度）**：
  👉 **[前往 Releases 下载最新便携版 ZIP](https://github.com/eddellar/lion-city-transfer/releases/latest)**
- **🔗 姊妹项目 · 极速纯刷词版**：
  如果你更偏好无剧情、全键盘高吞吐刷词，可搭配使用 **[Signal-Breaker SG4](https://github.com/eddellar/signal-breaker-sg4)**（两者存档进度互通，可在「存档 / 备份」中导入旧版 `save.json` 或转移码）。

---

## 📸 实机界面预览 / Screenshots

| 校园侦探主页（英语 / 数理化 STEM 一键切换 + 轻音乐） | 辩论礼堂《逆转裁判》式词汇质证 |
| :---: | :---: |
| ![校园侦探主页](./docs/screenshots/hub-desktop.png) | ![庭审词汇对决](./docs/screenshots/courtroom-battle.png) |

| 图书馆复习中心 · 全手动盲拼 + LCS 逐字母纠错 | 手机竖屏自适应（`390×844` 零溢出触控） |
| :---: | :---: |
| ![图书馆全拼复习中心](./docs/screenshots/review-spelling.png) | ![手机端界面](./docs/screenshots/mobile-view.png) |

| 📊 每日背诵单词统计（14 天趋势图 + 30 天打卡日历） | 🎵 6 首全新立体声助学轻音乐切换 |
| :---: | :---: |
| ![每日背诵单词统计](./docs/screenshots/daily-stats.png) | ![6 首全新轻音乐](./docs/screenshots/bgm-picker.png) |

---

## ✨ 核心特性（v2.4.0）

### 0. v2.4.0 错题全句翻译 + 即时自动遮罩盲拼纠错（主线 & 图书馆全覆盖）
- **答错即时全句中文翻译**：无论是在主线辩论对决还是图书馆复习中心（全拼听写 / 专项测验），答错任意题目时，语境题干下方立即呈现完整中文整句翻译；非整句题型（听音辨词、词义辨析、搭配与改写）自动补全「标准英式例句 + 中文整句翻译」；
- **即时记忆自动遮罩盲拼（严格 BrE）**：答错后锁定「下一题」，先保留答案看一眼并播报英音；一旦输入第 1 个字母，题干填空、绿色正确答案与解析中的目标英文词全部自动模糊遮罩（可点 `👀 看一眼` 暂看，续打即重新遮罩，禁用粘贴防作弊）。美式拼写（如 `analyze` / `color`）会被严正拦截并提示改写为新加坡 O-Level 英式拼写（`analyse` / `colour`），直到亲手拼对才解锁下一题（同时完整保留 FSRS 遗忘记录与迷雾疑点）。

### 1. 2,750 全科英式词库 + 28 张离线真人英音雪碧图
全部严格采用新加坡 O-Level 英式拼写（如 `factorise / colour / vapour / aluminium`），内置 28 张 `en-GB-SoniaNeural` 离线 `.mp3` 音频雪碧图，按需懒加载、断网也能零延迟播报：

| 分类 | 词包 | 词量 | 覆盖目标 |
| :--- | :--- | :---: | :--- |
| **英语 1184（2,150 词）** | `Bridge` 过渡衔接 | 650 | 中国初三 → 新加坡中四断层补齐（高一/高二 + NGSL 核心） |
| | `P0` 核心生存 | 500 | O-Level Paper 1/2 最高考频动词、态度与改写词 |
| | `P1` 高分进阶 | 600 | 地道搭配、短语动词、叙事描写与语域辨析 |
| | `P2` 冲 A 拔高 | 400 | C1/C2 文学修辞、深层语气与 80 词 Summary 压缩表达 |
| **数理化 STEM（600 词）** | `STEM_Math` 数学 | 180 | E-Math 4052 + A-Math 4049（代数、几何、三角、向量、微积分） |
| | `STEM_Physics` 物理 | 170 | Physics 6091（运动力学、热光波电、易混概念陷阱） |
| | `STEM_Chem` 化学 | 170 | Chemistry 6092（化学键、摩尔计量、酸碱盐、电解、有机化学） |
| | `STEM_Lab` 实验与审题 | 80 | SEAB 理科审题指令词（`State / Deduce / Sketch vs Draw / Hence`）与实验仪器 |

### 2. 二次元校园推理 × 逆转裁判庭审 × 无倒计时沉浸节奏
- **10 大新加坡校园悬疑案件（30 集主线 + 英语/STEM 双自由委托）**：含 8 章英语主线 + 首日解锁的 **Case 09《物理实验室失窃的透镜》** 与 **Case 10《化学滴定室的神秘变色》**；
- **4 位原创角色立绘 + 4 张新加坡实景舞台**（班长林伟、辩论搭档艾莎、宿敌马库斯、陈老师；鱼尾狮中学庭院、食堂、辩论礼堂、夕阳 MRT），配羁绊升级与 **16 枚新加坡限定徽章**；
- **全面取消强制倒计时与自动翻页**：无论主线对决、42 题摸底诊断还是复习测验，答完后完整保留单词、音标、中英释义与错因解析，按 `R` 随时重听英音，看透后再手动点 **「下一题 · 继续 →」**（`Enter / Space`）。

### 3. 📚 图书馆复习中心（0 新词、FSRS-5 实时同步）
顶部实时显示 **五科掌握度体检板**，支持按 **今日刚学 / 到期快忘 / 历史错词 / 全部已学** × **五大学科** 自由组合筛选：
1. **🃏 翻牌主动回忆**：支持纯听音盲测，按「忘了 / 模糊 / 稳了」同步更新 FSRS-5 遗忘曲线，点「忘了」本轮自动插队重考；
2. **✍️ 全拼听写 / 默写**：完全空白手打输入（禁用浏览器/手机键盘自动纠错防作弊）、支持 **中英释义+英音** 与 **Paper 3 纯听音盲写** 切换、逐字母提示、**LCS 绿/红/黄精准纠错对比**，对美式拼写温和标黄提示英式规范；
3. **🎯 无剧情专项测验**：纯旧词刷题（10 / 20 / 30 题，支持听音选词、语境改写、易混陷阱、混合）；
4. **🎧 英音磨耳朵连播**：离线自动连播，`0.85x` 慢速 / `1.0x` 原速、连读 1–2 遍停顿 2 秒再显释义；
5. **🗂️ 词表证物本**：快速检索已学词与错词并随时点播英音。

### 4. 📊 每日背诵单词统计（14 天趋势 + 30 天打卡日历）
- 实时统计剧情闯关与图书馆复习（翻牌 / 全拼听写 / 测验 / 磨耳朵）的全部 **每日去重背词数**（严格区分新学、复习、全拼通过、英语/数理化占比、正确率与学习时长）；
- 支持自定义 **每日目标词数（30 / 50 / 80 / 100 词/天）**，提供 **近 14 天堆叠柱状图（含目标参考线）**、**近 30 天打卡热力日历**、连续/最长打卡与单日纪录；
- 点击任意历史日期即可回看当日背诵过的单词列表并点播英式发音，旧版存档升级自动回填历史统计！

### 5. 🎵 6 首全新立体声助学轻音乐
顶部一键切换并自动记住偏好，按 `-22 dB` 柔和混音调校；朗读英文单词时背景音乐自动柔和压低（Ducking），零干扰听力：
- **🌅 晨光木钢琴（68 BPM）** · **🎸 午后尼龙吉他（72 BPM）** · **✨ 星夜八音盒（62 BPM）** · **🎋 清泉拇指琴（66 BPM）** · **☕ 咖啡馆木琴漫步（74 BPM）** · **🎻 植物园大提琴与长笛（60 BPM）** · **🔇 关闭**

---

## 🛠️ 本地开发与构建 / Development

环境要求：**Node.js >= 20**（游玩下载的 Windows 便携版无需 Node.js）。

```bash
# 1. 克隆仓库
git clone https://github.com/eddellar/lion-city-transfer.git
cd lion-city-transfer

# 2. 安装依赖
npm ci

# 3. 启动本地开发服务器 (http://127.0.0.1:4176)
npm run dev

# 4. 类型检查 & 全量词库/音频 Manifest 校验
npm run typecheck
node scripts/validate-schema.mjs --require-audio

# 5. 构建生产静态包 (输出至 dist/)
npm run build

# 6. 打包 Windows 免安装绿色便携版 ZIP (输出至 release/)
npm run build:portable
```

### 自部署到 Cloudflare Workers / Pages
`npm run build` 生成的 `dist/` 为 100% 纯静态离线资源（无后端依赖，浏览器端自动使用 IndexedDB 保存进度），可直接部署至 Cloudflare Workers Static Assets、Cloudflare Pages、GitHub Pages 或任意静态文件托管服务。

---

## 📁 目录结构 / Project Structure

```text
lion-city-transfer/
├── src/
│   ├── engine/       # FSRS-5 调度、音频与 BGM 闪避引擎、LCS 拼写纠错、英美拼写校验、存档迁移
│   ├── game/         # 案件对决控制器、摸底诊断、图书馆复习中心状态机
│   ├── story/        # 10 大校园推理案件剧本、角色与徽章配置
│   └── ui/           # 校园主页、庭审舞台、图书馆复习中心、存档管理界面与样式
├── public/
│   ├── data/         # 8 套分层词库 JSON（2,750 词）、42 题摸底、英美映射、干扰项索引、音频清单
│   └── assets/
│       ├── art/      # 8 张原创二次元立绘与新加坡校园背景 (.webp)
│       └── audio/    # 28 张离线英式语音雪碧图 + 6 首助学轻音乐 (.mp3)
├── portable/         # Windows 免 Node.js 便携启动脚本与使用说明
├── scripts/          # Schema 校验、音频雪碧图/轻音乐生成、便携打包、自动化 QA 脚本
└── docs/screenshots/ # README 展示截图
```

---

## ⚖️ 分层开源协议 / Licensing

本项目按 **代码 / 原创素材 / 开放词库** 清晰分层授权（兼顾开源协作、禁止商业倒卖与上游词库合规）：

| 内容范围 | 协议 | 说明 |
| :--- | :--- | :--- |
| **源代码与工程脚本**<br>(`src/engine/`、`src/game/`、`src/ui/`、`scripts/`、`portable/`、`serve.mjs`) | **[MIT License](./LICENSE)** | 自由使用、修改、分发与自部署 |
| **原创剧情、二次元美术、离线英音与助记轻音乐**<br>(`src/story/`、`public/assets/`、`docs/screenshots/`) | **[CC BY-NC-SA 4.0](./LICENSE-CONTENT)** | 欢迎免费学习与非商业分享（需署名并相同方式共享），**禁止用于付费课程、商业 App 或倒卖打包等商业用途** |
| **分层词库 JSON 数据集**<br>(`public/data/*.json`) | **[CC BY-SA 4.0](./public/data/DATA_LICENSE.md)** | 遵循 NGSL / NAWL / Wiktionary / CC-CEDICT 等上游开放语言资源署名与相同方式共享条款 |
