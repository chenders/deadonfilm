/**
 * Shared helper for calling Claude and parsing JSON responses.
 *
 * Used by biography and death enrichment synthesis. Request a complete object
 * without assistant prefill, which newer Claude models reject.
 *
 * Never throws — returns { data: null, error } on failure.
 */

import type Anthropic from "@anthropic-ai/sdk"
import { stripMarkdownCodeFences } from "../claude-batch/response-parser.js"
import { requireCompleteClaudeText } from "./claude-message.js"

export interface ClaudeJsonResult<T> {
  data: T | null
  inputTokens: number
  outputTokens: number
  error?: string
  /** Truncated raw text from Claude on parse failure, for debugging. */
  rawSnippet?: string
}

export async function callClaudeForJson<T = Record<string, unknown>>(
  client: Anthropic,
  options: {
    model: string
    maxTokens: number
    prompt: string
    system?: string
  }
): Promise<ClaudeJsonResult<T>> {
  const { model, maxTokens, prompt, system } = options

  let response: Anthropic.Message
  try {
    response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: prompt }],
      ...(system !== undefined && { system }),
    })
  } catch (error) {
    return {
      data: null,
      inputTokens: 0,
      outputTokens: 0,
      error: `Claude API error: ${error instanceof Error ? error.message : "Unknown error"}`,
    }
  }

  // Defensive access — honor the "never throws" contract
  const inputTokens = response.usage?.input_tokens ?? 0
  const outputTokens = response.usage?.output_tokens ?? 0

  let text: string
  try {
    text = requireCompleteClaudeText(response)
  } catch (error) {
    return { data: null, inputTokens, outputTokens, error: (error as Error).message }
  }

  try {
    const parsed: unknown = JSON.parse(stripMarkdownCodeFences(text))
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Expected a JSON object")
    }
    return { data: parsed as T, inputTokens, outputTokens }
  } catch (error) {
    return {
      data: null,
      inputTokens,
      outputTokens,
      error: `Failed to parse Claude response as JSON: ${error instanceof Error ? error.message : "Unknown error"}`,
      rawSnippet: text.slice(0, 200),
    }
  }
}
