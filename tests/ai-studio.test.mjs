import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AI_PROMPT_VERSION,
  buildGroundedPrompts,
  parseStructuredGenerationOutput,
  redactSensitivePii,
  sanitizeAdditionalFocus,
} from "../lib/ai/prompt-builder.ts";
import {
  AiProviderError,
  createAnthropicAdapter,
  createGeminiAdapter,
  createGroqAdapter,
  createOllamaAdapter,
  createOpenAiAdapter,
  generateWithPriorityRouting,
  getProviderAvailability,
  isVercelDeployment,
  resolveSupportedModel,
} from "../lib/ai/providers.ts";
import { validateMessageLifecycleAction } from "../lib/outreach-validation.ts";

const BRAND_LA_GLAMOR = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  name: "LA GLAMOR",
  slug: "la-glamor",
  industry: "Fashion & Beauty",
  websiteUrl: "https://laglamor.example.com",
  voiceGuidelines: "Editorial, warm, confident beauty & lifestyle tone.",
  collaborationTerms: "Product gifting + Reel & 2 Stories feature.",
};

const BRAND_NUKH = {
  id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  name: "Nukh",
  slug: "nukh",
  industry: "Food & Lifestyle",
  websiteUrl: null,
  voiceGuidelines: "Playful culinary storytelling.",
  collaborationTerms: "Tasting box gifting.",
};

function makeSuccessPayload(msg = "Hi creator! Love your fit for our brand.") {
  return JSON.stringify({
    message: msg,
    relevance_angle: "Niche alignment based on public profile.",
    facts_used: ["Brand: LA GLAMOR"],
    cautions: [],
  });
}

describe("AI Studio Privacy-Minimized Prompt & Context Construction", () => {
  it("constructs grounded prompts with minimal brand/creator context and redacts accidental PII", () => {
    const built = buildGroundedPrompts({
      brand: {
        ...BRAND_LA_GLAMOR,
        collaborationTerms:
          "Send inquiries to partnerships@laglamor.com or +1-555-234-5678 for gifting.",
      },
      influencer: {
        id: "inf-1",
        name: "Ananya Verma",
        handle: "@ananya_beauty",
        normalizedHandle: "ananya_beauty",
        niche: "Fashion & Beauty",
        location: "Mumbai",
        followerCount: 125000,
        avgLikes: 4200,
        avgComments: 185,
        engagementRate: 3.5,
      },
      campaign: {
        id: "camp-1",
        name: "Festive Glow Capsule",
        description: "Contact lead@agency.test for shipping details.",
        status: "active",
      },
      outreachRecordId: "or-1",
      outreachStatus: "not_contacted",
      priorMessages: [],
      messageType: "initial_outreach",
      tone: "premium",
      additionalFocus: "Focus on Festive Glow, call 9876543210 if urgent",
    });

    assert.strictEqual(built.promptVersion, AI_PROMPT_VERSION);
    assert.strictEqual(built.promptInputsSnapshot.privacy_minimized, true);
    assert.match(built.userPrompt, /LA GLAMOR/);
    assert.match(built.userPrompt, /Ananya Verma/);
    assert.match(built.userPrompt, /125,000/);

    // Verify PII & credential redaction
    assert.doesNotMatch(built.userPrompt, /partnerships@laglamor\.com/);
    assert.doesNotMatch(built.userPrompt, /lead@agency\.test/);
    assert.doesNotMatch(built.userPrompt, /555-234-5678/);
    assert.doesNotMatch(built.userPrompt, /9876543210/);
    assert.match(built.userPrompt, /\[redacted-email\]/);
    assert.match(built.userPrompt, /\[redacted-phone\]/);
    assert.strictEqual(
      redactSensitivePii("Key AIzaSyDummySecretToken1234567890"),
      "Key [redacted-credential]"
    );
  });

  it("handles missing or incomplete influencer data without fabricating 0s", () => {
    const built = buildGroundedPrompts({
      brand: BRAND_NUKH,
      influencer: {
        id: "inf-2",
        name: "Rohan Test",
        handle: "@rohantest",
        normalizedHandle: "rohantest",
        niche: null,
        location: null,
        followerCount: null,
        avgLikes: null,
        avgComments: null,
        engagementRate: null,
      },
      campaign: null,
      outreachRecordId: "or-2",
      outreachStatus: "not_contacted",
      priorMessages: [],
      messageType: "follow_up",
      tone: "friendly",
    });

    assert.match(
      built.userPrompt,
      /Follower Count: Not recorded \(do not mention or estimate\)/
    );
    assert.match(built.userPrompt, /Niche: Not recorded/);
    assert.match(built.userPrompt, /Location: Not recorded/);
  });

  it("isolates brand-specific context and validates focus length", () => {
    const built = buildGroundedPrompts({
      brand: BRAND_NUKH,
      influencer: {
        id: "inf-3",
        name: "Kabir",
        handle: "@kabir",
        normalizedHandle: "kabir",
        niche: "Food",
        location: "Delhi",
        followerCount: 50000,
        avgLikes: null,
        avgComments: null,
        engagementRate: null,
      },
      campaign: null,
      outreachRecordId: "or-3",
      outreachStatus: "draft_ready",
      priorMessages: [
        {
          sequenceNumber: 1,
          messageType: "initial_outreach",
          status: "sent",
          preview: "Hi Kabir, reach me at secret@test.org",
        },
      ],
      messageType: "follow_up",
      tone: "professional",
    });

    assert.doesNotMatch(built.userPrompt, /LA GLAMOR/);
    assert.doesNotMatch(built.userPrompt, /secret@test\.org/);
    assert.strictEqual(sanitizeAdditionalFocus("x".repeat(501)).ok, false);
  });
});

