import type {
  AiProviderAvailability,
  AiProviderId,
  AiProviderModelOption,
  AiProviderRole,
  AiProviderSelection,
} from "../../types";

export interface AiCompletionRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export interface AiCompletionResponse {
  provider: AiProviderId;
  model: string;
  rawText: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export type AiProviderErrorCode =
  | "missing_api_key"
  | "provider_unavailable"
  | "invalid_model"
  | "bad_request"
  | "auth_failed"
  | "safety_refusal"
  | "rate_limited"
  | "provider_error"
  | "invalid_response"
  | "network_error";

export class AiProviderError extends Error {
  readonly code: AiProviderErrorCode;
  readonly statusCode?: number;

  constructor(
    code: AiProviderErrorCode,
    message: string,
    statusCode?: number
  ) {
    super(message);
    this.name = "AiProviderError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface AiProviderAdapter {
  readonly provider: AiProviderId;
  generate(request: AiCompletionRequest): Promise<AiCompletionResponse>;
}

interface ProviderDefinition {
  label: string;
  role: AiProviderRole;
  envVarName: string;
  modelEnvVarName: string;
  defaultModel: string;
  models: AiProviderModelOption[];
}

export const AI_PROVIDER_CATALOG: Record<AiProviderId, ProviderDefinition> = {
  gemini: {
    label: "Google Gemini",
    role: "primary",
    envVarName: "GEMINI_API_KEY",
    modelEnvVarName: "GEMINI_MODEL",
    defaultModel: "gemini-3.1-flash-lite",
    models: [
      { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (Primary)" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    ],
  },
  groq: {
    label: "Groq",
    role: "fallback",
    envVarName: "GROQ_API_KEY",
    modelEnvVarName: "GROQ_MODEL",
    defaultModel: "openai/gpt-oss-120b",
    models: [
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Fallback)" },
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B (Fast)" },
    ],
  },
  ollama: {
    label: "Ollama (Local Gemma 4)",
    role: "local",
    envVarName: "OLLAMA_BASE_URL",
    modelEnvVarName: "OLLAMA_MODEL",
    defaultModel: "gemma4:latest",
    models: [
      { id: "gemma4:latest", label: "Gemma 4 (Latest Local)" },
      { id: "gemma4:e4b", label: "Gemma 4 E4B (Local)" },
      { id: "gemma4:12b", label: "Gemma 4 12B (Local)" },
      { id: "gemma4:e2b", label: "Gemma 4 E2B (Local)" },
    ],
  },
  openai: {
    label: "OpenAI",
    role: "optional",
    envVarName: "OPENAI_API_KEY",
    modelEnvVarName: "OPENAI_MODEL",
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o mini (Fast)" },
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
    ],
  },
  anthropic: {
    label: "Anthropic",
    role: "optional",
    envVarName: "ANTHROPIC_API_KEY",
    modelEnvVarName: "ANTHROPIC_MODEL",
    defaultModel: "claude-sonnet-4-20250514",
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku (Fast)" },
    ],
  },
};

export function isAiProviderId(value: unknown): value is AiProviderId {
  return (
    value === "gemini" ||
    value === "groq" ||
    value === "ollama" ||
    value === "openai" ||
    value === "anthropic"
  );
}

export function isAiProviderSelection(
  value: unknown
): value is AiProviderSelection {
  return value === "auto" || isAiProviderId(value);
}

export function isVercelDeployment(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    env.VERCEL === "1" ||
      env.VERCEL_ENV?.trim() ||
      env.VERCEL_URL?.trim()
  );
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1" ||
      parsed.hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

export function isLocalOllamaEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  if (isVercelDeployment(env)) {
    return false;
  }
  const explicitEnabled = env.OLLAMA_ENABLED === "true";
  const hasBaseUrl = Boolean(env.OLLAMA_BASE_URL?.trim());
  const hasModel = Boolean(env.OLLAMA_MODEL?.trim());
  return explicitEnabled || hasBaseUrl || hasModel || env.NODE_ENV !== "production";
}

