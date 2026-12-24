import type { ProviderPricing } from "../types";

import { getBasetenPricing } from "./baseten";
import { getClaudePricing } from "./claude";
import { getClodPricing } from "./clod";
import { getDoublewordPricing } from "./doubleword";
import { getGeminiPricing } from "./gemini";
import { getGroqPricing } from "./groq";
import { getLiteLLMPricing } from "./litellm";
import { getOpenAIPricing } from "./openai";
import { getOpenRouterPricing } from "./openrouter";
import { getOrcaRouterPricing } from "./orcarouter";
import { getWaferPricing } from "./wafer";

export interface ProviderRegistryEntry {
  /** Provider slug written to data/pricing.json. */
  provider: string;
  getPricing: () => Promise<ProviderPricing>;
}

export const PROVIDER_REGISTRY: Record<
  string,
  ProviderRegistryEntry
> = {
  openai: { provider: "openai", getPricing: getOpenAIPricing },
  claude: { provider: "anthropic", getPricing: getClaudePricing },
  google: { provider: "google", getPricing: getGeminiPricing },
  groq: { provider: "groq", getPricing: getGroqPricing },
  doubleword: { provider: "doubleword", getPricing: getDoublewordPricing },
  openrouter: { provider: "openrouter", getPricing: getOpenRouterPricing },
  litellm: { provider: "litellm", getPricing: getLiteLLMPricing },
  // baseten: { provider: "baseten", getPricing: getBasetenPricing },
  wafer: { provider: "wafer", getPricing: getWaferPricing },
  orcarouter: { provider: "orcarouter", getPricing: getOrcaRouterPricing },
  clod: { provider: "clod", getPricing: getClodPricing },
};
