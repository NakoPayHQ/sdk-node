import type { HttpClient, RequestOptions } from "./http.js";
import type {
  Invoice,
  InvoiceCreateParams,
  InvoiceListParams,
  Customer,
  CustomerCreateParams,
  CustomerListParams,
  PaymentLink,
  PaymentLinkCreateParams,
  WebhookEndpoint,
  WebhookCreateParams,
  WebhookUpdateParams,
  Event,
  EventListParams,
  Rates,
  RatesParams,
  Topup,
  TopupCreateParams,
  CreditBalance,
  ApiKey,
  ApiKeyCreateParams,
  ListParams,
  ListResponse,
  Deleted,
  Revoked,
} from "./types.js";

function qs(params?: Record<string, unknown> | object): string {
  if (!params) return "";
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      u.append(k, v.join(","));
    } else {
      u.append(k, String(v));
    }
  }
  const s = u.toString();
  return s ? `?${s}` : "";
}

/** Auto-paginating async iterator helper. */
async function* paginate<T extends { id: string }>(
  fetchPage: (cursor?: string) => Promise<ListResponse<T>>,
): AsyncGenerator<T, void, void> {
  let cursor: string | undefined;
  while (true) {
    const page = await fetchPage(cursor);
    for (const item of page.data) yield item;
    if (!page.has_more) return;
    cursor = page.next_cursor || page.data[page.data.length - 1]?.id;
    if (!cursor) return;
  }
}

/**
 * Collect all items from an auto-paginating iterator into an array.
 * Use with caution on large datasets - prefer iterating with for-await.
 */
export async function toArray<T>(gen: AsyncGenerator<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of gen) items.push(item);
  return items;
}

// ---------- Invoices ----------
export class InvoicesResource {
  constructor(private http: HttpClient) {}
  create(params: InvoiceCreateParams, opts?: RequestOptions): Promise<Invoice> {
    return this.http.request("POST", "/invoices-create", params, opts);
  }
  retrieve(id: string, opts?: RequestOptions): Promise<Invoice> {
    return this.http.request("GET", `/invoices-get${qs({ id })}`, undefined, opts);
  }
  list(params?: InvoiceListParams, opts?: RequestOptions): AsyncGenerator<Invoice> {
    return paginate<Invoice>((cursor) =>
      this.http.request("GET", `/invoices-list${qs({ ...params, starting_after: cursor })}`, undefined, opts),
    );
  }
  listPage(params?: InvoiceListParams, opts?: RequestOptions): Promise<ListResponse<Invoice>> {
    return this.http.request("GET", `/invoices-list${qs(params)}`, undefined, opts);
  }
  cancel(id: string, opts?: RequestOptions): Promise<Invoice> {
    return this.http.request("POST", "/invoices-cancel", { id }, opts);
  }
}

// ---------- Customers ----------
export class CustomersResource {
  constructor(private http: HttpClient) {}
  create(params: CustomerCreateParams, opts?: RequestOptions): Promise<Customer> {
    return this.http.request("POST", "/customers", params, opts);
  }
  retrieve(id: string, opts?: RequestOptions): Promise<Customer> {
    return this.http.request("GET", `/customers${qs({ id })}`, undefined, opts);
  }
  list(params?: CustomerListParams, opts?: RequestOptions): AsyncGenerator<Customer> {
    return paginate<Customer>((cursor) =>
      this.http.request("GET", `/customers${qs({ ...params, starting_after: cursor })}`, undefined, opts),
    );
  }
  listPage(params?: CustomerListParams, opts?: RequestOptions): Promise<ListResponse<Customer>> {
    return this.http.request("GET", `/customers${qs(params)}`, undefined, opts);
  }
}

// ---------- Payment links ----------
export class PaymentLinksResource {
  constructor(private http: HttpClient) {}
  create(params: PaymentLinkCreateParams, opts?: RequestOptions): Promise<PaymentLink> {
    return this.http.request("POST", "/payment-links", params, opts);
  }
  retrieve(id: string, opts?: RequestOptions): Promise<PaymentLink> {
    return this.http.request("GET", `/payment-links${qs({ id })}`, undefined, opts);
  }
  list(params?: ListParams, opts?: RequestOptions): AsyncGenerator<PaymentLink> {
    return paginate<PaymentLink>((cursor) =>
      this.http.request("GET", `/payment-links${qs({ ...params, starting_after: cursor })}`, undefined, opts),
    );
  }
  listPage(params?: ListParams, opts?: RequestOptions): Promise<ListResponse<PaymentLink>> {
    return this.http.request("GET", `/payment-links${qs(params)}`, undefined, opts);
  }
}

