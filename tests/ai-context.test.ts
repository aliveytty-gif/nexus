import assert from "node:assert/strict";
import { it, mock } from "node:test";
import { readAgentConfig } from "../src/features/ai/agent/config.ts";
import { conversationContext } from "../src/features/ai/agent/context.ts";
import { newUsage } from "../src/features/ai/agent/engine.ts";
import type { AiThread, AiTurn } from "../src/types/ai-database.ts";

const config = readAgentConfig({
  AI_PROVIDER: "groq", AI_API_KEY: "synthetic-groq-key", AI_GROQ_FREE_CONFIRMED: "true",
  AI_DAILY_USER_LIMIT: "30", AI_DAILY_GLOBAL_LIMIT: "140",
});
const timestamp = (turn: number) => new Date(Date.UTC(2026, 11, 1, 0, turn)).toISOString();
const thread: AiThread = {
  id: "thread", user_id: "user", title: "Тема", summary: "", summary_through: null,
  created_at: timestamp(0), updated_at: timestamp(0),
};
const makeTurn = (index: number): AiTurn => ({
  id: `turn-${index}`, thread_id: thread.id, user_id: thread.user_id,
  question: `Вопрос-${index}: ${"ы".repeat(900)}`,
  answer: `Ответ-${index}: ${"э".repeat(1600)}`,
  mode: "auto", status: "complete", run_id: `run-${index}`, lease_expires_at: timestamp(index),
  steps: 1, sources: [], actions: [], usage: {}, error_code: null,
  created_at: timestamp(index), updated_at: timestamp(index),
});

it("keeps fewer than four older turns in the model context without using a quota slot", async () => {
  const turns = [makeTurn(1), makeTurn(2), makeTurn(3), makeTurn(4)];
  const usage = newUsage(config.model);
  const result = await conversationContext({
    thread, turns, question: "Новый вопрос", config, models: [config.model], usage,
    reserve: async () => assert.fail("A short backlog must not reserve a model call"),
    signal: new AbortController().signal, summarize: true,
  });
  assert.equal(usage.calls, 0);
  assert.equal(result.summaryThrough, null);
  assert.equal(result.messages.length, 4);
  const pending = result.messages[0].content;
  assert.equal(typeof pending, "string");
  assert.match(String(pending), /Вопрос-1[\s\S]*Ответ-1[\s\S]*Вопрос-2[\s\S]*Ответ-2[\s\S]*Вопрос-3[\s\S]*Ответ-3/);
  assert.ok(Buffer.byteLength(String(pending)) < 1500);
  assert.equal(result.messages[1].role, "user");
  assert.match(String(result.messages[1].content), /^Вопрос-4/);
  assert.deepEqual(result.messages.at(-1), { role: "user", content: "Новый вопрос" });
});

it("summarizes the oldest pending batch once and carries newer omitted turns forward", async () => {
  const turns = Array.from({ length: 7 }, (_, index) => makeTurn(index + 1));
  const usage = newUsage(config.model);
  let attempts = 0;
  const fetchMock = mock.method(globalThis, "fetch", async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const prompt = JSON.parse(body.messages.find((message: { role: string }) => message.role === "user").content);
    assert.equal(prompt.previousSummary, "Предыдущая памятка");
    assert.deepEqual([...prompt.transcript.matchAll(/Вопрос-(\d+):/g)].map((match) => Number(match[1])), [2, 3, 4, 5]);
    return Response.json({
      id: "chat-test", object: "chat.completion", created: 1, model: config.model,
      choices: [{ index: 0, message: { role: "assistant", content: "Обновлённая памятка" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
    });
  });
  try {
    const result = await conversationContext({
      thread: { ...thread, summary: "Предыдущая памятка", summary_through: timestamp(1) },
      turns, question: "Новый вопрос", config, models: [config.model], usage,
      reserve: async () => { attempts++; return 3; }, signal: new AbortController().signal, summarize: true,
    });
    assert.equal(attempts, 1);
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(usage.calls, 1);
    assert.equal(result.summary, "Обновлённая памятка");
    assert.equal(result.summaryThrough, timestamp(5));
    const contents = result.messages.map((message) => String(message.content)).join("\n");
    assert.match(contents, /Обновлённая памятка[\s\S]*Вопрос-6[\s\S]*Вопрос-7[\s\S]*Новый вопрос/);
    assert.doesNotMatch(contents, /Вопрос-[1-5]:/);
  } finally { fetchMock.mock.restore(); }
});
