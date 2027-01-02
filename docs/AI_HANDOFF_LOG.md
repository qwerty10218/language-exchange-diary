# 雙 AI 協作更新紀錄（Codex ↔ Antigravity）

本檔供 **原生 Codex** 與 **Antigravity**（及其他 AI 助理）在同一個 Repository 交互接力開發時使用。  
原則：**開工前先讀本檔與 `git status`，交接前跑完 `npm run check` 並追加一筆精簡紀錄；未經使用者明確指示，雙方皆不擅自 Commit／Push／部署。**

---

## 雙 AI 分工與受保護契約

- **建議分工**：
  - **Codex**：手寫幾何演算法（`screen-tracing.mjs` / `tracing-engine.mjs` / `block-tracing.mjs`）、字元與字塊批次 QA、Playwright 自動回歸。
  - **Antigravity**：手機端手寫 UX／觸控細節、多鄰國式每日互動遊戲化、PWA 離線安裝化、視覺易用性與跨流程整合。
  - 兩方皆可互相 Review 與延續彼此工作，修改前須確認未破壞下列契約。
- **共同受保護契約（不得無預警破壞）**：
  1. 詞庫隔離與原樣保留：`data/ko.entries.json`、`data/ja.entries.json` 嚴格分離，保留 `personal_mnemonic` 與 `needs_review`。
  2. 本機資料相容：既有的 `language-exchange-diary:review:v1`、`language-exchange-diary:learning:v2`、`language-exchange-diary:theme:v1`、`language-exchange-diary:script:v1` 不更動結構；新增遊戲化狀態獨立使用 `language-exchange-diary:game:v1`。
  3. 色彩集中：所有 Hex 色碼只存在於 `src/themes.css`（24 組 Light/Dark Token），其餘元件與 CSS 僅使用 `var(--...)`。
  4. 真人音訊規則：合成語音（SpeechSynthesis）與互動微音效（Web Audio）嚴格與詞庫 `audio` 欄位隔離，不冒充真人錄音。
  5. 既有測試契約：`Phase0.tsx` SVG ID 數量、`Alphabet.tsx` 按鈕 `aria-pressed` 數量、`index.html` 首段 inline `<script>` 主題初始化均受自動測試保護。

---

## 交接紀錄模板

```markdown
### YYYY-MM-DD｜執行 AI：Codex / Antigravity｜階段名稱
- **分支與基底**：`<branch>` @ `<commit>`（是否含前任未提交修改）
- **變更範圍**：新增／修改的主要檔案清單
- **契約檢查**：詞庫 / localStorage / 色票 / 判定器簽章是否維持相容
- **驗證結果**：`npm run check` 測試數與 build 結果（若跑 `test:browser` 一併註明）
- **已知限制與 Next Handoff**：尚未實機驗收項、建議下一個 AI 接手的任務
```

---

## 更新歷史

### 2026-11-14｜執行 AI：Codex｜手寫寬軌道（35px）與流暢度修正（本機未提交快照）
- **分支與基底**：`docs/word-guided-writing-ux-20261113` @ `9d29689`
- **變更範圍**：
  - 修改：`src/Phase0.tsx`、`src/screen-tracing.mjs`、`src/tracing-engine.mjs`、`src/block-tracing.mjs`、`src/stroke-engine.mjs`、`src/style.css`、`data/hangul-block-qa.json`、`docs/QA_CHECKLIST.md`、`scripts/browser-qa.mjs`、`scripts/guided-writing-qa.mjs`、`scripts/hangul-block-qa.mjs`
  - 新增：`src/pointer-tracing.mjs`、`src/screen-tracing.mjs`、`src/writing-diagnostics.mjs`、`tests/{pointer-tracing,screen-offset-study,screen-tracing,tracing-recovery}.test.mjs`、`scripts/{smooth-tracing-qa,tracing-recovery-qa,wide-track-qa}.mjs`
- **契約檢查**：日韓詞庫、132 字索引（129 技術通過、`う／や／ネ` 封鎖）、`localStorage` v1/v2 與 `themes.css` 色票皆未變動；108 字塊 QA 更新引擎簽章並全數通過。
- **驗證結果**：`npm run check` 全過（549 項測試、108 字塊、production build）；Chrome／WebKit 瀏覽器回歸 348 版面／20 次 axe 全過（詳見 `docs/QA_CHECKLIST.md`）。
- **已知限制與 Next Handoff**：
  - 實體 iPhone Safari／VoiceOver／教師人工驗證仍待完成。
  - 交接予 Antigravity 進行手機手寫 UX 增強、多鄰國式每日互動遊戲化與 PWA 離線安裝化；`う／や／ネ` 舊 QA 對齊公開 `finish()` 判定保留待後續獨立確認。

