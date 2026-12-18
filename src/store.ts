// Local-only data store. Everything lives in this browser's localStorage, so
// each device keeps its own checklist, flights and settings. Nothing is sent
// anywhere.

import { useSyncExternalStore } from "react";
import type { FlightRecord, FlightLike } from "./flightPlan";

export type Phase = "planning" | "night" | "morning" | "startup" | "runup" | "securing";
export type AppliesTo = "all" | "vfr" | "ifr" | "night";
export type Preset = "airfleet";

export type Item = {
  id: number;
  phase: Phase;
  groupLabel: string;
  title: string;
  detail: string;
  indent: boolean;
  appliesTo: AppliesTo;
  /** Items belonging to an optional preset (hidden when the preset is off). */
  preset: Preset | null;
  sortOrder: number;
  checked: boolean;
  checkedAt: string | null;
};

export type Run = { id: number; completedAt: string; totalItems: number };

export type Settings = {
  /** What to call the place you drive from (shown as 「家 → KCDW」). */
  homeLabel: string;
  defaultAirport: string;
  cruiseSpeedKt: number;
  prepMinutes: number;
  finalParkMinutes: number;
  /** Rentals starting before this local time use driveEarlyMinutes. */
  driveCutoff: string;
  driveEarlyMinutes: number;
  driveLateMinutes: number;
  wakeBufferMinutes: number;
  /** Show the Air Fleet Training Systems (KCDW) rules preset. */
  airFleetPreset: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  homeLabel: "家",
  defaultAirport: "KCDW",
  cruiseSpeedKt: 105,
  prepMinutes: 45,
  finalParkMinutes: 30,
  driveCutoff: "10:30",
  driveEarlyMinutes: 60,
  driveLateMinutes: 90,
  wakeBufferMinutes: 35,
  airFleetPreset: true,
};

export type State = {
  version: 1;
  items: Item[];
  flights: FlightRecord[];
  runs: Run[];
  settings: Settings;
  nextId: number;
};

type SeedItem = {
  phase: Phase;
  groupLabel: string;
  title: string;
  detail: string;
  indent?: number;
  appliesTo?: AppliesTo;
  preset?: Preset;
};

const AF = "airfleet" as const;

