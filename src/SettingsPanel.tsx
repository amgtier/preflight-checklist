import { useRef, useState } from "react";
import { Download, RotateCcw, Upload, X } from "lucide-react";
import { DEFAULT_SETTINGS, store, useStore, type Settings } from "./store";

type NumericKey =
  | "cruiseSpeedKt"
  | "prepMinutes"
  | "finalParkMinutes"
  | "driveEarlyMinutes"
  | "driveLateMinutes"
  | "wakeBufferMinutes";

const NUMBER_FIELDS: { key: NumericKey; label: string; min: number; max: number }[] = [
  { key: "cruiseSpeedKt", label: "巡航速度 TAS（kt）", min: 30, max: 250 },
  { key: "prepMinutes", label: "抵達機場至升空（分鐘）", min: 0, max: 180 },
  { key: "finalParkMinutes", label: "最後報告點至停妥（分鐘）", min: 0, max: 120 },
  { key: "wakeBufferMinutes", label: "起床到出門（分鐘）", min: 0, max: 240 },
  { key: "driveEarlyMinutes", label: "車程：切換時間前（分鐘）", min: 0, max: 300 },
  { key: "driveLateMinutes", label: "車程：切換時間後（分鐘）", min: 0, max: 300 },
];

export function SettingsPanel({
  onClose,
  onNotice,
}: {
  onClose: () => void;
  onNotice: (message: string) => void;
}) {
  const { settings } = useStore();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [importError, setImportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<Settings>) => store.updateSettings(patch);

  const exportData = () => {
    const blob = new Blob([store.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `preflight-checklist-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = async (file: File) => {
    try {
      store.importJson(await file.text());
      setImportError("");
      onNotice("資料已從備份匯入。");
    } catch {
      setImportError("匯入失敗：不是這個 app 的備份檔。");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] pt-safe"
      role="dialog"
      aria-modal="true"
      aria-label="設定"
    >
      <div className="mx-auto w-full max-w-2xl px-4 pb-16 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">設定</h2>
          <button
            type="button"
            aria-label="關閉設定"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          以下都是預設值，請改成你自己的習慣。修改後所有飛行的起床、出門與各腿時間會自動重算（個別飛行裡另外填的數字優先）。設定只存在這台裝置。
        </p>

        <section className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <h3 className="font-bold">出發地與機場</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-home" className="text-sm font-medium">
                出發地名稱
              </label>
              <input
                id="set-home"
                value={settings.homeLabel}
                maxLength={20}
                onChange={(e) => update({ homeLabel: e.target.value })}
                placeholder="家"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
              />
            </div>
            <div>
              <label htmlFor="set-airport" className="text-sm font-medium">
                預設起訖機場
              </label>
              <input
                id="set-airport"
                value={settings.defaultAirport}
                maxLength={4}
                autoCapitalize="characters"
                onChange={(e) =>
                  update({ defaultAirport: e.target.value.toUpperCase().trim() || "KCDW" })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 font-mono uppercase"
              />
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <h3 className="font-bold">時間規劃預設值</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {NUMBER_FIELDS.map((field) => (
              <div key={field.key}>
                <label htmlFor={`set-${field.key}`} className="text-sm font-medium">
                  {field.label}
                </label>
                <input
                  id={`set-${field.key}`}
                  type="number"
                  inputMode="numeric"
                  min={field.min}
                  max={field.max}
                  value={settings[field.key]}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(v)) {
                      update({ [field.key]: Math.min(field.max, Math.max(field.min, v)) });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                />
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  預設 {DEFAULT_SETTINGS[field.key]}
                </p>
              </div>
            ))}
            <div>
              <label htmlFor="set-cutoff" className="text-sm font-medium">
                車程切換時間（租賃開始）
              </label>
              <input
                id="set-cutoff"
                type="time"
                value={settings.driveCutoff}
                onChange={(e) => e.target.value && update({ driveCutoff: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
              />
              <p className="mt-0.5 text-xs text-[var(--dim)]">
                預設 {DEFAULT_SETTINGS.driveCutoff}（之後通常塞車）
              </p>
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.airFleetPreset}
              onChange={(e) => update({ airFleetPreset: e.target.checked })}
              className="mt-1 h-5 w-5 shrink-0"
            />
            <span>
              <span className="block font-bold">Air Fleet (KCDW) 規則</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">
                Air Fleet Training Systems（Caldwell, NJ）的出租規定：weather minimums、練習區、油量備用、FRAT、discrepancy 表單與緊急電話。不是在那裡租機就關掉，改用一般通用項目。
              </span>
            </span>
          </label>
        </section>

        <section className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <h3 className="font-bold">資料</h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            清單、飛行計畫和設定都只存在這個瀏覽器。換手機或清除瀏覽器資料前先匯出備份。
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportData}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            >
              <Download size={15} aria-hidden />
              匯出備份
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            >
              <Upload size={15} aria-hidden />
              匯入備份
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importData(file);
                e.target.value = "";
              }}
            />
            {confirmWipe ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-[var(--amber-soft)] px-3 py-1.5 text-sm">
                清除所有資料並還原預設？
                <button
                  type="button"
                  onClick={() => {
                    store.resetEverything();
                    setConfirmWipe(false);
                    onNotice("已清除這台裝置的資料，清單還原成預設。");
                  }}
                  className="font-semibold text-[var(--danger)]"
                >
                  確定
                </button>
                <button type="button" onClick={() => setConfirmWipe(false)} className="font-medium">
                  取消
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium text-[var(--danger)]"
              >
                <RotateCcw size={15} aria-hidden />
                清除資料
              </button>
            )}
          </div>
          {importError && <p className="mt-2 text-sm text-[var(--danger)]">{importError}</p>}
        </section>

        <p className="mt-6 text-xs leading-relaxed text-[var(--dim)]">
          個人輔助工具，不能取代 POH／AFM、FAR、租機公司規定或教官判斷。航段時間是以直線距離與巡航速度估算，請以正式飛行計畫為準。
        </p>
      </div>
    </div>
  );
}
