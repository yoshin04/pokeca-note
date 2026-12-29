import { useEffect, useRef, useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { Button, Input } from "../../../shared/ui/Controls";
import { userMessage } from "../../violationMessages";

type Props = {
  practice: StoredRecord;
  user: string;
  profiles: StoredRecord[];
  participants: StoredRecord[];
  rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  save: (table: string, row: Record<string, unknown>) => Promise<StoredRecord>;
  refresh: () => Promise<void>;
};
const roleName = (role: unknown) =>
  role === "admin" ? "管理者" : role === "core" ? "コア" : "ゲスト";

/** Uses only the existing admin directory; non-admin owners retain UUID entry. */
export function PracticeMembers({
  practice,
  user,
  profiles,
  participants,
  rpc,
  save,
  refresh,
}: Props) {
  const admin = profiles.some((p) => p.id === user && p.role === "admin");
  const owner = practice.owner === user;
  const [members, setMembers] = useState<StoredRecord[]>(profiles);
  const [loaded, setLoaded] = useState(!admin || !owner);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [uuid, setUuid] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const [reload, setReload] = useState(0);
  const active = participants.filter((p) => p.practice_id === practice.id);
  const attending = new Set(active.map((p) => String(p.user_id)));
  const candidates = members.filter((m) =>
    String(m.display_name || "名前未設定")
      .normalize("NFKC")
      .toLocaleLowerCase()
      .includes(query.trim().normalize("NFKC").toLocaleLowerCase()),
  );
  useEffect(() => {
    if (!admin || !owner) return;
    let cancelled = false;
    setLoaded(false);
    setLoadError("");
    void rpc("admin_members", {})
      .then((result) => {
        if (cancelled) return;
        if (!Array.isArray(result))
          throw Error("会員一覧を取得できませんでした");
        setMembers(result as StoredRecord[]);
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoadError(userMessage(cause));
      });
    return () => {
      cancelled = true;
    };
    // rpc is reconstructed by the controller; reload explicitly, not on renders.
  }, [admin, owner, reload]);

  useEffect(() => {
    const joined = new Set(
      participants
        .filter((p) => p.practice_id === practice.id)
        .map((p) => String(p.user_id)),
    );
    setSelected((current) =>
      current.some((id) => joined.has(id))
        ? current.filter((id) => !joined.has(id))
        : current,
    );
  }, [participants, practice.id]);

  const add = async () => {
    if (lock.current) return;
    const ids = admin
      ? selected.filter((id) => !attending.has(id))
      : [uuid.trim()].filter(Boolean);
    if (!ids.length) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setStatus("参加者を追加中です…");
    const done: string[] = [];
    try {
      let latest = members;
      if (admin) {
        const result = await rpc("admin_members", {});
        if (!Array.isArray(result))
          throw Error("会員一覧を再確認できませんでした");
        latest = result as StoredRecord[];
        setMembers(latest);
        // Newly suspended/unapproved members cannot trap an uneditable selection.
        const eligible = new Set(
          latest.filter((m) => m.status === "active").map((m) => m.id),
        );
        setSelected((current) => current.filter((id) => eligible.has(id)));
      }
      // Sequential writes preserve successful members if a later request fails.
      for (const id of ids) {
        if (admin && !latest.some((m) => m.id === id && m.status === "active"))
          throw Error(
            "未承認・停止中になった会員の選択を解除しました。その会員は追加できません",
          );
        await save("participants", { practice_id: practice.id, user_id: id });
        done.push(id);
        setSelected((current) => current.filter((value) => value !== id));
      }
      if (!admin) setUuid("");
      await refresh();
      setStatus(`${done.length}人を参加者に追加しました`);
    } catch (cause) {
      setStatus("");
      setError(
        `${done.length ? `${done.length}人は追加済みです。` : ""}${userMessage(cause)} 未完了の選択を残しています。「追加する」で再試行できます。`,
      );
      // A response can be lost after commit; refresh plus idempotent insertion supports retry.
      try {
        await refresh();
      } catch {
        /* Keep the original error and selection. */
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setStatus("参加を取り消し中です…");
    try {
      await rpc("remove_participant", { target: practice.id, member: id });
      await refresh();
      setStatus(
        "参加を取り消しました。回の共有資料への閲覧権限も取り消されます。",
      );
    } catch (cause) {
      setStatus("");
      setError(`${userMessage(cause)} 参加状況を確認し、再試行してください。`);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <section
      className="practice-members"
      aria-label="練習回の参加者"
      aria-busy={busy}
    >
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <h3>参加者 {active.length}人</h3>
      {active.map((m) => {
        const id = String(m.user_id);
        const profile = members.find((member) => member.id === id);
        return (
          <div className="practice-member-current" key={id}>
            <span>
              {String(profile?.display_name || id)}
              {id === user && "（自分）"}
            </span>
            {owner && id !== user && (
              <Button disabled={busy} onClick={() => void remove(id)}>
                参加を取り消す
              </Button>
            )}
          </div>
        );
      })}
      {owner && (
        <details className="participant-management">
          <summary>参加者を追加</summary>
          <h3>この練習回に参加者を追加</h3>
          <p className="muted">
            承認済みのアプリ会員をこの回に追加します。アプリへの招待・会員承認とは別の操作です。
          </p>
          {admin ? (
            <>
              {loadError ? (
                <div role="alert">
                  会員一覧を取得できませんでした。{loadError}
                  <Button
                    disabled={busy}
                    onClick={() => setReload((n) => n + 1)}
                  >
                    会員一覧を再取得
                  </Button>
                </div>
              ) : !loaded ? (
                <p role="status">会員一覧を読込中です…</p>
              ) : (
                <>
                  <label>
                    会員名で検索
                    <Input
                      type="search"
                      value={query}
                      disabled={busy}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                    />
                  </label>
                  <p className="muted">
                    未承認・停止中の会員は選択できません。
                  </p>
                  <div
                    className="practice-member-options"
                    role="group"
                    aria-label="追加する会員"
                  >
                    {candidates.map((m) => {
                      const id = m.id;
                      const joined = attending.has(id);
                      const unavailable = m.status !== "active";
                      const state =
                        m.status === "suspended"
                          ? "停止中"
                          : unavailable
                            ? "未承認"
                            : "承認済み";
                      return (
                        <label className="practice-member-option" key={id}>
                          <Input
                            type="checkbox"
                            checked={selected.includes(id) && !joined}
                            disabled={busy || joined || unavailable}
                            onChange={(e) => {
                              setSelected((current) =>
                                e.target.checked
                                  ? [...new Set([...current, id])]
                                  : current.filter((value) => value !== id),
                              );
                              setStatus("");
                            }}
                          />
                          <span>
                            <strong>
                              {String(m.display_name || "名前未設定")}
                            </strong>
                            <small>
                              {roleName(m.role)} · {state} ·{" "}
                              {joined ? "参加済み" : "未参加"}
                            </small>
                          </span>
                        </label>
                      );
                    })}
                    {!candidates.length && (
                      <p>該当する会員がいません。検索語を変更してください。</p>
                    )}
                  </div>
                  <p role="status">
                    選択中 {selected.filter((id) => !attending.has(id)).length}
                    人{query && "（検索で非表示の選択も含みます）"}
                  </p>
                </>
              )}
            </>
          ) : (
            <label>
              参加者のユーザーUUID
              <Input
                value={uuid}
                disabled={busy}
                onChange={(e) => setUuid(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
              />
              <small>
                会員一覧は管理者のみ参照できます。承認済み会員のUUIDを指定してください。
              </small>
            </label>
          )}
          <Button
            variant="primary"
            disabled={
              busy ||
              (admin
                ? !loaded || !selected.some((id) => !attending.has(id))
                : !uuid.trim())
            }
            onClick={() => void add()}
          >
            {busy
              ? "処理中…"
              : admin
                ? `選択した${selected.filter((id) => !attending.has(id)).length}人を追加する`
                : "参加者を追加する"}
          </Button>
        </details>
      )}
      <p className="muted">
        取消時は過去の回資料も閲覧できなくなります。開催終了だけでは権限は変わりません。管理者も非参加回を閲覧できません。
      </p>
    </section>
  );
}
