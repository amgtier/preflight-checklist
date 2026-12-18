import { useState } from "react";
import { RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import type { FlightRules } from "./flightPlan";

/**
 * Interactive inoperative-equipment flowchart, FAR 91.213(d).
 * Most light training aircraft (e.g. C172) have no MEL, so this is the path
 * for flying with inoperative equipment.
 */
export function InoperativeFlowchart({
  flightRules,
  isNight,
  airFleet,
}: {
  flightRules: FlightRules;
  isNight: boolean;
  airFleet: boolean;
}) {
  const [answers, setAnswers] = useState<boolean[]>([]);
  const operation = `${flightRules} ${isNight ? "夜間" : "日間"}`;
  const questions = [
    "該裝備是否為 VFR-day 型別認證要求所需？（POH／型別認證要求）",
    "是否列在飛機的 equipment list 或 Kinds of Operations Equipment List（KOEL），為此類運作所需？",
    `是否為 FAR 91.205 或其他規章，依此次運作（${operation}）所需？`,
    "是否有 AD 要求該裝備必須可用？",
  ];
  const blockedAt = answers.findIndex((answer) => answer);
  const finished = blockedAt >= 0 || answers.length === questions.length;
  const canFly = finished && blockedAt < 0;
  const current = questions[answers.length];

  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <h4 className="flex items-center gap-2 font-bold">
        <ShieldAlert size={18} aria-hidden />
        Inoperative Equipment Flowchart
      </h4>
      <p className="mt-1 text-sm text-[var(--dim)]">
        FAR 91.213(d)・適用於沒有 MEL 的飛機（多數 C172 等教練機）。裝備故障時逐題回答，判斷可否飛行（此次運作：
        {operation}）。
      </p>

      {!finished && current && (
        <div className="mt-4">
          <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
            第 {answers.length + 1} / {questions.length} 題
          </p>
          <p className="mt-2 text-base font-medium leading-relaxed">{current}</p>
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              onClick={() => setAnswers((prev) => [...prev, true])}
              className="flex-1 rounded-full bg-[var(--danger)] px-5 py-3 font-semibold text-white"
            >
              是
            </button>
            <button
              type="button"
              onClick={() => setAnswers((prev) => [...prev, false])}
              className="flex-1 rounded-full bg-[var(--green)] px-5 py-3 font-semibold text-white"
            >
              否
            </button>
          </div>
          {answers.length > 0 && (
            <button
              type="button"
              onClick={() => setAnswers((prev) => prev.slice(0, -1))}
              className="mt-3 text-sm font-medium text-[var(--dim)] underline"
            >
              上一題
            </button>
          )}
        </div>
      )}

      {finished && !canFly && (
        <div
          role="status"
          className="mt-4 rounded-[var(--radius)] bg-[var(--amber-soft)] p-4"
        >
          <p className="flex items-center gap-2 text-lg font-bold text-[var(--danger)]">
            <ShieldAlert size={20} aria-hidden />
            不可飛行
          </p>
          <p className="mt-2 text-sm leading-relaxed">
            第 {blockedAt + 1} 題為「是」：{questions[blockedAt]}
            該裝備在此次運作中為必要裝備，修復前不可飛行。
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {airFleet ? (
              <li>
                依 Air Fleet 規定填寫 Discrepancy Sheet（Form AFTS-3）交 front
                desk；延後處理的缺陷須記在 aircraft book 與 AFTS-3 粉紅聯。
              </li>
            ) : (
              <li>依租機公司／FBO 規定回報 discrepancy，記錄在 aircraft logbook。</li>
            )}
            <li>
              Special flight permit（FAR 21.197）僅供飛往維修地點等特殊情況申請，不是常規選項。
            </li>
          </ul>
        </div>
      )}

      {finished && canFly && (
        <div
          role="status"
          className="mt-4 rounded-[var(--radius)] bg-[var(--green-soft)] p-4"
        >
          <p className="flex items-center gap-2 text-lg font-bold text-[var(--green)]">
            <ShieldCheck size={20} aria-hidden />
            可以飛行，但須完成以下處置
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            <li>
              將該裝備移除（並記錄於 logbook），或 deactivate 並貼上「INOPERATIVE」placard。
            </li>
            <li>由 pilot 或 certificated mechanic 判定該故障不構成危險。</li>
            {airFleet ? (
              <li>
                依 Air Fleet 規定填寫 Discrepancy Sheet（Form AFTS-3）；延後處理的缺陷須記在
                aircraft book 與 AFTS-3 粉紅聯。
              </li>
            ) : (
              <li>依租機公司／FBO 規定回報並記錄延後處理的缺陷。</li>
            )}
          </ul>
        </div>
      )}

      {answers.length > 0 && (
        <button
          type="button"
          onClick={() => setAnswers([])}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
        >
          <RotateCcw size={15} aria-hidden />
          重新開始
        </button>
      )}
    </div>
  );
}
