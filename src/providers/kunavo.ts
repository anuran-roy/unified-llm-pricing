import type { ModelPricing, Price, PricingTier, ProviderPricing } from "../types";

const PROVIDER = "kunavo";
const URL = "https://kunavo.com/pricing.json";

interface Rates {
  input: number;
  output: number;
  cache_read?: number | null;
  cache_write?: number | null;
}

interface KunavoModel {
  id: string;
  name?: string;
  vendor?: string;
  endpoint: string;
  context_window?: number;
  max_output_tokens?: number;
  pricing: Rates & {
    unit: string;
    long_context?: (Rates & { above_input_tokens: number }) | null;
  };
}

function tokenPrice(amount: number): Price {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Invalid Kunavo token rate");
  }
  return { amount, currency: "USD", units: 1_000_000, pricingType: "token", modality: "text" };
}

function tier(name: string, rates: Rates): PricingTier {
  return {
    name,
    input: [tokenPrice(rates.input)],
    output: [tokenPrice(rates.output)],
    cacheRead: rates.cache_read == null ? [] : [tokenPrice(rates.cache_read)],
    cacheWrite: rates.cache_write == null ? [] : [tokenPrice(rates.cache_write)],
    other: [],
  };
}

function normalizeModel(model: KunavoModel): ModelPricing {
  if (typeof model.id !== "string" || !model.id.trim()) {
    throw new Error("Kunavo returned a chat model without an ID");
  }
  const tiers = [tier("standard", model.pricing)];
  const long = model.pricing.long_context;
  if (long != null) {
    const threshold = long.above_input_tokens;
    if (!Number.isSafeInteger(threshold) || threshold <= 0) {
      throw new Error(`Invalid Kunavo input threshold for ${model.id}`);
    }
    // Above this input length all four rates change for the entire request.
    tiers.push({
      ...tier(`above_${threshold}_input_tokens`, long),
      metadata: { aboveInputTokens: threshold },
    });
  }

  return {
    id: model.id,
    name: model.name ?? model.id,
    provider: PROVIDER,
    tiers,
    metadata: {
      vendor: model.vendor,
      contextLength: model.context_window,
      maxOutputTokens: model.max_output_tokens,
    },
  };
}

export async function getKunavoPricing(): Promise<ProviderPricing> {
  const response = await fetch(URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Kunavo pricing request failed: ${response.status}`);

  const data = (await response.json()) as { currency: string; models: KunavoModel[] };
  if (data.currency !== "USD" || !Array.isArray(data.models)) {
    throw new Error("Expected a USD model list from Kunavo");
  }

  const models: ModelPricing[] = [];
  for (const [index, model] of data.models.entries()) {
    if (model?.endpoint !== "chat" || model.pricing?.unit !== "per_1m_tokens") continue;
    try {
      models.push(normalizeModel(model));
    } catch (error) {
      // A partial model could underprice long contexts. Skip both tiers together.
      console.warn(`Skipping Kunavo model at index ${index}`, error);
    }
  }
  if (!models.length) throw new Error("Kunavo returned no token-priced chat models");

  return {
    provider: PROVIDER,
    source: { url: URL, fetchedAt: new Date().toISOString() },
    models,
  };
}
