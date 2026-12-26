import type {
  NotificationTarget,
  NotificationView,
} from "../../application/notifications/study-notifications";
import { BookmarkParagraph } from "../features/studies/BookmarkParagraph";
import { userMessage } from "../violationMessages";
import { useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import React, { useEffect, useRef, useState } from "react";
import { formatOf } from "../../domain/regulations/regulation";
import { unifiedBody } from "../features/studies/editorDocument";
import { Input } from "../../shared/ui/Controls";
import { useServices } from "../ServicesContext";
import { PrivateImage } from "../features/studies/PrivateImage";
import { useNavigation } from "../routing/useNavigation";
import { useLibraryFilters } from "./useLibraryFilters";

import type { StoredRecord } from "../../application/records/stored-record";
import "../style.css";

import { selectedType } from "../features/decks/deckViewModel";
import { EnvironmentChoice } from "../features/environments/EnvironmentChoice";

const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

export function useAppController() {
  const {
    demo,
    connected,
    list,
    notificationConversation,
    save,
    rpc,
    shareSnapshot,
    deleteStudy,
    saveStudy,
    remove,
    abortSnapshot,
    captureInvite,
    finishAuthRedirect,
    signOut,
    clearInvite,
    sessionUser,
    watchSession,
    inviteError,
    pendingInvite,
    images,
  } = useServices();

  const {
    page,
    routeId,
    practiceId: studyPracticeId,
    navigate: setPage,
    clean,
    markDirty,
  } = useNavigation();
  const [tables, setTables] = useState<Record<string, StoredRecord[]>>({}),
    [user, setUser] = useState(demo ? "demo" : ""),
    [inviteToken, setInviteToken] = useState(() => captureInvite()),
    [error, setError] = useState(() => inviteError()),
    [selected, setSelected] = useState<StoredRecord>(),
    [usedType, setUsedType] = useState<StoredRecord>(),
    [opponentType, setOpponentType] = useState<StoredRecord>(),
    [editorText, setEditorText] = useState(""),
    [environmentDraft, setEnvironmentDraft] = useState<StoredRecord>(),
    [adminFormat, setAdminFormat] = useState("スタンダード");
  const [deckQuery, setDeckQuery] = useState("");
  const authUserRef = useRef(user);
  const notificationTarget = useRef<NotificationTarget | undefined>(undefined);
  const [notificationView, setNotificationView] = useState<NotificationView>();
  const loadedRoute = useRef("");
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ paragraph: false }),
      BookmarkParagraph,
      PrivateImage,
    ],
    onUpdate: ({ editor: e }) => {
      if (page === "study-edit" && e.isFocused) markDirty();
      setEditorText(e.state.doc.textBetween(0, e.state.doc.content.size, "\n"));
    },
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const actionLock = useRef(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (
      [
        "study-edit",
        "deck-new",
        "deck-edit",
        "practice-new",
        "practice-edit",
      ].includes(page)
    )
      setError("");
  }, [page, routeId]);
  const run = async (fn: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setPending(true);
    setError("処理中です…");
    try {
      await fn();
      setError((current) =>
        current === "処理中です…" ? "完了しました" : current,
      );
    } catch (e) {
      setError(userMessage(e));
    } finally {
      actionLock.current = false;
      setPending(false);
    }
  };
  const [refreshVersion, setRefreshVersion] = useState(0);
  const refresh = async () => {
    const requestedUser = authUserRef.current;
    const names = [
      "profiles",
      "environments",
      "settings",
      "decks",
      "deck_types",
      "legacy_deck_links",
      "documents",
      "practices",
      "participants",
      "threads",
      "comments",
      "study_review_states",
      "practice_plans",
      "snapshot_jobs",
      "practice_studies",
      "study_deletions",
      "legacy_archives",
    ];
    const rows = await Promise.all(names.map(list));
    if (connected && requestedUser !== authUserRef.current) return;
    if (
      connected &&
      requestedUser &&
      !rows[0].some((r) => r.id === requestedUser)
    ) {
      setTables({});
      setSelected(undefined);
      editor?.commands.clearContent();
      clean();
      await signOut();
      throw Error(
        "認証セッションが失効しました。もう一度ログインしてください。",
      );
    }
    const target = notificationTarget.current;
    if (
      target &&
      selected?.id === target.documentId &&
      ["study-detail", "study-edit"].includes(page)
    ) {
      const conversation = await notificationConversation(target);
      if (
        notificationTarget.current !== target ||
        (connected && requestedUser !== authUserRef.current)
      )
        return;
      setNotificationView({ target, conversation });
      const documents = rows[names.indexOf("documents")];
      if (
        conversation.document &&
        !documents.some((d) => d.id === target.documentId)
      )
        documents.push(conversation.document);
    }
    if (connected && requestedUser !== authUserRef.current) return;
    setTables(Object.fromEntries(names.map((n, i) => [n, rows[i]])));
    setRefreshVersion((v) => v + 1);
  };
  useEffect(() => {
    editor?.setEditable(
      page === "study-edit" &&
        !selected?.snapshot &&
        (!selected || selected.owner === user),
    );
  }, [editor, selected, user, page]);
  useEffect(() => {
    if (!connected) return;
    void finishAuthRedirect()
      .then(() => sessionUser())
      .then(setUser)
      .catch((e) => setError(String(e)));
    const unsubscribe = watchSession((next) => {
      if (authUserRef.current !== next) {
        setTables({});
        notificationTarget.current = undefined;
        setNotificationView(undefined);
        setSelected(undefined);
        setEditorText("");
        editor?.commands.clearContent();
        clean();
        // Preserve the requested route on initial restoration; account changes and sign-out still leave it.
        if (authUserRef.current || !next) setPage("studies");
      }
      authUserRef.current = next;
      setUser(next);
    });
    return unsubscribe;
  }, [editor]);
  useEffect(() => {
    if (user) void refresh().catch((e) => setError(String(e)));
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const focus = () => {
      void refresh().catch((e) => setError(String(e)));
    };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [user]);
  useEffect(() => {
    if (
      tables.documents &&
      selected?.id &&
      !tables.documents.some((d) => d.id === selected.id)
    ) {
      setSelected(undefined);
      setPage("studies");
      editor?.commands.clearContent();
      setError("資料が削除されたか、閲覧権限が変更されました");
    }
  }, [tables]);
  useEffect(() => {
    if (page !== "study-detail" || !selected?.id) return;
    const latest = tables.documents?.find((d) => d.id === selected.id);
    if (latest && latest !== selected) {
      setSelected(latest);
      editor?.commands.setContent(unifiedBody(latest));
    }
  }, [tables.documents, page, selected, editor]);
  const rows = (name: string) => tables[name] ?? [];
  const current = str(rows("settings")[0], "environment_id");

  const {
    query,
    setQuery,
    formatFilter,
    setFormatFilter,
    envFilter,
    setEnvFilter,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    fromFilter,
    setFromFilter,
    toFilter,
    setToFilter,
    fromVariant,
    setFromVariant,
    toVariant,
    setToVariant,
    matchesFormat,
    environmentBadge,
    visibleDocuments,
    libraryDocuments,
    deckTaxonomy,
    clearFilters,
    chips,
  } = useLibraryFilters(
    rows,
    current,
    page === "my-studies" ? user : undefined,
  );
  const ownProfile = rows("profiles").find((r) => r.id === user);
  const membershipStatus = demo
    ? "active"
    : String(ownProfile?.status ?? "loading");
  const role =
    membershipStatus === "active" ? str(ownProfile, "role") : "guest";
  const open = (r?: StoredRecord, readOnly = false, practiceId = "") => {
    if (
      !setPage(
        readOnly ? "study-detail" : "study-edit",
        r?.id || "new",
        false,
        readOnly ? practiceId : "",
      )
    )
      return false;
    notificationTarget.current = undefined;
    setNotificationView(undefined);
    loadedRoute.current =
      (readOnly ? "study-detail" : "study-edit") +
      "/" +
      (r?.id || "new") +
      "/" +
      (readOnly ? practiceId : "");
    setSelected(r);
    setUsedType(selectedType(r, "used", rows("deck_types"), rows("decks")));
    setOpponentType(
      selectedType(r, "opponent", rows("deck_types"), rows("decks")),
    );
    editor?.commands.setContent(unifiedBody(r));
    setEditorText(
      editor?.state.doc.textBetween(0, editor.state.doc.content.size, "\n") ??
        "",
    );
    clean();
    return true;
  };
  const openNotificationStudy = async (target: NotificationTarget) => {
    const requestedUser = authUserRef.current;
    const conversation = await notificationConversation(target);
    if (requestedUser !== authUserRef.current) return;
    if (conversation.status !== "available")
      throw Error(
        "通知先が削除されたか、閲覧できません。お知らせを更新してください。",
      );
    if (
      !open(
        conversation.document,
        true,
        String(conversation.thread.practice_id ?? ""),
      )
    )
      return;
    notificationTarget.current = target;
    setNotificationView({ target, conversation });
    setTables((previous) => ({
      ...previous,
      documents: [
        ...(previous.documents ?? []).filter((d) => d.id !== target.documentId),
        conversation.document,
      ],
    }));
  };
  const retainNotificationReply = (threadId: string, commentId: string) => {
    if (notificationTarget.current?.threadId === threadId)
      notificationTarget.current = {
        ...notificationTarget.current,
        replyId: commentId,
      };
  };
  useEffect(() => {
    if (!["study-edit", "study-detail"].includes(page)) {
      loadedRoute.current = "";
      return;
    }
    const key = page + "/" + routeId + "/" + studyPracticeId;
    if (loadedRoute.current === key) return;
    notificationTarget.current = undefined;
    setNotificationView(undefined);
    const r =
      routeId && routeId !== "new"
        ? tables.documents?.find((d) => d.id === routeId)
        : undefined;
    if (routeId !== "new" && !r) return;
    loadedRoute.current = key;
    setSelected(r);
    setUsedType(
      selectedType(r, "used", tables.deck_types ?? [], tables.decks ?? []),
    );
    setOpponentType(
      selectedType(r, "opponent", tables.deck_types ?? [], tables.decks ?? []),
    );
    editor?.commands.setContent(unifiedBody(r));
    clean();
  }, [page, routeId, studyPracticeId, editor, tables.documents]);
  const practiceEditing =
    page === "practice-edit"
      ? rows("practices").find((p) => p.id === routeId)
      : undefined;
  const form = (event: React.FormEvent<HTMLFormElement>) =>
    Object.fromEntries(new FormData(event.currentTarget));
  const creationEnvironment =
    formatFilter === "エクストラ"
      ? (rows("environments").find((e) => formatOf(e) === "エクストラ")?.id ??
        current)
      : current;
  const envSelect = (name = "environment_id", value = creationEnvironment) => (
    <EnvironmentChoice
      key={`${name}:${value}`}
      environments={rows("environments")}
      current={current}
      value={value}
      name={name}
    />
  );
  const field = (name: string, label: string, value = "", type = "text") => (
    <label>
      {label}
      <Input name={name} defaultValue={value} type={type} required />
    </label>
  );
  const message = async () => {
    await refresh();
    setError("保存しました");
  };

  return {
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
    refreshVersion,
    openNotificationStudy,
    notificationView,
    retainNotificationReply,
    rows,
    current,
    ownProfile,
    membershipStatus,
    role,
    save,
    rpc,
    routeId,
    studyPracticeId,
    clean,
    deckQuery,
    setDeckQuery,
    message,
    pending,
    environmentDraft,
    setEnvironmentDraft,
    adminFormat,
    setAdminFormat,
    form,
    field,
    abortSnapshot,
    query,
    setQuery,
    envFilter,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    fromFilter,
    setFromFilter,
    toFilter,
    setToFilter,
    fromVariant,
    setFromVariant,
    toVariant,
    setToVariant,
    open,
    environmentBadge,
    visibleDocuments,
    libraryDocuments,
    deckTaxonomy,
    clearFilters,
    chips,
    practiceEditing,
    creationEnvironment,
    envSelect,
    matchesFormat,
    list,
    shareSnapshot,
    deleteStudy,
    saveStudy,
    remove,
    images,
    selected,
    setSelected,
    usedType,
    setUsedType,
    opponentType,
    setOpponentType,
    editorText,
    editor,
  };
}
export type AppController = ReturnType<typeof useAppController>;
