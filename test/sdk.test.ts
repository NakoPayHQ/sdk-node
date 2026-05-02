import { describe, it, expect, vi } from "vitest";
import { createHmac } from "node:crypto";
import NakoPay, {
  NakoPayError,
  NakoPayAuthenticationError,
  NakoPayRateLimitError,
  NakoPayIdempotencyError,
  NakoPayConnectionError,
  constructEvent,
  toArray,
} from "../src/index.js";

function makeFetch(handler: (req: Request) => Response | Promise<Response>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input as string, init);
    return handler(req);
  }) as unknown as typeof fetch;
}

const INV = { id: "inv_1", object: "invoice", status: "pending", amount: "1.00", currency: "USD", coin: "BTC", created: 1, livemode: false };

// ---------- Constructor ----------
describe("constructor", () => {
  it("rejects publishable keys", () => {
    expect(() => new NakoPay({ apiKey: "pk_live_abc" })).toThrow(/publishable key/);
  });
  it("requires an apiKey", () => {
    // @ts-expect-error
    expect(() => new NakoPay({})).toThrow(/apiKey/);
  });
  it("accepts valid secret keys", () => {
    expect(() => new NakoPay({ apiKey: "sk_test_abc", fetch: makeFetch(() => new Response("{}")) })).not.toThrow();
  });
});

// ---------- Invoices ----------
describe("invoices.create", () => {
  it("posts with auth, version and idempotency headers", async () => {
    const fetchMock = makeFetch((req) => {
      expect(req.method).toBe("POST");
      expect(req.headers.get("authorization")).toBe("Bearer sk_test_abc");
      expect(req.headers.get("x-nakopay-version")).toBe("2025-04-20");
      expect(req.headers.get("idempotency-key")).toBeTruthy();
      return new Response(JSON.stringify(INV), { status: 200 });
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const inv = await c.invoices.create({ amount: "1.00", currency: "USD", coin: "BTC" });
    expect(inv.id).toBe("inv_1");
  });

  it("uses provided idempotency key", async () => {
    const fetchMock = makeFetch((req) => {
      expect(req.headers.get("idempotency-key")).toBe("custom_42");
      return new Response("{}", { status: 200 });
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    await c.invoices.create({ amount: "1", currency: "USD", coin: "BTC" }, { idempotencyKey: "custom_42" });
  });

  it("throws NakoPayError on 4xx with full envelope", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ error: { code: "validation_error", message: "amount must be > 0", param: "amount", request_id: "req_xyz" } }), { status: 400 }),
    );
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 0 });
    await expect(c.invoices.create({ amount: "0", currency: "USD", coin: "BTC" })).rejects.toMatchObject({
      name: "NakoPayError",
      code: "validation_error",
      param: "amount",
      requestId: "req_xyz",
      httpStatus: 400,
    });
  });

  it("retries on 429 then succeeds", async () => {
    let calls = 0;
    const fetchMock = makeFetch(() => {
      calls++;
      if (calls === 1) return new Response("{}", { status: 429, headers: { "retry-after": "0" } });
      return new Response(JSON.stringify({ id: "inv_2" }), { status: 200 });
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const inv = await c.invoices.create({ amount: "1", currency: "USD", coin: "BTC" });
    expect((inv as { id: string }).id).toBe("inv_2");
    expect(calls).toBe(2);
  });
});

// ---------- Specialized errors ----------
describe("specialized errors", () => {
  it("throws NakoPayAuthenticationError on 401", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ error: { code: "invalid_api_key", message: "invalid key" } }), { status: 401 }),
    );
    const c = new NakoPay({ apiKey: "sk_test_bad", fetch: fetchMock, maxRetries: 0 });
    await expect(c.invoices.listPage()).rejects.toBeInstanceOf(NakoPayAuthenticationError);
  });

  it("throws NakoPayRateLimitError on 429 after retries exhausted", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ error: { code: "rate_limited", message: "slow down" } }), { status: 429, headers: { "retry-after": "1" } }),
    );
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 0 });
    try {
      await c.rates.retrieve();
      expect.fail("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(NakoPayRateLimitError);
      expect((err as NakoPayRateLimitError).retryAfter).toBe(1);
    }
  });

  it("throws NakoPayIdempotencyError on 409 collision", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ error: { code: "idempotency_collision", message: "key reused with different body" } }), { status: 409 }),
    );
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 0 });
    await expect(c.invoices.create({ amount: "1", currency: "USD", coin: "BTC" })).rejects.toBeInstanceOf(NakoPayIdempotencyError);
  });

  it("throws NakoPayConnectionError on network failure", async () => {
    const fetchMock = vi.fn(async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 0 });
    await expect(c.rates.retrieve()).rejects.toBeInstanceOf(NakoPayConnectionError);
  });
});

