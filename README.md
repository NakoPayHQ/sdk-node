# @nakopay/sdk

Official NakoPay SDK for Node.js and TypeScript. Accept Bitcoin, Lightning, Litecoin, Monero and more with a Stripe-style API.

## Install

```bash
npm install @nakopay/sdk
```

## Quick Start

```typescript
import NakoPay from "@nakopay/sdk";

const nako = new NakoPay({
  apiKey: process.env.NAKOPAY_API_KEY!, // sk_test_* or sk_live_*
});

// Create an invoice
const invoice = await nako.invoices.create({
  amount: "25.00",
  currency: "USD",
  coin: "BTC",
  description: "Order #1234",
});
console.log(invoice.checkout_url);
```

## Features

- Full TypeScript types for all API resources
- Automatic retries with exponential backoff (configurable)
- Request timeouts with AbortSignal support
- Auto-generated idempotency keys for mutations
- Auto-paginating async iterators for list endpoints
- HMAC-SHA256 webhook signature verification
- Specialized error classes (auth, rate limit, idempotency, connection)
- Works in Node.js 18+, Bun, Deno, and edge runtimes

## Configuration

```typescript
const nako = new NakoPay({
  apiKey: "sk_test_...",      // Required - secret key
  baseUrl: "https://api.nakopay.com/v1", // Optional
  timeout: 30_000,            // Request timeout in ms (default: 30s)
  maxRetries: 3,              // Retry attempts for 429/5xx (default: 3)
  fetch: customFetch,         // Custom fetch for testing/edge runtimes
});
```

## Resources

### Invoices

```typescript
// Create
const inv = await nako.invoices.create({
  amount: "10.00",
  currency: "USD",
  coin: "BTC",
  customer_email: "buyer@example.com",
  metadata: { order_id: "123" },
});

// Retrieve
const inv = await nako.invoices.retrieve("inv_abc123");

// Cancel
const canceled = await nako.invoices.cancel("inv_abc123");

// List (auto-paginating)
for await (const inv of nako.invoices.list({ status: "paid" })) {
  console.log(inv.id, inv.amount);
}

// Or fetch a single page
const page = await nako.invoices.listPage({ limit: 10 });
```

### Customers

```typescript
const customer = await nako.customers.create({
  email: "user@example.com",
  name: "Alice",
});
```

### Webhooks

```typescript
// Verify webhook signature (Express example)
import { constructEvent } from "@nakopay/sdk";

app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const event = constructEvent(
    req.body,
    req.headers["x-nakopay-signature"],
    process.env.NAKOPAY_WEBHOOK_SECRET!,
  );

  switch (event.type) {
    case "invoice.paid":
      // Fulfill order
      break;
    case "invoice.expired":
      // Handle expiry
      break;
  }

  res.json({ received: true });
});
```

### Rates

```typescript
const rates = await nako.rates.retrieve({ base: "BTC", quotes: ["USD", "EUR"] });
console.log(rates.quotes.USD); // "60000.00"
```

### Credits

```typescript
const balance = await nako.credits.balance();
const topup = await nako.credits.topups.create({ amount_sats: "100000" });
```

### API Keys

```typescript
const key = await nako.keys.create({ name: "Production", livemode: true });
console.log(key.revealed); // shown once
```

## Error Handling

```typescript
import {
  NakoPayError,
  NakoPayAuthenticationError,
  NakoPayRateLimitError,
  NakoPayConnectionError,
} from "@nakopay/sdk";

try {
  await nako.invoices.create({ ... });
} catch (err) {
  if (err instanceof NakoPayAuthenticationError) {
    console.error("Bad API key");
  } else if (err instanceof NakoPayRateLimitError) {
    console.error(`Rate limited, retry after ${err.retryAfter}s`);
  } else if (err instanceof NakoPayConnectionError) {
    console.error("Network issue:", err.message);
  } else if (err instanceof NakoPayError) {
    console.error(err.code, err.message, err.param);
  }
}
```

## Pagination Helper

```typescript
import { toArray } from "@nakopay/sdk";

// Collect all items (use with caution on large datasets)
const allInvoices = await toArray(nako.invoices.list({ status: "paid" }));
```

## Links

- [API Reference](https://nakopay.com/docs/api)
- [Dashboard](https://nakopay.com/dashboard)
- [GitHub](https://github.com/NakoPayHQ/sdk-node)

## License

MIT
