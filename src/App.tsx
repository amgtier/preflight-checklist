import { useMemo, useState, type FormEvent } from "react";
import {
  BedDouble,
  CalendarClock,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CloudSun,
  ExternalLink,
  Gauge,
  ListChecks,
  Moon,
  Pencil,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  RotateCcw,
  Route,
  Settings as SettingsIcon,
  Sunrise,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  lastSaveFailed,
  sortItems,
  store,
  useStore,
  type AppliesTo,
  type Item,
  type Phase,
  type Settings,
} from "./store";
import { SettingsPanel } from "./SettingsPanel";
import { FlightForm, fmtDate, fmtDuration, fmtTime } from "./FlightForm";
import { InoperativeFlowchart } from "./Flowchart";
import {
  FLIGHT_TYPE_LABELS,
  WEATHER_MINIMUMS,
  fuelNote,
  planFlight,
  resolveNumbers,
  routeLabel,
  type FlightPlan,
  type FlightRecord,
  type FlightRules,
} from "./flightPlan";


const PHASE_ORDER: Phase[] = [
  "planning",
  "night",
  "morning",
  "startup",
  "runup",
  "securing",
];

const PHASE_META: Record<
  Phase,
  { label: string; code: string; icon: LucideIcon; doneText: string }
> = {
  planning: {
    label: "規劃中",
    code: "PLANNING",
    icon: Route,
    doneText: "規劃完成",
  },
  night: {
    label: "飛行前一天",
    code: "DAY BEFORE",
    icon: Moon,
    doneText: "前一天準備完成",
  },
  morning: {
    label: "飛行當天・出門前",
    code: "MORNING OF",
    icon: Sunrise,
    doneText: "出門前檢查完成，可以出門",
  },
  startup: {
    label: "抵達機場・起動滑行",
    code: "START & TAXI",
    icon: PlaneTakeoff,
    doneText: "起動滑行確認完成",
  },
  runup: {
    label: "試車",
    code: "RUN-UP",
    icon: Gauge,
    doneText: "試車確認完成",
  },
  securing: {
    label: "停機後",
    code: "SECURING",
    icon: PlaneLanding,
    doneText: "停機後確認完成，飛機已妥善停放",
  },
};

const APPLIES_LABELS: Record<AppliesTo, string> = {
  all: "全部適用",
  vfr: "VFR",
  ifr: "IFR",
  night: "夜間",
};

function stageTimeLabel(
  phase: Phase,
  flight: FlightRecord | null,
  plan: FlightPlan | null,
): string {
  if (!flight || !plan) {
    switch (phase) {
      case "planning":
        return "尚未新增飛行";
      case "night":
        return "飛行前一天晚上";
      case "morning":
        return "出門前";
      case "startup":
        return "抵達機場後";
      case "runup":
        return "起飛前";
      case "securing":
        return "停機後";
    }
  }
  const rentalStart = new Date(flight.rentalStart);
  const dayBefore = new Date(rentalStart);
  dayBefore.setDate(dayBefore.getDate() - 1);
  switch (phase) {
    case "planning":
      return `租賃 ${fmtDate(rentalStart)} ${fmtTime(rentalStart)}–${fmtTime(plan.rentalEnd)}`;
    case "night":
      return `${fmtDate(dayBefore)} 晚上`;
    case "morning":
      return `起床 ${fmtTime(plan.wake)}・出門 ${fmtTime(plan.leaveHome)}`;
    case "startup":
      return `抵達 ${fmtTime(plan.arriveAirport)}・預計起飛 ${fmtTime(plan.takeoff)}`;
    case "runup":
      return `預計起飛 ${fmtTime(plan.takeoff)} 前`;
    case "securing":
      return `預計停妥 ${fmtTime(plan.parked)}・租賃結束 ${fmtTime(plan.rentalEnd)}`;
  }
}