// ---------- Retries ----------
describe("retries", () => {
  it("retries on 500 and succeeds", async () => {
    let calls = 0;
    const fetchMock = makeFetch(() => {
      calls++;
      if (calls <= 2) return new Response("{}", { status: 500 });
      return new Response(JSON.stringify(INV), { status: 200 });
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 3 });
    const inv = await c.invoices.retrieve("inv_1");
    expect(inv.id).toBe("inv_1");
    expect(calls).toBe(3);
  });

  it("does not retry on 400", async () => {
    let calls = 0;
    const fetchMock = makeFetch(() => {
      calls++;
      return new Response(JSON.stringify({ error: { code: "validation_error", message: "bad" } }), { status: 400 });
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock, maxRetries: 3 });
    await expect(c.invoices.create({ amount: "0", currency: "USD", coin: "BTC" })).rejects.toThrow();
    expect(calls).toBe(1);
  });
});

// ---------- Pagination ----------
describe("pagination", () => {
  it("auto-paginates through multiple pages", async () => {
    let page = 0;
    const fetchMock = makeFetch(() => {
      page++;
      if (page === 1) return new Response(JSON.stringify({ object: "list", data: [{ id: "inv_1" }, { id: "inv_2" }], has_more: true, next_cursor: "inv_2" }));
      return new Response(JSON.stringify({ object: "list", data: [{ id: "inv_3" }], has_more: false }));
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const items = await toArray(c.invoices.list());
    expect(items).toHaveLength(3);
    expect(items.map((i) => i.id)).toEqual(["inv_1", "inv_2", "inv_3"]);
  });

  it("handles empty list", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ object: "list", data: [], has_more: false })),
    );
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const items = await toArray(c.invoices.list());
    expect(items).toHaveLength(0);
  });
});

// ---------- Rates ----------
describe("rates", () => {
  it("retrieves rates with query params", async () => {
    const fetchMock = makeFetch((req) => {
      expect(req.url).toContain("rates-get");
      expect(req.url).toContain("base=BTC");
      return new Response(JSON.stringify({ object: "rates", base: "BTC", quotes: { USD: "60000" }, ttl_seconds: 30, fetched_at: "2026-01-01T00:00:00Z" }));
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const rates = await c.rates.retrieve({ base: "BTC", quotes: ["USD"] });
    expect(rates.base).toBe("BTC");
    expect(rates.quotes.USD).toBe("60000");
  });
});

// ---------- Credits ----------
describe("credits", () => {
  it("retrieves balance", async () => {
    const fetchMock = makeFetch(() =>
      new Response(JSON.stringify({ balance_sats: "500000" })),
    );
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const bal = await c.credits.balance();
    expect(bal.balance_sats).toBe("500000");
  });
});

// ---------- Keys ----------
describe("keys", () => {
  it("creates and revokes keys", async () => {
    const fetchMock = makeFetch((req) => {
      if (req.url.includes("keys-create")) {
        return new Response(JSON.stringify({ id: "key_1", object: "api_key", revealed: "sk_test_full", prefix: "sk_test_full", livemode: false, scopes: ["*"], created: 1 }));
      }
      return new Response(JSON.stringify({ id: "key_1", revoked: true }));
    });
    const c = new NakoPay({ apiKey: "sk_test_abc", fetch: fetchMock });
    const key = await c.keys.create({ name: "test" });
    expect(key.revealed).toBeTruthy();
    const revoked = await c.keys.revoke("key_1");
    expect(revoked.revoked).toBe(true);
  });
});

// ---------- Webhooks ----------
describe("webhooks.constructEvent", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ id: "evt_1", type: "invoice.paid", data: { object: { id: "inv_1" } } });

  function sign(t: number, payload: string): string {
    const v1 = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
    return `t=${t},v1=${v1}`;
  }

  it("verifies a valid signature", () => {
    const t = Math.floor(Date.now() / 1000);
    const ev = constructEvent(body, sign(t, body), secret);
    expect(ev.type).toBe("invoice.paid");
  });

  it("rejects a tampered body", () => {
    const t = Math.floor(Date.now() / 1000);
    expect(() => constructEvent(body + "x", sign(t, body), secret)).toThrow(NakoPayError);
  });

  it("rejects stale timestamps", () => {
    const t = Math.floor(Date.now() / 1000) - 9999;
    expect(() => constructEvent(body, sign(t, body), secret)).toThrow(/tolerance/);
  });

  it("rejects missing header", () => {
    expect(() => constructEvent(body, undefined, secret)).toThrow(/missing/);
  });

  it("rejects empty secret", () => {
    const t = Math.floor(Date.now() / 1000);
    expect(() => constructEvent(body, sign(t, body), "")).toThrow(/required/);
  });
});
