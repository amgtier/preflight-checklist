# 飛行前檢查清單 ✈️

> A pre-flight checklist & flight-day timeline planner for GA pilots — a static web app; your data stays on your device.

用手機打開的飛行前檢查清單。從規劃、前一天、出門前、起動滑行、試車，一路排到停機後。輸入航線和租機時段，它會算出每一腿的時間，還有幾點起床、幾點出門。

## 功能

- **時間軸清單**：規劃中 → 飛行前一天 → 當天出門前 → 抵達機場・起動滑行 → 試車 → 停機後
- 內建 PAVE、NWKRAFT（FAR 91.103）、AV1ATE、IMSAFE、ARROW、ATOMATOFLAMES／FLAPS／GRABCARD
- **VFR／IFR、日間／夜間篩選**，只顯示適用的項目
- **FAR 91.213(d) 故障裝備流程圖**（給沒有 MEL 的飛機用）
- **新增飛行**：起訖機場、途經機場、租機時段 → 自動估算各腿時間、起床／出門／起飛／停妥時間、跟租機結束還差多少
- 清單可以自己新增、編輯、排序、刪除
- **設定**：出發地名稱、預設機場、巡航速度、車程（某個時間前／後分開算）、起床到出門時間等都能改
- **Air Fleet (KCDW) 規則**（Caldwell, NJ 的 Air Fleet Training Systems）：weather minimums、練習區、油量、FRAT 連結、緊急電話。不是在那裡租機的話，到「設定」關掉就好

## 怎麼打開

直接用手機瀏覽器開啟這個 repo 的 GitHub Pages 網址：

```
https://<你的 GitHub 帳號>.github.io/<repo 名稱>/
```

### 加到主畫面（像 app 一樣用）

- **iPhone（Safari）**：分享按鈕 → 「加入主畫面」
- **Android（Chrome）**：右上角選單 → 「加到主畫面」／「安裝應用程式」

加到主畫面後會全螢幕開啟，也有自己的圖示。

## 資料存在哪裡？

**只存在你自己的瀏覽器（localStorage）裡**，不會上傳到任何伺服器，也沒有帳號。所以：

- 每台手機、每個瀏覽器的資料都是分開的
- 清除瀏覽器資料就會不見。換手機前，先到「設定 → 匯出備份」存成檔案，到新手機再「匯入備份」
- 分享網址給朋友，朋友看到的是全新、空白的版本，看不到你的資料

## 想要自己的版本（Fork + GitHub Pages）

1. 在這個 repo 右上角按 **Fork**
2. 到你 fork 出來的 repo：**Settings → Pages**
3. **Source** 選 **Deploy from a branch**，Branch 選 **`main`**，資料夾選 **`/docs`**，按 **Save**
4. 等一兩分鐘，網址就會出現在同一頁：`https://<你的帳號>.github.io/<repo 名稱>/`

`docs/` 裡已經是建好的網站，不用另外 build 就能上線。

### 修改原始碼（選擇性）

原始碼在 `src/`（React + TypeScript + Tailwind，用 Vite build）。需要 Node.js 20 以上：

```bash
npm install
npm run dev      # 本機預覽
npm run build    # 重新產生 docs/
```

改完把 `docs/` 一起 commit、push，GitHub Pages 就會更新。

- 預設清單內容：`src/store.ts`（`SEED`）
- 設定的預設值：`src/store.ts`（`DEFAULT_SETTINGS`）
- 時間計算：`src/flightPlan.ts`
- 機場資料：`src/airports.ts`（OurAirports 公有領域資料，只收錄 KCDW 周邊約 350 nm 的美東機場；不在資料庫裡的機場可以手動填每一腿的分鐘數）

## ⚠️ 安全聲明

這是**個人輔助工具**，不能取代 POH／AFM、FAR／AIM、租機公司規定或教官的判斷。內容可能有錯或過時。航段時間是用直線距離和巡航速度粗估的，沒有考慮風、高度、航路和空域。每次飛行請以正式的飛行計畫、官方天氣資料和適用法規為準。機長對飛行安全負最終責任（FAR 91.3）。

*Personal aid only — not a substitute for the POH/AFM, FARs, your rental operator's rules, or your instructor. The pilot in command is responsible for every flight.*