function countdownText(target: Date, now: Date): string {
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return "租賃時間已開始";
  const minutes = Math.floor(diffMs / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `距離租賃開始還有 ${days} 天 ${hours} 小時`;
  if (hours > 0) return `距離租賃開始還有 ${hours} 小時 ${mins} 分`;
  return `距離租賃開始還有 ${mins} 分鐘`;
}

export function App() {
  const data = useStore();
  const settings = data.settings;
  const airFleet = settings.airFleetPreset;

  const [editMode, setEditMode] = useState(false);
  const [notice, setNoticeRaw] = useState("");
  const setNotice = (message: string) =>
    setNoticeRaw(
      lastSaveFailed() ? "此裝置無法儲存資料（瀏覽器儲存空間已滿或被停用）。" : message,
    );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [confirmResetPhase, setConfirmResetPhase] = useState<Phase | null>(null);
  const [addingPhase, setAddingPhase] = useState<Phase | null>(null);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [collapsed, setCollapsed] = useState<Set<Phase>>(new Set());
  const [selectedFlightId, setSelectedFlightId] = useState<number | null>(null);
  const [flightForm, setFlightForm] = useState<{
    open: boolean;
    initial: FlightRecord | null;
  }>({ open: false, initial: null });
  const [confirmDeleteFlightId, setConfirmDeleteFlightId] = useState<number | null>(
    null,
  );
  const [viewOverride, setViewOverride] = useState<{
    rules: FlightRules;
    isNight: boolean;
  } | null>(null);

  const toggle = {
    mutate: (args: { id: number; checked: boolean }) => {
      store.toggleItem(args.id, args.checked);
      if (lastSaveFailed()) setNotice("");
    },
  };
  const deleteItem = {
    mutate: (id: number) => {
      store.deleteItem(id);
      setEditingItem(null);
      setNotice("項目已刪除。");
    },
  };
  const resetPhase = {
    isPending: false,
    mutate: (phase: Phase) => {
      store.resetPhase(phase);
      setConfirmResetPhase(null);
      setNotice(`${PHASE_META[phase].label}清單已重置。`);
    },
  };

  const flights = useMemo<FlightRecord[]>(() => data.flights, [data]);
  const selectedFlight = useMemo<FlightRecord | null>(() => {
    if (flights.length === 0) return null;
    const chosen = flights.find((flight) => flight.id === selectedFlightId);
    if (chosen) return chosen;
    const now = Date.now();
    return (
      flights.find((flight) => new Date(flight.rentalEnd).getTime() >= now) ??
      flights[flights.length - 1] ??
      null
    );
  }, [flights, selectedFlightId]);
  const plan = useMemo(
    () => (selectedFlight ? planFlight(selectedFlight, settings) : null),
    [selectedFlight, settings],
  );

  const effectiveRules: FlightRules =
    viewOverride?.rules ?? selectedFlight?.flightRules ?? "VFR";
  const effectiveNight = viewOverride?.isNight ?? selectedFlight?.isNight ?? false;

  const deleteFlight = {
    mutate: (id: number) => {
      store.deleteFlight(id);
      setConfirmDeleteFlightId(null);
      if (selectedFlightId === id) setSelectedFlightId(null);
      setNotice("飛行計畫已刪除。");
    },
  };

  const items = useMemo(
    () => sortItems(data.items.filter((item) => item.preset === null || airFleet)),
    [data, airFleet],
  );
  const visibleItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.appliesTo === "all" ||
          (item.appliesTo === "vfr" && effectiveRules === "VFR") ||
          (item.appliesTo === "ifr" && effectiveRules === "IFR") ||
          (item.appliesTo === "night" && effectiveNight),
      ),
    [items, effectiveRules, effectiveNight],
  );
  const stageStats = (phase: Phase) => {
    const list = visibleItems.filter((item) => item.phase === phase);
    const done = list.filter((item) => item.checked).length;
    return { total: list.length, done, remaining: list.length - done };
  };
  const overallDone = visibleItems.filter((item) => item.checked).length;
  const overallPercent =
    visibleItems.length === 0
      ? 0
      : Math.round((overallDone / visibleItems.length) * 100);
  const visibleIds = useMemo(
    () => new Set(visibleItems.map((item) => item.id)),
    [visibleItems],
  );
  const moveItem = {
    mutate: (args: { id: number; direction: "up" | "down" }) =>
      store.moveItem(args.id, args.direction, visibleIds),
  };
  const resetAll = {
    isPending: false,
    mutate: () => {
      const recorded = store.resetAll(visibleItems);
      setConfirmResetAll(false);
      setNotice(
        recorded
          ? "這次檢查已記錄，清單重置完成。祝下次飛行順利！"
          : "清單已重置，可以開始下一次飛行前的檢查。",
      );
    },
  };
  const groupNames = useMemo(
    () => [...new Set(items.map((item) => item.groupLabel).filter(Boolean))],
    [items],
  );

  const toggleCollapsed = (phase: Phase) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(phase)) next.delete(phase);
      else next.add(phase);
      return next;
    });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] pt-safe pb-safe">
      <main className="mx-auto w-full max-w-2xl px-4 pb-16">
        <header className="flex items-center gap-3 pt-4">
          <span
            aria-hidden
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--amber)]"
          >
            <Plane size={18} />
          </span>
          <p className="flex-1 text-base font-bold">飛行前檢查清單</p>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
          >
            <SettingsIcon size={16} aria-hidden />
            設定
          </button>
        </header>

        {(
          <>
            <FlightHero
              flight={selectedFlight}
              settings={settings}
              plan={plan}
              overallPercent={overallPercent}
              overallDone={overallDone}
              overallTotal={visibleItems.length}
              onAdd={() => setFlightForm({ open: true, initial: null })}
              onEdit={() =>
                selectedFlight &&
                setFlightForm({ open: true, initial: selectedFlight })
              }
            />

            {/* View controls */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div
                className="grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
                role="group"
                aria-label="清單顯示 VFR 或 IFR 項目"
              >
                {(["VFR", "IFR"] as FlightRules[]).map((rules) => (
                  <button
                    key={rules}
                    type="button"
                    aria-pressed={effectiveRules === rules}
                    onClick={() =>
                      setViewOverride({ rules, isNight: effectiveNight })
                    }
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                      effectiveRules === rules
                        ? "bg-[var(--surface)] shadow-sm"
                        : "text-[var(--dim)]"
                    }`}
                  >
                    {rules}
                  </button>
                ))}
              </div>
              <div
                className="grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
                role="group"
                aria-label="清單顯示日間或夜間項目"
              >
                {[
                  { label: "日間", value: false },
                  { label: "夜間", value: true },
                ].map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={effectiveNight === option.value}
                    onClick={() =>
                      setViewOverride({
                        rules: effectiveRules,
                        isNight: option.value,
                      })
                    }
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                      effectiveNight === option.value
                        ? "bg-[var(--surface)] shadow-sm"
                        : "text-[var(--dim)]"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditMode((value) => !value);
                  setEditingItem(null);
                }}
                aria-pressed={editMode}
                className={`ml-auto rounded-full px-4 py-2 text-sm font-medium ${
                  editMode
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-alt)]"
                }`}
              >
                {editMode ? "完成編輯" : "編輯清單"}
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--dim)]">
              時間軸清單依 {effectiveRules} {effectiveNight ? "夜間" : "日間"}
              顯示適用項目{selectedFlight ? "（依所選飛行）" : ""}。
            </p>

            {notice && (
              <p
                role="status"
                className="mt-4 rounded-[var(--radius)] bg-[var(--green-soft)] px-4 py-3 text-sm"
              >
                {notice}
              </p>
            )}

            {/* Timeline */}
            <section aria-label="飛行時間軸清單" className="relative mt-6">
              <div
                aria-hidden
                className="absolute bottom-6 left-[19px] top-2 w-0.5 bg-[var(--border)]"
              />
              <div className="space-y-8">
                {PHASE_ORDER.map((phase) => {
                  const meta = PHASE_META[phase];
                  const stats = stageStats(phase);
                  const stageItems = visibleItems.filter(
                    (item) => item.phase === phase,
                  );
                  const groups: { label: string; items: Item[] }[] = [];
                  for (const item of stageItems) {
                    const last = groups[groups.length - 1];
                    if (last && last.label === item.groupLabel) last.items.push(item);
                    else groups.push({ label: item.groupLabel, items: [item] });
                  }
                  const complete = stats.total > 0 && stats.remaining === 0;
                  const isCollapsed = collapsed.has(phase);
                  const Icon = meta.icon;
                  return (
                    <div key={phase} className="relative pl-12">
                      <span
                        aria-hidden
                        className={`absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full border-2 ${
                          complete
                            ? "border-[var(--green)] bg-[var(--green)] text-white"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--amber)]"
                        }`}
                      >
                        {complete ? <Check size={20} strokeWidth={3} /> : <Icon size={19} />}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="text-lg font-bold">{meta.label}</h2>
                        <span className="font-mono text-xs tracking-widest text-[var(--dim)]">
                          {meta.code}
                        </span>
                        <span
                          className={`font-mono text-sm ${
                            complete ? "text-[var(--green)]" : "text-[var(--dim)]"
                          }`}
                        >
                          {stats.done}/{stats.total}
                        </span>
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          aria-label={`${isCollapsed ? "展開" : "收合"}${meta.label}`}
                          onClick={() => toggleCollapsed(phase)}
                          className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
                        >
                          {isCollapsed ? (
                            <ChevronDown size={18} aria-hidden />
                          ) : (
                            <ChevronUp size={18} aria-hidden />
                          )}
                        </button>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-[var(--amber)]">
                        <CalendarClock size={15} aria-hidden />
                        {stageTimeLabel(phase, selectedFlight, plan)}
                        {complete && (
                          <span className="text-[var(--green)]">・{meta.doneText}</span>
                        )}
                      </p>

                      {!isCollapsed && (
                        <div className="mt-3">
                          {phase === "planning" && (
                            <PlanningExtras
                              settings={settings}
                              flights={flights}
                              selectedFlight={selectedFlight}
                              confirmDeleteFlightId={confirmDeleteFlightId}
                              onSelect={(id) => {
                                setSelectedFlightId(id);
                                setViewOverride(null);
                              }}
                              onAdd={() =>
                                setFlightForm({ open: true, initial: null })
                              }
                              onEdit={(flight) =>
                                setFlightForm({ open: true, initial: flight })
                              }
                              onAskDelete={setConfirmDeleteFlightId}
                              onDelete={(id) => deleteFlight.mutate(id)}
                            />
                          )}

                          {phase === "morning" && airFleet && <FratCard />}

                          {groups.map((group, groupIndex) => (
                            <div key={`${group.label}-${groupIndex}`} className="mt-4">
                              {group.label && (
                                <h3 className="mb-2 px-1 font-mono text-xs font-semibold tracking-widest text-[var(--dim)]">
                                  {group.label}
                                </h3>
                              )}
                              <ul className="overflow-hidden rounded-[var(--radius)] bg-[var(--surface)]">
                                {group.items.map((item, index) => (
                                  <li
                                    key={item.id}
                                    className={
                                      index > 0
                                        ? "border-t border-[var(--border)]"
                                        : ""
                                    }
                                  >
                                    <div
                                      className={`flex items-stretch ${
                                        item.indent ? "pl-8" : ""
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        aria-pressed={item.checked}
                                        aria-label={`${item.title}${
                                          item.checked
                                            ? "（已完成，點按取消）"
                                            : "（點按標記完成）"
                                        }`}
                                        disabled={editMode}
                                        onClick={() =>
                                          toggle.mutate({
                                            id: item.id,
                                            checked: !item.checked,
                                          })
                                        }
                                        className="flex min-h-14 flex-1 items-center gap-3 px-4 py-3 text-left disabled:cursor-default"
                                      >
                                        <span
                                          aria-hidden
                                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                                            item.checked
                                              ? "border-[var(--green)] bg-[var(--green)] text-white"
                                              : "border-[var(--dim)] text-transparent"
                                          }`}
                                        >
                                          <Check size={18} strokeWidth={3} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                          <span
                                            className={`block text-base font-medium leading-snug ${
                                              item.checked
                                                ? "text-[var(--dim)] line-through"
                                                : ""
                                            }`}
                                          >
                                            {item.title}
                                            {item.appliesTo !== "all" && (
                                              <span className="ml-2 rounded-full bg-[var(--amber-soft)] px-2 py-0.5 align-middle font-mono text-xs font-semibold text-[var(--amber)]">
                                                {APPLIES_LABELS[item.appliesTo]}
                                              </span>
                                            )}
                                          </span>
                                          {(item.detail || item.checkedAt) && (
                                            <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">
                                              {item.detail}
                                              {item.checked && item.checkedAt
                                                ? `${
                                                    item.detail ? "・" : ""
                                                  }${fmtTime(
                                                    new Date(item.checkedAt),
                                                  )} 已確認`
                                                : ""}
                                            </span>
                                          )}
                                        </span>
                                      </button>
                                      {editMode && (
                                        <span className="flex items-center gap-0.5 pr-2">
                                          <IconButton
                                            label={`把「${item.title}」往上移`}
                                            onClick={() =>
                                              moveItem.mutate({
                                                id: item.id,
                                                direction: "up",
                                              })
                                            }
                                          >
                                            <ChevronUp size={18} aria-hidden />
                                          </IconButton>
                                          <IconButton
                                            label={`把「${item.title}」往下移`}
                                            onClick={() =>
                                              moveItem.mutate({
                                                id: item.id,
                                                direction: "down",
                                              })
                                            }
                                          >
                                            <ChevronDown size={18} aria-hidden />
                                          </IconButton>
                                          <IconButton
                                            label={`編輯「${item.title}」`}
                                            onClick={() => setEditingItem(item)}
                                          >
                                            <Pencil size={17} aria-hidden />
                                          </IconButton>
                                          <IconButton
                                            label={`刪除「${item.title}」`}
                                            danger
                                            onClick={() => deleteItem.mutate(item.id)}
                                          >
                                            <Trash2 size={17} aria-hidden />
                                          </IconButton>
                                        </span>
                                      )}
                                    </div>
                                    {editingItem?.id === item.id && (
                                      <ItemForm
                                        key={item.id}
                                        mode="edit"
                                        initial={item}
                                        groupNames={groupNames}
                                        onCancel={() => setEditingItem(null)}
                                        onSaved={(message) => {
                                          setEditingItem(null);
                                          setNotice(message);
                                        }}
                                        onError={() =>
                                          setNotice("儲存失敗，請再試一次。")
                                        }
                                      />
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}

                          {phase === "startup" && (
                            <InoperativeFlowchart
                              flightRules={effectiveRules}
                              isNight={effectiveNight}
                              airFleet={airFleet}
                            />
                          )}

                          {addingPhase === phase ? (
                            <ItemForm
                              mode="add"
                              initialPhase={phase}
                              groupNames={groupNames}
                              onCancel={() => setAddingPhase(null)}
                              onSaved={(message) => {
                                setAddingPhase(null);
                                setNotice(message);
                              }}
                              onError={() => setNotice("新增失敗，請再試一次。")}
                            />
                          ) : (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setAddingPhase(phase)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 py-2 text-sm font-medium text-[var(--dim)]"
                              >
                                <Plus size={15} aria-hidden />
                                在「{meta.label}」新增項目
                              </button>
                              {stats.done > 0 &&
                                (confirmResetPhase === phase ? (
                                  <span className="inline-flex items-center gap-2 rounded-full bg-[var(--amber-soft)] px-3 py-1.5 text-sm">
                                    確定重置此階段？
                                    <button
                                      type="button"
                                      disabled={resetPhase.isPending}
                                      onClick={() => resetPhase.mutate(phase)}
                                      className="font-semibold text-[var(--danger)]"
                                    >
                                      確定
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmResetPhase(null)}
                                      className="font-medium"
                                    >
                                      取消
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmResetPhase(phase)}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 py-2 text-sm font-medium text-[var(--dim)]"
                                  >
                                    <RotateCcw size={15} aria-hidden />
                                    重置此階段
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      )}

                      {phase === "runup" && selectedFlight && plan && (
                        <LegEvents
                          flight={selectedFlight}
                          plan={plan}
                          settings={settings}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Reset all */}
            <section aria-label="重置清單" className="mt-10">
              {confirmResetAll ? (
                <div className="rounded-[var(--radius)] bg-[var(--amber-soft)] p-4">
                  <p className="font-medium">
                    {overallPercent === 100
                      ? "時間軸全部完成了。記錄這次檢查並重置，開始下一次飛行？"
                      : "還有項目沒勾完。確定要全部重置，開始下一次飛行嗎？"}
                  </p>
                  <div className="mt-3 flex gap-3">
                    <button
                      type="button"
                      disabled={resetAll.isPending}
                      onClick={() => resetAll.mutate()}
                      className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-60"
                    >
                      確定重置
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="rounded-full bg-[var(--surface)] px-5 py-2.5 font-medium"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)]"
                >
                  <PlaneTakeoff size={17} aria-hidden />
                  開始下一次飛行（重置清單）
                </button>
              )}
            </section>

            {data.runs.length > 0 && (
              <section aria-label="完成紀錄" className="mt-10">
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--dim)]">
                  <ListChecks size={18} aria-hidden />
                  完成紀錄
                </h2>
                <ul className="mt-2 divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4">
                  {data.runs.map((run) => (
                    <li
                      key={run.id}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <span>
                        {new Intl.DateTimeFormat("zh-TW", {
                          year: "numeric",
                          month: "numeric",
                          day: "numeric",
                          weekday: "short",
                        }).format(new Date(run.completedAt))}
                      </span>
                      <span className="font-mono text-[var(--dim)]">
                        {run.totalItems} 項全數確認
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>

      {settingsOpen && (
        <SettingsPanel
          onClose={() => setSettingsOpen(false)}
          onNotice={(message) => {
            setSettingsOpen(false);
            setNotice(message);
          }}
        />
      )}

      {flightForm.open && (
        <FlightForm
          initial={flightForm.initial}
          onClose={() => setFlightForm({ open: false, initial: null })}
          onSaved={(message, id) => {
            setFlightForm({ open: false, initial: null });
            if (id !== null) setSelectedFlightId(id);
            setViewOverride(null);
            setNotice(message);
          }}
        />
      )}
    </div>
  );
}

function FlightHero({
  flight,
  settings,
  plan,
  overallPercent,
  overallDone,
  overallTotal,
  onAdd,
  onEdit,
}: {
  flight: FlightRecord | null;
  settings: Settings;
  plan: FlightPlan | null;
  overallPercent: number;
  overallDone: number;
  overallTotal: number;
  onAdd: () => void;
  onEdit: () => void;
}) {
  if (!flight || !plan) {
    return (
      <section aria-label="新增飛行" className="pt-5">
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-5">
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
                FLIGHT PLANNING
              </p>
              <h1 className="mt-1 text-2xl font-bold leading-tight">
                規劃下一次飛行
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                新增飛行：選起訖機場（預設 {settings.defaultAirport}）、途經機場與租賃時段，自動算出每一腿時間、幾點起床、幾點出門，並把時間標上時間軸。起床、車程等預設值在右上角「設定」修改。
              </p>
            </div>
            <ProgressRing percent={overallPercent} />
          </div>
          <button
            type="button"
            onClick={onAdd}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3.5 font-semibold text-[var(--on-accent)]"
          >
            <Plus size={19} aria-hidden />
            新增飛行
          </button>
          <p className="mt-2 text-center text-sm text-[var(--dim)]">
            清單完成 {overallDone}/{overallTotal} 項
          </p>
        </div>
      </section>
    );
  }

  const rentalStart = new Date(flight.rentalStart);
  const minimums = WEATHER_MINIMUMS[flight.flightType];
  const numbers = resolveNumbers(flight, settings);
  const airFleet = settings.airFleetPreset;
  const isLocal =
    flight.flightType === "dual_local" || flight.flightType === "solo_local";
  return (
    <section aria-label="下一次飛行" className="pt-5">
      <div className="rounded-[var(--radius)] bg-[var(--surface)] p-5">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
              {fmtDate(rentalStart)}・{FLIGHT_TYPE_LABELS[flight.flightType]}・
              {flight.flightRules} {flight.isNight ? "夜間" : "日間"}
            </p>
            <h1 className="mt-1 break-words font-mono text-2xl font-bold leading-tight">
              {routeLabel(flight)}
            </h1>
            <p className="mt-1 text-sm text-[var(--dim)]">
              租賃 {fmtTime(rentalStart)}–{fmtTime(plan.rentalEnd)}・
              {countdownText(rentalStart, new Date())}
              {flight.notes ? `・${flight.notes}` : ""}
            </p>
          </div>
          <ProgressRing percent={overallPercent} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { icon: BedDouble, label: "起床", time: plan.wake },
            { icon: Car, label: "出門", time: plan.leaveHome },
            { icon: CalendarClock, label: "抵達機場", time: plan.arriveAirport },
            { icon: PlaneTakeoff, label: "預計起飛", time: plan.takeoff },
          ].map((entry) => (
            <div
              key={entry.label}
              className="rounded-lg bg-[var(--surface-alt)] px-2 py-3 text-center"
            >
              <p className="flex items-center justify-center gap-1 text-xs font-medium text-[var(--dim)]">
                <entry.icon size={14} aria-hidden />
                {entry.label}
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold">
                {fmtTime(entry.time)}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-[var(--dim)]">
          車程 {fmtDuration(plan.driveMinutes)}
          {plan.driveIsAuto
            ? `（自動：${settings.homeLabel}出發，${settings.driveCutoff} 前 ${fmtDuration(settings.driveEarlyMinutes)}，之後 ${fmtDuration(settings.driveLateMinutes)}）`
            : ""}
          ，起床到出門 {fmtDuration(numbers.wakeBufferMinutes)}，抵達後{" "}
          {numbers.prepMinutes} 分鐘升空。清單完成 {overallDone}/{overallTotal} 項。
        </p>

        <div
          role="status"
          className={`mt-3 rounded-lg p-3 text-sm font-medium ${
            plan.bufferMinutes < 0
              ? "bg-[var(--amber-soft)] text-[var(--danger)]"
              : plan.bufferMinutes < 30
                ? "bg-[var(--amber-soft)]"
                : "bg-[var(--green-soft)]"
          }`}
        >
          {plan.bufferMinutes < 0 ? (
            <span className="flex items-start gap-2">
              <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
              預計 {fmtTime(plan.parked)} 停妥，超出租賃結束{" "}
              {fmtDuration(-plan.bufferMinutes)}，請調整停留時間或租賃時段。
            </span>
          ) : (
            <>
              預計 {fmtTime(plan.parked)} 停妥，距租賃結束還有{" "}
              {fmtDuration(plan.bufferMinutes)} 緩衝。
            </>
          )}
        </div>

        <div className="mt-3 flex items-start gap-2 text-sm leading-relaxed">
          <CloudSun size={17} aria-hidden className="mt-0.5 shrink-0 text-[var(--amber)]" />
          {airFleet ? (
            <p>
              <span className="font-semibold">Air Fleet weather minimums：</span>
              Ceiling {minimums.ceiling}；Visibility {minimums.visibility}；Winds{" "}
              {minimums.winds}（全航線、全時段）。
            </p>
          ) : (
            <p>天氣請對照你的個人最低標準與租機公司規定（全航線、全時段）。</p>
          )}
        </div>
        {airFleet && isLocal && flight.startAirport.toUpperCase() === "KCDW" && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            Caldwell 練習區：40.90–41.40N、74.00–74.90W；避開 R-5206、NY Class
            B 與所有 Class D。
          </p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onAdd}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)]"
          >
            <Plus size={18} aria-hidden />
            新增飛行
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="flex items-center justify-center gap-2 rounded-full bg-[var(--surface-alt)] px-5 py-3 font-medium"
          >
            <Pencil size={16} aria-hidden />
            編輯此飛行
          </button>
        </div>
      </div>
    </section>
  );
}

function PlanningExtras({
  settings,
  flights,
  selectedFlight,
  confirmDeleteFlightId,
  onSelect,
  onAdd,
  onEdit,
  onAskDelete,
  onDelete,
}: {
  settings: Settings;
  flights: FlightRecord[];
  selectedFlight: FlightRecord | null;
  confirmDeleteFlightId: number | null;
  onSelect: (id: number) => void;
  onAdd: () => void;
  onEdit: (flight: FlightRecord) => void;
  onAskDelete: (id: number | null) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div>
      {flights.length === 0 ? (
        <p className="rounded-[var(--radius)] bg-[var(--surface)] px-4 py-5 text-sm leading-relaxed text-[var(--dim)]">
          還沒有飛行計畫。新增飛行後，起床、出門、租賃、各腿起降與停妥時間會標在時間軸各階段。
        </p>
      ) : (
        <ul className="space-y-2">
          {flights.map((flight) => {
            const flightPlan = planFlight(flight, settings);
            const selected = selectedFlight?.id === flight.id;
            const start = new Date(flight.rentalStart);
            return (
              <li
                key={flight.id}
                className={`rounded-[var(--radius)] bg-[var(--surface)] p-3 ${
                  selected ? "outline-2 outline-[var(--amber)]" : ""
                }`}
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`選擇飛行 ${routeLabel(flight)} ${fmtDate(start)}`}
                    onClick={() => onSelect(flight.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block break-words font-mono font-bold">
                      {routeLabel(flight)}
                    </span>
                    <span className="mt-0.5 block text-sm text-[var(--dim)]">
                      {fmtDate(start)} 租賃 {fmtTime(start)}–
                      {fmtTime(flightPlan.rentalEnd)}・
                      {FLIGHT_TYPE_LABELS[flight.flightType]}・{flight.flightRules}{" "}
                      {flight.isNight ? "夜間" : "日間"}
                    </span>
                    <span className="mt-0.5 block text-sm text-[var(--dim)]">
                      起床 {fmtTime(flightPlan.wake)}・出門{" "}
                      {fmtTime(flightPlan.leaveHome)}・預計停妥{" "}
                      {fmtTime(flightPlan.parked)}
                      {flightPlan.bufferMinutes < 0
                        ? `（超出租賃 ${fmtDuration(-flightPlan.bufferMinutes)}）`
                        : `（緩衝 ${fmtDuration(flightPlan.bufferMinutes)}）`}
                    </span>
                  </button>
                  <IconButton
                    label={`編輯飛行 ${routeLabel(flight)}`}
                    onClick={() => onEdit(flight)}
                  >
                    <Pencil size={17} aria-hidden />
                  </IconButton>
                  <IconButton
                    label={`刪除飛行 ${routeLabel(flight)}`}
                    danger
                    onClick={() => onAskDelete(flight.id)}
                  >
                    <Trash2 size={17} aria-hidden />
                  </IconButton>
                </div>
                {confirmDeleteFlightId === flight.id && (
                  <div className="mt-2 flex items-center gap-3 rounded-lg bg-[var(--amber-soft)] px-3 py-2 text-sm">
                    <span className="font-medium">確定刪除這趟飛行計畫？</span>
                    <button
                      type="button"
                      onClick={() => onDelete(flight.id)}
                      className="font-semibold text-[var(--danger)]"
                    >
                      確定刪除
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskDelete(null)}
                      className="font-medium"
                    >
                      取消
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] py-3 font-semibold text-[var(--dim)]"
      >
        <Plus size={18} aria-hidden />
        新增飛行
      </button>
    </div>
  );
}

function LegEvents({
  flight,
  plan,
  settings,
}: {
  flight: FlightRecord;
  plan: FlightPlan;
  settings: Settings;
}) {
  const numbers = resolveNumbers(flight, settings);
  return (
    <div className="mt-6 space-y-4" aria-label="飛行各腿時間">
      {plan.legs.map((leg, index) => (
        <div key={index} className="relative">
          <span
            aria-hidden
            className="absolute -left-12 top-0 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--amber)]"
          >
            <Plane size={18} />
          </span>
          <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
            LEG {index + 1}
          </p>
          <h3 className="mt-0.5 font-mono text-base font-bold">
            {leg.from} → {leg.to}
          </h3>
          <p className="mt-1 text-sm leading-relaxed">
            <span className="font-mono font-semibold">{fmtTime(leg.depart)}</span>{" "}
            起飛・
            <span className="font-mono font-semibold">{fmtTime(leg.arrive)}</span>{" "}
            {leg.isFinal ? "停妥" : "抵達停妥"}・約 {fmtDuration(leg.minutes)}
            {leg.distanceNm !== null ? `・${Math.round(leg.distanceNm)} nm` : ""}
            {leg.isLocal ? "・本地飛行" : ""}
          </p>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            {leg.estimatedMinutes !== null && leg.override === null
              ? `TAS ${numbers.cruiseSpeedKt} kt 估算${
                  leg.isFinal
                    ? `，含最後報告點至停妥 ${numbers.finalParkMinutes} 分鐘`
                    : "，含爬升／下降／進場預留 10 分鐘"
                }・`
              : leg.override !== null
                ? "手動調整時間・"
                : ""}
            {fuelNote(flight, leg.minutes, settings.airFleetPreset)}
          </p>
          {!leg.isFinal && flight.stops[index] && (
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              在 {leg.to} 停留 {fmtDuration(flight.stops[index].groundMinutes)}
              （含再次起動滑行），
              {fmtTime(new Date(leg.arrive.getTime() + flight.stops[index].groundMinutes * 60000))}{" "}
              再次起飛；最晚 {fmtTime(leg.latestDepart)} 前從 {leg.from}{" "}
              起飛才趕得上租賃結束。
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function ProgressRing({ percent }: { percent: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const filled = (percent / 100) * circumference;
  const done = percent === 100;
  return (
    <div
      className="relative h-20 w-20 shrink-0"
      role="img"
      aria-label={`清單完成 ${percent}%`}
    >
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke="var(--surface-alt)"
          strokeWidth="9"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={done ? "var(--green)" : "var(--amber)"}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-lg font-bold">
        {percent}%
      </span>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
        danger ? "text-[var(--danger)]" : "text-[var(--dim)]"
      }`}
    >
      {children}
    </button>
  );
}

