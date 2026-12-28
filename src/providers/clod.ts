import type {
  Modality,
  ModelPricing,
  Price,
  PricingTier,
  ProviderPricing,
} from "../types";

/*
 * CLōD publishes its public model catalog, with prices,
 * at https://app.clod.io/models.json (no key needed).
 */
const URL =
  "https://app.clod.io/models.json";

const PROVIDER = "clod";
const FETCH_TIMEOUT_MS = 30_000;

interface ClodPrice {
  key: string;
  price: number;
  unit?: string;
  per_quantity?: number;
}

interface ClodModel {
  id: string;
  display_name?: string;
  description?: string | null;
  developer?: string;
  types?: { key: string; label?: string }[];
  context_size?: number | null;
  max_output_tokens?: number | null;
  free?: boolean;
  deprecated?: boolean;
  pricing?: {
    currency?: string;
    prices?: ClodPrice[];
  };
}

interface ClodCatalog {
  models?: ClodModel[];
}

function modalityOf(model: ClodModel): Modality {
  const keys = (model.types ?? []).map((t) =>
    t.key.toLowerCase(),
  );

  /*
   * Type keys look like "<input>-<output>" (e.g. "text-video"),
   * but may also be written as "<input>-to-<output>"
   * (e.g. "text-to-speech", "speech-to-text"), so drop the
   * "to" connector before reading the output segment.
   */
  const parts = keys.map((k) =>
    k.split("-").filter((part) => part && part !== "to"),
  );
  const inputs = parts.map((p) => p[0] ?? "");
  const outputs = parts.map((p) =>
    p.length > 1 ? p[p.length - 1] : "",
  );

  if (outputs.includes("video")) return "video";
  if (outputs.includes("image")) return "image";
  if (
    outputs.includes("speech") ||
    outputs.includes("audio") ||
    outputs.includes("transcription")
  ) {
    return "audio";
  }
  if (outputs.includes("embedding")) return "embedding";
  if (
    inputs.includes("speech") ||
    inputs.includes("audio")
  ) {
    return "audio";
  }
  return "text";
}

function price(
  amount: number,
  currency: string,
  units: number,
  pricingType: Price["pricingType"],
  modality: Modality,
  raw: string,
): Price {
  return {
    amount,
    currency,
    units,
    pricingType,
    modality,
    raw,
  };
}

function normalizeModel(
  model: ClodModel,
): ModelPricing | undefined {
  if (!model.id || model.deprecated) {
    return undefined;
  }

  const modality = modalityOf(model);
  const currency =
    model.pricing?.currency?.trim().toUpperCase() || "USD";

  const tier: PricingTier = {
    name: "standard",
    input: [],
    output: [],
    cacheRead: [],
    cacheWrite: [],
    other: [],
  };

  for (const p of model.pricing?.prices ?? []) {
    if (typeof p.price !== "number" || !Number.isFinite(p.price)) {
      continue;
    }

    /*
     * `per_quantity` is the quantity the catalog price applies
     * to; fall back to the basis implied by the price key.
     */
    const quantity = (fallback: number): number =>
      typeof p.per_quantity === "number" &&
      Number.isFinite(p.per_quantity) &&
      p.per_quantity > 0
        ? p.per_quantity
        : fallback;

    const raw =
      p.price +
      " " +
      currency +
      " per " +
      (p.per_quantity ?? 1) +
      " " +
      (p.unit ?? "");

    switch (p.key) {
      case "input_per_1m_tokens":
        tier.input!.push(price(p.price, currency, quantity(1_000_000), "token", modality, raw));
        break;
      case "output_per_1m_tokens":
        tier.output!.push(price(p.price, currency, quantity(1_000_000), "token", modality, raw));
        break;
      case "cached_input_per_1m_tokens":
        tier.cacheRead!.push(price(p.price, currency, quantity(1_000_000), "token", modality, raw));
        break;
      case "per_second":
        tier.other!.push(price(p.price, currency, quantity(1), "second", modality, raw));
        break;
      case "per_image":
        tier.other!.push(price(p.price, currency, quantity(1), "image", "image", raw));
        break;
      case "per_video":
        tier.other!.push(price(p.price, currency, quantity(1), "video", "video", raw));
        break;
      case "per_minute":
        tier.other!.push(price(p.price, currency, quantity(1), "minute", modality, raw));
        break;
      case "per_1m_characters":
        tier.other!.push(price(p.price, currency, quantity(1_000_000), "character", modality, raw));
        break;
      default:
        break;
    }
  }

  const metadata: Record<string, unknown> = {
    source: PROVIDER,
  };

  if (model.description) metadata.description = model.description;
  if (model.developer) metadata.developer = model.developer;
  if (model.context_size) metadata.contextLength = model.context_size;
  if (model.max_output_tokens) metadata.maxOutputTokens = model.max_output_tokens;
  if (model.types?.length) metadata.types = model.types.map((t) => t.key);
  if (typeof model.free === "boolean") metadata.freeTier = model.free;

  return {
    id: model.id,
    name: model.display_name ?? model.id,
    provider: PROVIDER,
    tiers: [tier],
    metadata,
  };
}

/**
 * Fetch all models from the CLōD public catalog.
 */
export async function getClodPricing(): Promise<ProviderPricing> {
  const response = await fetch(URL, {
    headers: {
      "User-Agent": "unified-llm-pricing/1.0",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      "CLōD models request failed: " +
      response.status + " " + response.statusText,
    );
  }

  const result = (await response.json()) as ClodCatalog;

  const models: ModelPricing[] = [];

  for (const model of result.models ?? []) {
    const normalized = normalizeModel(model);
    if (normalized) {
      models.push(normalized);
    }
  }

  if (models.length === 0) {
    throw new Error(
      "CLōD parser extracted zero models. " +
      "The CLōD catalog structure may have changed.",
    );
  }

  return {
    provider: PROVIDER,
    source: {
      url: URL,
      fetchedAt: new Date().toISOString(),
    },
    models,
  };
}
