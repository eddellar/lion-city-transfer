# 《狮城转学生：校园大侦探》像素校园侦探地图升级方案（Phase 1 · Pilot Gate）

> **版本与边界声明**
> - **目标仓库**：`lion-city-transfer`（v2.4.0，`https://lion.edde.top`，支持 Windows 离线便携版与 Signal-Breaker SG4 存档互通）
> - **本阶段范围（Phase 1）**：仅完成现状摸底、升级方案设计、`agent-cast (zcode)` 跨模型只读复核吸收与 Pilot Gate 试画验收（`01_greybox_640x360.png`、`C0` 中心瓦片、1 位转学生小侦探透明精灵及 1:1 融合图）。
> - **严格禁区**：Phase 1 **零修改** `src/`、`public/`、`index.html`、`package.json`、`portable/`、`scripts/`；**不提前扩画剩余 8 块瓦片**；**不调用任何付费外部生图 API**（100% 使用 Antigravity 内置 Nano Banana `image-generator`）；**不 `git push` 或部署线上**。

---

## 1. 现状代码摸底与产品克制边界

### 1.1 现有界面与数据架构核查
通读仓库核心模块后，确认《狮城转学生》v2.4.0 的真实结构如下：

| 模块 | 关键文件 | 现状职责 | 本次升级处置 |
| :--- | :--- | :--- | :--- |
| **校园入口 Hub** | `src/ui/campus-hub.ts`、`src/styles.css` | 顶部导航栏 + 左侧伙伴立绘卡 + 右侧主线任务/统计卡 + 下方「8 大英语案件网格 + 2 大 STEM 理科案件网格 + 同学羁绊列表」 | **Phase 2 唯一主改造点**：将「校园案件网格」升级为可交互 `640×360` 像素校园侦探沙盘（**新建** `?ui=classic` 一键回退原卡片网格） |
| **AVG 视觉小说与庭审舞台** | `src/ui/vn-stage.ts`、`src/ui/dialogue-deck.ts`、`src/art/characters-svg.ts`、`src/art/scenes-svg.ts`、`public/assets/art/*.webp` | 4 张 1280×720 日系新海诚/逆转裁判风 WebP 背景（`bg-campus/canteen/debate/mrt`）+ 4 位二次元透明立绘（林伟/艾莎/马库斯/陈老师）+ 表情/震撼演出 + 4 幕推理问答面板 | **100% 绝对保留，严禁像素化！** 校园沙盘仅作为“地点选择与侦探定位入口”，点击建筑/案件后平滑进入原汁原味的二次元 AVG 破案主舞台 |
| **扩展玩法中心** | `src/ui/review-center.ts`、`src/ui/blossom-view.ts`、`src/ui/daily-stats-modal.ts`、`src/ui/overlays.ts` | 鱼尾狮图书馆复习中心（翻牌/全拼听写/测验/磨耳朵）、辩论社·词林飞花令、每日背词统计、证物本、徽章墙、BGM 选择器 | **保持原 UI 不像素化**；仅在像素校园沙盘的「钟楼图书馆」与「辩论大礼堂」提供直达入口徽标 |
| **核心引擎与互通协议** | `src/engine/fsrs.ts`、`src/engine/audio.ts`、`src/engine/storage.ts`、`src/engine/edde-auth-sdk.ts`、`src/game/episode-controller.ts`、`src/game/om-bridge.ts` | `ts-fsrs` (`^5.2.3`) 记忆调度、离线英音 MP3 音频雪碧图 + 6 首助学 BGM、4 级存储（`portable-file` → `indexeddb` → `localstorage` → `memory`）、**`LCTB1:` 与旧版 Signal-Breaker `SG4B1:` / `save.json` 存档互通**、`window.__omGame` QA 桥接 | **绝对冻结，零行改动！** |
| **构建与便携版打包** | `vite.config.ts`、`scripts/build-portable.mjs`、`portable/app-server.ps1` | `base: './'`、`assetsInlineLimit: 0`；`app-server.ps1` 已内置 `.webp` (`image/webp`) 与 `.png` (`image/png`) MIME 映射；`build-portable.mjs` 自动递归拷贝 `dist/` 至 `release/Lion-City-Transfer-Portable/app/` 与 `release/cf-web/`，且 `_headers` 中 `/assets/*` 已含 `Cache-Control: public, max-age=31536000, immutable` | 新增本地无损 WebP 置于 `public/assets/pixel/` 后自动进入离线便携包与 CF 静态包（CF Pages 按 `.webp` 扩展名自动下发 `image/webp` 且命中 `/assets/*` 强缓存），**零改动 `scripts/build-portable.mjs`**、零外链 CDN |

