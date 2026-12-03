import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import type { Database } from "../../src/types/database";

type Route = {
  label: string;
  path: string;
  source: string;
  visit: (page: Page) => Locator;
  ready: (page: Page) => Locator;
  sourceReady: (page: Page) => Locator;
};

const testProjectRef = "ktqfbbiiccyaedshjdco";
const testSupabaseOrigin = `https://${testProjectRef}.supabase.co`;
const fixtureEmail = /^nexus-e2e-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}@example\.com$/i;
const repetitions = 3;

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing test setting: ${name}`);
  return value;
}

function nav(page: Page, name: string) {
  return page.getByRole("navigation", { name: "Разделы NEXUS" })
    .getByRole("link", { name, exact: true });
}

function dialogues(page: Page) {
  return page.getByRole("complementary", { name: "Диалоги" });
}

async function inFreshPage<T>(browser: Browser, options: BrowserContextOptions, run: (page: Page) => Promise<T>) {
  const context = await browser.newContext(options);
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

function summary(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  return {
    medianMs: sorted[Math.floor(sorted.length / 2)],
    rangeMs: [sorted[0], sorted.at(-1)],
    samplesMs: values,
  };
}

async function documentLoad(page: Page, route: Route) {
  const started = performance.now();
  const response = await page.goto(route.path, { waitUntil: "commit" });
  expect(response?.status()).toBe(200);
  await expect(route.ready(page)).toBeVisible();
  const usefulMs = Math.round(performance.now() - started);
  const ttfbMs = await page.evaluate(() => {
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return Math.round(navigation.responseStart - navigation.startTime);
  });
  return { usefulMs, ttfbMs };
}

async function clickLoad(page: Page, route: Route) {
  const destination = new URL(route.path, page.url());
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  const link = route.visit(page);
  await link.scrollIntoViewIfNeeded();
  const started = performance.now();
  await link.click();
  await expect(route.ready(page)).toBeVisible();
  const usefulMs = Math.round(performance.now() - started);
  await expect(page).toHaveURL(destination.href);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
  return usefulMs;
}

// Uses disposable accounts in the isolated test project. The run removes its
// post and conversation; account cleanup belongs to the fixture owner.
test.use({ trace: "off", screenshot: "off", video: "off" });
test("records useful authenticated content in fresh tabs and on repeat navigation", async ({ browser }) => {
  test.skip(process.env.NEXUS_E2E_PERFORMANCE !== "1", "Requires the opt-in, a local production build and two disposable test users.");
  test.setTimeout(240_000);
  const baseURL = new URL(setting("NEXUS_E2E_BASE_URL"));
  if (baseURL.protocol !== "http:" || baseURL.hostname !== "127.0.0.1" || baseURL.href !== `${baseURL.origin}/`) {
    throw new Error("Performance measurements require the local production-mode server on 127.0.0.1.");
  }
  const supabaseURL = new URL(setting("NEXT_PUBLIC_SUPABASE_URL"));
  if (supabaseURL.href !== `${testSupabaseOrigin}/`) {
    throw new Error("Performance fixtures are restricted to nexus-storage-test.");
  }
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || setting("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const email = setting("NEXUS_E2E_EMAIL");
  const password = setting("NEXUS_E2E_PASSWORD");
  const otherEmail = setting("NEXUS_E2E_OTHER_EMAIL");
  if (!fixtureEmail.test(email) || !fixtureEmail.test(otherEmail) || email.toLowerCase() === otherEmail.toLowerCase()) {
    throw new Error("Use two distinct nexus-e2e-<UUID>@example.com fixture accounts.");
  }

  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const author = createClient<Database>(supabaseURL.origin, key, { auth });
  const other = createClient<Database>(supabaseURL.origin, key, { auth });
  const cleanup = createClient<Database>(supabaseURL.origin, setting("NEXUS_STORAGE_TEST_SERVICE_ROLE_KEY"), { auth });
  const postText = `NEXUS perf post ${randomUUID()}`;
  const messageText = `NEXUS perf message ${randomUUID()}`;
  let authorId: string | undefined;
  let postId: string | undefined;
  let newDirectKey: string | undefined;
  try {
    const login = await author.auth.signInWithPassword({ email, password });
    if (login.error || !login.data.user) throw new Error("Could not sign in the performance author.");
    authorId = login.data.user.id;
    const otherLogin = await other.auth.signInWithPassword({ email: otherEmail, password: setting("NEXUS_E2E_OTHER_PASSWORD") });
    if (otherLogin.error || !otherLogin.data.user) throw new Error("Could not sign in the performance peer.");
    const peerId = otherLogin.data.user.id;
    const existing = await author.rpc("get_conversation_summaries");
    if (existing.error || existing.data.some(({ other_id }) => other_id === peerId)) {
      throw new Error("Use a disposable pair without a pre-existing direct conversation.");
    }
    const profile = await author.from("profiles").select("username").eq("id", authorId).single();
    if (profile.error) throw new Error("Could not read the author's test profile.");
    newDirectKey = [authorId, peerId].sort().join(":");
    const profilePath = `/profile/${profile.data.username}`;
    const post = await author.from("posts").insert({ author_id: authorId, content: postText }).select("id").single();
    if (post.error) throw new Error("Could not seed the performance post.");
    postId = post.data.id;
    const conversation = await author.rpc("get_or_create_direct_conversation", { p_other_user_id: peerId });
    if (conversation.error) throw new Error("Could not seed the performance conversation.");
    const threadPath = `/messages?conversation=${conversation.data}`;
    // Send from the account reading the thread, so repeated opens use the same read state.
    const message = await author.rpc("send_message", {
      p_conversation_id: conversation.data,
      p_client_nonce: randomUUID(),
      p_body: messageText,
      p_attachments: [],
    });
    if (message.error) throw new Error("Could not seed the performance message.");

    const storageState = await inFreshPage(browser, { baseURL: baseURL.origin }, async (page) => {
      try {
        await page.goto("/login");
        await page.getByLabel("Email", { exact: true }).fill(email);
        await page.getByLabel("Пароль", { exact: true }).fill(password);
        await page.getByRole("button", { name: "Войти в NEXUS", exact: true }).click();
        await expect(page).toHaveURL(/\/feed(?:\?|$)/);
        await expect(page.getByText(postText, { exact: true })).toBeVisible();
        const state = await page.context().storageState();
        const cookieName = `sb-${testProjectRef}-auth-token`;
        if (!state.cookies.some(({ name }) => name === cookieName || name.startsWith(`${cookieName}.`))) {
          throw new Error("Unexpected browser auth project.");
        }
        return state;
      } catch {
        throw new Error("Browser sign-in failed. Check that the local server uses the isolated Supabase configuration.");
      }
    });

    const musicReady = (page: Page) => page.getByRole("heading", { name: "Музыка", exact: true });
    const chatReady = (page: Page) => dialogues(page).getByText(messageText, { exact: true });
    const routes: Route[] = [
      {
        label: "feed",
        path: "/feed",
        source: "/music",
        visit: (page) => nav(page, "Лента"),
        ready: (page) => page.locator("main .post-card").getByText(postText, { exact: true }),
        sourceReady: musicReady,
      },
      {
        label: "profile",
        path: profilePath,
        source: "/music",
        visit: (page) => nav(page, "Мой профиль"),
        ready: (page) => page.locator("main .profile-name p").filter({ hasText: `@${profile.data.username}` }),
        sourceReady: musicReady,
      },
      {
        label: "chats",
        path: "/messages",
        source: "/music",
        visit: (page) => nav(page, "Сообщения"),
        ready: chatReady,
        sourceReady: musicReady,
      },
      {
        label: "thread",
        path: threadPath,
        source: "/messages",
        visit: (page) => dialogues(page).getByRole("link").filter({ hasText: messageText }),
        ready: (page) => page.getByRole("region", { name: "Переписка" }).getByText(messageText, { exact: true }),
        sourceReady: chatReady,
      },
    ];

    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = { baseURL: baseURL.origin, viewport, storageState };
      for (const route of routes) {
        const document = { useful: [] as number[], ttfb: [] as number[] };
        const firstClick: number[] = [];
        const repeatClick: number[] = [];
        for (let repetition = 0; repetition < repetitions; repetition++) {
          const direct = await inFreshPage(browser, context, (page) => documentLoad(page, route));
          document.useful.push(direct.usefulMs);
          document.ttfb.push(direct.ttfbMs);
          await inFreshPage(browser, context, async (page) => {
            await page.goto(route.source, { waitUntil: "load" });
            await expect(route.sourceReady(page)).toBeVisible();
            firstClick.push(await clickLoad(page, route));
            await nav(page, route.source === "/music" ? "Музыка" : "Сообщения").click();
            await expect(page).toHaveURL(new URL(route.source, baseURL).href);
            await expect(route.sourceReady(page)).toBeVisible();
            repeatClick.push(await clickLoad(page, route));
          });
        }
        console.log(JSON.stringify({
          viewport: viewport.width,
          route: route.label,
          freshDocument: summary(document.useful),
          ttfb: summary(document.ttfb),
          firstClick: summary(firstClick),
          repeatClick: summary(repeatClick),
        }));
      }
    }
  } finally {
    const results = await Promise.allSettled([
      authorId ? author.from("posts").delete().eq("author_id", authorId).eq("content", postText).select("id") : null,
      newDirectKey ? cleanup.from("conversations").delete().eq("direct_key", newDirectKey) : null,
      other.auth.signOut({ scope: "local" }),
    ]);
    await author.auth.signOut({ scope: "local" });
    const deletion = results[0];
    const direct = results[1];
    if (deletion.status === "rejected" || deletion.value?.error || (postId && deletion.value?.data?.[0]?.id !== postId) ||
      direct.status === "rejected" || direct.value?.error) {
      throw new Error("Benchmark fixture cleanup failed. Check only this run's test post and dialogue.");
    }
  }
});
