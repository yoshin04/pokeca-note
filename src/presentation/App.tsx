import { useUnreadNotificationCount } from "./features/studies/useUnreadNotificationCount";
import { useState } from "react";
import { useServices } from "./ServicesContext";
import { PracticeJoinPrompt } from "./features/practices/PracticeJoinPrompt";
import { NotificationsPage } from "./pages/NotificationsPage";
import { pageLabel } from "./routing/routes";
import { ActionPending, Button } from "../shared/ui/Controls";
import { SelectControl } from "../shared/ui/Select";
import { NotificationShortcut } from "./features/membership/NotificationShortcut";
import { AccountMenu } from "./features/membership/AccountMenu";
import { AuthEntry } from "./features/membership/AuthEntry";

import type { StoredRecord } from "../application/records/stored-record";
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

const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

import { useAppController } from "./hooks/useAppController";
import { DeckTypesPage } from "./pages/DeckTypesPage";
import { EnvironmentPage } from "./pages/EnvironmentPage";
import { LibraryPage } from "./pages/LibraryPage";
import { PracticesPage } from "./pages/PracticesPage";
import { StudyPage } from "./pages/StudyPage";
export function App() {
  const model = useAppController();
  const {
    capturePracticeInvite,
    clearPracticeInvite,
    reviewDemo,
    rpc: demoRpc,
  } = useServices();
  const [practiceInvite, setPracticeInvite] = useState(() =>
    capturePracticeInvite(),
  );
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
    run,
    refresh,
    rows,
    current,
    ownProfile,
    membershipStatus,
    role,
  } = model;
  const unreadCount = useUnreadNotificationCount(
    membershipStatus === "active" ? user : "",
    model.refreshVersion,
  );
  return (
    <ActionPending.Provider value={model.pending}>
      <main
        onClickCapture={(e) => {
          const target = e.target as HTMLElement;
          if (
            ["study-edit", "deck-new", "deck-edit"].includes(page) &&
            target.closest("form") &&
            !target.closest("[data-selection-trigger]") &&
            target.closest('button[type="button"]')
          )
            markDirty();
        }}
        onChangeCapture={(e) => {
          if (
            [
              "study-edit",
              "deck-new",
              "deck-edit",
              "practice-new",
              "practice-edit",
            ].includes(page) &&
            (e.target as HTMLElement).closest("form")
          )
            markDirty();
        }}
        data-page={page}
        data-navigation={Boolean(user) && membershipStatus === "active"}
      >
        <header className="app-header">
          <strong>
            <svg
              className="brand-mark"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              aria-hidden="true"
              focusable="false"
            >
              <path
                fill="currentColor"
                fillRule="evenodd"
                d="M10 0 20 10 10 20 0 10Zm0 3L3 10l7 7 7-7Z"
              />
              <path fill="currentColor" d="m10 7 3 3-3 3-3-3Z" />
            </svg>
            <span className="brand-name">
              ポケカ<span>ノート</span>
            </span>
          </strong>
          {user ? (
            <div className="header-actions">
              {membershipStatus === "active" && (
                <NotificationShortcut
                  notice={unreadCount}
                  current={page === "notifications"}
                  onOpen={() => setPage("notifications")}
                />
              )}
              <AccountMenu
                onNotifications={() => setPage("notifications")}
                name={String(
                  ownProfile?.display_name ?? (demo ? "デモ" : "アカウント"),
                )}
                status={
                  demo
                    ? "デモ · この端末内のみ"
                    : membershipStatus === "pending"
                      ? "承認待ち"
                      : membershipStatus === "suspended"
                        ? "利用停止"
                        : roleLabel[role] || "確認中"
                }
                onRefresh={() =>
                  void run(async () => {
                    await refresh();
                    setError("最新の閲覧権限と資料を取得しました");
                  })
                }
                onSignOut={demo ? undefined : () => void run(signOut)}
              />
            </div>
          ) : (
            <small>チームの座学と練習を、ひとつに</small>
          )}
        </header>
        {practiceInvite === "invalid" && (
          <aside role="alert">
            練習リンクが無効です。発行者に確認してください。
            <Button
              onClick={() => {
                clearPracticeInvite();
                setPracticeInvite("");
              }}
            >
              リンク案内を閉じる
            </Button>
          </aside>
        )}
        {reviewDemo && (
          <aside className="demo-notice" aria-label="架空データ専用デモ">
            <strong>操作確認用デモ：本番には接続しません</strong>
            <p>
              会員・座学・コメント・練習はすべて架空です。ログイン処理は行わず、保存と通知はこの端末のブラウザ内だけです。実際の資料や個人情報は入力しないでください。外部カタログ通信も停止しています。
            </p>
            <a href={`?practiceInvite=${"d".repeat(64)}`}>
              架空の参加リンクを開く
            </a>
            <Button
              onClick={() =>
                void run(async () => {
                  await demoRpc("reset_review_demo", {});
                  clearInvite();
                  clearPracticeInvite();
                  location.assign(location.origin + location.pathname);
                })
              }
            >
              架空データを初期状態に戻す
            </Button>
          </aside>
        )}
        {demo && !reviewDemo && (
          <aside className="demo-notice">
            デモ ·
            この端末内のみ。架空データで操作を試せます。実データは入力しないでください。
          </aside>
        )}
        {error && (
          <p
            role="status"
            className="notice"
            data-tone={
              model.pending
                ? "pending"
                : error === "完了しました" ||
                    error === "保存しました" ||
                    error === "保存しました。次の座学を書けます。" ||
                    error === "最新の閲覧権限と資料を取得しました"
                  ? "success"
                  : "error"
            }
          >
            {error}
          </p>
        )}
        {practiceInvite && practiceInvite !== "invalid" && (
          <PracticeJoinPrompt
            token={practiceInvite}
            canJoin={Boolean(user) && membershipStatus === "active"}
            onDismiss={() => {
              clearPracticeInvite();
              setPracticeInvite("");
            }}
            onJoined={async (id) => {
              await refresh();
              clearPracticeInvite();
              setPracticeInvite("");
              setPage("practice-detail", id);
            }}
          />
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
            <div className="page-content">
              <div className="page-title-row">
                {page !== "study-detail" && (
                  <h1 className="page-heading">
                    {page === "study-edit"
                      ? model.selected
                        ? "座学を編集"
                        : "座学を書く"
                      : page === "environments"
                        ? "環境を知って、次の一戦へ。"
                        : pageLabel(page)}
                  </h1>
                )}
                {["studies", "my-studies"].includes(page) && (
                  <Button variant="primary" onClick={() => model.open()}>
                    ＋ 座学を書く
                  </Button>
                )}
                {page === "practices" && (
                  <Button
                    variant="primary"
                    onClick={() => setPage("practice-new", "new")}
                  >
                    ＋ 練習会を登録
                  </Button>
                )}
                {page === "deck-types" && (
                  <Button
                    variant="primary"
                    onClick={() => setPage("deck-new", "new")}
                  >
                    ＋ デッキ種類を登録
                  </Button>
                )}
              </div>
              {page === "notifications" && (
                <NotificationsPage
                  model={model}
                  countError={unreadCount.error}
                />
              )}
              {page === "practices" && (
                <>
                  <div className="section-toolbar practice-filter-toolbar">
                    <label className="format-control">
                      形式で絞り込み
                      <SelectControl
                        value={formatFilter}
                        onChange={(e) => {
                          setFormatFilter(e.target.value);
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
                  </div>
                </>
              )}
              {["studies", "my-studies"].includes(page) && (
                <LibraryPage model={model} />
              )}
              {["study-edit", "study-detail"].includes(page) && (
                <StudyPage
                  key={`${page}/${model.selected?.id ?? "new"}/${model.studyPracticeId}`}
                  model={model}
                />
              )}
              {["deck-types", "deck-new", "deck-edit"].includes(page) && (
                <DeckTypesPage model={model} />
              )}
              {[
                "practices",
                "practice-new",
                "practice-edit",
                "practice-detail",
              ].includes(page) && <PracticesPage model={model} />}
              {page === "members" && role === "admin" && (
                <MemberManager user={user} run={run} refresh={refresh} />
              )}
              {page === "environments" && <EnvironmentPage model={model} />}
              <p className="muted">
                代表ポケモン画像：
                <a
                  href="https://pokeapi.co/sprites"
                  target="_blank"
                  rel="noreferrer"
                >
                  PokéAPI/sprites
                </a>{" "}
                · © The Pokémon Company
              </p>
            </div>
            <nav aria-label="メインナビゲーション">
              {[
                "studies",
                "my-studies",
                "practices",
                "deck-types",
                "environments",
                ...(role === "admin" ? ["members"] : []),
              ].map((p) => (
                <Button
                  key={p}
                  aria-label={pageLabel(p)}
                  aria-current={
                    page === p ||
                    (["study-edit", "study-detail"].includes(page) &&
                      p === "studies") ||
                    (page.startsWith("deck-") && p === "deck-types") ||
                    (page.startsWith("practice") && p === "practices")
                      ? "page"
                      : undefined
                  }
                  onClick={() => setPage(p)}
                >
                  {p === "studies"
                    ? "座学"
                    : p === "deck-types"
                      ? "デッキ種類"
                      : pageLabel(p)}
                </Button>
              ))}
            </nav>
          </>
        )}
      </main>
    </ActionPending.Provider>
  );
}