### 1.2 核心产品克制原则与 `qa-playtest.mjs` 硬契约
1. **绝不破坏二次元 AVG 沉浸感**：立绘、对话庭审、推理选项、红笔纠错与拼写听写面板维持现有高精度二次元视觉，仅把「校园探索地图与地点切换 Hub」升级为南洋风情像素沙盘。
2. **严格遵守 `scripts/qa-playtest.mjs` 自动化 QA 契约（已逐条核对源码）**：
   - **`[data-hub-case]` 全 DOM 数量硬断言恰好为 10**（`qa-playtest.mjs:1017`：`hubInfo.cases !== 10` 直接 throw），且断言 `case-09` / `case-10` 存在且 `!disabled`（`:1019-1022`）。**工程硬规则**：像素地图上的建筑热区统一使用 **`data-pixel-case="case-XX"`**，全 DOM 仅底部 10 案快捷胶囊条携带 `data-hub-case="case-01"`..`"case-10"`，确保像素模式与经典模式下 `querySelectorAll('[data-hub-case]').length === 10` 恒成立！
   - **同时完整保留其余强依赖节点**：`.bond-row` 恰好 4 个（`:1018`）、`[data-hub="start-episode"]`、`[data-hub="open-review"]`、`[data-hub="hero-review"]`、`[data-hub="open-blossom"]`、`[data-hub="diagnostic"]`、`[data-hub="bgm"]`、`[data-hub="daily-stats"]`、`[data-hub="daily-stats-tile"]`、`[data-hub="scope-stem"]`、`[data-hub="scope-all"]`、`[data-hub="stem-math/physics/chem/lab"]`、`[data-hub="notebook/badges/backup"]`、`[data-bgm-preset]`（7 项）、触控目标高度（移动端胶囊满足 `min-height: 44px`，主 CTA 维持原有 `>= 52px`）、`1280×720` 与 `390×844` 文档级零横向溢出（`checkOverflow`）、以及 **opaque-sandbox iframe 下零 `console.error` / `pageerror` / `failedRequests`**（`:2334-2426`）。

---

## 2. 南洋狮城校园侦探沙盘设计（`640×360` 30° 2:1 等距）

