/**
 * Constants for Claude Batch API operations.
 */

import path from "path"
import { OPUS_MODEL, OPUS_SOURCE } from "../shared/claude-models.js"

/** Claude model ID for batch processing */
export const MODEL_ID = OPUS_MODEL

/** Source name for database records */
export const SOURCE_NAME = `${OPUS_SOURCE}-batch`

export function batchSourceForModel(model: string): string {
  if (model === OPUS_MODEL) return SOURCE_NAME
  if (model === "claude-opus-4-5-20251101" || model === "claude-opus-4-5") {
    return "claude-opus-4.5-batch"
  }
  return `${model}-batch`
}

/**
 * Minimum content length thresholds for determining if actor has detailed death info.
 * Content must be substantive (not just "natural causes" or similar brief text).
 */
export const MIN_CIRCUMSTANCES_LENGTH = 200
export const MIN_RUMORED_CIRCUMSTANCES_LENGTH = 100

/** Default checkpoint file path */
export const DEFAULT_CHECKPOINT_FILE = path.join(
  process.cwd(),
  ".backfill-cause-of-death-batch-checkpoint.json"
)