// ---------- Webhooks ----------
import { constructEvent } from "./webhooks.js";
export class WebhooksResource {
  constructor(private http: HttpClient) {}
  create(params: WebhookCreateParams, opts?: RequestOptions): Promise<WebhookEndpoint> {
    return this.http.request("POST", "/webhooks-create", params, opts);
  }
  retrieve(id: string, opts?: RequestOptions): Promise<WebhookEndpoint> {
    return this.http.request("GET", `/webhooks-get${qs({ id })}`, undefined, opts);
  }
  list(opts?: RequestOptions): Promise<ListResponse<WebhookEndpoint>> {
    return this.http.request("GET", "/webhooks-list", undefined, opts);
  }
  update(params: WebhookUpdateParams, opts?: RequestOptions): Promise<WebhookEndpoint> {
    return this.http.request("POST", "/webhooks-update", params, opts);
  }
  delete(id: string, opts?: RequestOptions): Promise<Deleted> {
    return this.http.request("POST", "/webhooks-delete", { id }, opts);
  }
  test(id: string, opts?: RequestOptions): Promise<{ ok: boolean }> {
    return this.http.request("POST", "/webhooks-test", { id }, opts);
  }
  /** HMAC-SHA256 signature verifier - does not call the network. */
  constructEvent = constructEvent;
}

// ---------- Events ----------
export class EventsResource {
  constructor(private http: HttpClient) {}
  retrieve(id: string, opts?: RequestOptions): Promise<Event> {
    return this.http.request("GET", `/events-get${qs({ id })}`, undefined, opts);
  }
  list(params?: EventListParams, opts?: RequestOptions): AsyncGenerator<Event & { id: string }> {
    return paginate<Event & { id: string }>((cursor) =>
      this.http.request("GET", `/events-list${qs({ ...params, starting_after: cursor })}`, undefined, opts),
    );
  }
  listPage(params?: EventListParams, opts?: RequestOptions): Promise<ListResponse<Event>> {
    return this.http.request("GET", `/events-list${qs(params)}`, undefined, opts);
  }
}

// ---------- Rates ----------
export class RatesResource {
  constructor(private http: HttpClient) {}
  retrieve(params?: RatesParams, opts?: RequestOptions): Promise<Rates> {
    return this.http.request(
      "GET",
      `/rates-get${qs({ base: params?.base, quotes: params?.quotes })}`,
      undefined,
      opts,
    );
  }
}

// ---------- Credits ----------
class TopupsResource {
  constructor(private http: HttpClient) {}
  create(params: TopupCreateParams, opts?: RequestOptions): Promise<Topup> {
    return this.http.request("POST", "/credits-topup-create", params, opts);
  }
  retrieve(id: string, opts?: RequestOptions): Promise<Topup> {
    return this.http.request("GET", `/credits-topup-status${qs({ id })}`, undefined, opts);
  }
}
export class CreditsResource {
  readonly topups: TopupsResource;
  constructor(http: HttpClient) {
    this.topups = new TopupsResource(http);
  }
  balance(opts?: RequestOptions): Promise<CreditBalance> {
    return this.topups["http"].request("GET", "/credits-balance", undefined, opts);
  }
}

// ---------- API keys ----------
export class KeysResource {
  constructor(private http: HttpClient) {}
  create(params: ApiKeyCreateParams, opts?: RequestOptions): Promise<ApiKey> {
    return this.http.request("POST", "/keys-create", params, opts);
  }
  list(opts?: RequestOptions): Promise<ListResponse<ApiKey>> {
    return this.http.request("GET", "/keys-list", undefined, opts);
  }
  revoke(id: string, opts?: RequestOptions): Promise<Revoked> {
    return this.http.request("POST", "/keys-revoke", { id }, opts);
  }
  rotate(id: string, opts?: RequestOptions): Promise<ApiKey> {
    return this.http.request("POST", "/keys-rotate", { id }, opts);
  }
}