### 2026-11-25｜執行 AI：Antigravity｜手機手寫 UX、雙 AI 協作規範、每日遊戲化與 PWA 改造
- **分支與基底**：`docs/word-guided-writing-ux-20261113` @ `9d29689`（完整保留前任 Codex 本機 35px 寬軌道與流暢度未提交修改）
- **變更範圍**：
  - 雙 AI 協作與文件：新增 `docs/AI_HANDOFF_LOG.md`；修改 `AGENTS.md`、`README.md`。
  - 手機端手寫強化：新增 `src/sound-fx.mjs`、`src/WritingHub.tsx`；修改 `src/Phase0.tsx`、`src/GuidedWriting.tsx`、`src/style.css`、`src/guided-writing.css`（iOS 長按防誤觸與 `pointer-events: none`、防網址列高度抖動誤取消、抗手指遮擋頂部進度條、出軌琥珀／就緒綠環提示、觸覺與柔和微音效、今日推薦練寫切換列）。
  - 多鄰國式每日互動遊戲化：新增 `src/game-state.mjs`、`src/challenge-model.mjs`、`src/DailyChallenge.tsx`；修改 `src/MvpApp.tsx`、`src/Quiz.tsx`、`src/mvp.css`（今日手帳儀表板、7 日打卡印章、每日 3 微任務、四選一／配對消消樂／聽音／穿插手寫混合闖關、拼字「提示 1 字」救命鍵、單字表熟練度標記）。
  - 網頁 PWA 與分包：新增 `public/manifest.webmanifest`、`public/sw.js`、`public/icons/{icon.svg,icon-192.png,icon-512.png,icon-maskable-512.png,apple-touch-icon.png}`、`src/pwa.mjs`、`src/PwaBanner.tsx`；修改 `index.html`、`src/theme.mjs`、`vite.config.ts`。
  - 新增測試：`tests/game-state.test.mjs`、`tests/challenge-model.test.mjs`、`tests/pwa-manifest.test.mjs`。
- **契約檢查**：日韓詞庫 JSON、132 字索引（129 技術通過）、108 字塊 QA、`review:v1`／`learning:v2`／`theme:v1`、`themes.css` 24 色票唯一集中規則及 `screen-tracing.mjs` 幾何判定均完整保留未破壞；遊戲化獨立存於 `language-exchange-diary:game:v1`。
- **驗證結果**：`npm run check` 全數通過（**556／556 測試通過**、資料驗證、書寫與 108 字塊 QA、TypeScript、Production Build 0 警告；主 JS 由 599 kB 分包降至 320 kB / gzip 100.55 kB）。
- **本機實測即時修補**：修正滑鼠快速拖曳因同幀合併事件 `elapsed === 0` 與過窄補點誤差造成的斷觸鎖死（[pointer-tracing.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/pointer-tracing.mjs)、[screen-tracing.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/screen-tracing.mjs)、[Phase0.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/Phase0.tsx)）；補齊語音列表延遲重試與缺語音明確文字提示（[speech.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/speech.mjs)、[SpeechButton.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/SpeechButton.tsx)、[DailyChallenge.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/DailyChallenge.tsx)）。
- **已知限制與 Next Handoff**：
  - 實體 iPhone Safari／Android Chrome 手感、PWA「加入主畫面」離線實測、微音效與震動體感仍待真機驗收；未執行 Commit／Push／部署。
  - **建議交接予 Codex 的項目**：① 若環境具備 Playwright，補跑 `npm run test:browser` 並將每日闖關／WritingHub 納入自動瀏覽器回歸；② 待使用者確認後，將 `scripts/writing-qa.mjs` 對齊公開 `finish()` 放開判定並重測 `う／や／ネ` 3 個假名。

### 2026-11-25｜執行 AI：Antigravity｜合併 Draft PR #5 最新詞庫至 main 並發布 GitHub Pages
- **分支與基底**：`main`（整合 `origin/main` `f60e645` + Draft PR #5 `origin/data/vocab-20261122-jayu` `ad0310c` + `feat/mobile-handwriting-gamified-pwa`）
- **變更範圍**：
  - 合併 Draft PR #5 全數最新單字與教學記憶庫（韓文新增至含 `친구`、`몰라`、`여행`、`배달`、`자유`、`하나`、`화장실`、`집`；日文新增至含 `かに`、`しらない`、`くつ` 及 `data/ja-teaching-history.json`）。
  - 整合 `AGENTS.md` 第 13 條（日文每日推薦排重記憶庫）與第 14 條（雙 AI 協作交接）。
  - 執行 `npm run writing:blocks -- --write` 更新 `data/hangul-block-qa.json`（韓文字塊擴充至 **117／117 全數通過**）。
- **驗證結果**：依使用者授權執行全套 `npm run check` 通過後推送至官方 `origin/main` 觸發 GitHub Pages 自動部署；隨後修補 `speech.mjs` 於 Windows Chromium 閒置時呼叫 `cancel()` 砍掉語音的競態與無 `onstart` 自動備援語音／視窗限制提示，並升級 `sw.js` 快取版本至 `led-pwa-v2`。

### 2026-12-01｜執行 AI：ChatGPT｜PR #6 日韓詞庫更新與 Pages 發布準備
- **分支與基底**：`data/vocab-20261125-hashi-eoryeopda`，基底 `ddd9d23`；使用 GitHub 遠端 PR 檔案，未接觸本機未提交修改。
- **變更範圍**：日文新增 `はし／みみ／やま`（42 筆）；韓文新增 `어렵다／힘들다／달／시간／샤브샤브／훠궈／배터리`（105 筆）；更新教學排重紀錄及 `data/hangul-block-qa.json`。
- **契約檢查**：既有詞條未修改或移除，朋友原始記音保留，localStorage、書寫引擎、色票、部署工作流程未變更。以 CI 實際產生的 QA 報告差異更新九個字塊，暫時診斷程式已完全還原。
- **驗證結果**：GitHub Actions #46645860421 對 `e7d3cbf` 執行 `npm run check` 成功，558/558 測試通過、126/126 韓文字塊技術通過、production build 成功。既有假名 `う／や／ネ` 的技術限制與教師／真機驗收狀態維持不變。
- **Next Handoff**：依使用者授權合併 PR #6 並由 main 既有 GitHub Pages workflow 部署；此紀錄本身不代表部署已完成，以實際發布結果為準。

