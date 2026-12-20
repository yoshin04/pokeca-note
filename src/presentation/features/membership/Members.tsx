import { useEffect, useState } from "react";
import { Form, Button, Input } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { useServices } from "../../ServicesContext";

import type { StoredRecord } from "../../../application/records/stored-record";
const roleNames: Record<string, string> = {
  admin: "管理者",
  core: "コア",
  guest: "一般ゲスト",
};
const statusNames: Record<string, string> = {
  pending: "承認待ち",
  active: "利用中",
  suspended: "利用停止",
};
export function PendingMembership({
  profile,
  token,
  onAccepted,
  run,
}: {
  profile?: StoredRecord;
  token: string;
  onAccepted: () => Promise<void>;
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const { verifiedUser, demo, rpc, clearInvite, signOut } = useServices();

  const [verified, setVerified] = useState(false),
    [info, setInfo] = useState<Record<string, string>>(),
    [problem, setProblem] = useState("");
  useEffect(() => {
    let live = true;
    setInfo(undefined);
    setProblem("");
    setVerified(false);
    if (demo) {
      setVerified(true);
      return;
    }
    void verifiedUser().then((verified) => {
      if (live) setVerified(verified);
    });
    if (token)
      void rpc("inspect_member_invite", { token })
        .then((data) => {
          if (live) setInfo(data as Record<string, string>);
        })
        .catch(() => {
          if (live)
            setProblem(
              "招待を確認できません。無効・期限切れ・使用済み・対象アカウント違いの場合は管理者へ再発行を依頼してください。通信状態も確認してください。",
            );
        });
    return () => {
      live = false;
    };
  }, [token]);
  return (
    <section className="membership-gate">
      <h1>
        {profile?.status === "suspended"
          ? "利用停止中です"
          : profile
            ? "管理者の承認をお待ちください"
            : "アカウント情報を確認中です"}
      </h1>
      <p>ログインしただけでは座学・練習会・メンバー情報は閲覧できません。</p>
      <p>本人のアカウント：{String(profile?.display_name ?? "確認中")}</p>
      <code>{profile?.id}</code>
      <p>
        管理者に追加してもらう場合は、このユーザーIDを本人から伝えてください。
      </p>
      {problem && <p role="alert">{problem}</p>}
      {token && profile?.status !== "suspended" && (
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (!verified)
                throw Error(
                  "本人の認証アカウントを確認できません。ログインし直してください",
                );
              await rpc("accept_member_invite", { token });
              clearInvite();
              await onAccepted();
            });
          }}
        >
          <h2>招待を受け入れる</h2>
          <p>
            参加後の役割：{roleNames[info?.role ?? ""] ?? "招待を確認中"} /
            期限：
            {info?.expires_at
              ? new Date(info.expires_at).toLocaleString("ja-JP")
              : "確認中"}
          </p>
          <label className="check-label">
            <Input type="checkbox" required />
            表示された本人のアカウントで参加することを確認しました
          </label>
          <Button type="submit" disabled={!verified || !info}>
            このアカウントで招待を受諾
          </Button>
        </Form>
      )}
      <div className="toolbar">
        <Button onClick={() => void run(onAccepted)}>承認状態を更新</Button>
        <Button onClick={() => void run(signOut)}>
          別のアカウントでログインする
        </Button>
      </div>
    </section>
  );
}
export function MemberManager({
  user,
  run,
  refresh,
}: {
  user: string;
  run: (fn: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const { demo, rpc } = useServices();

  const [members, setMembers] = useState<StoredRecord[]>([]),
    [invites, setInvites] = useState<StoredRecord[]>([]),
    [query, setQuery] = useState(""),
    [link, setLink] = useState(""),
    [note, setNote] = useState("");
  const load = async () => {
    const [m, i] = await Promise.all([
      rpc("admin_members", {}),
      rpc("admin_invites", {}),
    ]);
    setMembers(m as StoredRecord[]);
    setInvites(i as StoredRecord[]);
  };
  useEffect(() => {
    void run(load);
  }, []);
  const change = async (target: string, action: string, value?: string) => {
    await rpc("admin_manage_member", { target, action, value: value ?? null });
    await load();
    await refresh();
  };
  return (
    <div className="member-management">
      <section>
        <h2>メンバーの追加・管理</h2>
        <p>
          未登録の方はGoogleでログイン後に承認待ちとなります。下の一覧で本人の表示名・IDを確認して承認するか、招待リンクを発行してください。メール・Google
          DMは送信しません。
        </p>
        {demo && (
          <>
            <p className="notice">
              この画面はローカルデモです。招待もこのブラウザ内だけの仮動作です。
            </p>
            <Button
              onClick={() =>
                void run(async () => {
                  await rpc("demo_add_pending_member", {});
                  await load();
                })
              }
            >
              デモ用の承認待ちアカウントを追加
            </Button>
          </>
        )}
        <label>
          メンバーを検索
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="表示名またはユーザーID"
          />
        </label>
        <div className="member-grid">
          {members
            .filter((m) => `${m.display_name} ${m.id}`.includes(query))
            .map((m) => (
              <article key={m.id}>
                <h3>{String(m.display_name || "名称未設定")}</h3>
                <p>
                  {statusNames[String(m.status)]} · {roleNames[String(m.role)]}{" "}
                  · 認証：{String(m.provider ?? "demo")}
                </p>
                <code>{m.id}</code>
                {m.id === user ? (
                  <p>自分自身の役割・利用状態は変更できません。</p>
                ) : (
                  <Form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const action = (e.nativeEvent as SubmitEvent)
                        .submitter as HTMLButtonElement;
                      const values = new FormData(form);
                      void run(() =>
                        change(
                          m.id,
                          action.value,
                          String(values.get("role") ?? m.role),
                        ),
                      );
                    }}
                  >
                    <label>
                      変更後の役割
                      <SelectControl
                        name="role"
                        defaultValue={String(m.role)}
                        disabled={m.status === "suspended"}
                      >
                        <option value="guest">一般ゲスト</option>
                        <option value="core">コア</option>
                        {m.status === "active" && (
                          <option value="admin">管理者</option>
                        )}
                      </SelectControl>
                    </label>
                    <label className="check-label">
                      <Input type="checkbox" required />
                      対象アカウントと変更内容を確認しました
                    </label>
                    <div className="toolbar">
                      {m.status === "pending" ? (
                        <Button type="submit" name="action" value="approve">
                          承認してメンバーへ追加
                        </Button>
                      ) : m.status === "suspended" ? (
                        <Button type="submit" name="action" value="reactivate">
                          利用を再開
                        </Button>
                      ) : (
                        <>
                          <Button type="submit" name="action" value="role">
                            役割を保存
                          </Button>
                          <Button
                            type="submit"
                            name="action"
                            value="suspend"
                            className="danger"
                          >
                            利用を停止
                          </Button>
                        </>
                      )}
                    </div>
                  </Form>
                )}
              </article>
            ))}
        </div>
      </section>
      <section>
        <h2>招待リンク</h2>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              const invite = (await rpc("create_member_invite", {
                invite_role: f.get("role"),
                hours: Number(f.get("hours")),
                target: f.get("target") || null,
              })) as { token: string };
              const url = new URL("/", window.location.origin);
              url.searchParams.set("invite", invite.token);
              setLink(url.href);
              setNote(
                "リンクはこの表示時だけ取得できます。期限内でも1回の受諾で使用済みになります。",
              );
              await load();
            });
          }}
        >
          <label>
            招待する役割
            <SelectControl name="role">
              <option value="guest">一般ゲスト</option>
              <option value="core">コア（明示承認）</option>
            </SelectControl>
          </label>
          <label>
            有効期限
            <SelectControl name="hours" defaultValue="72">
              <option value="1">1時間</option>
              <option value="24">24時間</option>
              <option value="72">72時間</option>
              <option value="168">7日間</option>
            </SelectControl>
          </label>
          <label>
            対象アカウント（任意）
            <SelectControl name="target">
              <option value="">リンクを受け取った本人の認証アカウント</option>
              {members
                .filter((m) => m.status === "pending")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {String(m.display_name)} · {m.id}
                  </option>
                ))}
            </SelectControl>
          </label>
          <Button type="submit">失効可能な招待リンクを作成</Button>
        </Form>
        {link && (
          <div className="invite-output">
            <label>
              作成した招待リンク
              <Input
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            <Button
              onClick={() =>
                void run(async () => {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(link);
                    setNote("招待リンクをコピーしました");
                  } else
                    setNote(
                      "このブラウザでは自動コピーできません。リンク欄を選択してコピーしてください",
                    );
                })
              }
            >
              招待リンクをコピー
            </Button>
            <p role="note">{note}</p>
          </div>
        )}
        <div className="invite-list">
          {invites.map((i) => (
            <article key={i.id}>
              <p>
                {roleNames[String(i.role)]} ·{" "}
                {i.used_by
                  ? "使用済み"
                  : i.revoked_at
                    ? "失効済み"
                    : new Date(String(i.expires_at)) <= new Date()
                      ? "期限切れ"
                      : "未使用"}
              </p>
              <p>
                期限：{new Date(String(i.expires_at)).toLocaleString("ja-JP")}
              </p>
              {!i.used_by && !i.revoked_at && (
                <Button
                  onClick={() =>
                    void run(async () => {
                      await rpc("revoke_member_invite", { target: i.id });
                      await load();
                    })
                  }
                >
                  この招待を失効
                </Button>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
