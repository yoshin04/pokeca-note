import { useEffect, useState } from "react";
import { configurationError } from "./data";
import { loginProblem, signInGoogle } from "./auth";
export function AuthEntry({
  run,
}: {
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const [problem, setProblem] = useState("認証設定を確認中です"),
    [checking, setChecking] = useState(true),
    [busy, setBusy] = useState(false);
  const check = async () => {
    setChecking(true);
    setProblem(await loginProblem());
    setChecking(false);
  };
  useEffect(() => {
    void check();
  }, []);
  return (
    <section>
      <h1>Googleでチームにログイン</h1>
      <p>
        実Supabase認証です。ログイン後も管理者の承認または有効な招待が必要です。
      </p>
      {problem && (
        <p className="notice" role="note">
          {problem}
        </p>
      )}
      <button
        disabled={checking || busy || Boolean(problem)}
        onClick={() =>
          void run(async () => {
            setBusy(true);
            try {
              await signInGoogle();
            } finally {
              setBusy(false);
            }
          })
        }
      >
        {busy ? "Googleへ移動中…" : "Googleでログイン"}
      </button>
      <button disabled={checking} onClick={() => void check()}>
        認証設定を再確認
      </button>
      {configurationError && (
        <p>
          設定値や秘密はこの画面に表示しません。端末で npm run auth:doctor
          を実行できます。
        </p>
      )}
    </section>
  );
}
