import { describe, it, expect, vi } from "vitest"
import {
  buildCleanupPrompt,
  cleanupWithClaude,
  estimateCleanupCost,
  VALID_NOTABLE_FACTORS,
  isViolentDeath,
} from "./claude-cleanup.js"
import { DeathMannerSchema } from "../claude-batch/schemas.js"
import { DataSourceType } from "./types.js"
import type { ActorForEnrichment, RawSourceData } from "./types.js"

const create = vi.hoisted(() => vi.fn())
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create }
  },
}))
vi.mock("./logger.js", () => ({
  getEnrichmentLogger: () => ({
    logClaudeCleanupRequest: vi.fn(),
    logClaudeCleanupResponse: vi.fn(),
  }),
}))
vi.mock("newrelic", () => ({
  default: { addCustomAttribute: vi.fn(), recordCustomEvent: vi.fn() },
}))

describe("claude-cleanup", () => {
  const mockActor: ActorForEnrichment = {
    id: 123,
    tmdbId: 456,
    name: "John Wayne",
    birthday: "1907-05-26",
    deathday: "1979-06-11",
    causeOfDeath: null,
    causeOfDeathDetails: null,
    popularity: 15.5,
  }

  const mockSources: RawSourceData[] = [
    {
      sourceName: "Wikipedia",
      sourceType: DataSourceType.WIKIPEDIA,
      confidence: 0.85,
      text: "Wayne died on June 11, 1979, from stomach cancer at UCLA Medical Center.",
    },
    {
      sourceName: "Wikidata",
      sourceType: DataSourceType.WIKIDATA,
      confidence: 0.9,
      text: "Cause of death: stomach cancer. Date of death: 1979-06-11.",
    },
  ]

  it("cleans a single record with Opus 5.5 and reports its source and token cost", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "unit-test-only")
    try {
      create.mockResolvedValueOnce({
        stop_reason: "end_turn",
        content: [
          { type: "thinking" },
          {
            type: "text",
            text: JSON.stringify({
              cause: "stomach cancer",
              details: null,
              manner: "natural",
              has_substantive_content: true,
            }),
          },
        ],
        usage: { input_tokens: 1000, output_tokens: 500 },
      })
      const result = await cleanupWithClaude(mockActor, mockSources)

      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          model: "claude-opus-5-5",
          messages: [expect.objectContaining({ role: "user" })],
        })
      )
      expect(result.cleaned).toMatchObject({
        cause: "stomach cancer",
        cleanupSource: "claude-opus-5.5",
      })
      expect(result.costUsd).toBeCloseTo(0.014)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  describe("buildCleanupPrompt", () => {
    it("includes actor name and death year", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("John Wayne")
      expect(prompt).toContain("died 1979")
    })

    it("includes birth year when birthday is available", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("born 1907")
    })

    it("omits birth info when birthday is null", () => {
      const actorNoBirthday = { ...mockActor, birthday: null }
      const prompt = buildCleanupPrompt(actorNoBirthday, mockSources)

      expect(prompt).not.toContain("born")
      expect(prompt).toContain("died 1979")
    })

    it("includes all source data with confidence percentages", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("--- Wikipedia (confidence: 85%, reliability: 50%) ---")
      expect(prompt).toContain("--- Wikidata (confidence: 90%, reliability: 50%) ---")
      expect(prompt).toContain("stomach cancer at UCLA Medical Center")
    })

    it("includes manner-of-death-specific guidance for violent deaths", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("VIOLENT DEATHS (homicide, assassination, accident)")
      expect(prompt).toContain("FOR VIOLENT DEATHS")
      expect(prompt).toContain("Lead with THE EVENT")
    })

    it("includes manner-of-death-specific guidance for natural deaths", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("FOR NATURAL DEATHS")
      expect(prompt).toContain(
        "Lead with the medical conditions that caused or contributed to the death"
      )
    })

    it("includes guidance for overdose deaths", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("FOR OVERDOSE")
      expect(prompt).toContain("Toxicology findings")
    })

    it("includes guidance for suicide deaths", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("FOR SUICIDE")
      expect(prompt).toContain("medical examiner findings")
    })

    it("includes comprehensive rumored_circumstances instructions", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("Each major alternative theory SEPARATELY")
      expect(prompt).toContain("Name specific investigations")
      expect(prompt).toContain("Cite specific books, documentaries")
      expect(prompt).toContain("Warren Commission")
    })

    it("instructs to write in local news site tone", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("tone of a local news site")
      expect(prompt).toContain("tone similar to a local news site")
    })

    it("includes boundary instruction to keep death narrative focused", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("alongside a separate biography section")
      expect(prompt).toContain("do NOT retell the full biographical history")
    })

    it("includes instruction to vary opening sentences", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("VARY your opening sentences")
    })

    it("includes instruction to adapt narrative to manner of death", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain("ADAPT narrative structure to manner of death")
    })

    it("requests JSON output with expected fields", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain('"cause"')
      expect(prompt).toContain('"cause_confidence"')
      expect(prompt).toContain('"details"')
      expect(prompt).toContain('"circumstances"')
      expect(prompt).toContain('"rumored_circumstances"')
      expect(prompt).toContain('"notable_factors"')
      expect(prompt).toContain('"categories"')
      expect(prompt).toContain('"has_substantive_content"')
    })

    it("includes expanded notable_factors tags", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      // Original tags
      expect(prompt).toContain("on_set")
      expect(prompt).toContain("vehicle_crash")
      expect(prompt).toContain("cancer")

      // New tags added in expansion
      expect(prompt).toContain("plane_crash")
      expect(prompt).toContain("assassination")
      expect(prompt).toContain("poisoning")
      expect(prompt).toContain("fall")
      expect(prompt).toContain("surgical_complications")
      expect(prompt).toContain("misdiagnosis")
      expect(prompt).toContain("pandemic")
      expect(prompt).toContain("war_related")
      expect(prompt).toContain("autoerotic_asphyxiation")
      expect(prompt).toContain("found_dead")
      expect(prompt).toContain("young_death")
      expect(prompt).toContain("terrorism")
      expect(prompt).toContain("electrocution")
      expect(prompt).toContain("exposure")
    })

    it("includes categories field with valid category values", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain('"categories"')
      expect(prompt).toContain("heart-disease")
      expect(prompt).toContain("neurological")
      expect(prompt).toContain("respiratory")
      expect(prompt).toContain("infectious")
      expect(prompt).toContain("liver-kidney")
    })

    it("includes manner field in JSON schema", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)

      expect(prompt).toContain('"manner"')
      expect(prompt).toContain("medical examiner classification")
      expect(prompt).toContain("natural|accident|suicide|homicide|undetermined|pending")
    })

    it("does not truncate when total text is under 60K budget", () => {
      const sources: RawSourceData[] = [
        {
          sourceName: "Wikipedia",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.9,
          reliabilityScore: 0.85,
          text: "A".repeat(20_000),
        },
        {
          sourceName: "Google Search",
          sourceType: DataSourceType.GOOGLE_SEARCH,
          confidence: 0.7,
          reliabilityScore: 0.7,
          text: "B".repeat(20_000),
        },
      ]
      // 40K total < 60K budget — no truncation
      const prompt = buildCleanupPrompt(mockActor, sources)
      expect(prompt).not.toContain("[truncated")
      expect(prompt).toContain("A".repeat(20_000))
      expect(prompt).toContain("B".repeat(20_000))
    })

    it("truncates proportionally by reliability when over 60K budget", () => {
      const sources: RawSourceData[] = [
        {
          sourceName: "Wikipedia",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.9,
          reliabilityScore: 0.85,
          text: "A".repeat(50_000),
        },
        {
          sourceName: "Google Search",
          sourceType: DataSourceType.GOOGLE_SEARCH,
          confidence: 0.7,
          reliabilityScore: 0.7,
          text: "B".repeat(50_000),
        },
      ]
      // 100K total > 60K budget — truncation needed
      const prompt = buildCleanupPrompt(mockActor, sources)
      expect(prompt).toContain("[truncated")
      // Wikipedia (reliability 0.85) should get more budget than Google (0.7)
      // Wikipedia share: 0.85/(0.85+0.7) * 60K ≈ 32903
      // Google share: 0.7/(0.85+0.7) * 60K ≈ 27097
      const wikiMatch = prompt.match(/budget (\d+) chars based on reliability 85%/)
      const googleMatch = prompt.match(/budget (\d+) chars based on reliability 70%/)
      expect(wikiMatch).not.toBeNull()
      expect(googleMatch).not.toBeNull()
      const wikiBudget = parseInt(wikiMatch![1], 10)
      const googleBudget = parseInt(googleMatch![1], 10)
      expect(wikiBudget).toBeGreaterThan(googleBudget)
      expect(wikiBudget).toBeGreaterThan(30_000)
      expect(googleBudget).toBeGreaterThan(25_000)
    })

    it("gives every source at least MIN_SOURCE_CHARS", () => {
      const sources: RawSourceData[] = [
        {
          sourceName: "Wikipedia",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.9,
          reliabilityScore: 0.95,
          text: "A".repeat(80_000),
        },
        {
          sourceName: "UGC Source",
          sourceType: DataSourceType.FINDAGRAVE,
          confidence: 0.3,
          reliabilityScore: 0.01,
          text: "B".repeat(5_000),
        },
      ]
      // Even with very low reliability, UGC source should keep at least 500 chars
      const prompt = buildCleanupPrompt(mockActor, sources)
      // The UGC source text should still appear (at least 500 B's)
      expect(prompt).toContain("B".repeat(500))
    })

    it("falls back to equal shares when all reliability scores are zero", () => {
      const sources: RawSourceData[] = [
        {
          sourceName: "Source A",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.5,
          reliabilityScore: 0,
          text: "A".repeat(50_000),
        },
        {
          sourceName: "Source B",
          sourceType: DataSourceType.WIKIDATA,
          confidence: 0.5,
          reliabilityScore: 0,
          text: "B".repeat(50_000),
        },
      ]
      // 100K total > 60K budget, all reliability=0 — should use equal shares (30K each)
      const prompt = buildCleanupPrompt(mockActor, sources)
      expect(prompt).toContain("[truncated")
      // Both should get roughly equal budget (~30K each)
      const matches = [...prompt.matchAll(/budget (\d+) chars/g)]
      expect(matches).toHaveLength(2)
      const budgetA = parseInt(matches[0][1], 10)
      const budgetB = parseInt(matches[1][1], 10)
      expect(budgetA).toBeGreaterThan(25_000)
      expect(budgetA).toBeLessThan(35_000)
      expect(budgetB).toBeGreaterThan(25_000)
      expect(budgetB).toBeLessThan(35_000)
      // Should be approximately equal
      expect(Math.abs(budgetA - budgetB)).toBeLessThan(1_000)
    })
  })

  describe("manner validation with DeathMannerSchema", () => {
    it("accepts valid manner values", () => {
      const validValues = ["natural", "accident", "suicide", "homicide", "undetermined", "pending"]
      for (const value of validValues) {
        const result = DeathMannerSchema.safeParse(value)
        expect(result.success).toBe(true)
      }
    })

    it("rejects invalid manner values", () => {
      const invalidValues = ["accidental", "murder", "unknown", "Natural", "SUICIDE", ""]
      for (const value of invalidValues) {
        const result = DeathMannerSchema.safeParse(value)
        expect(result.success).toBe(false)
      }
    })

    it("rejects null and undefined", () => {
      expect(DeathMannerSchema.safeParse(null).success).toBe(false)
      expect(DeathMannerSchema.safeParse(undefined).success).toBe(false)
    })
  })

  describe("VALID_NOTABLE_FACTORS", () => {
    it("contains all expected tags from the prompt", () => {
      const expectedTags = [
        "on_set",
        "vehicle_crash",
        "plane_crash",
        "fire",
        "drowning",
        "fall",
        "electrocution",
        "exposure",
        "overdose",
        "substance_involvement",
        "poisoning",
        "suicide",
        "homicide",
        "assassination",
        "terrorism",
        "suspicious_circumstances",
        "investigation",
        "controversial",
        "media_sensation",
        "celebrity_involvement",
        "multiple_deaths",
        "family_tragedy",
        "public_incident",
        "workplace_accident",
        "medical_malpractice",
        "surgical_complications",
        "misdiagnosis",
        "natural_causes",
        "alzheimers",
        "cancer",
        "heart_disease",
        "covid_related",
        "pandemic",
        "war_related",
        "autoerotic_asphyxiation",
        "found_dead",
        "young_death",
      ]

      for (const tag of expectedTags) {
        expect(VALID_NOTABLE_FACTORS.has(tag)).toBe(true)
      }
      expect(VALID_NOTABLE_FACTORS.size).toBe(expectedTags.length)
    })

    it("rejects non-standard tags that Claude sometimes returns", () => {
      expect(VALID_NOTABLE_FACTORS.has("respiratory")).toBe(false)
      expect(VALID_NOTABLE_FACTORS.has("neurological")).toBe(false)
      expect(VALID_NOTABLE_FACTORS.has("self-inflicted")).toBe(false)
      expect(VALID_NOTABLE_FACTORS.has("cardiac")).toBe(false)
      expect(VALID_NOTABLE_FACTORS.has("infectious")).toBe(false)
    })

    it("filters invalid tags when used as a filter", () => {
      const rawFactors = ["cancer", "respiratory", "natural_causes", "neurological"]
      const filtered = rawFactors.filter((f) => VALID_NOTABLE_FACTORS.has(f))

      expect(filtered).toEqual(["cancer", "natural_causes"])
    })

    it("stays in sync with the notable_factors list in the prompt", () => {
      const prompt = buildCleanupPrompt(mockActor, mockSources)
      for (const tag of VALID_NOTABLE_FACTORS) {
        expect(prompt).toContain(tag)
      }
    })
  })

  describe("isViolentDeath", () => {
    it("returns true for homicide, suicide, and accident", () => {
      expect(isViolentDeath("homicide")).toBe(true)
      expect(isViolentDeath("suicide")).toBe(true)
      expect(isViolentDeath("accident")).toBe(true)
    })

    it("returns false for natural, undetermined, and pending", () => {
      expect(isViolentDeath("natural")).toBe(false)
      expect(isViolentDeath("undetermined")).toBe(false)
      expect(isViolentDeath("pending")).toBe(false)
    })

    it("returns undefined for null or undefined", () => {
      expect(isViolentDeath(null)).toBeUndefined()
      expect(isViolentDeath(undefined)).toBeUndefined()
    })
  })

  describe("estimateCleanupCost", () => {
    it("estimates cost based on source text length", () => {
      const cost = estimateCleanupCost(mockSources)

      expect(cost).toBeGreaterThan(0)
      expect(cost).toBeLessThan(1) // Should be well under $1 for short text
    })

    it("increases cost with longer source text", () => {
      const shortSources: RawSourceData[] = [
        {
          sourceName: "Short",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.5,
          text: "Died in 1979.",
        },
      ]
      const longSources: RawSourceData[] = [
        {
          sourceName: "Long",
          sourceType: DataSourceType.WIKIPEDIA,
          confidence: 0.5,
          text:
            "A ".repeat(10000) + "long biography with extensive details about health and death.",
        },
      ]

      const shortCost = estimateCleanupCost(shortSources)
      const longCost = estimateCleanupCost(longSources)

      expect(longCost).toBeGreaterThan(shortCost)
    })

    it("returns baseline cost for empty sources", () => {
      const cost = estimateCleanupCost([])

      // Even with no text, there's prompt overhead (500 tokens) + output estimate (800 tokens)
      // = (500 * 15 + 800 * 75) / 1_000_000 = 0.0675
      expect(cost).toBeGreaterThan(0)
      expect(cost).toBeLessThan(0.1)
    })
  })
})
