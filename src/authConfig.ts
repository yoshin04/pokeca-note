export function authConfiguration(
  url: string | undefined,
  key: string | undefined,
): string {
  if (!url || !key)
    return "実認証の接続設定がありません。PCでは npm run dev:auth で起動してください。";
  try {
    const u = new URL(url);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash
    )
      throw Error();
  } catch {
    return "Supabaseの接続URLが不正です。設定を端末で確認してください。";
  }
  if (key.startsWith("sb_secret_"))
    return "ブラウザ用ではないキーが設定されています。公開キーに変更してください。";
  if (!key.startsWith("sb_publishable_")) {
    try {
      const payload = JSON.parse(
        atob(key.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")),
      );
      if (payload.role !== "anon") throw Error();
    } catch {
      return "Supabaseのanon/publicキーを設定してください。特権キーは使用できません。";
    }
  }
  return "";
}
export function pkceProblem(secure: boolean, subtle: boolean): string {
  return secure && subtle
    ? ""
    : "このHTTP/LANページでは安全なGoogleログインを開始できません。PCで http://127.0.0.1:5185/ を開くか、承認済みのHTTPS環境を使用してください。スマホのlocalhostはPCを指しません。";
}