### 2.1 视觉规范与 `nb3-pixel-scene-craft` V6.2 铁律
- **画布与投影**：逻辑分辨率 `640×360`（9 宫格 `3×3` 重叠 `256×144` 瓦片：`domino/plan.json` 实际排布为 `C0(192,108)`、`T1(192,0)`、`T2(192,216)`、`T3(0,108)`、`T4(384,108)`、`T5(0,0)`、`T6(384,0)`、`T7(0,216)`、`T8(384,216)`，水平重叠 `64px`、垂直重叠 `36px`）。
- **精确正交相机**：`Azimuth = 45.0°`、`Elevation = 30.0°`（`sin 30° = 0.500000`，严格 `2:1` 像素投影比，`ortho_axis_error_px = 0.000000`），实测比例 **`21.0 ortho-px/m`**（`1.78m` 人物对应 `~32.4–36px`，与 `cozy_48` 36px 净高精确 `1:1` 对齐）。
- **统一描边与色调**：`storybook-ink` 风格，所有建筑檐口、遮雨连廊立柱、窗棂、喷泉边缘、公告牌统一 `1px` 暖深炭紫描边 `#241d22`（严禁 `#000000` 纯黑像素，`pure_black == 0`）。
- **中性冷灰石板地面（Anti-Domino Drift）**：校园中庭与步道采用中性冷灰建筑石板（受光实测 `RGB ≈ [179.2, 177.8, 172.9]`，冷灰蓝投影），量化指标 `R - B = 6.24 <= 18.0`、跨区域色偏 `Δ(R - B) <= 15.0`，禁止在 Domino 提示词中出现 `warm honey / golden / amber` 等暖色漂移词。
- **Route A 无树冠灰盒 + 1:1 2.5D 树精灵**：3D 灰盒中仅保留 6 处规整的**石砌圆形深土树池**（`canopy_px == 0`），严禁放置 3D 球体/多面体树冠；NB3 提示词强制树池保持空土；Phase 2 在树池锚点上叠加手绘 `1:1` 2.5D 热带雨树（Rain Tree）/ 棕榈树精灵（`#19321f` 暗绿描边）。
- **新加坡校园建筑语汇**：南洋奶油白粉墙 + 陶红瓦斜屋顶 + 翠绿百叶窗 + 首层五脚基柱廊 + 深青灰新加坡标志性遮雨长廊（Covered Walkway）+ 鱼尾狮喷泉中庭 + 钟楼图书馆 + 开放式南洋食堂 + 科学实验楼 + 校门 MRT 高架遮雨站台 + 室外球场与委托公告亭。

### 2.2 真实案件/功能与校园沙盘建筑锚点 1:1 映射表（与 `06_scene_meta.json` & `domino/plan.json` 100% 同步）
以下坐标全部直接取自 `pixel_pilot/work/maps/06_scene_meta.json` 实测正交投影，瓦片归属直接对应 `pixel_pilot/work/domino/plan.json` 的 9 宫格矩形：

| 沙盘建筑群（7 大地标） | 实测锚点 `(u, v)` (`640×360`) | `domino` 瓦片归属 | 对应游戏真实节点 (`data-pixel-case` / 入口) | 案件/功能名称与搭档 | 原有 AVG 背景 (`bg`) |
| :--- | :---: | :---: | :--- | :--- | :---: |
| **① 中心中庭 & 主教学楼入口** | `(313, 189)` | **`C0`** | `case-01` | **Case 01《樟宜转学生报到日》**（林伟 · Bridge） | `campus` |
| ①-b 主教学楼东廊（可选快捷入口） | `(364, 152)` | `C0` | `diagnostic` *(独立按钮，不占 case 槽)* | **42 题入学摸底测试**（叙事引导：陈老师） | — |
| **② 钟楼图书馆（中上偏左）** | `(244, 132)` | `C0/T1/T3/T5` | `case-03` | **Case 03《图书馆午夜借阅单》**（艾莎 · Bridge/P0） | `canteen` |
| **③ 南洋开放式食堂（左翼）** | `(162, 161)` | `T3` | `case-02` | **Case 02《食堂消失的秘制食谱》**（林伟 · Bridge） | `canteen` |
| **④ 辩论大礼堂（右上翼）** | `(463, 187)` | `T4` | `case-04` | **Case 04《校际辩论赛：AI 进课堂》**（艾莎 · P0） | `debate` |
| ④-b 礼堂前中庭布告廊 | `(404, 191)` | `C0/T4` | `case-06` | **Case 06《学生会竞选谣言真相》**（艾莎 · P1） | `debate` |
| ④-c 礼堂东翼主考席 | `(503, 188)` | `T4` | `case-08` | **Case 08《O-Level 考官终极试炼》**（陈老师 · P2） | `debate` |
| **⑤ 科学实验楼（右中翼·物理室）** | `(474, 221)` | `T4/T8` | `case-09` *(首日解锁)* | **Case 09《物理实验室失窃的透镜》**（林伟 · STEM） | `campus` |
| ⑤-b 科学实验楼（右中翼·化学室） | `(432, 245)` | `C0/T2/T4/T8` | `case-10` *(首日解锁)* | **Case 10《化学滴定室的神秘变色》**（艾莎 · STEM） | `debate` |
| **⑥ 校门南入口（中下）** | `(289, 260)` | `T2` | `case-05` | **Case 05《滨海湾环保志愿风波》**（林伟 · P0/P1） | `mrt` |
| ⑥-b MRT 高架遮雨站台（中下偏右） | `(370, 276)` | `T2` | `case-07` | **Case 07《MRT 晚高峰失物迷局》**（艾莎 · P1/P2） | `mrt` |
| **⑦ 室外球场 & 委托公告亭（左下）** | `(224, 252)` | `T2/T7` | `start-endless` / `start-stem-endless` | **🌟 无尽校园委托 & 数理化自由特训** | 动态 |

