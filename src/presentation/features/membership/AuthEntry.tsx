import { useEffect, useState } from "react";
import { Button } from "../../../shared/ui/Controls";
import { useServices } from "../../ServicesContext";

export function AuthEntry({
  run,
}: {
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const { loginProblem, signInGoogle } = useServices();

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
        座学や練習の記録をチームで共有できます。利用には管理者の承認または招待が必要です。
      </p>
      {problem && (
        <p className="notice" role="note">
          {problem}
        </p>
      )}
      <Button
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
      </Button>
      <Button disabled={checking} onClick={() => void check()}>
        認証設定を再確認
      </Button>
    </section>
  );
}
