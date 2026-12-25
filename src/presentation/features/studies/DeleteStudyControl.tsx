import { useRef, useState } from "react";
import { Button } from "../../../shared/ui/Controls";
import type { StoredRecord } from "../../../application/records/stored-record";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");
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
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        onClick={() => {
          setDeleteError("");
          deleteDialog.current?.showModal();
          cancel.current?.focus();
        }}
      >
        この座学を削除
      </Button>
      <dialog
        ref={deleteDialog}
        className="delete-study-dialog"
        aria-labelledby={`delete-study-${document.id}`}
        aria-describedby={`delete-study-impact-${document.id}`}
        onCancel={(event) => {
          if (deleting) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      >
        <h2 id={`delete-study-${document.id}`}>この座学を削除しますか？</h2>
        <p>対象：{str(document, "title")}</p>
        <p id={`delete-study-impact-${document.id}`}>
          コメントや画像も削除されます。この操作は取り消せません。
        </p>
        {document.snapshot ? (
          <p>元の座学や他のコピーは残ります。</p>
        ) : (
          <>
            {(document.scope === "core" ||
              document.scope === "practice" ||
              rows("practice_studies").some(
                (r) => r.document_id === document.id,
              )) && <p>共有先からも見られなくなります。</p>}
            <p>他の座学にある、この座学へのリンクも開けなくなります。</p>
          </>
        )}
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="toolbar">
          <Button
            type="button"
            ref={cancel}
            autoFocus
            disabled={deleting}
            onClick={() => deleteDialog.current?.close()}
          >
            キャンセル
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={deleting}
            aria-busy={deleting || undefined}
            onClick={() => {
              if (lock.current) return;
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
            {deleting ? "削除中…" : "確定"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
