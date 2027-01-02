import { useRef, useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { Button, Dialog } from "../../../shared/ui/Controls";
import { downloadText } from "../../../shared/browser/download";
import { useServices } from "../../ServicesContext";
export function PracticeCalendar({ practice }: { practice: StoredRecord }) {
  const { calendar } = useServices();
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    lastAction = useRef({ google: 0, file: 0 });
  const [message, setMessage] = useState(""),
    [error, setError] = useState("");
  let links: ReturnType<typeof calendar> | undefined;
  try {
    links = calendar({
      id: practice.id,
      title: String(practice.title ?? ""),
      location: String(practice.location ?? ""),
      starts: String(practice.starts),
      ends: String(practice.ends),
    });
  } catch {
    /* Invalid saved ranges cannot produce a usable external event. */
  }
  const start = new Date(String(practice.starts));
  const day = Number.isFinite(start.getTime())
    ? new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .format(start)
        .replaceAll("-", "")
    : "undated";
  const filename = `pokeca-practice-${day}-${practice.id.replace(/[^A-Za-z0-9-]/g, "").slice(0, 8) || "event"}.ics`;
  const allow = (kind: "google" | "file") => {
    if (Date.now() - lastAction.current[kind] < 1000) return false;
    lastAction.current[kind] = Date.now();
    return true;
  };
  return (
    <>
      <Button
        ref={trigger}
        onClick={() => {
          setMessage("");
          setError("");
          dialog.current?.showModal();
        }}
      >
        カレンダーに追加
      </Button>
      <Dialog
        ref={dialog}
        className="practice-calendar-dialog"
        aria-label="カレンダーに追加"
        onClose={() => trigger.current?.focus()}
      >
        <h2>カレンダーに追加</h2>
        <p>参加・予定の提出とは別の操作です。自動同期はしていません。</p>
        <p className="muted">
          外部へ渡すのは固定名「ポケカ練習会」・日時・場所だけです。非公開のテーマや参加者は含みません。
        </p>
        {links ? (
          <div className="practice-calendar-options">
            <a
              href={links.google}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              onClick={(event) => {
                if (!allow("google")) {
                  event.preventDefault();
                  return;
                }
                setMessage(
                  "Googleカレンダーの画面で内容を確認し、保存してください。この画面から保存済みかは確認できません。",
                );
                setError("");
              }}
            >
              Googleカレンダーで開く
              <span>別タブで開きます。Google側の「保存」が必要です。</span>
            </a>
            <Button
              onClick={() => {
                if (!allow("file")) return;
                setMessage("");
                setError("");
                try {
                  downloadText(
                    links!.ics,
                    filename,
                    "text/calendar;charset=utf-8",
                  );
                  setMessage(
                    "予定ファイルのダウンロードを開始しました。保存した.icsを対応するカレンダーアプリに取り込んでください。",
                  );
                  setError("");
                } catch {
                  setError(
                    "予定ファイルを準備できませんでした。もう一度お試しください。",
                  );
                }
              }}
            >
              予定ファイルを保存（.ics）
            </Button>
          </div>
        ) : (
          <p role="alert">
            開始・終了日時を確認してください。現在のデータでは予定を作成できません。
          </p>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        <details>
          <summary>開かないとき</summary>
          <p>
            Googleの画面が開かなければ、別タブの制限とログイン先をご確認ください。Google側で保存するまで予定は登録されません。
          </p>
          <p>
            予定ファイルはダウンロード/ファイル一覧から開き、対応アプリで取り込んでください。端末やアプリによって操作が異なります。同じ予定の再取り込みやGoogle側での保存は重複する場合があります。
          </p>
        </details>
        <Button onClick={() => dialog.current?.close()}>閉じる</Button>
      </Dialog>
    </>
  );
}
export function practiceTime(value: unknown) {
  const date = new Date(String(value));
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("ja-JP", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date)
    : "日時未設定";
}