// Order within each stage is the order below.
const SEED: SeedItem[] = [
  // 規劃中
  { phase: "planning", groupLabel: "PAVE 風險評估", title: "P — Pilot 飛行員", detail: "經驗、currency、熟練度與個人最低標準，適合這趟飛行嗎？" },
  { phase: "planning", groupLabel: "PAVE 風險評估", title: "A — Aircraft 飛機", detail: "適航狀態、性能、重量與平衡、油量規劃、文件齊全" },
  { phase: "planning", groupLabel: "PAVE 風險評估", title: "V — enVironment 環境", detail: "天氣、機場與跑道、空域、NOTAM / TFR" },
  { phase: "planning", groupLabel: "PAVE 風險評估", title: "E — External pressures 外部壓力", detail: "趕時間、乘客期待、租賃結束壓力；先決定取消或改降的標準" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "N — NOTAMs", detail: "起訖、途經與備降機場的 NOTAM" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "W — Weather 天氣報告與預報", detail: "沿途與目的地 ceiling、visibility、winds 符合你的個人最低標準與租機公司 weather minimums（全航線、全時段都要符合）" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "K — Known ATC delays", detail: "已知的 ATC 流量延誤" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "R — Runway lengths 跑道長度", detail: "預計使用機場的跑道長度足夠" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "A — Alternatives 備案", detail: "無法照計畫完成時的備降機場；IFR 另確認 alternate 要求" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "F — Fuel requirements 油量需求", detail: "VFR 日間目的地 + 30 分鐘、夜間 + 45 分鐘為 FAR 91.151 最低要求（很多租機公司要求更多）；IFR 目的地 + alternate + 45 分鐘。確認加油點" },
  { phase: "planning", groupLabel: "NWKRAFT（FAR 91.103）", title: "T — Takeoff & landing distance", detail: "起飛與落地距離資料（依重量、高度、溫度、風）" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "A — Annual inspection", detail: "12 calendar months 內" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "V — VOR check（IFR）", detail: "30 天內（IFR 才需要）", appliesTo: "ifr" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "1 — 100-hour inspection", detail: "出租或飛行教學使用時需要" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "A — Altimeter / pitot-static（IFR）", detail: "24 calendar months 內（IFR 才需要）", appliesTo: "ifr" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "T — Transponder", detail: "24 calendar months 內" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "E — ELT", detail: "12 calendar months 內；電池累計使用 1 小時或達 50% 壽命須更換" },
  { phase: "planning", groupLabel: "AV1ATE 適航檢查", title: "A — Airworthiness Directives", detail: "所有 AD 都已符合（compliance）" },
  { phase: "planning", groupLabel: "Air Fleet (KCDW) 規則", title: "空域與最低高度", detail: "本地練習區 40.90–41.40N、74.00–74.90W；避開 R-5206、NY Class B 與所有 Class D。人口稠密區：最高障礙物上方 1,000 ft（2,000 ft 半徑內）；其他地區 500 ft AGL", preset: AF },
  { phase: "planning", groupLabel: "Air Fleet (KCDW) 規則", title: "Air Fleet 油量備用", detail: "日間目的地 + 45 分鐘、夜間 + 60 分鐘巡航油量（比 FAR 91.151 嚴格）", preset: AF },
  { phase: "planning", groupLabel: "Air Fleet (KCDW) 規則", title: "記下 Air Fleet 電話", detail: "非計畫降落時盡快打 +1 (973) 575-8220", preset: AF },
  { phase: "planning", groupLabel: "規劃", title: "確認航線與租賃時段排得下", detail: "起訖與途經機場、各腿時間、停留時間都在租賃時段內（用上方飛行計畫確認）" },

  // 飛行前一天 — gear (generic, edit to match your bag)
  { phase: "night", groupLabel: "攝影", title: "GoPro／攝影機充飽電、記憶卡裝好", detail: "不用的話可在「編輯清單」刪除" },
  { phase: "night", groupLabel: "攝影", title: "Exterior mount", detail: "機外支架，配件齊全", indent: 1 },
  { phase: "night", groupLabel: "iPad / EFB", title: "iPad charged with EFB downloaded", detail: "充飽電、航圖與資料下載完成" },
  { phase: "night", groupLabel: "iPad / EFB", title: "Kneeboard", detail: "放進飛行包", indent: 1 },
  { phase: "night", groupLabel: "飛行包", title: "Checklist", detail: "放進飛行包" },
  { phase: "night", groupLabel: "飛行包", title: "Pilot log book", detail: "放進飛行包" },
  { phase: "night", groupLabel: "飛行包", title: "Headset", detail: "放進飛行包" },
  { phase: "night", groupLabel: "飛行包", title: "Pilot certificate、medical、photo ID", detail: "證照、體檢證明（或 BasicMed）、有照片的證件" },
  { phase: "night", groupLabel: "飛行前一天確認", title: "天氣預報複查", detail: "明天沿途與目的地仍符合 weather minimums 嗎？不符合先想備案" },
  { phase: "night", groupLabel: "飛行前一天確認", title: "設定鬧鐘、早點睡", detail: "依飛行計畫的起床時間設鬧鐘；睡眠充足（IMSAFE — Fatigue）" },
  { phase: "night", groupLabel: "飛行前一天確認", title: "確認租賃與同行者時間", detail: "租賃開始時間、教官或乘客集合時間都確認好" },

  // 飛行當天・出門前
  { phase: "morning", groupLabel: "出發前天氣", title: "查實際天氣 METAR / TAF", detail: "起訖與途經機場的 ceiling、visibility、winds 與 crosswind，對照你的最低標準與租機公司 minimums（全航線、全時段）；降水、雷雨、結冰、NOTAM / TFR" },
  { phase: "morning", groupLabel: "出發前天氣", title: "填寫 Air Fleet FRAT", detail: "Flight Risk Assessment Tool：用下方卡片在瀏覽器開啟", preset: AF },
  { phase: "morning", groupLabel: "IMSAFE", title: "I — Illness 身體狀況", detail: "感冒、耳壓、腸胃不適等會影響飛行的狀況？" },
  { phase: "morning", groupLabel: "IMSAFE", title: "M — Medication 藥物", detail: "有沒有吃新藥，或會嗜睡、影響判斷的藥？" },
  { phase: "morning", groupLabel: "IMSAFE", title: "S — Stress 壓力與情緒", detail: "壓力或情緒狀態會影響判斷嗎？" },
  { phase: "morning", groupLabel: "IMSAFE", title: "A — Alcohol 酒精", detail: "8 小時內未飲酒（FAR 91.17），身體不受酒精影響" },
  { phase: "morning", groupLabel: "IMSAFE", title: "F — Fatigue 疲勞", detail: "睡眠充足、不疲勞" },
  { phase: "morning", groupLabel: "IMSAFE", title: "E — Eating 進食與水分", detail: "吃過東西、補充水分" },
  { phase: "morning", groupLabel: "PAVE 複查", title: "PAVE 有無變化", detail: "Pilot / Aircraft / enVironment / External pressures 任一項變差就重新評估，必要時取消或改計畫" },
  { phase: "morning", groupLabel: "攝影", title: "GoPro／攝影機", detail: "在包裡" },
  { phase: "morning", groupLabel: "攝影", title: "Exterior mount", detail: "在包裡", indent: 1 },
  { phase: "morning", groupLabel: "iPad / EFB", title: "iPad", detail: "在包裡" },
  { phase: "morning", groupLabel: "iPad / EFB", title: "Kneeboard", detail: "在包裡", indent: 1 },
  { phase: "morning", groupLabel: "飛行包", title: "Checklist", detail: "在包裡" },
  { phase: "morning", groupLabel: "飛行包", title: "Pilot log book", detail: "在包裡" },
  { phase: "morning", groupLabel: "飛行包", title: "Headset", detail: "在包裡" },
  { phase: "morning", groupLabel: "飛行包", title: "Pilot certificate、medical、photo ID", detail: "在皮夾或包裡" },

  // 抵達機場・起動滑行
  { phase: "startup", groupLabel: "抵達機場", title: "Ramp safety", detail: "遠離起動中飛機（beacon 閃爍）與直升機；不走引擎運轉的飛機前方；乘客全程監督陪同；注意移動的車輛與飛機；無 ATC 許可留在 non-movement area；不亂丟垃圾" },
  { phase: "startup", groupLabel: "抵達機場", title: "防火注意事項", detail: "Ramp 與機上禁止吸菸／電子菸；知道滅火器位置與用法；加油時飛機已 chock 或 tie down" },
  { phase: "startup", groupLabel: "抵達機場", title: "檢查 discrepancy", detail: "查 aircraft logbook 與 deferred discrepancies；已知影響適航的 discrepancy 不得飛行，除非符合 FAR 91.213(d)（見下方流程圖）" },
  { phase: "startup", groupLabel: "抵達機場", title: "油量確認", detail: "實際油量符合計畫的目的地 + 備用油量（含租機公司要求）" },
  { phase: "startup", groupLabel: "Air Fleet (KCDW) 規則", title: "Air Fleet discrepancy 文件", detail: "查 aircraft book 與 deferred discrepancies（粉紅聯 AFTS-3）", preset: AF },
  { phase: "startup", groupLabel: "Air Fleet (KCDW) 規則", title: "Air Fleet 油量", detail: "實際油量符合目的地 + 45 分鐘（VFR 日間）／60 分鐘（VFR 夜間）備用；IFR 為目的地 + alternate + 45 分鐘", preset: AF },
  { phase: "startup", groupLabel: "文件與裝備", title: "ARROW 機上文件", detail: "Airworthiness certificate、Registration、Radio station license（國際飛行才需要）、Operating limitations／POH、Weight and balance" },
  { phase: "startup", groupLabel: "文件與裝備", title: "ATOMATOFLAMES — VFR 日間裝備（91.205）", detail: "Airspeed、Tachometer、Oil pressure、Manifold pressure（如適用）、Altimeter、Temperature（液冷）、Oil temp、Fuel gauge、Landing gear position（收放式）、Anticollision lights（1996/3/11 後認證）、Magnetic compass、ELT、Safety belts／harnesses" },
  { phase: "startup", groupLabel: "文件與裝備", title: "FLAPS — 夜間另加裝備", detail: "Fuses（備用一組）、Landing light（出租飛行）、Anticollision lights、Position lights、Source of electrical power", appliesTo: "night" },
  { phase: "startup", groupLabel: "文件與裝備", title: "GRABCARD — IFR 另加裝備", detail: "Generator／alternator、Radios（航線所需的 nav／com）、Altimeter（sensitive、可調）、Ball（slip-skid）、Clock（時分秒）、Attitude indicator、Rate-of-turn indicator、Directional gyro", appliesTo: "ifr" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "照飛機 checklist 執行", detail: "FOLLOW AIRCRAFT CHECKLISTS AT ALL TIMES" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "Beacon on、prop area clear、喊「CLEAR」", detail: "目視確認螺旋槳區域淨空，開窗大喊 CLEAR 後才起動" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "開始滑動立刻試煞車", detail: "同時確認輪胎沒有 bald spots" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "Ramp 滑行不快於快走", detail: "隨時能立即停下；用油門控制速度，必要時才用煞車" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "沿 taxi centerline 滑行", detail: "沒有中心線的地方極度小心；絕不壓過 tiedowns" },
  { phase: "startup", groupLabel: "Starting & Taxiing", title: "避讓其他飛機", detail: "靠近飛機或建築物時極度警覺；被其他飛機擋住就關車，請地面人員協助" },

  // 試車
  { phase: "runup", groupLabel: "Run Up", title: "照飛機 checklist 試車", detail: "FOLLOW AIRCRAFT CHECKLISTS AT ALL TIMES" },
  { phase: "runup", groupLabel: "Run Up", title: "機尾不對著其他飛機", detail: "試車時尾流不要吹向其他飛機" },
  { phase: "runup", groupLabel: "Run Up", title: "與中心線成角度", detail: "Offset angle，不要與 taxi centerline 平行" },

  // 停機後
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "Ignition off、所有電器含 master off", detail: "離開飛機前逐一確認" },
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "Gust locks + tie down，或 chocks 且 brakes OFF", detail: "Gust locks 有就裝；每次飛行後都要固定飛機" },
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "不得無人看管未綁未擋", detail: "不可在 untied、unchocked、brakes off 的狀態下離開飛機" },
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "Tow bar 移動時推 prop ROOT", detail: "不推 cowling，也不推 tow bar 本身" },
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "安全帶收整齊、垃圾全部帶走", detail: "Seat belts 與 shoulder harnesses 整齊收好" },
  { phase: "securing", groupLabel: "Securing the Aircraft", title: "Post-flight check 後才離開", detail: "完成停機後檢查再離開飛機" },
  { phase: "securing", groupLabel: "回報", title: "Discrepancy 回報", detail: "依租機公司／FBO 規定回報飛行中發現的問題，記錄在 aircraft logbook" },
  { phase: "securing", groupLabel: "Air Fleet (KCDW) 規則", title: "Air Fleet discrepancy 回報", detail: "每項 discrepancy 一張 AFTS-3 交 front desk；deferred 的記在 aircraft book 與粉紅聯", preset: AF },
  { phase: "securing", groupLabel: "Air Fleet (KCDW) 規則", title: "Safety reporting", detail: "安全相關問題用 aircraft flight logbook 裡的 QR code 表單回報", preset: AF },
  { phase: "securing", groupLabel: "Air Fleet (KCDW) 規則", title: "非計畫降落（如發生）", detail: "盡快打 Air Fleet +1 (973) 575-8220 請求指示；場外降落先確保人員與地面安全、取得協助，再通知 Air Fleet", preset: AF },
];

