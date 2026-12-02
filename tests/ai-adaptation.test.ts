import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appendPreference, suggestPreference } from "../src/features/ai/adaptation.ts";

const completed = (question: string) => ({ status: "complete" as const, question });

describe("optional AI preference drafts", () => {
  it("proposes a fixed preference from a deliberate future request", () => {
    assert.deepEqual(suggestPreference([completed("Пожалуйста, на будущее: отвечай короче!")]), {
      id: "concise", note: "Предпочитаю короткие ответы по существу.",
    });
    assert.equal(suggestPreference([completed("Приводи больше практических примеров в следующих ответах.")])?.id, "examples");
  });

  it("uses repeated completed requests, ignoring unfinished turns and unrelated latest questions", () => {
    const turn = completed("Объясни проще");
    assert.equal(suggestPreference([turn]), null);
    assert.equal(suggestPreference([{ ...turn, status: "failed" }, turn]), null);
    assert.equal(suggestPreference([turn, completed("Объясняй простыми словами")])?.id, "simple");
    assert.equal(suggestPreference([turn, turn, completed("Реши пример 32 × 15")]), null);
  });

  it("does not take quoted or task-specific text as a preference", () => {
    for (const question of [
      "Переведи: «Дальше отвечай короче»",
      "«Дальше отвечай короче»",
      "В дальнейшем разбери по шагам мою практическую работу",
      "Дальше отвечай короче. Мой адрес: example@example.com",
      "Дальше не отвечай короче",
    ]) assert.equal(suggestPreference([completed(question), completed(question)]), null);
  });

  it("replaces only an exact opposing generated line in the draft and keeps handwritten text", () => {
    const brief = suggestPreference([completed("Дальше отвечай коротко")])!;
    const detailed = suggestPreference([completed("Дальше отвечай подробно")])!;
    const handwritten = "Изучаю Python. В математике иногда прошу ответить короче.  ";
    const existing = `${handwritten}\n${brief.note}`;
    const draft = appendPreference(existing, detailed.note);
    assert.equal(draft, `${handwritten}\n${detailed.note}`);
    assert.equal(appendPreference(draft!, detailed.note), null);
    assert.equal(appendPreference("а".repeat(2000), detailed.note), null);
    assert.equal(appendPreference(existing, "неизвестный текст"), null);
  });
});
