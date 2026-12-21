import fs from "node:fs/promises";
import { PROVIDER_REGISTRY } from "./providers/registry";
import type {
  ProviderPricing,
  UnifiedPricing,
} from "./types";

const OUTPUT_FILE =
  "data/pricing.json";



async function readPreviousProviders(): Promise<
  Map<string, ProviderPricing>
> {
  try {
    const raw = await fs.readFile(
      OUTPUT_FILE,
      "utf8",
    );

    const parsed = JSON.parse(raw) as UnifiedPricing;

    return new Map(
      (parsed.providers ?? []).map((provider) => [
        provider.provider,
        provider,
      ]),
    );
  } catch {
    return new Map();
  }
}

async function main() {
  const providers: ProviderPricing[] = [];
  const startTime = performance.now();

  const previous = await readPreviousProviders();
  const failed: string[] = [];

  for (const [key, entry] of Object.entries(PROVIDER_REGISTRY)) {
    try {
      providers.push(await entry.getPricing());
    } catch (error) {
      /*
       * One provider failing (request error, timeout, or an
       * invalid response) must not stop the other providers
       * from being updated, so log it and keep that provider's
       * previous data when there is some.
       */
      failed.push(key);

      console.error(
        `Failed to update provider "${key}":`,
        error,
      );

      const kept = previous.get(entry.provider);

      if (kept) {
        console.error(
          `Keeping previous pricing for "${entry.provider}".`,
        );
        providers.push(kept);
      }
    }
  }

  if (failed.length === Object.keys(PROVIDER_REGISTRY).length) {
    throw new Error(
      "All providers failed to update; " +
      "leaving " + OUTPUT_FILE + " unchanged.",
    );
  }

  const result: UnifiedPricing = {
    generatedAt:
      new Date().toISOString(),

    providers,
  };

  await fs.mkdir(
    "data",
    { recursive: true },
  );

  await fs.writeFile(
    OUTPUT_FILE,
    `${JSON.stringify(
      result,
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    "Generated unified pricing",
  );

  for (
    const provider of providers
  ) {
    console.log(
      `${provider.provider}: ${provider.models.length} models`,
    );
  }

  console.log(`Total time taken = ${((performance.now() - startTime)/1000).toFixed(4)} s`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