> **防重叠与分工策略（采纳 `zcode` 复核建议）**：
> - 沙盘画面上主要承载 **10 个案件微章（`22×22px` 紧凑视觉标，点击热区 `28×28px`，`z-index` 按当前主线 > 已解锁 > 未解锁分层，桌面鼠标悬停自动浮现气泡卡）**；「图书馆复习中心」与「辩论社·词林飞花令」在已有顶部栏/Hero CTA 之外，仅在钟楼图书馆与辩论大礼堂屋脊上方挂轻量馆名徽牌（不与案件 pin 挤占同一坐标）。
> - 底部紧接**结构化 10 案快捷胶囊条**（`min-height: 44px` 触控区，承载全部 10 个规范 `[data-hub-case="case-01"]`..`[data-hub-case="case-10"]`），确保在任意屏幕下都不会因为相邻案件物理距离紧凑而误触。
> - **⑦号无尽委托状态机**：严格复用 `campus-hub.ts` 条件——仅当 `metrics.endlessUnlocked` 为真时激活英语无尽委托交互；当 `metrics.stemPoolTotal > 0` 时允许触发 `start-stem-endless`；未解锁英语无尽委托时显示淡灰“通关 8 案解锁无尽委托”提示标（`disabled`），绝不出现点击扑空。

### 2.3 建筑调查状态标识与小侦探定位规则
所有状态标识以轻量 DOM/SVG 叠层悬浮在建筑锚点上方（不污染静态像素底图）：
- **当前主线高亮（`is-current`）**：跳动金色放大镜徽标 + 柔和暖金脉冲光圈 + **Q 版狮城转学生小侦探像素精灵** 自动站立在该建筑门前的石板地锚点上（自带 Multiply 暖深色椭圆接地阴影 `#3d333c @ 36%`）。
- **已破案（`is-solved`）**：翡翠绿「✓ 破案印章」徽记。
- **首日解锁 STEM（`is-stem` + `alwaysUnlocked`）**：天蓝烧瓶/闪电微章（Case 09 / 10 首日即可点）。
- **可挑战（`unlocked && !solved && !isCurrent`）**：象牙白案卷编号徽标（如 `02`）。
- **未解锁（`is-locked`）**：低饱和度半透明灰锁图标，`disabled` 不可点。
- **点击与无障碍降级**：点击已解锁建筑或底部胶囊 → JS 显式检测 `window.matchMedia('(prefers-reduced-motion: reduce)').matches`：未开启降级时做 `< 200ms` 轻量步移反馈，开启降级时瞬时定位 → 直接调用原有 `callbacks.onStartEpisode(caseId)` 切入二次元 AVG 破案主舞台。

---

## 3. Q 版狮城转学生小侦探像素精灵规格

- **角色设定（原创主角·玩家化身）**：新加坡鱼尾狮中学中四转学生小侦探——短发棕发、**新加坡中学浅天蓝/白领短袖校服衬衫**、胸前别**金红小侦探徽章**、深海军蓝短裤、温暖栗棕色斜挎皮书包（带黄铜扣）、白袜浅灰校园运动鞋。
- **像素规格（对齐 `nb3-pixel-character-craft` V3 `cozy_48`）**：
  - `48×48` 透明画布，角色实测净尺寸 **`20×36 px`**，脚底锚点 `(24, 43)`，与 `21.0 ortho-px/m` 校园教学楼门洞/喷泉/长椅实现 `1:1` 精准比例共鸣。
  - **统一描边（无贴纸感铁律）**：实测外轮廓平均色 **`#291c26`**（`RGB [41.2, 28.0, 38.5]`，紧贴 `#241d22` 暖深炭紫体系），**`pure_black == 0`、`magenta_fringe == 0`、`binary_alpha_only == true`**。
  - **落地阴影**：在脚底 `(foot_x, foot_y)` 叠加像素对齐的 2 阶 Multiply 暖深椭圆阴影（`#3d333c`，核心 `36%` / 外缘 `20%`），光向与 `C0` 左上主光一致。