export function resolveSupportedModel(
  provider: AiProviderId,
  requestedModel: string | null | undefined,
  env: Record<string, string | undefined> = process.env
): { ok: true; model: string } | { ok: false; error: string } {
  const def = AI_PROVIDER_CATALOG[provider];
  const envDefault = env[def.modelEnvVarName]?.trim();
  const allowedIds = new Set(def.models.map((m) => m.id));
  if (envDefault) {
    allowedIds.add(envDefault);
  }

  const candidate = requestedModel?.trim() || envDefault || def.defaultModel;
  if (!allowedIds.has(candidate)) {
    return {
      ok: false,
      error: `Model '${candidate}' is not supported for ${def.label}.`,
    };
  }
  return { ok: true, model: candidate };
}

/**
 * Returns non-secret provider availability metadata for UI display.
 * Never exposes API key values or prefixes.
 */
export function getProviderAvailability(
  env: Record<string, string | undefined> = process.env
): AiProviderAvailability[] {
  const onVercel = isVercelDeployment(env);

  return (["gemini", "groq", "ollama", "openai", "anthropic"] as const).map(
    (providerId) => {
      const def = AI_PROVIDER_CATALOG[providerId];
      const envModel = env[def.modelEnvVarName]?.trim();
      const models =
        envModel && !def.models.some((m) => m.id === envModel)
          ? [{ id: envModel, label: `${envModel} (Configured)` }, ...def.models]
          : def.models;

      if (providerId === "ollama") {
        const localAllowed = isLocalOllamaEnabled(env);
        return {
          provider: providerId,
          label: def.label,
          role: def.role,
          envVarName: def.envVarName,
          isConfigured: localAllowed,
          defaultModel: envModel || def.defaultModel,
          models,
          unavailableReason: onVercel
            ? "Disabled on Vercel deployments (localhost Ollama only works locally)."
            : !localAllowed
            ? "Local Ollama disabled (set OLLAMA_ENABLED=true locally)."
            : undefined,
        };
      }

      const hasKey = Boolean(env[def.envVarName]?.trim());
      return {
        provider: providerId,
        label: def.label,
        role: def.role,
        envVarName: def.envVarName,
        isConfigured: hasKey,
        defaultModel: envModel || def.defaultModel,
        models,
      };
    }
  );
}

function extractUpstreamErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.message === "string" && obj.message.trim()) {
    return obj.message.trim();
  }
  if (obj.error && typeof obj.error === "object") {
    const errObj = obj.error as Record<string, unknown>;
    if (typeof errObj.message === "string" && errObj.message.trim()) {
      return errObj.message.trim();
    }
  }
  return null;
}

function mapHttpFailure(
  providerLabel: string,
  status: number,
  bodyPayload: unknown
): AiProviderError {
  const detail = extractUpstreamErrorMessage(bodyPayload);
  if (status === 401 || status === 403) {
    return new AiProviderError(
      "auth_failed",
      `${providerLabel} rejected the configured API key (${status})${
        detail ? `: ${detail}` : "."
      }`,
      status
    );
  }
  if (status === 400 || status === 404 || status === 422) {
    return new AiProviderError(
      "bad_request",
      `${providerLabel} rejected the request (${status})${
        detail ? `: ${detail}` : "."
      }`,
      status
    );
  }
  if (status === 429) {
    return new AiProviderError(
      "rate_limited",
      `${providerLabel} rate limit or quota exceeded (429)${
        detail ? `: ${detail}` : "."
      }`,
      status
    );
  }
  return new AiProviderError(
    "provider_error",
    `${providerLabel} request failed with HTTP ${status}${
      detail ? `: ${detail}` : "."
    }`,
    status
  );
}

export interface AdapterOptions {
  apiKey?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  env?: Record<string, string | undefined>;
}

/**
 * Primary Provider: Google Gemini (`generateContent` REST API).
 * Uses `x-goog-api-key` header (never embeds secret key in URL).
 */
