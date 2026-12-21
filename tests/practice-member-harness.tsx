import { useState } from "react";
import { createRoot } from "react-dom/client";
import { PracticeMembers } from "../src/presentation/features/practices/PracticeMembers";
import type { StoredRecord } from "../src/application/records/stored-record";
import "../src/presentation/style.css";
function Harness() {
  const [participants, setParticipants] = useState<StoredRecord[]>([]);
  const [submit, setSubmit] = useState(0);
  const [saves, setSaves] = useState(0);
  const [lookups, setLookups] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [cancelAttempt, setCancelAttempt] = useState(0);
  const nonadmin = new URLSearchParams(location.search).has("nonadmin");
  const members = [
    { id: "a", display_name: "会員A", status: "active", role: "core" },
    { id: "b", display_name: "会員B", status: "active", role: "guest" },
  ];
  return (
    <main>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmit((n) => n + 1);
        }}
      >
        <PracticeMembers
          practice={{ id: "practice", owner: "owner" }}
          user="owner"
          profiles={[{ id: "owner", role: nonadmin ? "core" : "admin" }]}
          participants={participants}
          rpc={async (name, args) => {
            if (name === "admin_members") {
              setLookups((n) => n + 1);
              if (!lookups) throw Error("一覧通信エラー");
              return new URLSearchParams(location.search).has("suspend") &&
                lookups > 1
                ? members.map((m) => ({ ...m, status: "suspended" }))
                : members;
            }
            if (name === "remove_participant") {
              setCancelAttempt((n) => n + 1);
              if (!cancelAttempt) throw Error("取消通信エラー");
              setParticipants((rows) =>
                rows.filter((r) => r.user_id !== args.member),
              );
            }
          }}
          save={async (_table, row) => {
            setSaves((n) => n + 1);
            await new Promise((resolve) => setTimeout(resolve, 100));
            if (row.user_id === "b" && attempt === 0) {
              setAttempt(1);
              throw Error("追加通信エラー");
            }
            const saved = { id: String(row.user_id), ...row };
            setParticipants((rows) => [...rows, saved]);
            return saved;
          }}
          refresh={async () => {}}
        />
        <output aria-label="親フォーム送信">{submit}</output>
        <output aria-label="追加要求">{saves}</output>
        <output aria-label="一覧要求">{lookups}</output>
      </form>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