function ItemForm({
  mode,
  initial,
  initialPhase,
  groupNames,
  onCancel,
  onSaved,
  onError,
}: {
  mode: "add" | "edit";
  initial?: Item;
  initialPhase?: Phase;
  groupNames: string[];
  onCancel: () => void;
  onSaved: (message: string) => void;
  onError: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [detail, setDetail] = useState(initial?.detail ?? "");
  const [groupLabel, setGroupLabel] = useState(initial?.groupLabel ?? "");
  const [phase, setPhase] = useState<Phase>(
    initial?.phase ?? initialPhase ?? "planning",
  );
  const [appliesTo, setAppliesTo] = useState<AppliesTo>(initial?.appliesTo ?? "all");
  const [error, setError] = useState("");

  const save = {
    isPending: false,
    mutate: () => {
      try {
        const payload = {
          phase,
          title: title.trim(),
          detail: detail.trim(),
          groupLabel: groupLabel.trim(),
          appliesTo,
        };
        if (mode === "edit" && initial) store.updateItem({ id: initial.id, ...payload });
        else store.addItem(payload);
        onSaved(
          mode === "edit"
            ? "項目已更新。"
            : `已加入「${PHASE_META[phase].label}」階段。`,
        );
      } catch {
        onError();
      }
    },
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("請輸入項目名稱。");
      return;
    }
    save.mutate();
  };

  const idPrefix = mode === "edit" ? `edit-${initial?.id ?? 0}` : `add-${phase}`;

  return (
    <form
      onSubmit={submit}
      className={`rounded-[var(--radius)] bg-[var(--surface)] p-4 ${
        mode === "add" ? "mt-3 border border-[var(--border)]" : "mx-3 mb-3 bg-[var(--bg)]"
      }`}
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-bold">
          <ClipboardCheck size={18} aria-hidden />
          {mode === "edit" ? "編輯項目" : "新增項目"}
        </h3>
        <button
          type="button"
          aria-label="取消"
          onClick={onCancel}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)]"
        >
          <X size={18} aria-hidden />
        </button>
      </div>

      <label htmlFor={`${idPrefix}-title`} className="mt-3 block text-sm font-semibold">
        項目名稱
      </label>
      <input
        id={`${idPrefix}-title`}
        maxLength={120}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="例如：Sunglasses"
        className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
      />
      {error && <p className="mt-1.5 text-sm text-[var(--danger)]">{error}</p>}

      <label htmlFor={`${idPrefix}-detail`} className="mt-3 block text-sm font-semibold">
        備註（可留空）
      </label>
      <textarea
        id={`${idPrefix}-detail`}
        maxLength={500}
        value={detail}
        onChange={(event) => setDetail(event.target.value)}
        placeholder="例如：充飽電、放進飛行包"
        rows={3}
        className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
      />

      <label htmlFor={`${idPrefix}-group`} className="mt-3 block text-sm font-semibold">
        分組（可留空）
      </label>
      <input
        id={`${idPrefix}-group`}
        maxLength={40}
        value={groupLabel}
        onChange={(event) => setGroupLabel(event.target.value)}
        placeholder="例如：GoPro、IMSAFE"
        list={`${idPrefix}-groups`}
        className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
      />
      <datalist id={`${idPrefix}-groups`}>
        {groupNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <span className="mt-3 block text-sm font-semibold">放在哪個階段</span>
      <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface-alt)] p-1">
        {PHASE_ORDER.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={phase === p}
            onClick={() => setPhase(p)}
            className={`rounded-md px-1 py-2 text-sm font-medium ${
              phase === p ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"
            }`}
          >
            {PHASE_META[p].label}
          </button>
        ))}
      </div>

      <span className="mt-3 block text-sm font-semibold">適用於</span>
      <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-[var(--surface-alt)] p-1">
        {(Object.keys(APPLIES_LABELS) as AppliesTo[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={appliesTo === value}
            onClick={() => setAppliesTo(value)}
            className={`rounded-md px-1 py-2 text-sm font-medium ${
              appliesTo === value
                ? "bg-[var(--surface)] shadow-sm"
                : "text-[var(--dim)]"
            }`}
          >
            {APPLIES_LABELS[value]}
          </button>
        ))}
      </div>

      <div className="mt-4 flex gap-3">
        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-60"
        >
          {mode === "edit" ? "儲存" : "加入清單"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 font-medium"
        >
          取消
        </button>
      </div>
    </form>
  );
}


const FRAT_URL = "https://frat.airfleettraining.com/";

function FratCard() {
  return (
    <div className="mt-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <h3 className="flex items-center gap-2 font-bold">
        <ClipboardCheck size={18} aria-hidden />
        Air Fleet FRAT 風險評估
      </h3>
      <p className="mt-1 break-all text-sm text-[var(--dim)]">{FRAT_URL}</p>
      <a
        href={FRAT_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[var(--surface-alt)] px-4 py-3 font-semibold"
      >
        <ExternalLink size={17} aria-hidden />
        在瀏覽器開啟 FRAT
      </a>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
        Air Fleet Training Systems（KCDW）出租飛行前填寫。不是在 Air Fleet 租機可在「設定」關閉 Air Fleet 規則。
      </p>
    </div>
  );
}
