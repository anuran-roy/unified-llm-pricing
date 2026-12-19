import assert from "node:assert/strict";
import test from "node:test";
import { computeStats } from "../src/lib/pricing.ts";

const price = (amount, modality = "text", units = 1_000_000) => ({
  amount, modality, units, currency: "USD", pricingType: "token",
});

function stats(...tiers) {
  const model = {
    id: "example",
    tiers: tiers.map((tier) => ({ input: [], output: [], cacheRead: [], cacheWrite: [], ...tier })),
  };
  return computeStats({ providers: [{ provider: "example", models: [model] }] });
}

test("standard input statistics exclude output, cache and discount prices", () => {
  const result = stats(
    { name: "batch", input: [price(0.5)] },
    {
      name: "standard",
      input: [price(1), price(2), price(0.000009, "audio", 1)],
      output: [price(40, "image")],
      cacheRead: [price(0.2)],
      cacheWrite: [price(8)],
    },
  );
  const [provider] = result.perProvider;
  assert.equal(provider.avgStandardInput, 4);
  assert.deepEqual(provider.avgByModality, { text: 1.5, audio: 9 });
  assert.equal(result.medianStandardInput, 2);
  assert.deepEqual(result.modalities, ["audio", "text"]);
  assert.deepEqual(result.modalityCounts, { text: 1, audio: 1, image: 1 });
});

test("an output-only provider has no input average", () => {
  const result = stats({ name: "default", output: [price(8)] });
  assert.equal(result.perProvider[0].avgStandardInput, null);
  assert.deepEqual(result.perProvider[0].avgByModality, {});
  assert.equal(result.medianStandardInput, null);
});

test("a priced modality reaches the median even if the preferred text rate is zero", () => {
  const result = stats({ name: "default", input: [price(0), price(3, "audio")] });
  assert.equal(result.perProvider[0].avgStandardInput, 3);
  assert.equal(result.medianStandardInput, 3);
});