---

## 4. 工程护栏、多端锐利与零侵入白名单

### 4.1 五条工程铁律与 `zcode` 复核吸收清单
本次已通过 `agent-cast` 调用 `zcode` 对方案执行高深度只读复核，所有核实后的关键边界问题已全部吸收进方案：

1. **核心逻辑绝对冻结**：`ts-fsrs`、离线 MP3 语音与 6 首助学 BGM、AVG 剧情脚本引擎、edde-auth 云同步及 **Signal-Breaker SG4 存档互通（`SG4B1:` / `LCTB1:` / `save.json`）** 零改动。
2. **新建 `?ui=classic` 回退与沙箱安全隔离**：
   - 现状仓库尚无 `?ui=` 解析逻辑，Phase 2 将在独立工具函数 `resolveHubUiMode()` 中**新建**：优先级为 `URLSearchParams('ui')`（`classic` / `pixel`，一次性覆盖并安全回写开关）> `localStorage.getItem('lct_hub_ui_mode')` > 默认 `pixel`。
   - **opaque-sandbox iframe 安全防护**：参照 `src/engine/storage.ts:652-668`，所有 `localStorage` 读写严格包裹 `try / catch`，在沙箱 iframe 中静默降级为内存态，确保 `qa-playtest.mjs:2334-2426` 零 `SecurityError` / 零 console 报错。
   - `?ui=classic` 生效时直接走原版卡片网格渲染路径，且**零发起**像素 WebP 网络请求，绝不写入 `PersistedState`。
3. **全断点响应式与零横向溢出（补齐 `921–1163px` 中间档）**：
   - CSS 强制 `image-rendering: -moz-crisp-edges; image-rendering: crisp-edges; image-rendering: pixelated;`。
   - **宽屏桌面（`>= 1164px`，含 `1280×720` QA 视口）**：左侧案件面板内宽约 `654px`，以 **1× 原生 `640×360` 锐利居中展示**（不强行承诺 1.5×–2× 破坏栏宽）。
   - **中屏/平板（`521px–1163px`）**：像素地图外包 `overflow-x: auto; max-width: 100%` 内部滚动视窗（地图本体维持 crisp `640×360` 或 `width: min(640px, 100%)`），杜绝 `.hub-screen` 裁切或触发文档级横向溢出。
   - **窄屏移动端（`<= 520px`，含 `390×844` QA 视口）**：外部容器 `max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;` 内含 **`1x` 原生 `640×360` 裁切视窗**（高度 `~220px`，可视宽约 `342px`），渲染后通过单次 `requestAnimationFrame` 自动 `scrollTo` 定焦到小侦探当前所在建筑中心；下方紧贴大触控区（`min-height: 44px`）的 10 案快捷胶囊条。
   - **Hub 全量 `innerHTML` 重建态恢复**：因 `main.ts` 在切换 Track/Scope/STEM 筛选时会整体重绘 `renderCampusHub`，在模块闭包内缓存 `lastScrollLeft` / 视图开关状态，重建后 rAF 自动恢复滚动位，不闪烁跳回左上角。
4. **Windows 顺序执行铁律**：Phase 2 扩展剩余 8 块瓦片（`T1–T8`）严格单线程顺序跑 `domino_v52.py` + `--extract median --max-shift 3`，最终执行 `restitch --margin 12` + `audit_map_completeness.py` 全图自检。
5. **双视图 QA 验收**：Phase 2 验收时除运行完整 `npm run qa:playtest`（像素默认视图）外，额外复跑 `?ui=classic` 经典视图的 Hub 结构断言与双视口溢出检查。