### 2026-12-01｜執行 AI：Antigravity｜調鬆快速揮筆判定、消除終點停留並縮小視覺軌道外框
- **分支與基底**：`main`（整合 PR #6 `1d5a8e9` 最新 105 韓／42 日詞庫）
- **變更範圍**：
  - [screen-tracing.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/screen-tracing.mjs)、[pointer-tracing.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/pointer-tracing.mjs)：起筆落在箭頭處即計入起始進度、取消快速拖曳游標落後上限、完成門檻放寬至 72% 進度／52% 有效行程／76% 即視為到終點，徹底消除尾端必須按住等待才能過關的卡頓。
  - [Phase0.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/Phase0.tsx)、[style.css](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/style.css)：將原本 70px 超粗膠囊視覺外框（`.writing-track`）縮小為清爽的 14px 細筆刷底襯（底層隱形判定寬容區仍保留 70px+），字塊完成自動前進延遲縮短至 320ms；`sw.js` 升至 `led-pwa-v3`。
  - [screen-tracing.test.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/tests/screen-tracing.test.mjs)：新增快速 3～4 取樣揮筆起拉箭頭並於 80% 提早放開零延遲通過之回歸測試；更新 `data/hangul-block-qa.json`（126／126 字塊全數通過）。
  - **iPhone 實機錄影補丁（`ㄸ`／`ㅆ`）**：[Phase0.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/Phase0.tsx) 畫布外緣緩衝由 24px 擴大至 44px（14%），且筆畫已達 `readyToRelease` 後的尾端順勢滑出不再誤殺重畫；[screen-tracing.mjs](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/screen-tracing.mjs) 拇指起筆容許半徑微增至 50px；[GuidedWriting.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/GuidedWriting.tsx) 與 [MvpApp.tsx](file:///d:/Users/Gary/Desktop/日韓語言交換網站/src/MvpApp.tsx) 完成畫面新增一鍵「下一個：X →」按鈕；`sw.js` 升至 `led-pwa-v4`。

### 2026-12-02｜執行 AI：ChatGPT｜日韓詞庫新增 나무／き
- **變更範圍**：新增韓文 `나무`（原始記音 `Na mu`）與日文 `き（木）`，更新日文教學記憶庫；日文為使用者計畫教授，未標為已教。
- **契約檢查**：既有詞條及程式不變；`나`、`무` 已有技術通過的字塊 QA，不需增加字塊。
- **驗證與 Next Handoff**：遠端分支資料查重；完整 CI 由 PR 執行。本次先累積於 Draft PR，未合併、未部署；未接觸本機未提交修改。

### 2026-12-04｜執行 AI：ChatGPT｜每日自動日文收錄規則與詞庫更新
- **分支與基底**：既有 Draft PR #7；僅遠端檔案操作，不接觸本機未提交修改。
- **變更範圍**：韓文新增 `소주／술`，原始記音 `Sou ju／Sul` 保留；日文新增 `ほし（星）` 並標為僅推薦。更新 `AGENTS.md` 與教學記憶庫規則：只收到韓文即自動查重、每日安排一個日文並直接收錄，同日不重複安排，使用者指定優先。
- **驗證與 Next Handoff**：新增字塊 `주／술` 尚未重新產生 QA，合併前需執行 `npm run writing:blocks -- --write` 及 `npm run check`；本次不改書寫引擎、不合併、不部署。

### 2026-12-05｜執行 AI：ChatGPT｜每日單字 버스／みち
- **變更範圍**：Draft PR #7 新增韓文 `버스`（原始記音 `Bow si`、原始釋義 `公交车`），依每日自動收錄授權新增日文 `みち（道）` 並記為僅推薦；既有資料不變。
- **驗證與 Next Handoff**：詞庫及教學記憶庫已查重；`버／스` 尚缺字塊 QA，連同上次的 `주／술` 於發布前執行 `npm run writing:blocks -- --write` 並確認 `npm run check`。本次未接觸本機修改，不合併、不部署。

### 2026-12-07｜執行 AI：ChatGPT｜每日單字 바쁘다／くま
- **變更範圍**：Draft PR #7 新增韓文 `바쁘다`（原始記音 `Pa bu da`、原始釋義 `忙碌的`），依每日自動收錄授權新增日文 `くま（熊）` 並記為僅推薦；既有資料不變。以已確認教過的 `くつ` 作為 `く` 的教學依據，`ま` 僅曾出現在詞庫，保守視為新假名。
- **驗證與 Next Handoff**：詞庫及教學記憶庫已查重；`바` 尚缺字塊 QA，連同既有待驗 `주／술／버／스` 於發布前執行 `npm run writing:blocks -- --write` 並確認 `npm run check`。本次未接觸本機修改，不合併、不部署。

### 2026-12-08｜執行 AI：ChatGPT｜補收兩日單字 약／치약／칫솔 與日文 くち／つめ
- **變更範圍**：Draft PR #7 新增韓文三筆，保留 yak、qi yak 原始記音及齒字備註；칫솔 未提供記音留空。依使用者明確要求另收錄兩個日文推薦，保留 12/7 既有 くま，不推定已教或實際教學日。
- **契約檢查與 Next Handoff**：查重後僅追加詞條及歷史，不改既有詞或書寫引擎；新增字塊 약／치／칫／솔 待 QA，發布前執行 npm run writing:blocks -- --write 與 npm run check。遠端操作，未接觸本機未提交修改；本次不合併、不部署。

### 2026-12-08｜Codex｜Draft PR #7 本機 CI 修復
- Run 47999466137 在 writing:blocks 偵測到韓文字塊 QA 報告過期。用既有產生器更新 data/hangul-block-qa.json，增加九個音節至 135/135 通過。
- Node 22.23.5 執行 npm ci、npm run check 成功，559/559 測試通過，production build 成功。既有假名技術結果 129/132。
- Next Handoff：修復留在 data/vocab-20261202-namu-ki 工作樹，基底 6ed9372。等 Gary 核准提交與推送，再以新遠端 CI 結果決定合併。

### 2026-12-09｜執行 AI：ChatGPT｜每日單字 인간／くも
- **變更範圍**：PR #7 已合併，依最新 main 建立新 Draft PR，新增韓文 `인간`（原始記音 `Yin gan`、原始釋義 `人类`）與日文 `くも（雲）`，同步教學排重紀錄，未標記已教。
- **驗證與 Next Handoff**：已查重；`인` 尚缺字塊 QA，`간` 既有技術驗證通過。發布前須執行 `npm run writing:blocks -- --write` 並確認 `npm run check`。遠端操作，不接觸本機未提交修改，不合併、不部署。

### 2026-12-10｜執行 AI：ChatGPT｜每日單字 뉴스／くに
- **變更範圍**：Draft PR #8 新增韓文 `뉴스`（原始記音 `new si`、原始釋義 `新闻`）與每日推薦日文 `くに（国）`，同步教學排重紀錄；未推定已教。
- **驗證與 Next Handoff**：詞庫與教學紀錄已查重；`뉴` 尚缺字塊 QA，`스` 既有技術驗證通過。連同 `인` 於發布前更新 QA 並執行 `npm run check`。遠端操作，未接觸本機未提交修改，不合併、不部署。

### 2026-12-10｜ChatGPT｜日文教學預設狀態更新
- 使用者明確表示每次都會教 AI 推薦的日文，授權無未教／延後／換詞等例外時直接記為已教。更新 AGENTS.md、教學記憶庫與對應詞條備註。依此常態確認更新先前 AI 推薦且無例外的 19 詞；不倒填未知歷史教授日，不改 deferred、friend_knows 或自行選定且未確認教授的詞。
- **Next Handoff**：既有韓文字塊 QA 待補，發布前仍須完整 CI；本次不合併、不部署，不更動程式、原始記音或本機檔案。

### 2026-12-11｜ChatGPT｜每日單字 사용법／사용／법 與 あし
- **變更範圍**：PR #8 已合併，從 main 建立 Draft PR；新增韓文三筆及日文 あし（足），韓文原始個人記音未提供留空；日文按 12/10 常態授權標為已教，保留證據與推薦日期。
- **驗證與 Next Handoff**：詞庫與教學紀錄已查重；용、법 尚缺字塊 QA，發布前執行 `npm run writing:blocks -- --write` 及 `npm run check`。遠端操作，不接觸本機未提交變更；不合併、不部署。

### 2026-12-11｜ChatGPT｜補收韓文感嘆語 아씨
- 依使用者要求以 `아씨` 為主要詞條，原始記錄 `ic/아씨/ㅅ 아씨` 保存在備註；不另拆聊天記法、不新增日文，保留當日 あし。
- 查重通過；아、씨 已有字塊 QA，無新增音節；先前 용、법 仍待 QA。僅遠端 Draft PR #9，不合併、不部署，未接觸本機修改。

### 2026-12-11｜ChatGPT｜日文粗口合集與主題助詞
- 依使用者提供的四列對照圖補收 お前、お前は、てめえ、クソ野郎；另新增文法 は（作助詞讀 wa、羅馬字輸入 ha），保留正字假名及語氣／關係說明。圖中例句 お前はバカか？ 收於備註；補充長音輸入及使用限制。指定教材先收錄，不視為額外每日推薦，未逐詞確認教授。
- **驗證與 Next Handoff**：詞庫及教學歷史已查重；無新增韓文音節，既有 용、법 QA 仍待補。僅資料檔及交接紀錄，不改程式、不合併、不部署；未接觸本機未提交變更。

### 2026-12-12｜ChatGPT｜每日單字 생일／うた
- 新增韓文 생일（生日），未提供個人記音留空；新增日文 うた（歌），依常態授權記為已教，更新排重紀錄。
- 查重通過；생、일 既有字塊 QA 通過，無新增韓文音節；先前 용、법 仍待 QA。僅遠端 Draft PR #9，不合併、不部署，未接觸本機未提交變更。

### 2026-12-13｜ChatGPT｜每日單字 굿／まめ
- 韓文原始輸入 둣，後補 good；依英文含義及國立國語院外來語表記收錄 굿（讚、很好），保留原始輸入於備註，個人記音留空。日文新增 まめ（豆），依常態授權記為已教，兩個假名均有教學紀錄。
- 查重通過；굿 尚缺字塊 QA，連同既有 용、법 待補。發布前更新 QA 並執行 npm run check。僅遠端 Draft PR #9，不合併、不部署，未接觸本機未提交變更。

### 2026-12-13｜ChatGPT｜補收韓文 아프다
- 新增 아프다（疼痛、身體不舒服），保留原始記音 a pu da 及原始釋義。依使用者要求不再新增日文，既有 まめ 保留；短篇日常反應語僅供挑選，不收錄或推定已教。
- 查重通過；아、다 既有字塊 QA 通過，프 尚待 QA，連同 기존 용、법、굿 於發布前更新 QA 並執行 npm run check。僅遠端 Draft PR #9，不合併、不部署，未接觸本機未提交變更。

### 2026-12-13｜ChatGPT｜更換每日教學詞 まめ → マジ
- 依使用者更正，從尚未合併的 Draft PR 詞庫移除本日新增的 まめ，教學歷史改 deferred，保留推薦證據；改收 マジ（真的、真的假的？），依常態授權記為已教。朋友想學能直接聊天使用的短口語，故本日試行片假名，不永久取消平假名優先規則。
- 韓文 굿、아프다 不變，日文總數不變。原日記的豆子教學紀錄應由マジ取代，不重複記錄。本次不合併、不部署；既有韓文字塊 QA 待補，未檢查本機變更。

### 2026-12-21｜ChatGPT｜補收 12/14–12/21 日韓單字
- 韓文新增 7 筆、日文新增 13 筆；保留原始記音，약 已存在不重複。今日新增 크리스마스／クリスマス。日文比較詞保留為教材而非確認已教，依常態授權及截圖證據更新教學歷史。未修改既有資料。
- 詞庫及教學歷史已查重；韓文字塊新增 잠、과、진、국、드、크，既有 QA 報告需重跑。遠端環境缺專案依賴，未執行完整測試。**Next Handoff**：合併前執行 npm run writing:blocks -- --write 及 npm run check；預留人工檢查。僅 Draft PR，不合併、不部署，未接觸本機變更。

### 2026-12-22｜ChatGPT｜每日詞彙 김치／餃子
- 接續 Draft PR #10；韓文 김치（泡菜）保留朋友原始記音 Kim qi、標準羅馬字 gimchi；日文 餃子（ぎょうざ、gyōza／gyouza）依使用者當日學習紀錄收錄並更新教學歷史，不另推薦新詞。兩詞在既有詞庫及適用的教學歷史中查重無重複，各新增一筆，草稿合計韓文 130、日文 72。
- **驗證與 Next Handoff**：JSON 結構與新增 ID／詞彙查重通過；既有字塊 QA 待更新，本日再新增 김（치 已有）。合併前執行 npm run writing:blocks -- --write、npm run check；本次僅遠端資料更新，未執行完整測試、未合併或部署，未接觸本機變更。

### 2026-12-23｜ChatGPT｜每日詞彙 깔끔하다／すっきり
- 接續 Draft PR #10：新增 깔끔하다（乾淨、整潔俐落；原始記音 Gaer gem ha da，標準羅馬字 kkalkkeumhada）、すっきり（清爽、整潔俐落；sukkiri），保留例句 部屋がすっきりした。及譯文、當日學習紀錄。兩詞查重無重複，各新增一筆，草稿累計韓文 131、日文 73。
- 依 Gary 當日明示，於 AGENTS.md 第 13 條補充未指定日文時依韓文主題搭配一詞、同串同草稿、查重與遠端讀回驗證；已指定且已收錄不另推詞、不重複計數。本日未另外推薦。
- **驗證與 Next Handoff**：新增欄位、ID 及詞彙查重通過；깔、끔 尚缺韓文字塊 QA，合併前連同既有待測音節執行 npm run writing:blocks -- --write、npm run check。本次未跑完整測試，無合併或部署，不接觸本機變更。

### 2026-12-23 18:36–18:37｜ChatGPT｜更正今日推薦及五十音教學規則
- Gary 明確更正：日文不必與韓文相關；依五十音進度每日首選兩假名實用名詞、亦可三拍常用口語，最多一個無教授證據的新假名，優先補缺口，保留常態授權與例外。同步修訂 AGENTS.md 第 13 條及教學歷史 recommendation_policy。
- 撤回本日誤收 すっきり（改 deferred，保留推薦、拒絕證據）；ほんと？ 經 Gary 指出重複，記 recommended_only 供排重，不視為今日已教。唯一替代推薦 店（みせ、mise），み 有既有教授證據，せ 曾出現在詞庫但未有教授證據；依常態授權預設已教，實際教學日 null。韓文 깔끔하다 與 131 筆完整保留，日文 73 筆（撤一增一）。不改其他既有詞條，不另建會話。
- **Next Handoff**：遠端草稿不合併不部署；讀回資料驗證。現有韓文字塊 QA 仍待更新；未執行完整測試。

### 2026-12-24｜Dot｜每日單字 단어／服
- PR #10 已合併；基於最新 main 新建下一份累積資料草稿。新增韓文 단어（單字、詞彙；朋友原始記音 Danou、標準羅馬字 daneo）與日文 服（ふく／fuku；衣服）；Gary 已確認今日交給朋友。共韓文 132、日文 74。查重涵蓋既有詞庫與日本語教學歷史。
- **Next Handoff**：新增韓文字塊 단（어 已有詞庫使用紀錄），發布前用既有產生器執行 `npm run writing:blocks -- --write`、`npm run check`、build 並核對 CI；未完整實測，不合併、不部署。不接觸本機未提交變更，不另開 Codex 對話。

### 2026-12-26｜ChatGPT｜每日詞彙 케이크／ケーキ
- 既有 Draft PR #11 各新增一筆，保存朋友原始記音 Kei yi ke、原釋義 Cake、標準羅馬字 keikeu；日文 ケーキ（kēki／ke-ki）由使用者指定，不另推薦，未逐詞確認教授。查重通過，累計韓文 133、日文 75。
- **Next Handoff**：新增 케 字塊 QA，連同先前 단 待以原生成器更新、完整 npm run check 後方可依授權發布；僅遠端草稿，不合併、不部署，未接觸本機變更。

### 2026-12-26｜Codex｜每日詞彙 인정／見る
- Gary 指定日文 見る（みる／miru，看、觀看）與韓文 인정（injeong，認可、承認）。原記音 Yin jeong 和原中文「认证」照錄，另說明與 인증 的區別。查重後共韓文 134、日文 76。
- 詞義依[國際交流基金](https://yg.jpf.go.jp/wp-content/uploads/2021/06/wordlist_X.pdf#page=29)及[韓國國立國語院](https://krdict.korean.go.kr/kor/dicSearch/SearchView?ParaWordNo=25100)核對。
- **Next Handoff**：核對字塊 QA、CI 與 Pages 版本。手寫與練習功能須先確認原候選與原執行對話。

### 2026-12-26｜Codex｜練習候選第一個驗證點
- 以正式 main 19e235a 為基準，舊的 feat/mobile-handwriting-gamified-pwa 已包含在 main。D 槽原專案與 PR11 驗證樹的既有修改保留。候選分支 feat/daily-practice-followup 僅本機。
- 首頁加入安裝／手動指引，服務工作程序更新由使用者確認，載入頁面向網路重新驗證，可離線讀取已快取詞庫。調整書寫頁首屏與重播位置，保留筆順素材與學習儲存鍵。
- **Next Handoff**：以本機候選續做間隔與每日打卡、續練、直接錯誤證據、共用自動朗讀及跨裝置同步。曲線容錯需依實際輸入重現後修正，發音與筆順素材需依來源及實機檢查。先完成全項驗收與 CI，再核對功能發布。

### 2026-12-26｜Codex｜日韓練習與筆順候選
- 沿用 feat/daily-practice-followup 與 main 19e235a 基準。每日闖關／拼字完成蓋章，練習半途續做；複習間隔 1、3、7、14、30 日，提早或同日答對只記作答，答錯排隔日。韓文弱點只取實際拼錯的音節及字母。
- 沿用裝置 TTS，首頁可選自動朗讀，拼字送出後才播答案。書寫曲線容差限於轉彎附近，保留方向與筆順；現行瀏覽器判定核心重驗原授權筆順 132 字及 153 韓文字塊，來源素材與人工驗證狀態保留。
- **Next Handoff**：跨裝置同步尚缺可寫入的私人儲存端點。GitHub Pages 依既有部署發布靜態檔案，個人資料不進公開 repo。保留既有學習資料及 19e235a 回退基準。


### 2026-12-26｜Codex｜日韓跨裝置同步
- 延續 PR #12（f72fa68）。首頁以使用者名稱與隨機同步碼連結，裝置只佇列單字成績、韓文直接錯因、翻卡標記、打卡與手寫完成數。當輪題目及介面偏好保留在原裝置；同步碼僅於該分頁工作階段保留。
- 現有 Cloudflare Free 帳號使用獨立 diary-progress-sync Worker／D1。只接受驗證後的事件，版本游標讀回；同一事件可安全重試，既有紀錄以快照移入並保留本機資料。歷史缺少逐筆事件時用最大計數及最近排程合併，避免匯入同一份舊資料重複累加。
- **Next Handoff**：Pages 正式同步端點由 deploy.yml 提供，開發測試用 VITE_PROGRESS_SYNC_URL 指向本機 Wrangler。要暫停同步可移除該環境變數重新發布，保留 D1 及裝置佇列；整站程式回退基準 f72fa68。


### 2026-12-27｜Codex｜名稱進度及開站聲音
- 首屏查名稱，存在就加入，缺少才詢問是否建立。訪客只使用記憶體，已選名稱則持久保留，可切換／登出。無驗證的名稱只接受練習事件，D1 新表與 PR #13 受保護的 /v1/progress 分開。不匯入先前本機或同步碼進度。
- 開站可開／關逐題發音，支援僅此次或記住選擇。記住的設定可在首頁修改或清除。保留手動重播及無語音／播放失敗提示。
- **Next Handoff**：新端點 /v2/profile 同一 Worker，正式需先套用同步目錄 profile-schema.sql。要回退用 PR #13 的 Pages 25d427d 及 Worker 1773077d-d74c-482a-a205-30277ba1b110，保留兩個資料命名空間。原字庫、筆順來源與排程沿用。

### 2026-12-27｜Codex｜韓文備用播放候選
- 基準 PR #14 193b08d。沒有韓文裝置音色時，改播放由 Supertonic 3 離線生成的 293 個站內 MP3。只涵蓋公開教材，126 筆詞句及 117/117 道拼字題，另有字母、可書寫音節和開場音。純子音縮寫及含 OOO 的文法樣板保留缺音提示。
- npm run check 通過 571 項，正式建置含 293 段。Chrome 桌面與 Edge 手機觸控模擬以原生媒體播放和實際 PCM 振幅驗證詞條、手寫、每日首題／下一題、拼字題及關閉自動播放後手動重播。未驗證手機真機或逐音檔人工讀音。
- **Next Handoff**：本機候選分支 fix/korean-audio-fallback。授權與來源見 public/audio/ko-v1/README.md。依 Gary 授權開 PR，CI 通過再合併並驗證正式播放。程式可回退至 193b08d。

### 2026-12-29｜Dot｜一般手寫單筆追蹤修復候選
- 基準 main 639bd94。Gary iPhone 錄影「お」第 2 筆過程卡住；原始手機觸點未提供。390px DEV 瀏覽器原生 CDP 觸控實錄可重現：6 次移動／放開取樣，首段 135.6px、390ms，超過舊 58px 距離與 240ms 補點窗口；重定時為 16ms 仍在第 3 點、31.1% 路徑誤判，方向偏置 -43.7px，橋接投影從 217px 跳到 416px、第 2 個補點距離 45.6px > 31.5px。這些是可重現的原邏輯缺陷，非聲稱已取得使用者原 iPhone 觸點。
- 一般練習使用新單調局部弧長匹配器：3px 線性補點、相鄰候選狀態局部前進、離軌凍結不重置；整筆覆蓋至少 85%、離軌距離比例 ≤25%、近末端區，容差隨畫布 15% 且至少 20 CSS px（8px 筆寬 2.5 倍）。不要求每個點精準、不需等待或蓄力，原筆順資料、嚴格 QA 模組、詞庫、同步／打卡不變。一般練習真實觸點即時顯示，放開判定並吸附整筆；不允許分段續寫。DEV ?writingDebug=1 疊加取樣／匹配點、進度／離軌距離，__writingLastGesture 保存整次記錄（不持久化、不上傳）。
- 可重放 fixture tests/fixtures/o-stroke-2-touch-replay.json：正常 21 點、快速 7 點皆覆蓋 100%，亂畫 13 點僅 6.9% 拒絕；舊快速版失敗。16/120/600ms 重定時、兩次停頓、離軌回接（3.7%）通過。96/100 合成尺寸／採樣／偏移組通過，四個極稀疏（6點且大偏移致迴圈缺形）拒絕。あ、ぬ、め、る、を 正常與快速通過、反向及半筆拒絕。全 132 基礎字 330 筆與 153 韓文字塊 822 筆正常通過、反向／半筆／錯序拒絕。Chromium 390px 真實觸控事件、1440px 鼠標お三筆／ㅗ二筆及各四種反例通過，訪客每日混合闖關含手寫う兩筆完成。非實體 iPhone，WebKit 尚未跑。
- **Next Handoff**：候選未 commit/push/deploy。Gary 核准後重新核對最新 main 及部署觸發，獨立分支 CI 通過再發布，實體手機回測原測驗畫面。保留既有 Draft PR 不動。

### 2026-12-29｜Dot｜改為整字自由手寫候選
- 基準 main b8ab2d0（PR #17）。Gary 明確取消一般練習描紅方向，改為淡色整字參考，沒有起點、軌道、逐筆判定或筆畫吸附；所有實際筆跡保留至「檢查」，可退回、清除；「看筆順」僅播放動畫，不影響作答。一般字母／單字／每日混合闖關共用新元件，歷史 QA 描線工具及資料與來源保留。
- 本機整字幾何辨識：整字統一平移／縮放、限制長寬比補償、逐筆弧長重採樣，綜合筆畫數、形狀、相對位置、方向及長度；同類同筆數候選比對排除相似錯字。僅提交後檢查，具體回饋少／多筆、第幾筆方向相反、太短或形狀位置。這不是訓練的通用 OCR／手寫模型，極端草寫、特殊筆順或未見字形仍可能誤判；不需網路、資料不上傳。
- 132 基礎字＋153 韓文字塊的 285/285 標準字和同一組可重現縮放、偏移、抖動變體均通過；同類同筆數 5,368/5,368 精確錯字配對拒絕（基礎字 1,522、字塊 3,846）。另外 18 組近形錯字 × 2 種混合縮放位移抖動變體，36/36 拒絕。這是幾何模板合成數據，不等於真人手寫正確率。Chromium 390px 原生觸控／1440px 鼠標：お、ㅗ 正常及潦草都通過，少筆、反方向與錯形拒絕，取消不增加筆跡；訪客每日混合闖關完成か；なに／라면 完整單字書寫，半途離開及返回保留原始墨跡。實體 iPhone／WebKit 未測。
- **Next Handoff**：候選本機，未 commit/push/deploy。依 Gary 明確核准後確認 main 並開獨立 PR，CI 通過再批准正式部署；詞庫草稿、正式作答／同步／帳號保持原樣。驗收以真人手感再核對。

### 2026-12-29｜Dot｜空心字與放開即判定候選
- 基準正式 main aa1f816（PR #18）。Gary 實機澄清保留空心字輪廓、無中心線、無逐筆亮點或蓄力，也不需要「檢查」按鈕。新畫布以外輪廓筆畫聯集減內部筆畫聯集的 SVG luminance mask 呈現空心字，交叉處沒有內部拼接線；真實觸點墨跡保留。「看筆順」獨立動畫不清除已寫內容。#challenge 手機新字出現時自動將畫布置中於可視區；不在手勢中移動。
- 到目標筆數的最後一筆放開立即整字辨識，不需等待或按鍵；若失敗顯示具體原因，不清除筆跡。少筆僅於停筆 2.2 秒後出現中性提醒，接著寫即可；多筆、反向、錯形維持拒絕。取消、退回、清除、離開／回到練習及學習完成的既有流程保留。
- 原整字辨識以方向／筆畫形狀類型／相對位置為主，保留整字尺度正規化，再以個別筆畫形態方向正規化及畫布相對位置作為縮短容錯；不要求達到參考線的固定比例。4 個韓文直線字不同筆畫 30%、40% 長度（8 例）通過，8 例反向與 4 例點按拒絕；長／短筆替換、單筆點按與倒寫拒絕。285/285 正常／有縮放位移抖動的範本通過、5,368/5,368 同筆數同類精確錯字、36/36 近形錯字擾動案例拒絕；合成測試非真人手寫識別率。
- Chromium 390×844 CDP 原生觸控、1440×900 鼠標實測一般字母お／ㅗ，正常及潦草自動通過、少筆停頓後接續通過、反向／錯形／多筆拒絕、取消與筆順示範保留原墨跡，ㅗ 30% 短筆通過。實際 #challenge 手機韓文우（三筆）及桌面日文く（一筆）訪客從前題進入、倒寫拒絕、重寫自動通關，手機畫布 y274–569 完整可見；なに／라면 單字途中切換保留原始 SVG 墨跡後接續。無頁面錯誤。
- **Next Handoff**：本機候選未 commit/push/deploy。原正式站、詞庫草稿、資料、同步 Worker、QA 描線保持不變；實機手感仍需 Gary 確認後再正式發布。

### 2026-12-31｜Dot｜V5 正式上線候選
- Gary 20:33 明確核准正式上線。基準 main 2d38cec，僅手寫五檔；現行 V4 本機 595/595，核對私人驗收版 V5 source 80549e2（Phase0-CnIajwKD.js）後，從已核准發布成品還原完全相同視覺追蹤函數，不改放手判定、字庫、學習／同步與其他功能。所有字形及 hangul-block-qa 僅原本換行差異，不納入提交。
- 原 V5 編譯函數作測試 oracle，1,152 筆 × 六種尺寸／剪切，共 6,912 次逐樣本等價驗證；額外方向、折角、迴圈、停筆與跨越行為。正式同步環境 npm run check 598/598，build 成功；未驗證實體手機。
- Next Handoff：獨立 PR、CI 正常通過才合併，Pages 實際讀回入口及手寫資產；若需回退以 2d38cec 為基準。詞庫 draft PR #16 不動。
### 2026-12-28｜ChatGPT｜每日詞彙 학생／夢
- 最新 main 639bd94；前份草稿已合併，接續原會話新建累積 Draft PR。韓文 학생（學生；原始記音 hag seong、標準羅馬字 haksaeng）與日文 夢（ゆめ／yume）各新增一筆；め 具 つめ 教學證據，ゆ 無教授證據。保留原始記音與原釋義；查重無重複，累計韓文 135、日文 77；日文依常態授權預設已教，實際日未核實。
- **Next Handoff**：新增 학 字塊 QA、韓文備用發音涵蓋待核對，發布前重跑原 QA／check／build；本次僅草稿，不合併、不部署、不改發音資產，不接觸本機變更。

### 2026-12-29｜Dot｜每日詞彙 로션／友達
- 依 Gary 最新指定，接續 Draft PR #16（data/vocab-2026-12-28，原 head 9a20b88）。新增韓文 로션（乳液，rosyeon；例句 로션을 발라요.），日文 友達（ともだち／tomodachi，朋友；例句 友達と話す。）。櫛為撤換的候選，未加入詞庫。兩語詞庫與日文教學歷史精確查重，保留前日 학생／夢，累計韓文 136、日文 78。日文由 Gary 指定，實際教授未確認，不自動視為已教。
- 以既有產生器完成 로、션、學習詞學生的 학 三個字塊技術 QA；156/156 通過、無失敗，原來源及人工驗證狀態不變。既有韓文備用合成聲音清單 293/298 可用；待補 로、로션、션、학、학생。此環境未安裝 Supertonic 1.3.1 且缺固定版本本機模型，不改音訊資產、不填假檔名；裝置韓文語音仍可用於這些詞。
- **Next Handoff**：僅既有 Draft PR #16，不合併、不部署；正式發布前以既有本機模型渲染 5 個缺音並實聽，確認與最新 main 合併後 CI 通過，再另行核准部署。

### 2026-12-30｜Dot｜每日詞彙 수단／紐
- 接續同一 Draft PR #16（head ab025e0）。收錄 Gary 提供的 수단（手段、方法；sudan；카드는 결제 수단이에요.）及全新兩假名日文 紐（ひも／himo，細繩、繩帶；ひもを結ぶ。）。ひ 無確認教授證據，も 具 くも 教學證據；兩語最新 main 與草稿詞庫、教學歷史均無重複。韓文 137、日文 79，保留先前所有詞條及原始記音。日文依 12/10 常態授權記為已教，實際教授日仍待核實。釋義據[韓國國立國語院](https://krdict.korean.go.kr/kor/dicSearch/SearchView?ParaWordNo=15621)、[國際交流基金詞表](https://www.jpf.go.jp/j/project/japanese/survey/area/country/syllabus/pdf/03sy_honyaku_1china.pdf#page=45)及[漢字ペディア](https://www.kanjipedia.jp/kotoba/0004748400)核對。
- 수、단 均已有通過的字塊，原生成器重跑 156/156 通過，QA JSON 不變。備用語音 293/299；新缺 수단，加上先前 학생、로션、로、션、학，共6項。此環境缺原本固定 Supertonic 模型及套件，不造假、不改音訊資產；有韓文裝置聲音時仍可使用。
- **Next Handoff**：僅既有 Draft PR，未合併／部署；補齊既有6個韓文備用音檔及實聽後，整合最新 main 再跑 CI；不改手寫、練習或其他功能。

## 2026-12-31 vocabulary draft
- Gary: 새해 (saehae), raw mnemonic sei hei, 新年. Japanese 餅（もち／mochi）, 年糕、麻糬; two previously taught kana も・ち. No duplicates on main or Draft PR #16.
- Data counts: KO 138, JA 80; Hangul QA 157/157; npm run check 571/571 and build passed in isolated checkout after restoring original tracked source line endings. No asset or handwriting changes committed. New audio remains null, not fabricated.
- Continue Draft PR #16 only; main V5 already deployed separately via PR #20. Integrate main and recheck before any approved vocabulary release.

### 2027-01-02｜Dot｜每日詞彙 거울／鍵
- 沿用既有 Draft PR #16，原 head 85d69b9；新增 거울（鏡子，geoul，保留原始記音 Kou wuer；거울을 봐요.），及每日推薦 鍵（かぎ／kagi，鑰匙，兩假名，かに／ぎょうざ具教學紀錄）。主分支及草稿的韓、日、教學歷史查重無重複；KO 139、JA 81、教學歷史 59。未逐詞核實日文實際教授日期，依12/10常態授權記已教。
- 韓文字塊新增至159/159通過；npm run check 571/571、build通過。隔離工作樹原來源換行校正逐檔SHA相符，未提交任何圖像、手寫、發音或其他功能。音訊欄維持null。
- **Next Handoff**：僅原詞庫草稿累積；正式發布前須整合最新main、補缺音及原CI驗收，不擅自合併或部署。

### 2027-01-02 | Dot | Draft sync
- Integrated main c17a007 into vocabulary draft PR #16; preserved both append-only handoff histories. No production merge or deployment.
- Next Handoff: keep pronunciation and UI candidates separate from the vocabulary draft.
