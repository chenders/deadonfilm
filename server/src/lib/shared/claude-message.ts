import type Anthropic from "@anthropic-ai/sdk"

/** Ignore thinking blocks, but never use output from a refused or incomplete response. */
export function requireCompleteClaudeText(
  message: Pick<Anthropic.Message, "content" | "stop_reason">
): string {
  if (message.stop_reason !== "end_turn") {
    throw new Error(`Claude did not finish: ${message.stop_reason ?? "missing stop reason"}`)
  }
  const content = Array.isArray(message.content) ? message.content : []
  const text = content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim()
  if (!text) throw new Error("No text response from Claude")
  return text
}