export function createGeminiAdapter(
  options: AdapterOptions = {}
): AiProviderAdapter {
  const env = options.env ?? process.env;
  const apiKey = options.apiKey ?? env.GEMINI_API_KEY;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;

  return {
    provider: "gemini",
    async generate(request: AiCompletionRequest): Promise<AiCompletionResponse> {
      const trimmedKey = apiKey?.trim();
      if (!trimmedKey) {
        throw new AiProviderError(
          "missing_api_key",
          "GEMINI_API_KEY is not configured in server environment variables."
        );
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        request.model
      )}:generateContent`;

      let response: Response;
      try {
        response = await fetchFn(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": trimmedKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: request.systemPrompt }],
            },
            contents: [
              {
                role: "user",
                parts: [{ text: request.userPrompt }],
              },
            ],
            generationConfig: {
              temperature: request.temperature ?? 0.6,
              maxOutputTokens: request.maxTokens ?? 900,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  message: { type: "STRING" },
                  relevance_angle: { type: "STRING" },
                  facts_used: {
                    type: "ARRAY",
                    items: { type: "STRING" },
                  },
                  cautions: {
                    type: "ARRAY",
                    items: { type: "STRING" },
                  },
                },
                required: ["message", "relevance_angle", "facts_used", "cautions"],
              },
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new AiProviderError(
          "network_error",
          `Unable to reach Google Gemini API: ${
            err instanceof Error ? err.message : "Network or timeout failure"
          }`
        );
      }

      let jsonBody: unknown = null;
      try {
        jsonBody = await response.json();
      } catch {
        if (!response.ok) {
          throw mapHttpFailure("Google Gemini", response.status, null);
        }
        throw new AiProviderError(
          "invalid_response",
          "Google Gemini returned non-JSON response content."
        );
      }

      if (!response.ok) {
        throw mapHttpFailure("Google Gemini", response.status, jsonBody);
      }

      const data = jsonBody as {
        modelVersion?: string;
        promptFeedback?: { blockReason?: string };
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string }> };
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };

      const blockReason = data.promptFeedback?.blockReason;
      const candidate = data.candidates?.[0];
      const finishReason = candidate?.finishReason;

      if (
        blockReason ||
        finishReason === "SAFETY" ||
        finishReason === "PROHIBITED_CONTENT" ||
        finishReason === "BLOCKLIST" ||
        finishReason === "SPII"
      ) {
        throw new AiProviderError(
          "safety_refusal",
          `Google Gemini declined generation due to safety policy (${
            blockReason || finishReason
          }).`
        );
      }

      const rawText = candidate?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();

      if (!rawText) {
        throw new AiProviderError(
          "invalid_response",
          "Google Gemini returned an empty completion."
        );
      }

      return {
        provider: "gemini",
        model: data.modelVersion || request.model,
        rawText,
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount,
          outputTokens: data.usageMetadata?.candidatesTokenCount,
        },
      };
    },
  };
}

/**
 * Automatic Fallback Provider: Groq (OpenAI-compatible Chat Completions API).
 */
export function createGroqAdapter(
  options: AdapterOptions = {}
): AiProviderAdapter {
  const env = options.env ?? process.env;
  const apiKey = options.apiKey ?? env.GROQ_API_KEY;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;

  return {
    provider: "groq",
    async generate(request: AiCompletionRequest): Promise<AiCompletionResponse> {
      const trimmedKey = apiKey?.trim();
      if (!trimmedKey) {
        throw new AiProviderError(
          "missing_api_key",
          "GROQ_API_KEY is not configured in server environment variables."
        );
      }

      let response: Response;
      try {
        response = await fetchFn(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${trimmedKey}`,
            },
            body: JSON.stringify({
              model: request.model,
              temperature: request.temperature ?? 0.6,
              max_tokens: request.maxTokens ?? 900,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: request.systemPrompt },
                { role: "user", content: request.userPrompt },
              ],
            }),
            signal: AbortSignal.timeout(timeoutMs),
          }
        );
      } catch (err) {
        throw new AiProviderError(
          "network_error",
          `Unable to reach Groq API: ${
            err instanceof Error ? err.message : "Network or timeout failure"
          }`
        );
      }

      let jsonBody: unknown = null;
      try {
        jsonBody = await response.json();
      } catch {
        if (!response.ok) {
          throw mapHttpFailure("Groq", response.status, null);
        }
        throw new AiProviderError(
          "invalid_response",
          "Groq returned non-JSON response content."
        );
      }

      if (!response.ok) {
        throw mapHttpFailure("Groq", response.status, jsonBody);
      }

      const data = jsonBody as {
        model?: string;
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string | null; refusal?: string | null };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const choice = data.choices?.[0];
      if (choice?.message?.refusal || choice?.finish_reason === "content_filter") {
        throw new AiProviderError(
          "safety_refusal",
          `Groq declined generation due to safety filtering${
            choice.message?.refusal ? `: ${choice.message.refusal}` : "."
          }`
        );
      }

      const content = choice?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new AiProviderError(
          "invalid_response",
          "Groq returned an empty completion."
        );
      }

      return {
        provider: "groq",
        model: data.model || request.model,
        rawText: content,
        usage: {
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },
  };
}

