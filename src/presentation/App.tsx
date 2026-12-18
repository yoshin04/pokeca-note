import { Button } from "../shared/ui/Controls";
import { SelectControl } from "../shared/ui/Select";
import { AuthEntry } from "./features/membership/AuthEntry";

import type { Row } from "../domain/domain";
import "./style.css";

import {
  MemberManager,
  PendingMembership,
} from "./features/membership/Members";

const roleLabel: Record<string, string> = {
  admin: "管理者",
  core: "コア",
  guest: "一般ゲスト",
};

const str = (r: Row | undefined, k: string) => String(r?.[k] ?? "");

import { useAppController } from "./hooks/useAppController";
import { DeckTypesPage } from "./pages/DeckTypesPage";
import { EnvironmentPage } from "./pages/EnvironmentPage";
import { LibraryPage } from "./pages/LibraryPage";
import { PracticesPage } from "./pages/PracticesPage";
import { StudyPage } from "./pages/StudyPage";
export function App() {
  const model = useAppController();
  const {
    demo,
    signOut,
    clearInvite,
    pendingInvite,
    page,
    setPage,
    markDirty,
    user,
    inviteToken,
    setInviteToken,
    error,
    setError,
    formatFilter,
    setFormatFilter,
    setEnvFilter,
    run,
    refresh,
    rows,
    current,
    ownProfile,
    membershipStatus,
    role,
  } = model;
  return (
    <main
      onClickCapture={(e) => {
        const target = e.target as HTMLElement;
        if (
          ["編集", "デッキ登録", "デッキ編集"].includes(page) &&
          target.closest("form") &&
          target.closest('button[type="button"]')
        )
          markDirty();
      }}
      onChangeCapture={(e) => {
        if (
          ["編集", "デッキ登録", "デッキ編集", "練習登録", "練習編集"].includes(
            page,
          ) &&
          (e.target as HTMLElement).closest("form")
        )
          markDirty();
      }}
      data-page={page}
      data-navigation={Boolean(user) && membershipStatus === "active"}
    >
      <header>
        <strong>
          ◈ ポケカ<span>ノート</span>
        </strong>
        <small>
          {demo
            ? "デモ · この端末内のみ"
            : !user
              ? "Supabase · 未ログイン"
              : membershipStatus === "pending"
                ? "Supabase · 承認待ち"
                : membershipStatus === "suspended"
                  ? "Supabase · 利用停止"
                  : `Supabase · ${roleLabel[role] || "確認中"}`}
        </small>
      </header>
      <aside>
        {demo
          ? "デモ体験中（Google未ログイン）。架空データはこの端末だけに保存されます。実認証はPCで npm run dev:auth を起動してください。"
          : "実データ接続モード。共有先を確認して保存してください。"}
      </aside>
      {error && (
        <p
          role="status"
          className="notice"
          data-tone={
            error === "保存しました" ||
            error === "最新の閲覧権限と資料を取得しました"
              ? "success"
              : "error"
          }
        >
          {error}
        </p>
      )}
      {!user ? (
        <AuthEntry run={run} />
      ) : membershipStatus !== "active" ? (
        <PendingMembership
          profile={ownProfile}
          token={inviteToken}
          onAccepted={async () => {
            await refresh();
            setInviteToken(pendingInvite());
          }}
          run={run}
        />
      ) : (
        <>
          {inviteToken && (
            <aside>
              このアカウントは承認済みです。招待の再受諾は不要です。
              <Button
                onClick={() => {
                  clearInvite();
                  setInviteToken("");
                }}
              >
                招待情報を閉じる
              </Button>
            </aside>
          )}
          {!demo && (
            <Button onClick={() => void run(signOut)}>ログアウト</Button>
          )}
          <h1>{page === "デッキ" ? "デッキ種類" : page}</h1>
          <Button
            onClick={() =>
              void run(async () => {
                await refresh();
                setError("最新の閲覧権限と資料を取得しました");
              })
            }
          >
            最新情報を取得
          </Button>
          {["座学ライブラリ", "練習"].includes(page) && (
            <>
              <label className="format-control">
                形式で絞り込み
                <SelectControl
                  value={formatFilter}
                  onChange={(e) => {
                    setFormatFilter(e.target.value);
                    setEnvFilter("");
                  }}
                >
                  <option>スタンダード</option>
                  <option>エクストラ</option>
                  <option value="">すべて</option>
                </SelectControl>
              </label>
              <p className="muted">
                現行スタンダード：
                {str(
                  rows("environments").find((e) => e.id === current),
                  "name",
                )}
                。過去環境の資料も表示します。
              </p>
            </>
          )}
          {page === "座学ライブラリ" && <LibraryPage model={model} />}
          {["編集", "座学詳細"].includes(page) && <StudyPage model={model} />}
          {["デッキ", "デッキ登録", "デッキ編集"].includes(page) && (
            <DeckTypesPage model={model} />
          )}
          {["練習", "練習登録", "練習編集", "練習詳細"].includes(page) && (
            <PracticesPage model={model} />
          )}
          {page === "メンバー" && role === "admin" && (
            <MemberManager user={user} run={run} refresh={refresh} />
          )}
          {page === "環境" && <EnvironmentPage model={model} />}
          <nav>
            {[
              "座学ライブラリ",
              "デッキ",
              "練習",
              "環境",
              ...(role === "admin" ? ["メンバー"] : []),
            ].map((p) => (
              <Button
                key={p}
                aria-label={
                  p === "座学ライブラリ" ? "座学ライブラリ" : undefined
                }
                aria-current={
                  page === p ||
                  (["編集", "座学詳細"].includes(page) &&
                    p === "座学ライブラリ") ||
                  (page.startsWith("デッキ") && p === "デッキ") ||
                  (page.startsWith("練習") && p === "練習")
                    ? "page"
                    : undefined
                }
                onClick={() => setPage(p)}
              >
                {p === "座学ライブラリ"
                  ? "座学"
                  : p === "デッキ"
                    ? "デッキ種類"
                    : p}
              </Button>
            ))}
          </nav>
        </>
      )}
    </main>
  );
}
