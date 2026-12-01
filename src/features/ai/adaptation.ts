import type { AiTurn } from "../../types/ai-database";

const preferences = [
  { id: "concise", note: "Предпочитаю короткие ответы по существу.", opposite: "detailed",
    command: /^(?:(?:отвечай|ответь|пиши|напиши|объясняй|объясни) (?:кратко|кратче|сжато|коротко|короче|покороче)|сделай короче)$/u },
  { id: "detailed", note: "Предпочитаю подробные ответы с пояснениями.", opposite: "concise",
    command: /^(?:отвечай|ответь|пиши|напиши|объясняй|объясни|рассказывай|расскажи) (?:подробно|подробнее|детально|детальнее)$/u },
  { id: "simple", note: "Объясняй простыми словами и поясняй термины.",
    command: /^(?:объясняй|объясни|отвечай|ответь|пиши|напиши|расскажи) (?:проще|попроще|простыми словами|понятнее)$/u },
  { id: "examples", note: "Добавляй практические примеры, когда они помогают объяснить тему.",
    command: /^(?:(?:добавь|добавляй|дай|давай|приведи|приводи|используй) (?:больше |побольше )?(?:практически[ех] |конкретны[ех] )?пример(?:ы|ов|а)?|(?:объясняй|объясни) на примерах)$/u },
  { id: "steps", note: "Разбивай объяснение на понятные шаги.",
    command: /^(?:отвечай|ответь|объясняй|объясни|решай|реши|разбирай|разбери|покажи|показывай) (?:по шагам|пошагово|шаг за шагом)$/u },
] as const;

const futurePrefix = /^(?:на будущее|в следующих (?:ответах|диалогах)|в дальнейшем|дальше|впредь|всегда|отныне)(?:\s*[,:—-]\s*|\s+)/u;
const futureSuffix = /(?:,\s*|\s+)(?:в следующих (?:ответах|диалогах)|в дальнейшем|впредь|всегда)$/u;

function recognize(question: string) {
  const phrase = question.trim().toLowerCase().replace(/\s+/gu, " ").replace(/[.!?]+$/u, "")
    .replace(/^пожалуйста,?\s+/u, "").replace(/,\s*пожалуйста$/u, "");
  const command = phrase.replace(futurePrefix, "").replace(futureSuffix, "");
  const preference = preferences.find((item) => item.command.test(command));
  return preference ? { preference, lasting: command !== phrase } : null;
}

export function suggestPreference(turns: ReadonlyArray<Pick<AiTurn, "status" | "question">>): { id: string; note: string } | null {
  const completed = turns.filter((turn) => turn.status === "complete");
  const latest = completed.at(-1);
  const suggestion = latest && recognize(latest.question);
  if (!suggestion) return null;

  const { id, note } = suggestion.preference;
  const repeated = completed.slice(0, -1).some((turn) => recognize(turn.question)?.preference.id === id);
  return suggestion.lasting || repeated ? { id, note } : null;
}

/** Prepare an editable draft. The caller still needs explicit consent before saving. */
export function appendPreference(content: string, note: string): string | null {
  const preference = preferences.find((item) => item.note === note);
  const lines = content.split("\n");
  if (!preference || lines.some((line) => line.trim() === note)) return null;

  const oppositeId = "opposite" in preference ? preference.opposite : undefined;
  const opposite = preferences.find((item) => item.id === oppositeId)?.note;
  const previous = opposite ? lines.filter((line) => line.trim() !== opposite).join("\n") : content;
  const draft = previous ? `${previous}\n${note}` : note;
  return draft.length <= 2000 ? draft : null;
}
