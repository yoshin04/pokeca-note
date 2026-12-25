import type { SupabaseClient } from "@supabase/supabase-js";
import { pkceProblem } from "./authConfig";
export function createAuth(
  db: SupabaseClient | null,
  demo: boolean,
  configurationError: string,
) {
  const key = "pokeca-pending-invite";
  function captureInvite() {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("invite");
    if (token !== null) {
      if (/^[0-9a-f]{64}$/.test(token) || (demo && token.startsWith("demo-"))) {
        sessionStorage.setItem(key, token);
        sessionStorage.removeItem("pokeca-invite-error");
      } else {
        sessionStorage.removeItem(key);
        sessionStorage.setItem(
          "pokeca-invite-error",
          "招待リンクが無効です。管理者に新しい招待を依頼してください。",
        );
      }
      url.searchParams.delete("invite");
      history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
    return sessionStorage.getItem(key) ?? "";
  }
  const practiceKey = "pokeca-pending-practice-invite";
  function capturePracticeInvite() {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("practiceInvite");
    let invalid = false;
    if (token !== null) {
      if (/^[0-9a-f]{64}$/.test(token))
        sessionStorage.setItem(practiceKey, token);
      else {
        sessionStorage.removeItem(practiceKey);
        invalid = true;
      }
      url.searchParams.delete("practiceInvite");
      history.replaceState(
        { ...history.state },
        "",
        url.pathname + url.search + url.hash,
      );
    }
    return invalid ? "invalid" : (sessionStorage.getItem(practiceKey) ?? "");
  }
  function clearInvite() {
    sessionStorage.removeItem(key);
  }
  let redirect: Promise<void> | undefined;
  function finishAuthRedirect() {
    if (!db) return Promise.resolve();
    if (!redirect)
      redirect = (async () => {
        const url = new URL(window.location.href);
        if (url.pathname !== "/auth/callback") return;
        try {
          const error =
            url.searchParams.get("error") ??
            (url.searchParams.has("error_description")
              ? "provider_error"
              : null);
          if (error)
            throw Error(
              error === "access_denied"
                ? "Googleログインがキャンセルされました。もう一度ログインできます。"
                : "Google認証を完了できませんでした。設定と戻り先を確認して再試行してください。",
            );
          const code = url.searchParams.get("code");
          if (!code)
            throw Error(
              "認証コードがありません。最初のログイン画面からやり直してください。",
            );
          const problem = pkceProblem(
            window.isSecureContext,
            Boolean(globalThis.crypto?.subtle),
          );
          if (problem) throw Error(problem);
          if (code) {
            const result = await db!.auth.exchangeCodeForSession(code);
            if (result.error)
              throw Error(
                "認証コードが無効・期限切れか、開始したブラウザと異なります。同じブラウザの同じURLでログインをやり直してください。",
              );
          }
        } finally {
          history.replaceState({}, "", "/");
        }
      })();
    return redirect;
  }
  async function loginProblem() {
    if (demo) return "デモでは実認証を行いません";
    if (configurationError) return configurationError;
    const problem = pkceProblem(
      window.isSecureContext,
      Boolean(globalThis.crypto?.subtle),
    );
    if (problem) return problem;
    const api = new URL(import.meta.env.VITE_SUPABASE_URL);
    if (
      !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(api.hostname)
    )
      return "この端末のlocalhostはPCを指しません。到達可能な認証APIとHTTPSを設定してください。";
    try {
      const response = await fetch(
        new URL(
          "auth/v1/settings",
          api.href.endsWith("/") ? api.href : api.href + "/",
        ),
        {
          headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok)
        return "ログインに接続できません。時間をおいて再試行してください。";
      const settings = await response.json();
      return settings.external?.google === true
        ? ""
        : "Googleログインを準備中です。管理者に確認してください。";
    } catch {
      return "ログインに接続できません。通信状態を確認して再試行してください。";
    }
  }
  async function signInGoogle() {
    if (!db) throw Error(configurationError || "デモでは実認証を行いません");
    const problem = await loginProblem();
    if (problem) throw Error(problem);
    const { data, error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: new URL("/auth/callback", location.origin).href,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data.url)
      throw Error(
        "ログインを開始できません。認証設定と通信を確認して再試行してください。",
      );
    const url = new URL(data.url);
    if (
      url.origin !== new URL(import.meta.env.VITE_SUPABASE_URL).origin ||
      url.searchParams.get("code_challenge_method")?.toLowerCase() !== "s256"
    )
      throw Error(
        "安全なPKCEログインを準備できません。設定を確認してください。",
      );
    location.assign(url.href);
  }
  async function signOut() {
    if (db) {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error)
        throw Error(
          "この端末からログアウトしましたが、サーバーでのセッション失効を確認できません。通信復旧後に確認してください。",
        );
    }
  }

  return {
    capturePracticeInvite,
    clearPracticeInvite: () => sessionStorage.removeItem(practiceKey),
    captureInvite,
    clearInvite,
    finishAuthRedirect,
    loginProblem,
    signInGoogle,
    signOut,
    inviteError: () => sessionStorage.getItem("pokeca-invite-error") ?? "",
    pendingInvite: () => sessionStorage.getItem(key) ?? "",
    async sessionUser() {
      if (!db) return "";
      const { data, error } = await db.auth.getSession();
      if (error)
        throw Error(
          "セッションを復元できません。ログインをやり直してください。",
        );
      return data.session?.user.id ?? "";
    },
    watchSession(changed: (id: string) => void) {
      if (!db) return () => {};
      const { data } = db.auth.onAuthStateChange((_event, session) =>
        changed(session?.user.id ?? ""),
      );
      return () => data.subscription.unsubscribe();
    },
    async verifiedUser() {
      if (!db) return demo;
      const { data, error } = await db.auth.getUser();
      return !error && Boolean(data.user);
    },
  };
}
