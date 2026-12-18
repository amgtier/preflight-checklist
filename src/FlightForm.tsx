import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { store, useStore } from "./store";
import {
  FLIGHT_TYPE_LABELS,
  WEATHER_MINIMUMS,
  airportLabel,
  airportName,
  fuelNote,
  planFlight,
  resolveNumbers,
  searchAirports,
  type FlightLike,
  type FlightRecord,
  type FlightRules,
  type FlightType,
} from "./flightPlan";

const numberInput = (min: number, max: number) => ({
  type: "number" as const,
  inputMode: "numeric" as const,
  min,
  max,
});

export function fmtTime(date: Date): string {
  return new Intl.DateTimeFormat("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function fmtDate(date: Date): string {
  return new Intl.DateTimeFormat("zh-TW", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function fmtDuration(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  if (abs < 60) return `${abs} 分鐘`;
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `${hours} 小時` : `${hours} 小時 ${mins} 分`;
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type StopDraft = { key: number; code: string; groundMinutes: string };

export function FlightForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: FlightRecord | null;
  onClose: () => void;
  onSaved: (message: string, id: number | null) => void;
}) {
  const { settings } = useStore();
  const keyCounter = useRef(100);
  const nextKey = () => keyCounter.current++;

  const defaults = useMemo(() => {
    if (initial) return initial;
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start.getTime() + 4 * 3600000);
    const base: FlightRecord = {
      id: 0,
      flightType: "dual_local",
      flightRules: "VFR",
      isNight: false,
      startAirport: settings.defaultAirport,
      stops: [],
      legOverrides: [null],
      rentalStart: start.toISOString(),
      rentalEnd: end.toISOString(),
      cruiseSpeedKt: null,
      prepMinutes: null,
      finalParkMinutes: null,
      driveMinutes: null,
      wakeBufferMinutes: null,
      notes: "",
    };
    return base;
    // Defaults are captured once when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  const optional = (value: number | null) => (value === null ? "" : String(value));

  const [flightType, setFlightType] = useState<FlightType>(defaults.flightType);
  const [flightRules, setFlightRules] = useState<FlightRules>(defaults.flightRules);
  const [isNight, setIsNight] = useState(defaults.isNight);
  const [startAirport, setStartAirport] = useState(defaults.startAirport);
  const [stops, setStops] = useState<StopDraft[]>(() =>
    defaults.stops.map((stop, i) => ({
      key: i + 1,
      code: stop.code,
      groundMinutes: String(stop.groundMinutes),
    })),
  );
  const [legOverrides, setLegOverrides] = useState<string[]>(() =>
    Array.from({ length: defaults.stops.length + 1 }, (_, i) => {
      const value = defaults.legOverrides[i];
      return value === null || value === undefined ? "" : String(value);
    }),
  );
  const [rentalStart, setRentalStart] = useState(() =>
    toLocalInputValue(new Date(defaults.rentalStart)),
  );
  const [rentalEnd, setRentalEnd] = useState(() =>
    toLocalInputValue(new Date(defaults.rentalEnd)),
  );
  const [cruiseSpeedKt, setCruiseSpeedKt] = useState(optional(defaults.cruiseSpeedKt));
  const [prepMinutes, setPrepMinutes] = useState(optional(defaults.prepMinutes));
  const [finalParkMinutes, setFinalParkMinutes] = useState(
    optional(defaults.finalParkMinutes),
  );
  const [driveAuto, setDriveAuto] = useState(defaults.driveMinutes === null);
  const [driveMinutes, setDriveMinutes] = useState(
    defaults.driveMinutes === null
      ? String(settings.driveEarlyMinutes)
      : String(defaults.driveMinutes),
  );
  const [wakeBufferMinutes, setWakeBufferMinutes] = useState(
    optional(defaults.wakeBufferMinutes),
  );
  const [notes, setNotes] = useState(defaults.notes);
  const [error, setError] = useState("");

  const num = (value: string, fallback: number) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  /** Empty → null (follow 設定). */
  const opt = (value: string, min: number): number | null => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? Math.max(min, parsed) : null;
  };

  const draft: FlightLike = {
    flightType,
    flightRules,
    isNight,
    startAirport: startAirport.trim().toUpperCase() || settings.defaultAirport,
    stops: stops.map((stop) => ({
      code: stop.code.trim().toUpperCase(),
      groundMinutes: Math.max(0, num(stop.groundMinutes, 60)),
    })),
    legOverrides: legOverrides.map((value) =>
      value.trim() === "" ? null : num(value, 60),
    ),
    rentalStart: rentalStart
      ? new Date(rentalStart).toISOString()
      : new Date().toISOString(),
    rentalEnd: rentalEnd ? new Date(rentalEnd).toISOString() : new Date().toISOString(),
    cruiseSpeedKt: opt(cruiseSpeedKt, 30),
    prepMinutes: opt(prepMinutes, 0),
    finalParkMinutes: opt(finalParkMinutes, 0),
    driveMinutes: driveAuto ? null : Math.max(0, num(driveMinutes, settings.driveEarlyMinutes)),
    wakeBufferMinutes: opt(wakeBufferMinutes, 0),
  };
  const plan = planFlight(draft, settings);
  const resolved = resolveNumbers(draft, settings);
  const airFleet = settings.airFleetPreset;
  const minimums = WEATHER_MINIMUMS[flightType];
  const rentalValid =
    rentalStart !== "" &&
    rentalEnd !== "" &&
    new Date(rentalEnd).getTime() > new Date(rentalStart).getTime();

  const [saving, setSaving] = useState(false);
  const save = () => {
    setSaving(true);
    try {
      const payload = { ...draft, notes: notes.trim() };
      let id: number;
      if (initial) {
        store.updateFlight(initial.id, payload);
        id = initial.id;
      } else {
        id = store.createFlight(payload);
      }
      onSaved(initial ? "飛行計畫已更新。" : "飛行已新增，時間軸已依計畫標上時間。", id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗，請再試一次。");
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const codePattern = /^[A-Z0-9]{3,4}$/;
    if (!codePattern.test(draft.startAirport)) {
      setError("起始機場代碼格式不正確（3–4 個英數字）。");
      return;
    }
    const badStop = draft.stops.find((stop) => !codePattern.test(stop.code));
    if (badStop) {
      setError("途經機場代碼格式不正確（3–4 個英數字），或移除該停留點。");
      return;
    }
    if (!rentalValid) {
      setError("租賃結束時間必須晚於開始時間。");
      return;
    }
    if (plan.hasUnknownLeg) {
      setError(
        "有機場不在內建資料庫內（美東約 350 nm 範圍），無法估算該腿時間，請在該腿填入手動分鐘數。",
      );
      return;
    }
    setError("");
    save();
  };

  const addStop = () => {
    // A route with stops is a cross-country; switch local → XC automatically.
    if (stops.length === 0) {
      setFlightType((type) =>
        type === "dual_local" ? "dual_xc" : type === "solo_local" ? "solo_xc" : type,
      );
    }
    setStops((prev) => [...prev, { key: nextKey(), code: "", groundMinutes: "60" }]);
    setLegOverrides((prev) => [...prev, ""]);
  };
  const removeStop = (index: number) => {
    if (stops.length === 1) {
      setFlightType((type) =>
        type === "dual_xc" ? "dual_local" : type === "solo_xc" ? "solo_local" : type,
      );
    }
    setStops((prev) => prev.filter((_, i) => i !== index));
    setLegOverrides((prev) => prev.filter((_, i) => i !== index + 1));
  };
  const moveStop = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= stops.length) return;
    setStops((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
    setLegOverrides((prev) => {
      const next = [...prev];
      const a = next[index] ?? "";
      next[index] = next[index + 1] ?? "";
      next[index + 1] = a;
      return next;
    });
  };

  const routeCodes = [
    draft.startAirport,
    ...draft.stops.map((stop) => stop.code || "？"),
    draft.startAirport,
  ];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)]"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? "編輯飛行" : "新增飛行"}
    >
      <form onSubmit={submit} className="mx-auto w-full max-w-2xl px-4 pb-24 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">{initial ? "編輯飛行" : "新增飛行"}</h2>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          從起始機場出發、經途經機場再回到起始機場。輸入機場與租賃時段，下方即時算出起床、出門與每一腿的時間。
        </p>

        {/* Flight type / rules */}
        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">
            飛行類型{airFleet ? "（決定 Air Fleet 天氣標準）" : ""}
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-[var(--radius)] bg-[var(--surface-alt)] p-1">
            {(Object.keys(FLIGHT_TYPE_LABELS) as FlightType[]).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={flightType === type}
                onClick={() => setFlightType(type)}
                className={`rounded-[calc(var(--radius)-4px)] px-2 py-2.5 text-sm font-semibold ${
                  flightType === type
                    ? "bg-[var(--surface)] shadow-sm"
                    : "text-[var(--dim)]"
                }`}
              >
                {FLIGHT_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="grid grid-cols-2 gap-1 rounded-[var(--radius)] bg-[var(--surface-alt)] p-1" role="group" aria-label="VFR 或 IFR">
              {(["VFR", "IFR"] as FlightRules[]).map((rules) => (
                <button
                  key={rules}
                  type="button"
                  aria-pressed={flightRules === rules}
                  onClick={() => setFlightRules(rules)}
                  className={`rounded-[calc(var(--radius)-4px)] py-2.5 font-semibold ${
                    flightRules === rules
                      ? "bg-[var(--surface)] shadow-sm"
                      : "text-[var(--dim)]"
                  }`}
                >
                  {rules}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-[var(--radius)] bg-[var(--surface-alt)] p-1" role="group" aria-label="日間或夜間">
              {[
                { label: "日間", value: false },
                { label: "夜間", value: true },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={isNight === option.value}
                  onClick={() => setIsNight(option.value)}
                  className={`rounded-[calc(var(--radius)-4px)] py-2.5 font-semibold ${
                    isNight === option.value
                      ? "bg-[var(--surface)] shadow-sm"
                      : "text-[var(--dim)]"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          {airFleet ? (
            <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm leading-relaxed">
              <p className="font-semibold">
                Air Fleet weather minimums — {FLIGHT_TYPE_LABELS[flightType]}
              </p>
              <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
                <li>Ceiling：{minimums.ceiling}</li>
                <li>Visibility：{minimums.visibility}</li>
                <li>Winds：{minimums.winds}</li>
              </ul>
              <p className="mt-1 text-[var(--dim)]">全航線、全時段都要符合。</p>
            </div>
          ) : (
            <p className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--dim)]">
              天氣標準請依你的個人最低標準與租機公司規定（全航線、全時段都要符合）。
            </p>
          )}
        </fieldset>

        {/* Route */}
        <fieldset className="mt-7">
          <legend className="text-sm font-semibold">航線</legend>
          <div className="mt-2 space-y-3">
            <AirportPicker
              label="起始機場（起訖相同）"
              value={startAirport}
              onChange={setStartAirport}
            />
            {stops.map((stop, index) => (
              <div
                key={stop.key}
                className="rounded-[var(--radius)] bg-[var(--surface)] p-3"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <AirportPicker
                      label={`途經機場 ${index + 1}`}
                      value={stop.code}
                      onChange={(code) =>
                        setStops((prev) =>
                          prev.map((s, i) => (i === index ? { ...s, code } : s)),
                        )
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1 pt-6">
                    <button
                      type="button"
                      aria-label={`把途經機場 ${index + 1} 往上移`}
                      onClick={() => moveStop(index, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
                    >
                      <ChevronUp size={16} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`把途經機場 ${index + 1} 往下移`}
                      onClick={() => moveStop(index, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
                    >
                      <ChevronDown size={16} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`移除途經機場 ${index + 1}`}
                      onClick={() => removeStop(index)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--danger)]"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                </div>
                <label
                  htmlFor={`ground-${stop.key}`}
                  className="mt-2 block text-sm font-medium"
                >
                  在此停留（分鐘，含再次起動滑行）
                </label>
                <input
                  id={`ground-${stop.key}`}
                  {...numberInput(0, 720)}
                  value={stop.groundMinutes}
                  onChange={(event) =>
                    setStops((prev) =>
                      prev.map((s, i) =>
                        i === index ? { ...s, groundMinutes: event.target.value } : s,
                      ),
                    )
                  }
                  className="mt-1 w-32 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={addStop}
              className="flex w-full items-center justify-center gap-2 rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] py-3 font-semibold text-[var(--dim)]"
            >
              <Plus size={18} aria-hidden />
              新增途經機場
            </button>
            <p className="text-sm text-[var(--dim)]">
              {stops.length === 0
                ? `本地飛行：${draft.startAirport} 起飛後回到 ${draft.startAirport}，請在下方預覽填預計飛行分鐘數。`
                : `航線：${routeCodes.join(" → ")}`}
            </p>
          </div>
        </fieldset>

        {/* Rental window */}
        <fieldset className="mt-7">
          <legend className="text-sm font-semibold">飛機租賃時段</legend>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rental-start" className="text-sm font-medium">
                租賃開始（抵達機場）
              </label>
              <input
                id="rental-start"
                type="datetime-local"
                value={rentalStart}
                onChange={(event) => setRentalStart(event.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
              />
            </div>
            <div>
              <label htmlFor="rental-end" className="text-sm font-medium">
                租賃結束（飛機停妥歸還）
              </label>
              <input
                id="rental-end"
                type="datetime-local"
                value={rentalEnd}
                onChange={(event) => setRentalEnd(event.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
              />
              <div className="mt-2 flex gap-2">
                {[
                  { label: "+30 分鐘", minutes: 30 },
                  { label: "+1 小時", minutes: 60 },
                ].map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => {
                      const base = rentalEnd ? new Date(rentalEnd) : new Date(rentalStart);
                      if (Number.isNaN(base.getTime())) return;
                      setRentalEnd(toLocalInputValue(new Date(base.getTime() + opt.minutes * 60000)));
                    }}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium active:opacity-70"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {!rentalValid && (
            <p className="mt-2 text-sm text-[var(--danger)]">
              租賃結束時間必須晚於開始時間。
            </p>
          )}
        </fieldset>

        {/* Assumptions */}
        <fieldset className="mt-7">
          <legend className="text-sm font-semibold">規劃假設（留空 = 用「設定」的預設值）</legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <NumberField
              id="cruise"
              label="巡航速度 TAS（kt）"
              fieldProps={numberInput(30, 250)}
              placeholder={String(settings.cruiseSpeedKt)}
              value={cruiseSpeedKt}
              onChange={setCruiseSpeedKt}
            />
            <NumberField
              id="prep"
              label="抵達至升空（分鐘）"
              fieldProps={numberInput(0, 180)}
              placeholder={String(settings.prepMinutes)}
              value={prepMinutes}
              onChange={setPrepMinutes}
            />
            <NumberField
              id="final-park"
              label="最後報告點至停妥（分鐘）"
              fieldProps={numberInput(0, 120)}
              placeholder={String(settings.finalParkMinutes)}
              value={finalParkMinutes}
              onChange={setFinalParkMinutes}
            />
            <NumberField
              id="wake-buffer"
              label="起床到出門（分鐘）"
              fieldProps={numberInput(0, 240)}
              placeholder={String(settings.wakeBufferMinutes)}
              value={wakeBufferMinutes}
              onChange={setWakeBufferMinutes}
            />
          </div>
          <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={driveAuto}
                onChange={(event) => setDriveAuto(event.target.checked)}
                className="h-5 w-5"
              />
              車程自動估算（{settings.homeLabel} → {draft.startAirport}：{settings.driveCutoff}{" "}
              前租賃 {fmtDuration(settings.driveEarlyMinutes)}，之後{" "}
              {fmtDuration(settings.driveLateMinutes)}）
            </label>
            {!driveAuto && (
              <div className="mt-2">
                <NumberField
                  id="drive"
                  label="車程（分鐘）"
                  fieldProps={numberInput(0, 300)}
                  value={driveMinutes}
                  onChange={setDriveMinutes}
                />
              </div>
            )}
          </div>
          <label htmlFor="flight-notes" className="mt-3 block text-sm font-medium">
            備註（可留空）
          </label>
          <input
            id="flight-notes"
            maxLength={200}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="例如：跟教官飛、午餐停某機場"
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
          />
        </fieldset>

        {/* Live preview */}
        <section
          aria-label="時間預覽"
          className="mt-7 rounded-[var(--radius)] bg-[var(--surface)] p-4"
        >
          <h3 className="font-bold">時間預覽</h3>
          <div className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              { label: "起床", time: plan.wake },
              { label: "出門", time: plan.leaveHome },
              { label: "抵達機場", time: plan.arriveAirport },
              { label: "預計起飛", time: plan.takeoff },
            ].map((entry) => (
              <div
                key={entry.label}
                className="rounded-lg bg-[var(--surface-alt)] px-2 py-3"
              >
                <p className="text-xs font-medium text-[var(--dim)]">{entry.label}</p>
                <p className="mt-0.5 font-mono text-xl font-bold">
                  {fmtTime(entry.time)}
                </p>
                <p className="text-xs text-[var(--dim)]">{fmtDate(entry.time)}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm text-[var(--dim)]">
            車程 {fmtDuration(plan.driveMinutes)}
            {plan.driveIsAuto ? "（自動估算）" : ""}，起床到出門{" "}
            {fmtDuration(resolved.wakeBufferMinutes)}，抵達後 {resolved.prepMinutes}{" "}
            分鐘升空。
          </p>

          <ol className="mt-4 space-y-3">
            {plan.legs.map((leg, index) => (
              <li key={index} className="rounded-lg bg-[var(--bg)] p-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                  <PlaneTakeoff size={16} aria-hidden />
                  <span className="font-mono">{fmtTime(leg.depart)}</span>
                  <span>
                    {leg.from} → {leg.to}
                  </span>
                  <PlaneLanding size={16} aria-hidden />
                  <span className="font-mono">{fmtTime(leg.arrive)}</span>
                  <span className="text-sm font-medium text-[var(--dim)]">
                    約 {fmtDuration(leg.minutes)}
                    {leg.distanceNm !== null
                      ? `・${Math.round(leg.distanceNm)} nm`
                      : leg.isLocal
                        ? "・本地飛行"
                        : "・距離未知"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {leg.isLocal
                    ? "本地飛行時間（起飛到停妥）"
                    : leg.estimatedMinutes !== null
                      ? `以 TAS ${resolved.cruiseSpeedKt} kt 估算${
                          leg.isFinal
                            ? `，含最後報告點至停妥 ${resolved.finalParkMinutes} 分鐘`
                            : "，含爬升／下降／進場預留 10 分鐘"
                        }`
                      : "機場不在資料庫內，請填手動分鐘數"}
                  {"・"}
                  {fuelNote(draft, leg.minutes, airFleet)}
                </p>
                <label
                  htmlFor={`leg-override-${index}`}
                  className="mt-2 block text-sm font-medium"
                >
                  {leg.isLocal
                    ? "預計飛行時間（分鐘）"
                    : `手動調整這腿分鐘數（留空用估算${
                        leg.estimatedMinutes !== null
                          ? ` ${leg.estimatedMinutes} 分鐘`
                          : ""
                      }）`}
                </label>
                <input
                  id={`leg-override-${index}`}
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={900}
                  value={legOverrides[index] ?? ""}
                  onChange={(event) =>
                    setLegOverrides((prev) =>
                      prev.map((v, i) => (i === index ? event.target.value : v)),
                    )
                  }
                  placeholder={
                    leg.estimatedMinutes !== null
                      ? String(leg.estimatedMinutes)
                      : leg.isLocal
                        ? "60"
                        : "必填"
                  }
                  className="mt-1 w-32 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                />
                {!leg.isFinal && draft.stops[index] && (
                  <p className="mt-2 text-sm text-[var(--dim)]">
                    在 {leg.to} 停留 {fmtDuration(draft.stops[index].groundMinutes)}
                    ，最晚 {fmtTime(leg.latestDepart)} 前要從 {leg.from} 起飛才趕得上租賃結束。
                  </p>
                )}
              </li>
            ))}
          </ol>

          <div
            className={`mt-4 rounded-lg p-3 text-sm font-medium ${
              plan.bufferMinutes < 0
                ? "bg-[var(--amber-soft)] text-[var(--danger)]"
                : plan.bufferMinutes < 30
                  ? "bg-[var(--amber-soft)]"
                  : "bg-[var(--green-soft)]"
            }`}
            role="status"
          >
            {plan.bufferMinutes < 0 ? (
              <span className="flex items-start gap-2">
                <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                預計 {fmtTime(plan.parked)} 停妥，超出租賃結束（
                {fmtTime(plan.rentalEnd)}）{fmtDuration(-plan.bufferMinutes)}
                。請縮短停留、減少途經機場，或延長租賃。
              </span>
            ) : (
              <>
                預計 {fmtTime(plan.parked)} 停妥，距租賃結束（{fmtTime(plan.rentalEnd)}
                ）還有 {fmtDuration(plan.bufferMinutes)} 緩衝。總飛行約{" "}
                {fmtDuration(plan.totalFlightMinutes)}，地面停留共{" "}
                {fmtDuration(plan.totalGroundMinutes)}。
              </>
            )}
          </div>
          {plan.hasUnknownLeg && (
            <p className="mt-2 flex items-start gap-2 text-sm text-[var(--danger)]">
              <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
              有機場不在資料庫內，該腿時間需手動填寫才能儲存。
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="mt-4 rounded-[var(--radius)] bg-[var(--amber-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]">
            {error}
          </p>
        )}

        <div className="fixed inset-x-0 bottom-0 bg-[var(--bg)]/95 pb-safe">
          <div className="mx-auto flex w-full max-w-2xl gap-3 px-4 py-3">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-full bg-[var(--accent)] px-5 py-3.5 font-semibold text-[var(--on-accent)] disabled:opacity-60"
            >
              {saving ? "儲存中…" : initial ? "儲存飛行計畫" : "新增飛行"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[var(--surface-alt)] px-5 py-3.5 font-medium"
            >
              取消
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function NumberField({
  id,
  label,
  fieldProps,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  label: string;
  fieldProps: Record<string, unknown>;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        {...fieldProps}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
      />
    </div>
  );
}

function AirportPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const suggestions = useMemo(() => searchAirports(query), [query]);
  const knownName = airportName(value);
  const inputId = useRef(
    `airport-${Math.random().toString(36).slice(2, 9)}`,
  ).current;

  return (
    <div className="relative">
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={inputId}
        value={query}
        autoCapitalize="characters"
        autoComplete="off"
        placeholder="輸入代碼或城市，如 KMSV、Oxford"
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(event) => {
          const text = event.target.value.toUpperCase();
          setQuery(text);
          setOpen(true);
          if (/^[A-Z0-9]{3,4}$/.test(text.trim())) onChange(text.trim());
          else onChange(text.trim());
        }}
        className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-mono uppercase"
      />
      {value.trim() !== "" && (
        <p className="mt-1 text-sm text-[var(--dim)]">
          {knownName
            ? `${airportLabel(value)} — ${knownName}`
            : `${value.toUpperCase()} 不在內建機場資料庫內（美東約 350 nm 範圍），相關腿時間需手動填寫`}
        </p>
      )}
      {open && suggestions.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-lg">
          {suggestions.map((airport) => (
            <li key={airport.code}>
              <button
                type="button"
                aria-label={`選擇 ${airport.code} ${airport.name}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(airport.code);
                  setQuery(airport.code);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              >
                <span className="font-mono font-bold">{airport.code}</span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  {airport.name}
                </span>
                <span className="text-sm text-[var(--dim)]">
                  {airport.city}, {airport.state}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
