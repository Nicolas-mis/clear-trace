import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Task 18: plain-language summary from Claude. Server-only: the API key is
// read from ANTHROPIC_API_KEY here and never sent to the browser.

export const SUMMARY_MODEL = "claude-haiku-5-5"; // small, fast model
const TIMEOUT_MS = 15_000; // per attempt; with 1 retry the worst case is ~30s

const SYSTEM_PROMPT = `You write short weekly summaries for Clear Trace, an app that shows the owner of a shared computer (a parent or a small business owner) how its web browser was used.

You receive condensed browsing data for the last 7 days: sites (domains only), time spent, visits per day, late-night time, and how many visits matched the owner's flag rules.

Write a summary of 3 to 5 short sentences in plain, friendly language that a non-technical person can read in 20 seconds:
- Start with the overall picture (total time, how many sites).
- Name the 2 or 3 sites where most time went, grouped into plain categories when it helps (school/work, video, social media, games, shopping, news).
- Mention a clear pattern only if the data shows one (a much busier day, notable late-night use).
- If visits matched flag rules, say how many and how many still need review, factually.

Be neutral and non-judgmental: describe what happened, do not moralize, do not guess who used the browser or why, and do not give parenting or management advice. Use only the numbers given; do not invent details. Plain text only: no headings, bullet points, or markdown.`;

export type AiSummaryResult =
  | { ok: true; text: string }
  | { ok: false; reason: string };

export async function aiSummary(condensedData: string): Promise<AiSummaryResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, reason: "No ANTHROPIC_API_KEY is configured." };

  const client = new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 1 });

  try {
    const response = await client.messages.create({
      model: SUMMARY_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" }, // a short summary needs little thinking
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Here is the browsing data:\n\n${condensedData}\n\nWrite the summary.`,
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return { ok: false, reason: "The AI declined to summarize this data." };
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) return { ok: false, reason: "The AI returned an empty summary." };
    return { ok: true, text };
  } catch (error) {
    // Most specific first. Never include the key or raw request in messages.
    if (error instanceof Anthropic.AuthenticationError) {
      return { ok: false, reason: "The ANTHROPIC_API_KEY was rejected." };
    }
    if (error instanceof Anthropic.RateLimitError) {
      return { ok: false, reason: "The AI service is busy (rate limit). Try again shortly." };
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      return { ok: false, reason: "The AI service timed out." };
    }
    if (error instanceof Anthropic.APIConnectionError) {
      return { ok: false, reason: "Could not reach the AI service." };
    }
    if (error instanceof Anthropic.APIError) {
      return { ok: false, reason: `The AI service returned an error (HTTP ${error.status ?? "?"}).` };
    }
    console.error("AI summary failed:", error);
    return { ok: false, reason: "The AI summary failed unexpectedly." };
  }
}