function seedItems(): Item[] {
  const counters: Record<Phase, number> = {
    planning: 0, night: 0, morning: 0, startup: 0, runup: 0, securing: 0,
  };
  return SEED.map((s, i) => ({
    id: i + 1,
    phase: s.phase,
    groupLabel: s.groupLabel,
    title: s.title,
    detail: s.detail,
    indent: (s.indent ?? 0) === 1,
    appliesTo: s.appliesTo ?? "all",
    preset: s.preset ?? null,
    sortOrder: counters[s.phase]++,
    checked: false,
    checkedAt: null,
  }));
}

function freshState(): State {
  const items = seedItems();
  return {
    version: 1,
    items,
    flights: [],
    runs: [],
    settings: { ...DEFAULT_SETTINGS },
    nextId: items.length + 1,
  };
}

const STORAGE_KEY = "preflight-checklist:v1";

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    const parsed = JSON.parse(raw) as Partial<State>;
    if (!parsed || !Array.isArray(parsed.items)) return freshState();
    return {
      version: 1,
      items: parsed.items,
      flights: Array.isArray(parsed.flights) ? parsed.flights : [],
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      nextId:
        typeof parsed.nextId === "number"
          ? parsed.nextId
          : Math.max(0, ...parsed.items.map((i) => i.id)) + 1000,
    };
  } catch {
    return freshState();
  }
}

