const assert = require("node:assert/strict");
const test = require("node:test");
const { getKunavoPricing } = require("../dist/providers/kunavo");

const standard = {
  id: "chat-a",
  endpoint: "chat",
  pricing: { unit: "per_1m_tokens", input: 1, output: 5, cache_read: 0, cache_write: null },
};

test("imports only token-priced chat models and preserves zero cache rates", async (t) => {
  const models = [
    standard,
    { ...standard, id: "image", endpoint: "image" },
    { ...standard, id: "call", pricing: { unit: "per_call" } },
  ];
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://kunavo.com/pricing.json");
    return Response.json({ currency: "USD", models });
  });
  const result = await getKunavoPricing();
  assert.equal(result.source.url, "https://kunavo.com/pricing.json");
  assert.deepEqual(result.models.map((m) => m.id), ["chat-a"]);
  const [tier] = result.models[0].tiers;
  assert.equal(tier.name, "standard");
  assert.equal(tier.input[0].amount, 1);
  assert.equal(tier.cacheRead[0].amount, 0);
  assert.deepEqual(tier.cacheWrite, []);
});

test("keeps the input threshold and all four long-context rates", async (t) => {
  const long = { above_input_tokens: 100000, input: 2, output: 8, cache_read: 0.2, cache_write: 2.5 };
  const model = { ...standard, pricing: { ...standard.pricing, long_context: long } };
  t.mock.method(globalThis, "fetch", async () => Response.json({ currency: "USD", models: [model] }));
  const { models } = await getKunavoPricing();
  const [base, tier] = models[0].tiers;
  assert.equal(base.output[0].amount, 5);
  assert.equal(tier.name, "above_100000_input_tokens");
  assert.equal(tier.metadata.aboveInputTokens, 100000);
  const amounts = { input: 2, output: 8, cacheRead: 0.2, cacheWrite: 2.5 };
  for (const [field, amount] of Object.entries(amounts)) {
    assert.deepEqual(tier[field], [
      { amount, currency: "USD", units: 1_000_000, pricingType: "token", modality: "text" },
    ]);
  }
});

test("rejects unexpected currencies", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ currency: "EUR", models: [standard] }));
  await assert.rejects(getKunavoPricing(), /USD/);
});

test("skips malformed entries without losing valid siblings or publishing a partial tier", async (t) => {
  const models = [
    null,
    { ...standard, id: "" },
    { ...standard, pricing: { ...standard.pricing, input: -1 } },
    { ...standard, pricing: { ...standard.pricing, long_context: { above_input_tokens: 10 } } },
    standard,
  ];
  t.mock.method(globalThis, "fetch", async () => Response.json({ currency: "USD", models }));
  const warn = t.mock.method(console, "warn", () => {});
  const result = await getKunavoPricing();
  assert.deepEqual(result.models.map((model) => model.id), ["chat-a"]);
  assert.ok(warn.mock.callCount() > 0);
});

test("rejects an empty feed after filtering invalid chat rates", async (t) => {
  const models = [{ ...standard, pricing: { ...standard.pricing, output: null } }];
  t.mock.method(globalThis, "fetch", async () => Response.json({ currency: "USD", models }));
  t.mock.method(console, "warn", () => {});
  await assert.rejects(getKunavoPricing(), /no token-priced chat models/);
});
