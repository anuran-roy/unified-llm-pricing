import { getBasetenPricing } from "./baseten";
import { getClaudePricing } from "./claude";
import { getDoublewordPricing } from "./doubleword";
import { getGeminiPricing } from "./gemini";
import { getGroqPricing } from "./groq";
import { getKunavoPricing } from "./kunavo";
import { getLiteLLMPricing } from "./litellm";
import { getOpenAIPricing } from "./openai";
import { getOpenRouterPricing } from "./openrouter";
import { getOrcaRouterPricing } from "./orcarouter";
import { getWaferPricing } from "./wafer";

export const PROVIDER_REGISTRY = {
  openai: getOpenAIPricing,
  claude: getClaudePricing,
  google: getGeminiPricing,
  groq: getGroqPricing,
  doubleword: getDoublewordPricing,
  openrouter: getOpenRouterPricing,
  kunavo: getKunavoPricing,
  litellm: getLiteLLMPricing,
  // baseten: getBasetenPricing,
  wafer: getWaferPricing,
  orcarouter: getOrcaRouterPricing
}

// These sources may be omitted from a refresh if their feed is unavailable.
export const OPTIONAL_PROVIDERS = new Set(["kunavo"]);