### 4.2 Phase 2 零侵入文件改动白名单
仅在 Pilot Gate 获批后进入 Phase 2，改动严格限定在以下文件，其余文件全部只读冻结：

| 操作类型 | 文件路径 | 变更职责 |
| :--- | :--- | :--- |
| **新增资产** | `public/assets/pixel/campus-map-640x360.webp` | 9 宫格 `640×360` 像素校园沙盘终稿（128 色无损调色板 WebP） |
| **新增资产** | `public/assets/pixel/detective-sprite.webp` | Q 版狮城小侦探透明像素精灵（无损 WebP） |
| **新增资产（可选）** | `public/assets/pixel/campus-trees-25d.webp` | Route A 1:1 2.5D 热带雨树/棕榈精灵（无损 WebP） |
| **新增组件** | `src/ui/campus-pixel-map.ts` | 纯展示/交互沙盘组件（锚点坐标、状态徽标 `data-pixel-case`、小侦探定位、`resolveHubUiMode()`、移动端 1x rAF 定焦 + 规范 10 案 `[data-hub-case]` 快捷胶囊） |
| **轻量接入** | `src/ui/campus-hub.ts` | 接入 `?ui=classic` / 像素地图视图开关，在案件地图面板内挂载 `CampusPixelMap`，保持全量 QA 契约不变 |
| **轻量样式** | `src/styles.css` | 新增 `.pixel-campus-*` 隔离样式、`pixelated` 渲染规则、全断点内部滚动防溢出容器与 `prefers-reduced-motion` 降级 |

**明确零改动冻结清单**：`src/engine/*`、`src/game/*`、`src/story/*`、`src/art/*`、`src/ui/vn-stage.ts`、`src/ui/dialogue-deck.ts`、`src/ui/review-center.ts`、`src/ui/blossom-view.ts`、`src/ui/overlays.ts`、`src/ui/remediation.ts`、`src/ui/daily-stats-modal.ts`、`portable/*`、`scripts/*`。

---

## 5. Pilot Gate 实测量化质检报告与包体预估

> 注：`domino_v52.py` 输出的 `phase_mad` 即 `asset_extractor_v2.py` 在相锁 3×3 核心采样下测得的块内色差中位绝对偏差（与 `intra_cell_MAD` 同一门禁 `< 1.5`）。

### 5.1 四张 Pilot Gate 验收图
1. `./pixel_pilot/01_greybox_640x360.png` — 30° 2:1 正交 3D 校园灰盒（`640×360` @ `21.0 ortho-px/m`）
2. `./pixel_pilot/02_c0_preview_300pct.png` — `C0` 中心瓦片（`256×144` → `768×432` 300% 最近邻验收图）
3. `./pixel_pilot/03_detective_preview_300pct.png` — 1 位狮城转学生小侦探 300% 透明 RGBA 验收图（`144×144`）
4. `./pixel_pilot/04_detective_on_c0_300pct.png` — 1:1 小侦探叠加到 `C0` 校园中庭（配 Multiply 暖深阴影）300% 融合对照图（`768×432`）

### 5.2 量化指标实测表（全部 PASS ✅）