let state: State = load();
const listeners = new Set<() => void>();
let saveError = false;

function commit(next: State) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    saveError = false;
  } catch {
    saveError = true;
  }
  listeners.forEach((l) => l());
}

export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

export function lastSaveFailed(): boolean {
  return saveError;
}

// Keep tabs in sync when the same app is open twice.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

function newId(): [number, number] {
  return [state.nextId, state.nextId + 1];
}

const sortFlights = (flights: FlightRecord[]) =>
  [...flights].sort(
    (a, b) =>
      new Date(a.rentalStart).getTime() - new Date(b.rentalStart).getTime() || a.id - b.id,
  );

export type FlightInput = FlightLike & { notes: string };

function validateFlight(input: FlightInput) {
  const s = new Date(input.rentalStart);
  const e = new Date(input.rentalEnd);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) throw new Error("租賃時間格式不正確");
  if (e.getTime() <= s.getTime()) throw new Error("租賃結束時間必須晚於開始時間");
}

export const store = {
  toggleItem(id: number, checked: boolean) {
    commit({
      ...state,
      items: state.items.map((item) =>
        item.id === id
          ? { ...item, checked, checkedAt: checked ? new Date().toISOString() : null }
          : item,
      ),
    });
  },

  addItem(args: { phase: Phase; title: string; detail: string; groupLabel: string; appliesTo: AppliesTo }) {
    const [id, nextId] = newId();
    const maxOrder = Math.max(
      -1,
      ...state.items.filter((i) => i.phase === args.phase).map((i) => i.sortOrder),
    );
    commit({
      ...state,
      nextId,
      items: [
        ...state.items,
        {
          id,
          ...args,
          indent: false,
          preset: null,
          sortOrder: maxOrder + 1,
          checked: false,
          checkedAt: null,
        },
      ],
    });
    return id;
  },

  updateItem(args: { id: number; phase: Phase; title: string; detail: string; groupLabel: string; appliesTo: AppliesTo }) {
    commit({
      ...state,
      items: state.items.map((item) => {
        if (item.id !== args.id) return item;
        const movedPhase = item.phase !== args.phase;
        const sortOrder = movedPhase
          ? Math.max(-1, ...state.items.filter((i) => i.phase === args.phase).map((i) => i.sortOrder)) + 1
          : item.sortOrder;
        return { ...item, ...args, sortOrder };
      }),
    });
  },

  deleteItem(id: number) {
    commit({ ...state, items: state.items.filter((i) => i.id !== id) });
  },

  moveItem(id: number, direction: "up" | "down", visibleIds?: Set<number>) {
    const item = state.items.find((i) => i.id === id);
    if (!item) return;
    const siblings = sortItems(
      state.items.filter((i) => i.phase === item.phase && (!visibleIds || visibleIds.has(i.id))),
    );
    const index = siblings.findIndex((i) => i.id === id);
    const other = siblings[direction === "up" ? index - 1 : index + 1];
    if (!other) return;
    commit({
      ...state,
      items: state.items.map((i) =>
        i.id === item.id
          ? { ...i, sortOrder: other.sortOrder }
          : i.id === other.id
            ? { ...i, sortOrder: item.sortOrder }
            : i,
      ),
    });
  },

  resetPhase(phase: Phase) {
    commit({
      ...state,
      items: state.items.map((i) => (i.phase === phase ? { ...i, checked: false, checkedAt: null } : i)),
    });
  },

  /** Unchecks everything; records a run if every visible item was checked. */
  resetAll(visible: Item[]): boolean {
    const allChecked = visible.length > 0 && visible.every((i) => i.checked);
    const runs = allChecked
      ? [{ id: state.nextId, completedAt: new Date().toISOString(), totalItems: visible.length }, ...state.runs].slice(0, 10)
      : state.runs;
    commit({
      ...state,
      nextId: allChecked ? state.nextId + 1 : state.nextId,
      runs,
      items: state.items.map((i) => ({ ...i, checked: false, checkedAt: null })),
    });
    return allChecked;
  },

  createFlight(input: FlightInput): number {
    validateFlight(input);
    const [id, nextId] = newId();
    commit({ ...state, nextId, flights: sortFlights([...state.flights, { ...input, id }]) });
    return id;
  },

  updateFlight(id: number, input: FlightInput) {
    validateFlight(input);
    commit({
      ...state,
      flights: sortFlights(state.flights.map((f) => (f.id === id ? { ...input, id } : f))),
    });
  },

  deleteFlight(id: number) {
    commit({ ...state, flights: state.flights.filter((f) => f.id !== id) });
  },

  updateSettings(patch: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...patch } });
  },

  exportJson(): string {
    return JSON.stringify(state, null, 2);
  },

  importJson(text: string) {
    const parsed = JSON.parse(text) as Partial<State>;
    if (!parsed || !Array.isArray(parsed.items)) throw new Error("檔案格式不正確");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    commit(load());
  },

  /** Wipes this device's data and restores the default checklist. */
  resetEverything() {
    commit(freshState());
  },
};

export function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}
