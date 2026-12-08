import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page, type Route } from "@playwright/test";
import type { Database } from "../../src/types/database";

type ProfileSnapshot =
  Database["public"]["Functions"]["update_my_profile"]["Args"];
const testProjectRef = "ktqfbbiiccyaedshjdco";
const testProjectUrl = `https://${testProjectRef}.supabase.co`;
const testEmail = /^nexus-e2e-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}@example\.com$/i;
const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const liveVariables = [
  "NEXUS_E2E_EMAIL",
  "NEXUS_E2E_PASSWORD",
  "NEXUS_E2E_OTHER_EMAIL",
  "NEXUS_E2E_OTHER_PASSWORD",
];
const liveReady =
  process.env.NEXUS_E2E_LIVE === "1" &&
  liveVariables.every((name) => Boolean(process.env[name]));
const signupReady =
  process.env.NEXUS_E2E_SIGNUP === "1" &&
  Boolean(
    process.env.NEXUS_E2E_SIGNUP_EMAIL && process.env.NEXUS_E2E_SIGNUP_PASSWORD,
  );

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing test setting: ${name}`);
  return value;
}

function requireIsolatedTarget(baseURL: string | undefined) {
  const app = URL.parse(baseURL ?? "http://127.0.0.1:3000");
  if (!app || app.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(app.hostname) ||
    app.href !== `${app.origin}/` || URL.parse(setting("NEXT_PUBLIC_SUPABASE_URL"))?.href !== `${testProjectUrl}/`)
    throw new Error("Live writes require a loopback NEXUS server using nexus-storage-test.");
  return app.origin;
}

function dedicatedEmail(name: string) {
  const email = setting(name);
  if (!testEmail.test(email)) throw new Error(`Use a disposable nexus-e2e-<UUID>@example.com account for ${name}.`);
  return email;
}

async function authenticateFixture(key: string, email: string, password: string) {
  const client = createClient<Database>(testProjectUrl, key, clientOptions);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error("Could not authenticate an isolated fixture account.");
  return { client, userId: data.user.id };
}

async function fillCredentials(page: Page, email: string, password: string) {
  try {
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
  } catch {
    throw new Error("Could not fill the isolated authentication form.");
  }
}

async function login(page: Page, origin: string, email: string, password: string) {
  await page.goto(`${origin}/login`);
  if (new URL(page.url()).origin !== origin) throw new Error("The test login redirected outside the isolated app.");
  const button = page.getByRole("button", {
    name: "Войти в NEXUS",
    exact: true,
  });
  await expect(
    button,
    "Configure the test Supabase project before running live tests",
  ).toBeEnabled();
  await fillCredentials(page, email, password);
  await button.click();
  await expect(page).toHaveURL(/\/feed(?:\?|$)/);
  await expect(
    page.getByRole("heading", { level: 1, name: /^Студенческая лента/ }),
  ).toBeVisible();
  const authCookies = (await page.context().cookies(page.url())).filter(({ name }) =>
    /^sb-.*-auth-token(?:\.\d+)?$/.test(name),
  );
  expect(authCookies.length > 0 && authCookies.every(({ name }) =>
    name === `sb-${testProjectRef}-auth-token` || name.startsWith(`sb-${testProjectRef}-auth-token.`),
  ), "The browser session must belong to nexus-storage-test").toBe(true);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?notice=signed_out$/);
  await expect(page.getByRole("status")).toHaveText(
    "Вы вышли из аккаунта на этом устройстве.",
  );
}

async function readProfileSnapshot(page: Page): Promise<ProfileSnapshot> {
  const course = await page.getByLabel("Курс", { exact: true }).inputValue();
  const avatar = await page.getByLabel(/Ссылка на аватар/).inputValue();
  return {
    p_first_name: await page.getByLabel("Имя", { exact: true }).inputValue(),
    p_last_name: await page.getByLabel("Фамилия", { exact: true }).inputValue(),
    p_username: await page.getByLabel("Username", { exact: true }).inputValue(),
    p_avatar_url: avatar || null,
    p_bio: await page.getByLabel("О себе", { exact: true }).inputValue(),
    p_specialty: await page
      .getByLabel("Специальность", { exact: true })
      .inputValue(),
    p_course: course ? Number(course) : null,
    p_group_name: await page.getByLabel("Группа", { exact: true }).inputValue(),
    p_interest_ids: await page
      .locator('input[name="interests"]:checked')
      .evaluateAll((inputs) =>
        inputs.map((input) => (input as HTMLInputElement).value),
      ),
  };
}

async function cleanUpAuthor(
  author: Awaited<ReturnType<typeof authenticateFixture>>,
  profile: ProfileSnapshot,
  postText: string,
) {
  const { client, userId } = author;
  const [post, restored] = await Promise.all([
    client.from("posts").delete().eq("author_id", userId).eq("content", postText),
    client.rpc("update_my_profile", profile),
  ]);
  if (post.error || restored.error) throw new Error("Could not clean up the test post or restore the author's profile.");
}

async function cleanUpConversation(admin: SupabaseClient<Database>, directKey: string, paths: Set<string>) {
  // The pair had no conversation at the start. Remove only this pair and the observed upload paths.
  const removed = paths.size ? await admin.storage.from("message-files").remove([...paths]) : null;
  const conversation = await admin.from("conversations").delete().eq("direct_key", directKey);
  if (removed?.error || conversation.error) throw new Error("Could not clean up the isolated conversation or its upload.");
}

async function expectMobileWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

// Auth form values and session traffic must not be saved to browser artifacts.
test.use({ trace: "off", screenshot: "off", video: "off" });

test.describe("live Supabase", () => {
  // Closing the page also prevents an automatic failure snapshot of signed file links.
  test.afterEach(async ({ page }) => {
    await page.close();
  });

  test("two real users complete profile, post, comment and private message flow", async ({ page, baseURL }) => {
    test.skip(
      !liveReady,
      "Requires NEXUS_E2E_LIVE=1 and both dedicated users' email/password settings.",
    );
    test.setTimeout(240_000);
    const origin = requireIsolatedTarget(baseURL);
    const email = dedicatedEmail("NEXUS_E2E_EMAIL");
    const password = setting("NEXUS_E2E_PASSWORD");
    const otherEmail = dedicatedEmail("NEXUS_E2E_OTHER_EMAIL");
    const otherPassword = setting("NEXUS_E2E_OTHER_PASSWORD");
    if (email.toLowerCase() === otherEmail.toLowerCase())
      throw new Error(
        "Live scenario requires two different dedicated accounts.",
      );
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      setting("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    // The runner uses this key only for fixture checks and cleanup. The browser uses real user sessions.
    const admin = createClient<Database>(testProjectUrl, setting("NEXUS_STORAGE_TEST_SERVICE_ROLE_KEY"), clientOptions);
    const author = await authenticateFixture(supabaseKey, email, password);
    const other = await authenticateFixture(supabaseKey, otherEmail, otherPassword);
    const directKey = [author.userId, other.userId].sort().join(":");
    const marker = randomUUID().replaceAll("-", "").slice(0, 16);
    const username = `e2e_${marker}`;
    const group = `E2E-${marker.slice(0, 8)}`;
    const postText = `Проверка NEXUS: публикация ${marker}`;
    const commentText = `Проверка NEXUS: комментарий ${marker}`;
    let originalProfile: ProfileSnapshot | undefined;
    let conversationMayExist = false;
    const uploadPaths = new Set<string>();

    try {
      const prior = await admin.from("conversations").select("id").eq("direct_key", directKey).maybeSingle();
      if (prior.error || prior.data) throw new Error("Use isolated fixture users without an existing direct conversation.");
      await test.step("A signs in and saves a profile with an interest", async () => {
        await login(page, origin, email, password);
        await page
          .getByRole("link", { name: "Настроить профиль", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "Больше о тебе.", exact: true }),
        ).toBeVisible();
        const snapshot = await readProfileSnapshot(page);
        await page.getByLabel("Имя", { exact: true }).fill("Тест");
        await page.getByLabel("Фамилия", { exact: true }).fill("Сообщества");
        await page.getByLabel("Username", { exact: true }).fill(username);
        await page.getByLabel(/Ссылка на аватар/).fill("");
        await page
          .getByLabel("О себе", { exact: true })
          .fill(`Автоматическая проверка профиля ${marker}`);
        await page
          .getByLabel("Специальность", { exact: true })
          .fill("Информационные системы");
        await page.getByLabel("Курс", { exact: true }).selectOption("2");
        await page.getByLabel("Группа", { exact: true }).fill(group);
        for (const checkbox of await page
          .getByRole("checkbox", { checked: true })
          .all())
          await checkbox.uncheck();
        const interest = page.getByRole("checkbox").first();
        await expect(
          interest,
          "The migration must populate the interests catalog",
        ).toBeVisible();
        const interestName = (
          await page.locator(".interest-option").first().innerText()
        ).trim().replace(/^#/, "");
        await interest.check();
        originalProfile = snapshot;
        await page
          .getByRole("button", { name: "Сохранить профиль", exact: true })
          .click();
        await expect(page).toHaveURL(
          new RegExp(`/profile/${username}\\?saved=1$`),
        );
        await expect(page.getByRole("main").getByRole("status")).toHaveText("Профиль сохранён.");
        await page.reload();
        await expect(
          page.getByRole("heading", { name: "Тест Сообщества", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText(`@${username}`, { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText(`2 курс · ${group}`, { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("region", { name: "Созвездие интересов" }).locator(".tag"),
        ).toContainText(interestName);
      });

      let postPath = "";
      await test.step("A opens the Pulse composer at 390 px, publishes and uses a shortcut", async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page
          .getByRole("link", { name: "В студенческую ленту", exact: true })
          .click();
        await expectMobileWidth(page);
        await page.getByRole("link", { name: "Создать публикацию", exact: true }).click();
        await expect(page).toHaveURL(/\/feed#post-content$/);
        const composer = page.getByLabel("Текст публикации", { exact: true });
        await expect(composer).toBeInViewport();
        await composer.fill(postText);
        await page
          .getByRole("button", { name: "Опубликовать", exact: true })
          .click();
        await expect(page.getByRole("main").getByRole("status")).toHaveText(
          "Публикация добавлена в ленту.",
        );
        const article = page
          .getByRole("article")
          .filter({ has: page.getByText(postText, { exact: true }) });
        await expect(article).toBeVisible();
        const href = await article
          .getByRole("link", { name: "Открыть публикацию", exact: true })
          .getAttribute("href");
        if (!href || !/^\/posts\/[0-9a-f-]+$/.test(href))
          throw new Error("Created post has no valid detail link.");
        postPath = href;
        await page.reload();
        await expect(
          page.getByLabel("Текст публикации", { exact: true }),
        ).toBeVisible();
        await expect(article).toBeVisible();
        await page.getByRole("navigation", { name: "Быстрый доступ" })
          .getByRole("link", { name: /^Сообщения/ }).click();
        await expect(page).toHaveURL(/\/messages$/);
        await expect(page.getByRole("heading", { name: "Сообщения", exact: true })).toBeVisible();
        await logout(page);
        await page.setViewportSize({ width: 1440, height: 1000 });
      });

      await test.step("B opens the author's profile and adds then deletes a comment", async () => {
        await login(page, origin, otherEmail, otherPassword);
        const article = page
          .getByRole("article")
          .filter({ has: page.getByText(postText, { exact: true }) });
        await expect(article).toBeVisible();
        await article
          .getByRole("link", { name: "Тест Сообщества", exact: true })
          .click();
        await expect(page).toHaveURL(new RegExp(`/profile/${username}$`));
        await expect(
          page.getByRole("heading", { name: "Тест Сообщества", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Редактировать", exact: true }),
        ).toHaveCount(0);
        await page.goto(postPath);
        await expect(page.getByText(postText, { exact: true })).toBeVisible();
        await page
          .getByLabel("Твой комментарий", { exact: true })
          .fill(commentText);
        await page
          .getByRole("button", { name: "Отправить комментарий", exact: true })
          .click();
        const comment = page
          .getByRole("article")
          .filter({ has: page.getByText(commentText, { exact: true }) });
        await expect(comment).toBeVisible();
        await comment
          .getByRole("button", { name: "Удалить комментарий", exact: true })
          .click();
        await expect(comment).toHaveCount(0);
        await page.reload();
        await expect(page.getByText(commentText, { exact: true })).toHaveCount(
          0,
        );
      });

      const messageText = `Проверка NEXUS: сообщение ${marker}`;
      const fileName = `nexus-e2e-${marker}.png`;
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGM4wWqkoRHFIDJN7v///wAcOAVvCs3hOgAAAABJRU5ErkJggg==", "base64");
      const thread = page.getByRole("region", { name: "Переписка" });
      const navigation = page.getByRole("navigation", { name: "Разделы NEXUS" });
      let conversationId = "";
      let messageId = "";

      await test.step("B sends private media from a 390 px composer and retries a lost response", async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`/profile/${username}`);
        conversationMayExist = true;
        await page.getByRole("button", { name: "Написать", exact: true }).press("Enter");
        await expect(page).toHaveURL(/\/messages\?conversation=[\da-f-]{36}$/);
        conversationId = new URL(page.url()).searchParams.get("conversation")!;
        await expect(page.getByRole("heading", { name: "Сообщения", exact: true })).toBeVisible();
        await expectMobileWidth(page);

        const uploadPrefix = `/storage/v1/object/upload/sign/message-files/${conversationId}/${other.userId}/`;
        page.on("request", (request) => {
          const url = new URL(request.url());
          if (request.method() === "PUT" && url.origin === testProjectUrl &&
            url.pathname.startsWith(uploadPrefix) && url.pathname.endsWith(`-${fileName}`)) {
            uploadPaths.add(url.pathname.slice("/storage/v1/object/upload/sign/message-files/".length));
          }
        });

        const composer = thread.getByRole("textbox", { name: "Сообщение", exact: true });
        await composer.focus();
        await page.keyboard.insertText(messageText);
        await page.keyboard.press("Tab");
        await expect(thread.locator("summary").filter({ hasText: "Прикрепить" })).toBeFocused();
        await page.keyboard.press("Enter");
        const chooser = page.waitForEvent("filechooser");
        await thread.getByRole("button", { name: "Фото / видео", exact: true }).press("Enter");
        await (await chooser).setFiles({ name: fileName, mimeType: "image/png", buffer: png });
        await expect(thread.getByRole("status").filter({ hasText: "Готов к отправке" })).toBeVisible();
        expect(uploadPaths.size, "The upload must go directly to the isolated private bucket").toBe(1);

        const actionUrl = `${origin}/messages?conversation=${conversationId}`;
        let actionForwarded = false;
        const loseFirstResponse = async (route: Route) => {
          if (actionForwarded || route.request().method() !== "POST" || !route.request().headers()["next-action"]) {
            await route.continue();
            return;
          }
          // Commit the real server action and drop only its response to the browser.
          try {
            const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 });
            actionForwarded = response.ok();
          } catch {
            actionForwarded = false;
          } finally {
            await route.abort("failed");
          }
        };
        await page.route(actionUrl, loseFirstResponse);
        try {
          await thread.getByRole("button", { name: "Отправить", exact: true }).press("Enter");
          await expect(thread.getByRole("alert")).toHaveText("Не удалось подтвердить отправку. Повторите её, чтобы проверить результат.");
        } finally {
          await page.unroute(actionUrl, loseFirstResponse);
        }
        expect(actionForwarded, "The first attempt must reach the real server action").toBe(true);
        await expect(composer).toHaveValue(messageText);
        await expect(composer).toHaveAttribute("readonly", "");
        const selection = thread.getByRole("list", { name: "Выбранные вложения" });
        await expect(selection.getByText(fileName, { exact: true })).toBeVisible();

        const firstSend = await other.client.from("messages").select("id").eq("conversation_id", conversationId).eq("body", messageText).single();
        if (firstSend.error || !firstSend.data) throw new Error("Expected a single committed message before retry.");
        messageId = firstSend.data.id;

        await thread.getByRole("button", { name: "Повторить отправку", exact: true }).press("Enter");
        await expect(page).toHaveURL(`${actionUrl}&sent=${messageId}#message-${messageId}`);
        await expect(thread.getByText(messageText, { exact: true })).toHaveCount(1);
        await expect(composer).toHaveValue("");
        await expect(selection).toHaveCount(0);
        const stored = await other.client.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", conversationId);
        expect(!stored.error && stored.count === 1, "Retry must keep a single stored message").toBe(true);
      });

      await test.step("A opens the received image with the keyboard and downloads the original bytes", async () => {
        await logout(page);
        await login(page, origin, email, password);
        await navigation.getByRole("link", { name: "Сообщения", exact: true }).click();
        await page.getByRole("complementary", { name: "Диалоги" })
          .locator(`a[href="/messages?conversation=${conversationId}"]`).press("Enter");
        await expect(thread.getByText(messageText, { exact: true })).toBeVisible();
        const preview = thread.getByRole("link", { name: `Увеличить фото: ${fileName}` });
        const image = preview.getByRole("img", { name: fileName });
        await expect(image).toBeVisible();
        await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(2);
        await preview.press("Enter");
        const dialog = thread.getByRole("dialog", { name: `Фото: ${fileName}` });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Закрыть фото" })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(preview).toBeFocused();
        await expectMobileWidth(page);

        const endpoint = `/api/messages/attachments/${messageId}/0`;
        const file = await page.request.get(endpoint, { maxRedirects: 0 });
        expect(file.status()).toBe(307);
        const location = file.headers().location;
        const signedPath = URL.parse(location);
        expect(signedPath?.origin === testProjectUrl && signedPath.pathname.startsWith("/storage/v1/object/sign/message-files/"),
          "Private file links must be signed by the isolated Storage project").toBe(true);
        const signed = await fetch(location, { redirect: "error" }).catch(() => null);
        expect(Boolean(signed?.ok && Buffer.from(await signed.arrayBuffer()).equals(png)), "Received image bytes must match the uploaded fixture").toBe(true);
      });

      await test.step("the map and AI consent controls are reachable at 390 px with keyboard input", async () => {
        await navigation.getByRole("link", { name: "Карта", exact: true }).press("Enter");
        await expect(page.getByRole("heading", { name: "Карта колледжа", exact: true })).toBeVisible();
        const search = page.getByRole("searchbox", { name: "Найти кабинет или помещение" });
        await search.focus();
        await page.keyboard.insertText("403");
        const room = page.getByRole("button", { name: /^Кабинет 403 / });
        await expect(room).toBeVisible();
        await page.keyboard.press("Tab");
        await expect(room).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("button", { name: "4 этаж", exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByRole("heading", { name: "Кабинет 403", exact: true })).toBeVisible();
        const plan = page.getByRole("group", { name: /^План: 4 этаж/ });
        await plan.press("=");
        await expect(page.getByLabel("Масштаб", { exact: true })).toHaveText("140%");
        await plan.press("0");
        await expect(page.getByLabel("Масштаб", { exact: true })).toHaveText("100%");
        await expectMobileWidth(page);

        await navigation.getByRole("link", { name: "NEXUS AI", exact: true }).press("Enter");
        await expect(page.getByRole("heading", { name: "NEXUS AI", exact: true })).toBeVisible();
        const research = page.getByRole("button", { name: "Исследование", exact: true });
        await research.press("Enter");
        await expect(research).toHaveAttribute("aria-pressed", "true");
        const question = page.getByRole("textbox", { name: "Твой вопрос", exact: true });
        await expect(question).toBeEnabled();
        await question.fill("Тест согласия на отправку вопроса");
        await expect(page.getByRole("checkbox", { name: /^Разрешаю передавать вопрос/ })).not.toBeChecked();
        await expect(page.getByRole("button", { name: "Отправить", exact: true })).toBeDisabled();
        await expectMobileWidth(page);
      });

      await test.step("logout protects private pages and attachment links", async () => {
        await logout(page);
        const anonymousFile = await page.request.get(`/api/messages/attachments/${messageId}/0`, { maxRedirects: 0 });
        expect(anonymousFile.status()).toBe(404);
        for (const privatePath of ["/feed", postPath, `/profile/${username}`, "/messages", "/map", "/ai"]) {
          await page.goto(privatePath);
          await expect(page).toHaveURL(/\/login\?next=/);
          await expect(
            page.getByLabel("Пароль", { exact: true }),
          ).toBeVisible();
        }
      });
    } finally {
      const cleanup = await Promise.allSettled([
        originalProfile && cleanUpAuthor(author, originalProfile, postText),
        conversationMayExist && cleanUpConversation(admin, directKey, uploadPaths),
        other.client.auth.signOut({ scope: "local" }),
      ]);
      const signOut = await author.client.auth.signOut({ scope: "local" });
      const otherSignOut = cleanup[2];
      if (cleanup.some(({ status }) => status === "rejected") || signOut.error ||
        (otherSignOut.status === "fulfilled" && otherSignOut.value.error))
        throw new Error("Live fixture cleanup failed. Inspect the marked test post, conversation and upload in nexus-storage-test.");
    }
  });

  test("opt-in signup reaches a confirmation notice or a new profile session", async ({
    page, baseURL,
  }) => {
    test.skip(
      !signupReady,
      "Requires NEXUS_E2E_SIGNUP=1 and a fresh dedicated signup email/password.",
    );
    const origin = requireIsolatedTarget(baseURL);
    const signupEmail = dedicatedEmail("NEXUS_E2E_SIGNUP_EMAIL");
    await login(page, origin, dedicatedEmail("NEXUS_E2E_EMAIL"), setting("NEXUS_E2E_PASSWORD"));
    await logout(page);
    await page.goto(`${origin}/register`);
    if (new URL(page.url()).origin !== origin) throw new Error("The test registration redirected outside the isolated app.");
    const button = page.getByRole("button", {
      name: "Создать аккаунт",
      exact: true,
    });
    await expect(
      button,
      "Configure Supabase before running the real signup request",
    ).toBeEnabled();
    await page.getByLabel("Имя", { exact: true }).fill("Тест");
    await page.getByLabel("Фамилия", { exact: true }).fill("Регистрации");
    await fillCredentials(page, signupEmail, setting("NEXUS_E2E_SIGNUP_PASSWORD"));
    await button.click();

    const notice = page
      .getByRole("status")
      .filter({ hasText: "Если этот email доступен для регистрации" });
    await expect
      .poll(async () => {
        if (new URL(page.url()).pathname === "/profile/edit") return "profile";
        if (await notice.isVisible()) return "confirmation notice";
        return "pending";
      })
      .toMatch(/^(profile|confirmation notice)$/);
    if (new URL(page.url()).pathname === "/profile/edit") {
      await expect(
        page.getByRole("heading", { name: "Больше о тебе.", exact: true }),
      ).toBeVisible();
      await logout(page);
    } else {
      await expect(notice).toContainText("Проверьте почту");
    }
    // This test does not read a mailbox or prove delivery/verification of email.
  });
});
