import { useRef, useState } from "react";
import { Button, Input } from "../../../shared/ui/Controls";
import type { StoredRecord } from "../../../application/records/stored-record";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");
const scopeLabel: Record<string, string> = {
  private: "自分のみ",
  core: "コア共通",
  practice: "参加者限定",
};
export function DeleteStudyControl({
  document,
  rows,
  disabled = false,
  afterDelete,
  onDeleted,
  onWarning,
}: {
  document: StoredRecord;
  rows: (table: string) => StoredRecord[];
  disabled?: boolean;
  afterDelete: () => Promise<void>;
  onDeleted: () => Promise<void>;
  onWarning: (message: string) => void;
}) {
  const { deleteStudy } = useServices();
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        onClick={() => {
          setDeleteConfirmed(false);
          setDeleteError("");
          deleteDialog.current?.showModal();
          cancel.current?.focus();
        }}
      >
        この座学を削除
      </Button>
      <dialog
        ref={deleteDialog}
        aria-labelledby={`delete-study-${document.id}`}
        onCancel={(event) => {
          if (deleting) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      >
        <h2 id={`delete-study-${document.id}`}>座学の削除確認</h2>
        <p>対象：{str(document, "title")}</p>
        {document.snapshot ? (
          <p>
            旧固定共有版は独立したコピーです。この固定版とそのコメント・専用画像だけを削除します。
            原本・他の独立コピーとその画像は残ります。 共有先：
            {str(
              rows("practices").find((p) => p.id === document.practice_id),
              "title",
            ) || "練習回（名称を取得できません）"}
          </p>
        ) : (
          <>
            <p>
              参照共有は同じ原本を表示しています。削除すると次の共有先からも閲覧できなくなり、
              この座学のコメント・専用画像も削除されます。旧固定共有版などの独立コピーは残ります。
            </p>
            <p>共有範囲：{scopeLabel[str(document, "scope")] || "不明"}</p>
            <ul>
              {rows("practice_studies")
                .filter((r) => r.document_id === document.id)
                .map((r) => (
                  <li key={String(r.practice_id)}>
                    {str(
                      rows("practices").find((p) => p.id === r.practice_id),
                      "title",
                    ) || "練習回（名称を取得できません）"}
                  </li>
                ))}
            </ul>
          </>
        )}
        <p>
          共有先から外す操作とは異なり、元の座学自体を削除します。関連座学に保存済みの参照は開けなくなります。取り消せません。
        </p>
        <label>
          <Input
            type="checkbox"
            checked={deleteConfirmed}
            disabled={deleting}
            onChange={(event) => setDeleteConfirmed(event.target.checked)}
          />
          削除の影響を確認しました
        </label>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="toolbar">
          <Button
            type="button"
            ref={cancel}
            autoFocus
            disabled={deleting}
            onClick={() => deleteDialog.current?.close()}
          >
            取消
          </Button>
          <Button
            type="button"
            disabled={!deleteConfirmed || deleting}
            onClick={() => {
              if (lock.current || !deleteConfirmed) return;
              lock.current = true;
              setDeleting(true);
              setDeleteError("");
              void (async () => {
                try {
                  const result = await deleteStudy({
                    ...document,
                    sharedPracticeIds: rows("practice_studies")
                      .filter((r) => r.document_id === document.id)
                      .map((r) => r.practice_id),
                  });
                  try {
                    await afterDelete();
                  } catch {
                    onWarning(
                      "座学は削除しましたが端末の下書きを消去できませんでした。端末の保存データを確認してください",
                    );
                  }
                  deleteDialog.current?.close();
                  await onDeleted();
                  if (result.cleanupPending)
                    onWarning(
                      "座学は削除しました。画像回収は未完了です。座学一覧から再試行できます",
                    );
                } catch (error) {
                  setDeleteError(
                    userMessage(error) +
                      " 削除状態を再確認して再試行してください。",
                  );
                } finally {
                  lock.current = false;
                  setDeleting(false);
                }
              })();
            }}
          >
            {deleting ? "削除中…" : deleteError ? "削除を再試行" : "削除を確定"}
          </Button>
        </div>
        <p>
          Enterキーでは削除しません。確定ボタンをクリックまたはタップしてください。
        </p>
      </dialog>
    </>
  );
}
