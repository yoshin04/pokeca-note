import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

test("token-scoped invitation is readable before membership without exposing private practice data", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const status = JSON.parse(
    process.env.POKECA_LOCAL_STATUS_FILE
      ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
      : execFileSync("npx", ["supabase", "status", "-o", "json"], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
  );
  expect(new URL(status.API_URL).hostname).toBe("127.0.0.1");
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
  const anonymous = createClient(status.API_URL, status.ANON_KEY, options);
  const ids: string[] = [];
  const practiceId = randomUUID();
  let server: ChildProcess | undefined;
  const checked = async <T>(
    request: PromiseLike<{ data: T; error: unknown }>,
  ) => {
    const result = await request;
    if (result.error) throw result.error;
    return result.data;
  };
  try {
    const accounts = [];
    for (const active of [true, false, true]) {
      const email = `invite-${randomUUID()}@example.invalid`,
        password = randomUUID() + "Aa1!";
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (created.error) throw created.error;
      ids.push(created.data.user.id);
      await checked(
        admin
          .from("profiles")
          .update({ status: active ? "active" : "pending", role: "guest" })
          .eq("id", created.data.user.id),
      );
      const client = createClient(status.API_URL, status.ANON_KEY, options);
      const login = await client.auth.signInWithPassword({ email, password });
      if (login.error) throw login.error;
      accounts.push({ client, session: login.data.session! });
    }
    await checked(
      admin
        .from("practices")
        .insert({
          id: practiceId,
          owner: ids[0],
          title: "PRIVATE_STRATEGY_NOT_AN_INVITATION",
          location: "案内用会場・長い場所でも横にはみ出さないことを確認",
          starts: "2099-01-03T01:00:00Z",
          ends: "2099-01-03T04:30:00Z",
          environment_id: "00000000-0000-0000-0000-000000000001",
        }),
    );
    await checked(
      admin
        .from("participants")
        .insert({ practice_id: practiceId, user_id: ids[0] }),
    );
    const link = await checked(
      accounts[0].client.rpc("create_practice_invitation_link", {
        target: practiceId,
        hours: 24,
        invitation_name: "公開用の練習案内・初めて参加する方へ",
      }),
    );
    const projection = await checked(
      anonymous.rpc("practice_invitation_preview", { token: link.token }),
    );
    expect(Object.keys(projection).sort()).toEqual([
      "ends",
      "location",
      "starts",
      "time_zone",
      "title",
    ]);
    expect(projection.title).toBe("公開用の練習案内・初めて参加する方へ");
    expect(JSON.stringify(projection)).not.toContain("PRIVATE_STRATEGY");
    expect(
      (await anonymous.from("practice_join_links").select("*")).error,
    ).toBeTruthy();
    const raw = await anonymous
      .from("practices")
      .select("*")
      .eq("id", practiceId);
    expect(raw.error || raw.data?.length === 0).toBeTruthy();
    expect(
      (await anonymous.rpc("join_practice_link", { token: link.token })).error,
    ).toBeTruthy();
    expect(
      (
        await accounts[1].client.rpc("join_practice_link", {
          token: link.token,
        })
      ).error,
    ).toBeTruthy();
    expect(
      (
        await accounts[1].client.rpc("practice_invitation_preview", {
          token: link.token,
        })
      ).data,
    ).toEqual(projection);
    for (const token of ["bad", "0".repeat(64)])
      expect(
        (await anonymous.rpc("practice_invitation_preview", { token })).error,
      ).toBeTruthy();
    const old = await checked(
      accounts[0].client.rpc("create_practice_join_link", {
        target: practiceId,
        hours: 24,
      }),
    );
    expect(
      (
        await checked(
          anonymous.rpc("practice_invitation_preview", { token: old.token }),
        )
      ).title,
    ).toBe("練習会への招待");
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith("VITE_")),
    );
    server = spawn(
      "node",
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        "5223",
        "--strictPort",
        "--bypass-lock",
      ],
      {
        cwd: process.cwd(),
        env: {
          ...env,
          POKECA_PUBLIC_BUILD: "1",
          VITE_DATA_MODE: "supabase",
          VITE_SUPABASE_URL: status.API_URL,
          VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
        },
        stdio: "ignore",
      },
    );
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch("http://127.0.0.1:5223")).ok) break;
      } catch {
        /* own local startup */
      }
      await delay(100);
    }
    for (const width of [320, 375, 430, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
      });
      const page = await context.newPage();
      const leaked: string[] = [];
      page.on("request", (request) => {
        if (
          new URL(request.url()).hostname !== "127.0.0.1" &&
          request.url().includes(link.token)
        )
          leaked.push(request.url());
      });
      await page.goto(`http://127.0.0.1:5223/?practiceInvite=${link.token}`);
      const card = page.getByRole("region", { name: "練習リンクから参加" });
      await expect(
        card.getByRole("heading", { name: projection.title }),
      ).toBeVisible();
      await expect(card).toContainText("2099年1月3日（土） 10:00");
      await expect(card).toContainText("13:30");
      await expect(card).toContainText("Asia/Tokyo");
      await expect(card).toContainText(projection.location);
      await expect(
        card.getByRole("button", { name: "この練習に参加する" }),
      ).toHaveCount(0);
      expect(page.url()).not.toContain(link.token);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(leaked).toEqual([]);
      await page.screenshot({
        path: `/tmp/pokeca-item145-real-anonymous-${width}.png`,
        fullPage: true,
      });
      await context.close();
    }
    for (const index of [1, 2]) {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
      });
      await context.addInitScript(
        ({ session }) =>
          localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
        { session: accounts[index].session },
      );
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:5223/?practiceInvite=${link.token}`);
      const card = page.getByRole("region", { name: "練習リンクから参加" });
      await expect(
        card.getByRole("heading", { name: projection.title }),
      ).toBeVisible();
      if (index === 1)
        await expect(
          card.getByRole("button", { name: "この練習に参加する" }),
        ).toHaveCount(0);
      else {
        await card.getByRole("button", { name: "この練習に参加する" }).click();
        await expect(card).toHaveCount(0);
        expect(
          (
            await checked(
              admin
                .from("participants")
                .select("user_id")
                .eq("practice_id", practiceId)
                .eq("user_id", ids[index]),
            )
          ).length,
        ).toBe(1);
      }
      await context.close();
    }
    await checked(
      accounts[0].client.rpc("revoke_practice_join_link", { target: link.id }),
    );
    expect(
      (
        await anonymous.rpc("practice_invitation_preview", {
          token: link.token,
        })
      ).error,
    ).toBeTruthy();
    await checked(
      admin
        .from("practice_join_links")
        .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
        .eq("id", old.id),
    );
    expect(
      (await anonymous.rpc("practice_invitation_preview", { token: old.token }))
        .error,
    ).toBeTruthy();
    const reissued = await checked(
      accounts[0].client.rpc("create_practice_invitation_link", {
        target: practiceId,
        hours: 24,
        invitation_name: "再発行した案内",
      }),
    );
    expect(
      (
        await checked(
          anonymous.rpc("practice_invitation_preview", {
            token: reissued.token,
          }),
        )
      ).title,
    ).toBe("再発行した案内");
    const profiles = await checked(
      admin.from("profiles").select("id,role,status").in("id", ids),
    );
    expect(profiles.every((p) => p.role === "guest")).toBe(true);
    expect(profiles.find((p) => p.id === ids[1])?.status).toBe("pending");
  } finally {
    server?.kill();
    await checked(admin.from("practices").delete().eq("id", practiceId));
    for (const id of ids) await checked(admin.auth.admin.deleteUser(id));
  }
});
