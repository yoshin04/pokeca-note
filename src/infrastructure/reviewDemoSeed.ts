import type { StoredRecord } from "../application/records/stored-record";
import { makeAnchor } from "../domain/studies/review-anchor";
/** Public, fictional token, accepted only by the offline demo's local adapter. */
export const reviewDemoInviteToken = "d".repeat(64);
export function reviewDemoSeed(): Record<string, StoredRecord[]> {
  const environment = "00000000-0000-0000-0000-000000000001";
  const used = {
    id: "review-demo-used",
    owner: null,
    family: "ドラパルト",
    name: "ドラパルト",
    icon: "ド",
    environment_id: environment,
    representative_pokemon: [],
  };
  const opponent = {
    id: "review-demo-opponent",
    owner: null,
    family: "タケルライコ",
    name: "タケルライコ",
    icon: "ラ",
    environment_id: environment,
    representative_pokemon: [],
  };
  const lines = [
    "これは操作確認用の架空の座学です。実際の資料や個人情報は入力しないでください。",
    "序盤は手札を整えてから攻める。相手の次の攻撃を確認します。",
    "同じ文章😀を選択できます。\n同じ文章😀をもう一度選ぶ場合も引用位置を保持します。",
  ];
  const plain = lines.join("\n");
  const own = {
    id: "review-demo-own",
    owner: "demo",
    title: "【架空】ドラパルト対ライコの序盤メモ",
    kind: "matchup",
    scope: "private",
    published: true,
    revision: 1,
    content_version: 1,
    environment_id: environment,
    body: {
      type: "doc",
      content: lines.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
    },
    plain,
    metadata: {
      unifiedBodyVersion: 1,
      deckTypeVersion: 1,
      used_type: used,
      opponent_type: opponent,
    },
  };
  const starts = new Date(Date.now() + 2 * 86400000).toISOString(),
    ends = new Date(Date.now() + 2 * 86400000 + 7200000).toISOString();
  return {
    profiles: [
      {
        id: "demo",
        role: "admin",
        status: "active",
        display_name: "架空の自分",
      },
      {
        id: "review-demo-peer",
        role: "core",
        status: "active",
        display_name: "架空メンバー",
      },
    ],
    deck_types: [used, opponent],
    documents: [
      own,
      {
        ...own,
        id: "review-demo-peer-study",
        owner: "review-demo-peer",
        title: "【架空】対面の確認ポイント",
        scope: "core",
      },
    ],
    practices: [
      {
        id: "review-demo-practice",
        owner: "demo",
        title: "【架空】週末の練習",
        starts,
        ends,
        environment_id: environment,
        location: "デモ会場",
      },
      {
        id: "review-demo-join",
        owner: "review-demo-peer",
        title: "【架空】リンクから参加する練習",
        starts,
        ends,
        environment_id: environment,
        location: "架空の会場",
      },
    ],
    participants: [
      {
        id: "review-demo-seat",
        practice_id: "review-demo-practice",
        user_id: "demo",
      },
    ],
    practice_plans: [],
    practice_studies: [],
    study_review_states: [],
    threads: [
      {
        id: "review-demo-thread",
        document_id: own.id,
        author: "review-demo-peer",
        resolved: false,
        anchor: makeAnchor(own.id, 1, plain, "手札を整えてから攻める"),
      },
    ],
    comments: [
      {
        id: "review-demo-comment",
        thread_id: "review-demo-thread",
        author: "review-demo-peer",
        body: "【架空コメント】この判断の理由をもう少し教えてください。",
      },
    ],
    study_notifications: [
      {
        id: "review-demo-notification",
        recipient: "demo",
        document_id: own.id,
        thread_id: "review-demo-thread",
        comment_id: "review-demo-comment",
        kind: "comment",
        created_at: new Date().toISOString(),
        read_at: null,
      },
    ],
    practice_join_links: [
      {
        id: "review-demo-link",
        public_name: "【架空】週末の公開練習会",
        practice_id: "review-demo-join",
        created_by: "review-demo-peer",
        token_hash:
          "d91323a5298f3b9f814db29efaa271f24fbdccedfdd062491b8abc8e07b7fb69",
        expires_at: starts,
        revoked_at: null,
      },
    ],
  };
}
