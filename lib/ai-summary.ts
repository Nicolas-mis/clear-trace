import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Task 18: plain-language summary from Claude. Server-only: the key is read
// from ANTHROPIC_API_KEY here and never sent to the browser.
//
// Optional environment variables:
//   ANTHROPIC_BASE_URL  a custom API address (e.g. a school or proxy endpoint)
//   ANTHROPIC_MODEL     a different model name; default is a small, fast model

const DEFAULT_MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = 15_000; // per attempt; with 1 retry the worst case is ~30s

const SYSTEM_PROMPT = `You write short weekly summaries for Clear Trace, an app that shows the owner of a shared computer (a parent or a small business owner) how its web browser was used.

You receive condensed browsing data for the last 7 days: sites (domains only), time spent per site and per day, and how many visits matched the owner's flag rules.

Write 3 to 5 short sentences in plain, friendly language that a non-technical person can read in 20 seconds:
- Start with the overall picture (total time, how many sites).
- Name the 2 or 3 sites where most time went, grouped into plain categories when it helps (school or work, video, social media, games, shopping, news).
- Mention a clear pattern only if the data shows one, such as one much busier day.
- If visits matched flag rules, say how many and how many still need review, factually.

Be neutral and non-judgmental: describe what happened, don't moralize, don't guess who used the browser or why, and don't give parenting or management advice. Use only the numbers given and don't invent details. Plain text only: no headings, lists or markdown.`;

export type AiSummaryResult =
  | { ok: true; text: string; model: string }
  | { ok: false; reason: string };

export function summaryModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
}

export async function aiSummary(condensedData: string): Promise<AiSummaryResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return { ok: false, reason: "No AI key is configured." };

  const baseURL = process.env.ANTHROPIC_BASE_URL?.trim() || undefined;
  const model = summaryModel();
  const client = new Anthropic({ apiKey, baseURL, timeout: TIMEOUT_MS, maxRetries: 1 });

  try {
    const response = await client.messages.create({
      model,
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Here is the browsing data:\n\n${condensedData}\n\nWrite the summary.`,
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      logFailure("Refusal");
      return { ok: false, reason: "The AI declined to summarize this data." };
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) {
      logFailure("EmptyResponse");
      return { ok: false, reason: "The AI returned an empty summary." };
    }
    return { ok: true, text, model: response.model || model };
  } catch (error) {
    // Most specific first. Only a fixed error type and the HTTP status are
    // logged: never the key, the request, or the raw error message.
    if (error instanceof Anthropic.AuthenticationError) {
      logFailure("AuthenticationError", error.status);
      return { ok: false, reason: "The AI key was rejected." };
    }
    if (error instanceof Anthropic.PermissionDeniedError) {
      logFailure("PermissionDeniedError", error.status);
      return { ok: false, reason: "The AI key isn't allowed to use this model." };
    }
    if (error instanceof Anthropic.NotFoundError) {
      logFailure("NotFoundError", error.status);
      return { ok: false, reason: "The AI model or address wasn't found." };
    }
    if (error instanceof Anthropic.RateLimitError) {
      logFailure("RateLimitError", error.status);
      return { ok: false, reason: "The AI service is busy. Try again shortly." };
    }
    if (error instanceof Anthropic.BadRequestError) {
      logFailure("BadRequestError", error.status);
      return { ok: false, reason: "The AI service rejected the request." };
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      logFailure("TimeoutError");
      return { ok: false, reason: "The AI service timed out." };
    }
    if (error instanceof Anthropic.APIConnectionError) {
      logFailure("ConnectionError");
      return { ok: false, reason: "Couldn't reach the AI service." };
    }
    if (error instanceof Anthropic.APIError) {
      logFailure("APIError", error.status);
      return { ok: false, reason: "The AI service returned an error." };
    }
    logFailure("UnknownError");
    return { ok: false, reason: "The AI summary failed unexpectedly." };
  }
}

function logFailure(type: string, status?: number) {
  console.warn(`AI summary failed: ${type}${status ? ` (HTTP ${status})` : ""}`);
}