| 检查项 | 门禁要求 | 实测结果 | 结论 |
| :--- | :---: | :---: | :---: |
| 3D 灰盒等距比例 (`iso_2to1_ratio_x / z`) | `2.000` (`err < 0.001`) | `2.000000 / 2.000000` (`err = 0.0px`) | **PASS** |
| 3D 灰盒结构碰撞 & Route A 空树池 | `aabb_collisions = 0`、`canopy_px = 0` | `0` 碰撞、`canopy_px = 0`（6 处空树池） | **PASS** |
| `C0` 对齐偏移 (`shift`) & 重叠误差 | `(+0, +0)` | `shift = (+0, +0) px`、`overlap_MAE = 0.00` | **PASS** |
| `C0` 像素块纯度 (`phase_mad` / `intra_cell_MAD`) | `< 1.5` | **`1.239`**（双参考 `craft_swatch_525x` 锁栅格） | **PASS** |
| `C0` 纯黑像素计数 (`pure_black`) | `0` | **`0`** | **PASS** |
| `C0` 受光石板冷灰通道差 (`R - B`) | `<= 18.0` | **`6.24`**（`RGB [179.2, 177.8, 172.9]`） | **PASS** |
| 小侦探网格纯度 (`core_leak_pct`) | `< 2.5%` | **`0.0%`**（`51×51` 相锁提取，`var_score = 1.346`） | **PASS** |
| 小侦探纯黑 / 紫边 / 二值透明 | `0` / `0` / `binary` | `pure_black = 0`、`magenta_fringe = 0`、`alpha ∈ {0, 255}` | **PASS** |
| 小侦探外轮廓色号一致性 | `#241d22` 暖深炭紫体系 | 实测均值 **`#291c26`**（`RGB [41.2, 28.0, 38.5]`） | **PASS** |
| 1:1 融合与阴影 | 无贴纸感、尺度协调 | `20×36px` 精灵 + 2 阶 Multiply `#3d333c` 接地影自然贴合 | **PASS** |

### 5.3 实测无损调色板 WebP 体积与全套包体预估（上限 `<= 140 KB`）
基于真实产出的 `C0 (256×144)` 与 `detective_1x (48×48)` 使用 Pillow `WEBP lossless=True, method=6` 实测编码：

| 资产 | 实测大小（单块 / 单帧） | 全套 `640×360` 推算口径 | 预估体积 |
| :--- | :---: | :--- | :---: |
| `C0` 128 色无损调色板 WebP（无抖动） | `14,584 B` (`14.2 KB`) | 面积比 `6.25×` × LZ77 跨瓦复用系数 `~0.78` | **`~69.4 KB`** *(96 色版 `~61.5 KB`)* |
| 小侦探透明无损 WebP（`48×48` 1×） | `1,066 B` (`1.04 KB`) | 单帧 `1.04 KB`；Phase 2 若扩展 4 帧待机/步移 | **`~3.6 KB`** |
| Route A 2.5D 热带树透明精灵（可选 2 棵） | — | `~64×80` 调色板无损 WebP × 2 | **`~8.0 KB`** |
| **全套像素资产合计预估** | — | **128 色主图 + 4 帧小侦探 + 2.5D 树** | **`~81.0 KB`（96 色版 `~73.1 KB`）≪ `140 KB` 上限 ✅** |

---

## 6. Phase 2 实施路线图（待 Pilot Gate 审批后启动）
1. **顺序扩画剩余 8 块瓦片（`T1–T8`）**：按 Windows 单线程顺序执行 `domino_v52.py guide` → 内置 `image-generator`（锁定 `C0` 为风格母版 + 冷灰石板锚点）→ `domino_v52.py commit --extract median --max-shift 3`。
2. **DP 缝合与全图自检**：运行 `domino_v52.py restitch --margin 12` + `audit_map_completeness.py --max-rb 18.0 --max-delta-rb 15.0`；若有局部微瑕用 Template 7 (`1:1`) 或 Template 8 (Seam-Bridge) 精修，冻结只读母版并编码 128 色无损 WebP。
3. **补齐 2.5D 树池精灵与小侦探轻快帧**：产出 1–2 棵 1:1 热带雨树/棕榈精灵（`#19321f` 描边）覆盖 6 处空树池，以及可选 4 帧轻快步移/待机精灵。
4. **前端白名单轻量接入**：新增 `src/ui/campus-pixel-map.ts`，微调 `src/ui/campus-hub.ts` 与 `src/styles.css`，落地 `?ui=classic` / `lct_hub_ui_mode` 安全回退与三档响应式布局。
5. **回归验收**：运行 `npm run typecheck`、`npm run test:blossom`、`npm run build`、`npm run qa:playtest`（像素视图 + `?ui=classic` 双视图 Hub 检查 + 便携版 `build:portable` 离线验证），确认零回归后再由主人拍板发版。