/**
 * Optional Local Development Provider: Ollama Gemma 4.
 * Strictly blocked on Vercel deployments and never accesses localhost remotely.
 */
export function createOllamaAdapter(
  options: AdapterOptions = {}
): AiProviderAdapter {
  const env = options.env ?? process.env;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 45_000;
  const baseUrl = (
    options.baseUrl ??
    env.OLLAMA_BASE_URL ??
    "http://127.0.0.1:11434"
  )
    .trim()
    .replace(/\/+$/, "");

  return {
    provider: "ollama",
    async generate(request: AiCompletionRequest): Promise<AiCompletionResponse> {
      if (isVercelDeployment(env)) {
        throw new AiProviderError(
          "provider_unavailable",
          "Local Ollama is disabled in Vercel deployments. Use Gemini or Groq instead."
        );
      }

      if (!isLocalOllamaEnabled(env)) {
        throw new AiProviderError(
          "provider_unavailable",
          "Local Ollama is not enabled in this environment."
        );
      }

      if (!isLocalhostUrl(baseUrl)) {
        throw new AiProviderError(
          "bad_request",
          "Local Ollama adapter only permits localhost / loopback URLs."
        );
      }

      let response: Response;
      try {
        response = await fetchFn(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: request.model,
            stream: false,
            format: "json",
            messages: [
              { role: "system", content: request.systemPrompt },
              { role: "user", content: request.userPrompt },
            ],
            options: {
              temperature: request.temperature ?? 0.6,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new AiProviderError(
          "network_error",
          `Unable to reach local Ollama server at ${baseUrl}: ${
            err instanceof Error ? err.message : "Connection failed"
          }`
        );
      }

      let jsonBody: unknown = null;
      try {
        jsonBody = await response.json();
      } catch {
        if (!response.ok) {
          throw mapHttpFailure("Ollama", response.status, null);
        }
        throw new AiProviderError(
          "invalid_response",
          "Ollama returned non-JSON response content."
        );
      }

      if (!response.ok) {
        throw mapHttpFailure("Ollama", response.status, jsonBody);
      }

      const data = jsonBody as {
        model?: string;
        message?: { content?: string };
      };
      const content = data.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new AiProviderError(
          "invalid_response",
          "Ollama returned an empty completion."
        );
      }

      return {
        provider: "ollama",
        model: data.model || request.model,
        rawText: content,
      };
    },
  };
}

export function createOpenAiAdapter(options: AdapterOptions = {}): AiProviderAdapter {
  const env = options.env ?? process.env;
  const apiKey = options.apiKey ?? env.OPENAI_API_KEY;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 25_000;

  return {
    provider: "openai",
    async generate(request: AiCompletionRequest): Promise<AiCompletionResponse> {
      const trimmedKey = apiKey?.trim();
      if (!trimmedKey) {
        throw new AiProviderError(
          "missing_api_key",
          "OPENAI_API_KEY is not configured in server environment variables."
        );
      }

      let response: Response;
      try {
        response = await fetchFn("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${trimmedKey}`,
          },
          body: JSON.stringify({
            model: request.model,
            temperature: request.temperature ?? 0.6,
            max_tokens: request.maxTokens ?? 900,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: request.systemPrompt },
              { role: "user", content: request.userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new AiProviderError(
          "network_error",
          `Unable to reach OpenAI API: ${
            err instanceof Error ? err.message : "Network failure"
          }`
        );
      }

      let jsonBody: unknown = null;
      try {
        jsonBody = await response.json();
      } catch {
        if (!response.ok) {
          throw mapHttpFailure("OpenAI", response.status, null);
        }
        throw new AiProviderError(
          "invalid_response",
          "OpenAI returned non-JSON response content."
        );
      }

      if (!response.ok) {
        throw mapHttpFailure("OpenAI", response.status, jsonBody);
      }

      const data = jsonBody as {
        model?: string;
        choices?: Array<{ message?: { content?: string | null } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new AiProviderError(
          "invalid_response",
          "OpenAI returned an empty completion."
        );
      }

      return {
        provider: "openai",
        model: data.model || request.model,
        rawText: content,
        usage: {
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },
  };
}

export function createAnthropicAdapter(
  options: AdapterOptions = {}
): AiProviderAdapter {
  const env = options.env ?? process.env;
  const apiKey = options.apiKey ?? env.ANTHROPIC_API_KEY;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 25_000;

  return {
    provider: "anthropic",
    async generate(request: AiCompletionRequest): Promise<AiCompletionResponse> {
      const trimmedKey = apiKey?.trim();
      if (!trimmedKey) {
        throw new AiProviderError(
          "missing_api_key",
          "ANTHROPIC_API_KEY is not configured in server environment variables."
        );
      }

      let response: Response;
      try {
        response = await fetchFn("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": trimmedKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: request.model,
            max_tokens: request.maxTokens ?? 900,
            temperature: request.temperature ?? 0.6,
            system: request.systemPrompt,
            messages: [{ role: "user", content: request.userPrompt }],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new AiProviderError(
          "network_error",
          `Unable to reach Anthropic API: ${
            err instanceof Error ? err.message : "Network failure"
          }`
        );
      }

      let jsonBody: unknown = null;
      try {
        jsonBody = await response.json();
      } catch {
        if (!response.ok) {
          throw mapHttpFailure("Anthropic", response.status, null);
        }
        throw new AiProviderError(
          "invalid_response",
          "Anthropic returned non-JSON response content."
        );
      }

      if (!response.ok) {
        throw mapHttpFailure("Anthropic", response.status, jsonBody);
      }

      const data = jsonBody as {
        model?: string;
        content?: Array<{ type?: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const textBlock = data.content?.find(
        (block) => block.type === "text" && typeof block.text === "string"
      );
      if (!textBlock?.text?.trim()) {
        throw new AiProviderError(
          "invalid_response",
          "Anthropic returned an empty completion."
        );
      }

      return {
        provider: "anthropic",
        model: data.model || request.model,
        rawText: textBlock.text,
        usage: {
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        },
      };
    },
  };
}

export function getAiProviderAdapter(
  provider: AiProviderId,
  options?: AdapterOptions
): AiProviderAdapter {
  switch (provider) {
    case "gemini":
      return createGeminiAdapter(options);
    case "groq":
      return createGroqAdapter(options);
    case "ollama":
      return createOllamaAdapter(options);
    case "openai":
      return createOpenAiAdapter(options);
    case "anthropic":
      return createAnthropicAdapter(options);
  }
}

export type FallbackReasonCode =
  | "missing_api_key"
  | "rate_limited"
  | "provider_5xx"
  | "network_or_timeout";

export function classifyFallbackEligibility(
  err: AiProviderError
): FallbackReasonCode | null {
  if (err.code === "missing_api_key") return "missing_api_key";
  if (err.code === "rate_limited") return "rate_limited";
  if (err.code === "network_error") return "network_or_timeout";
  if (
    err.code === "provider_error" &&
    err.statusCode !== undefined &&
    err.statusCode >= 500
  ) {
    return "provider_5xx";
  }
  // Never fallback on auth_failed (401/403), bad_request (400), safety_refusal, or invalid_model
  return null;
}

export interface AutoFallbackOptions {
  requestedSelection?: AiProviderSelection;
  requestedModel?: string | null;
  systemPrompt: string;
  userPrompt: string;
  env?: Record<string, string | undefined>;
  adapterFactory?: (provider: AiProviderId) => AiProviderAdapter;
}

export interface AutoFallbackOutcome {
  completion: AiCompletionResponse;
  fallbackUsed: boolean;
  fallbackFromProvider: AiProviderId | null;
  fallbackReason: FallbackReasonCode | null;
}

/**
 * Orchestrates AI generation with deterministic priority:
 * - `"auto"` (Default): Google Gemini primary -> Groq automatic fallback.
 * - Fallback triggers ONLY on missing Gemini key, 429 rate limits, 5xx errors, or network/timeout failures.
 * - Never falls back on auth errors (401/403), invalid requests, or safety refusals.
 * - Explicit provider selection routes directly without fallback loops.
 */
export async function generateWithPriorityRouting(
  options: AutoFallbackOptions
): Promise<AutoFallbackOutcome> {
  const env = options.env ?? process.env;
  const selection = options.requestedSelection ?? "auto";
  const makeAdapter =
    options.adapterFactory ??
    ((provider: AiProviderId) => getAiProviderAdapter(provider, { env }));

  if (selection !== "auto") {
    const modelRes = resolveSupportedModel(selection, options.requestedModel, env);
    if (!modelRes.ok) {
      throw new AiProviderError("invalid_model", modelRes.error);
    }
    const completion = await makeAdapter(selection).generate({
      model: modelRes.model,
      systemPrompt: options.systemPrompt,
      userPrompt: options.userPrompt,
    });
    return {
      completion,
      fallbackUsed: false,
      fallbackFromProvider: null,
      fallbackReason: null,
    };
  }

  const geminiModelCheck = resolveSupportedModel(
    "gemini",
    options.requestedModel,
    env
  );
  if (!geminiModelCheck.ok) {
    throw new AiProviderError("invalid_model", geminiModelCheck.error);
  }

  const groqModelCheck = resolveSupportedModel("groq", null, env);
  if (!groqModelCheck.ok) {
    throw new AiProviderError("invalid_model", groqModelCheck.error);
  }

  const hasGeminiKey = Boolean(env.GEMINI_API_KEY?.trim());
  const hasGroqKey = Boolean(env.GROQ_API_KEY?.trim());

  if (!hasGeminiKey && !hasGroqKey) {
    throw new AiProviderError(
      "missing_api_key",
      "Neither Google Gemini (GEMINI_API_KEY) nor Groq (GROQ_API_KEY) is configured in server environment variables."
    );
  }

  let primaryFailureReason: FallbackReasonCode | null = null;
  let primaryFailureMessage = "";

  if (hasGeminiKey) {
    try {
      const completion = await makeAdapter("gemini").generate({
        model: geminiModelCheck.model,
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
      });
      return {
        completion,
        fallbackUsed: false,
        fallbackFromProvider: null,
        fallbackReason: null,
      };
    } catch (err) {
      const providerErr =
        err instanceof AiProviderError
          ? err
          : new AiProviderError(
              "network_error",
              err instanceof Error ? err.message : "Gemini request failed."
            );

      const fallbackReason = classifyFallbackEligibility(providerErr);
      if (!fallbackReason) {
        // Auth failure (401/403), invalid request (400), or safety refusal: surface directly
        throw providerErr;
      }

      if (!hasGroqKey) {
        throw new AiProviderError(
          providerErr.code,
          `${providerErr.message} Groq fallback (GROQ_API_KEY) is not configured.`,
          providerErr.statusCode
        );
      }

      primaryFailureReason = fallbackReason;
      primaryFailureMessage = providerErr.message;
    }
  } else {
    primaryFailureReason = "missing_api_key";
    primaryFailureMessage = "GEMINI_API_KEY is not configured";
  }

  // Single automatic fallback attempt to Groq
  try {
    const completion = await makeAdapter("groq").generate({
      model: groqModelCheck.model,
      systemPrompt: options.systemPrompt,
      userPrompt: options.userPrompt,
    });
    return {
      completion,
      fallbackUsed: true,
      fallbackFromProvider: "gemini",
      fallbackReason: primaryFailureReason,
    };
  } catch (groqErr) {
    const fallbackError =
      groqErr instanceof AiProviderError
        ? groqErr
        : new AiProviderError(
            "provider_error",
            groqErr instanceof Error ? groqErr.message : "Groq fallback failed."
          );

    throw new AiProviderError(
      fallbackError.code,
      `Primary Gemini failed (${primaryFailureMessage}) and Groq fallback also failed (${fallbackError.message}).`,
      fallbackError.statusCode
    );
  }
}