describe("AI Structured Response Validation", () => {
  it("parses valid JSON and rejects malformed or empty responses", () => {
    const okRes = parseStructuredGenerationOutput(makeSuccessPayload(), {
      tone: "friendly",
      messageType: "initial_outreach",
    });
    assert.strictEqual(okRes.ok, true);

    assert.strictEqual(
      parseStructuredGenerationOutput("", {
        tone: "friendly",
        messageType: "initial_outreach",
      }).ok,
      false
    );
    assert.strictEqual(
      parseStructuredGenerationOutput("not-json", {
        tone: "friendly",
        messageType: "initial_outreach",
      }).ok,
      false
    );
  });
});

describe("Gemini Primary + Groq Automatic Fallback Routing", () => {
  const BASE_ENV = {
    GEMINI_API_KEY: "gemini-test-key",
    GEMINI_MODEL: "gemini-3.1-flash-lite",
    GROQ_API_KEY: "groq-test-key",
    GROQ_MODEL: "openai/gpt-oss-120b",
  };

  it("returns Gemini primary response without invoking Groq when Gemini succeeds", async () => {
    let geminiCalls = 0;
    let groqCalls = 0;

    const outcome = await generateWithPriorityRouting({
      requestedSelection: "auto",
      systemPrompt: "sys",
      userPrompt: "usr",
      env: BASE_ENV,
      adapterFactory: (provider) => {
        if (provider === "gemini") {
          return createGeminiAdapter({
            env: BASE_ENV,
            fetchImpl: async () => {
              geminiCalls += 1;
              return new Response(
                JSON.stringify({
                  modelVersion: "gemini-3.1-flash-lite",
                  candidates: [
                    {
                      finishReason: "STOP",
                      content: {
                        parts: [{ text: makeSuccessPayload("From Gemini") }],
                      },
                    },
                  ],
                }),
                { status: 200, headers: { "Content-Type": "application/json" } }
              );
            },
          });
        }
        return createGroqAdapter({
          env: BASE_ENV,
          fetchImpl: async () => {
            groqCalls += 1;
            throw new Error("Groq should not be called when Gemini succeeds");
          },
        });
      },
    });

    assert.strictEqual(geminiCalls, 1);
    assert.strictEqual(groqCalls, 0);
    assert.strictEqual(outcome.fallbackUsed, false);
    assert.strictEqual(outcome.completion.provider, "gemini");
    assert.strictEqual(outcome.completion.model, "gemini-3.1-flash-lite");
  });

  it("falls back from Gemini HTTP 429 to Groq and preserves exact Groq provenance", async () => {
    let geminiCalls = 0;
    let groqCalls = 0;

    const outcome = await generateWithPriorityRouting({
      requestedSelection: "auto",
      systemPrompt: "sys",
      userPrompt: "usr",
      env: BASE_ENV,
      adapterFactory: (provider) => {
        if (provider === "gemini") {
          return createGeminiAdapter({
            env: BASE_ENV,
            fetchImpl: async () => {
              geminiCalls += 1;
              return new Response(
                JSON.stringify({ error: { message: "Quota exceeded" } }),
                { status: 429, headers: { "Content-Type": "application/json" } }
              );
            },
          });
        }
        return createGroqAdapter({
          env: BASE_ENV,
          fetchImpl: async () => {
            groqCalls += 1;
            return new Response(
              JSON.stringify({
                model: "openai/gpt-oss-120b",
                choices: [
                  { message: { content: makeSuccessPayload("From Groq 429 fallback") } },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          },
        });
      },
    });

    assert.strictEqual(geminiCalls, 1);
    assert.strictEqual(groqCalls, 1);
    assert.strictEqual(outcome.fallbackUsed, true);
    assert.strictEqual(outcome.fallbackFromProvider, "gemini");
    assert.strictEqual(outcome.fallbackReason, "rate_limited");
    assert.strictEqual(outcome.completion.provider, "groq");
    assert.strictEqual(outcome.completion.model, "openai/gpt-oss-120b");
  });

  it("falls back from Gemini 5xx error to Groq once", async () => {
    const outcome = await generateWithPriorityRouting({
      requestedSelection: "auto",
      systemPrompt: "sys",
      userPrompt: "usr",
      env: BASE_ENV,
      adapterFactory: (provider) => {
        if (provider === "gemini") {
          return createGeminiAdapter({
            env: BASE_ENV,
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ error: { message: "Service unavailable" } }),
                { status: 503, headers: { "Content-Type": "application/json" } }
              ),
          });
        }
        return createGroqAdapter({
          env: BASE_ENV,
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                model: "openai/gpt-oss-120b",
                choices: [{ message: { content: makeSuccessPayload("Groq after 503") } }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        });
      },
    });

    assert.strictEqual(outcome.fallbackUsed, true);
    assert.strictEqual(outcome.fallbackReason, "provider_5xx");
    assert.strictEqual(outcome.completion.provider, "groq");
  });

  it("falls back from Gemini timeout / network failure to Groq", async () => {
    const outcome = await generateWithPriorityRouting({
      requestedSelection: "auto",
      systemPrompt: "sys",
      userPrompt: "usr",
      env: BASE_ENV,
      adapterFactory: (provider) => {
        if (provider === "gemini") {
          return createGeminiAdapter({
            env: BASE_ENV,
            fetchImpl: async () => {
              throw new DOMException("The operation timed out.", "TimeoutError");
            },
          });
        }
        return createGroqAdapter({
          env: BASE_ENV,
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                model: "openai/gpt-oss-120b",
                choices: [
                  { message: { content: makeSuccessPayload("Groq after timeout") } },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        });
      },
    });

    assert.strictEqual(outcome.fallbackUsed, true);
    assert.strictEqual(outcome.fallbackReason, "network_or_timeout");
    assert.strictEqual(outcome.completion.provider, "groq");
  });

  it("uses Groq directly when GEMINI_API_KEY is missing", async () => {
    const envOnlyGroq = {
      GROQ_API_KEY: "groq-test-key",
      GROQ_MODEL: "openai/gpt-oss-120b",
    };

    const outcome = await generateWithPriorityRouting({
      requestedSelection: "auto",
      systemPrompt: "sys",
      userPrompt: "usr",
      env: envOnlyGroq,
      adapterFactory: (provider) => {
        assert.strictEqual(provider, "groq");
        return createGroqAdapter({
          env: envOnlyGroq,
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                model: "openai/gpt-oss-120b",
                choices: [{ message: { content: makeSuccessPayload("Direct Groq") } }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        });
      },
    });

    assert.strictEqual(outcome.fallbackUsed, true);
    assert.strictEqual(outcome.fallbackReason, "missing_api_key");
    assert.strictEqual(outcome.completion.provider, "groq");
  });

  it("does NOT fallback on Gemini authentication failure (401/403) or safety refusal", async () => {
    let groqCalls = 0;

    await assert.rejects(
      () =>
        generateWithPriorityRouting({
          requestedSelection: "auto",
          systemPrompt: "sys",
          userPrompt: "usr",
          env: BASE_ENV,
          adapterFactory: (provider) => {
            if (provider === "gemini") {
              return createGeminiAdapter({
                env: BASE_ENV,
                fetchImpl: async () =>
                  new Response(
                    JSON.stringify({ error: { message: "API key not valid" } }),
                    { status: 403, headers: { "Content-Type": "application/json" } }
                  ),
              });
            }
            return createGroqAdapter({
              env: BASE_ENV,
              fetchImpl: async () => {
                groqCalls += 1;
                return new Response("{}", { status: 200 });
              },
            });
          },
        }),
      (err) => err instanceof AiProviderError && err.code === "auth_failed"
    );

    await assert.rejects(
      () =>
        generateWithPriorityRouting({
          requestedSelection: "auto",
          systemPrompt: "sys",
          userPrompt: "usr",
          env: BASE_ENV,
          adapterFactory: (provider) => {
            if (provider === "gemini") {
              return createGeminiAdapter({
                env: BASE_ENV,
                fetchImpl: async () =>
                  new Response(
                    JSON.stringify({
                      candidates: [{ finishReason: "SAFETY" }],
                    }),
                    { status: 200, headers: { "Content-Type": "application/json" } }
                  ),
              });
            }
            return createGroqAdapter({
              env: BASE_ENV,
              fetchImpl: async () => {
                groqCalls += 1;
                return new Response("{}", { status: 200 });
              },
            });
          },
        }),
      (err) => err instanceof AiProviderError && err.code === "safety_refusal"
    );

    assert.strictEqual(groqCalls, 0);
  });

  it("returns clear errors when Groq fallback fails or both providers are unavailable", async () => {
    await assert.rejects(
      () =>
        generateWithPriorityRouting({
          requestedSelection: "auto",
          systemPrompt: "sys",
          userPrompt: "usr",
          env: BASE_ENV,
          adapterFactory: (provider) => {
            if (provider === "gemini") {
              return createGeminiAdapter({
                env: BASE_ENV,
                fetchImpl: async () =>
                  new Response(JSON.stringify({ error: { message: "429" } }), {
                    status: 429,
                  }),
              });
            }
            return createGroqAdapter({
              env: BASE_ENV,
              fetchImpl: async () =>
                new Response(
                  JSON.stringify({ error: { message: "Groq upstream down" } }),
                  { status: 502 }
                ),
            });
          },
        }),
      (err) =>
        err instanceof AiProviderError &&
        err.message.includes("Primary Gemini failed") &&
        err.message.includes("Groq fallback also failed")
    );

    await assert.rejects(
      () =>
        generateWithPriorityRouting({
          requestedSelection: "auto",
          systemPrompt: "sys",
          userPrompt: "usr",
          env: {},
        }),
      (err) =>
        err instanceof AiProviderError &&
        err.code === "missing_api_key" &&
        err.message.includes("GEMINI_API_KEY") &&
        err.message.includes("GROQ_API_KEY")
    );
  });
});

describe("Vercel Compatibility, Local Ollama, & Existing Lifecycle", () => {
  it("disables localhost Ollama in Vercel environments without exposing secrets", () => {
    const vercelEnv = {
      VERCEL: "1",
      VERCEL_ENV: "production",
      GEMINI_API_KEY: "AIzaSecretTestValue1234567",
      GROQ_API_KEY: "gsk_SecretTestValue1234567",
    };

    assert.strictEqual(isVercelDeployment(vercelEnv), true);

    const availability = getProviderAvailability(vercelEnv);
    const gemini = availability.find((p) => p.provider === "gemini");
    const groq = availability.find((p) => p.provider === "groq");
    const ollama = availability.find((p) => p.provider === "ollama");

    assert.strictEqual(gemini?.isConfigured, true);
    assert.strictEqual(gemini?.defaultModel, "gemini-3.1-flash-lite");
    assert.strictEqual(groq?.isConfigured, true);
    assert.strictEqual(groq?.defaultModel, "openai/gpt-oss-120b");
    assert.strictEqual(ollama?.isConfigured, false);
    assert.match(ollama?.unavailableReason ?? "", /Vercel/i);

    assert.strictEqual(
      JSON.stringify(availability).includes("AIzaSecret"),
      false
    );
    assert.strictEqual(
      JSON.stringify(availability).includes("gsk_Secret"),
      false
    );
  });

  it("blocks Ollama execution on Vercel deployments", async () => {
    const adapter = createOllamaAdapter({
      env: { VERCEL: "1", VERCEL_ENV: "preview" },
      fetchImpl: async () => {
        throw new Error("Should never attempt localhost fetch on Vercel");
      },
    });

    await assert.rejects(
      () =>
        adapter.generate({
          model: "gemma4:latest",
          systemPrompt: "sys",
          userPrompt: "usr",
        }),
      (err) =>
        err instanceof AiProviderError && err.code === "provider_unavailable"
    );
  });

  it("keeps OpenAI, Anthropic, and allowlisted model validation intact", async () => {
    assert.deepStrictEqual(
      resolveSupportedModel("gemini", "gemini-3.1-flash-lite", {}),
      { ok: true, model: "gemini-3.1-flash-lite" }
    );
    assert.deepStrictEqual(
      resolveSupportedModel("groq", "openai/gpt-oss-120b", {}),
      { ok: true, model: "openai/gpt-oss-120b" }
    );
    assert.strictEqual(
      resolveSupportedModel("gemini", "bad-model", {}).ok,
      false
    );

    const openaiMissing = createOpenAiAdapter({ apiKey: "" });
    await assert.rejects(
      () =>
        openaiMissing.generate({
          model: "gpt-4o-mini",
          systemPrompt: "s",
          userPrompt: "u",
        }),
      (err) => err instanceof AiProviderError && err.code === "missing_api_key"
    );

    const anthropicMissing = createAnthropicAdapter({ apiKey: "" });
    await assert.rejects(
      () =>
        anthropicMissing.generate({
          model: "claude-sonnet-4-20250514",
          systemPrompt: "s",
          userPrompt: "u",
        }),
      (err) => err instanceof AiProviderError && err.code === "missing_api_key"
    );
  });

  it("preserves draft -> approved -> sent human-in-the-loop outreach lifecycle", () => {
    assert.strictEqual(
      validateMessageLifecycleAction("draft", "mark_sent").ok,
      false
    );
    assert.strictEqual(
      validateMessageLifecycleAction("draft", "approve").ok,
      true
    );
    assert.strictEqual(
      validateMessageLifecycleAction("approved", "mark_sent").ok,
      true
    );
    assert.strictEqual(
      validateMessageLifecycleAction("sent", "edit_draft").ok,
      false
    );
  });
});
