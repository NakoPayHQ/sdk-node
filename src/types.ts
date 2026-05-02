// ---------- Common ----------
export type Money = string; // always a decimal string, e.g. "19.99"

export interface ListResponse<T> {
  object: "list";
  data: T[];
  has_more: boolean;
  next_cursor?: string | null;
}

export interface ListParams {
  limit?: number;
  starting_after?: string;
  ending_before?: string;
}

// ---------- Invoices ----------
export type Coin = "BTC" | "LN" | "LTC" | "XMR" | "ETH" | "USDT" | (string & {});
export type InvoiceStatus = "pending" | "detected" | "paid" | "expired" | "canceled" | "refunded";
export type InvoiceSource = "api" | "dashboard" | "payment_link" | "checkout_session";

export interface Invoice {
  id: string;
  object: "invoice";
  status: InvoiceStatus;
  amount: Money;
  currency: string;
  coin: Coin;
  amount_crypto?: Money;
  fee?: Money;
  net?: Money;
  description?: string;
  customer_id?: string;
  customer_email?: string;
  metadata?: Record<string, string>;
  address?: string;
  bolt11?: string;
  bip21?: string;
  checkout_url?: string;
  tx_id?: string;
  source?: InvoiceSource;
  created: number;
  expires_at?: number;
  paid_at?: number;
  livemode: boolean;
}

export interface InvoiceCreateParams {
  amount: Money;
  currency: string;
  coin: Coin;
  description?: string;
  customer_id?: string;
  customer_email?: string;
  metadata?: Record<string, string>;
  expires_in?: number;
  redirect_url?: string;
}

export interface InvoiceListParams extends ListParams {
  status?: InvoiceStatus;
  customer_id?: string;
  livemode?: boolean;
  created_gte?: number;
  created_lte?: number;
}

// ---------- Customers ----------
export interface Customer {
  id: string;
  object: "customer";
  email?: string;
  name?: string;
  metadata?: Record<string, string>;
  created: number;
}

export interface CustomerCreateParams {
  email?: string;
  name?: string;
  metadata?: Record<string, string>;
}

export interface CustomerListParams extends ListParams {
  email?: string;
}

// ---------- Payment links ----------
export interface PaymentLink {
  id: string;
  object: "payment_link";
  url: string;
  amount?: Money;
  currency?: string;
  coin?: Coin;
  description?: string;
  active: boolean;
  metadata?: Record<string, string>;
  created: number;
}

export interface PaymentLinkCreateParams {
  amount?: Money;
  currency?: string;
  coin?: Coin;
  description?: string;
  metadata?: Record<string, string>;
}

// ---------- Webhooks ----------
export type WebhookEventType =
  | "invoice.created"
  | "invoice.paid"
  | "invoice.expired"
  | "invoice.canceled"
  | "invoice.detected"
  | "invoice.refunded"
  | "credit.topup.settled"
  | "*"
  | (string & {});

export interface WebhookEndpoint {
  id: string;          // wh_*
  object: "webhook_endpoint";
  url: string;
  enabled_events: WebhookEventType[];
  status: "enabled" | "disabled";
  secret?: string;     // whsec_* - only returned on create
  created: number;
}

export interface WebhookCreateParams {
  url: string;
  enabled_events?: WebhookEventType[];
}

export interface WebhookUpdateParams {
  id: string;
  url?: string;
  enabled_events?: WebhookEventType[];
  status?: "enabled" | "disabled";
}

// ---------- Events ----------
export interface Event<T = unknown> {
  id: string;          // evt_*
  object: "event";
  type: WebhookEventType;
  api_version: string;
  created: number;
  livemode: boolean;
  data: { object: T };
}

export interface EventListParams extends ListParams {
  type?: WebhookEventType;
  created_gte?: number;
  created_lte?: number;
}

// ---------- Rates ----------
export interface Rates {
  object: "rates";
  base: Coin;
  quotes: Record<string, Money>;
  ttl_seconds: number;
  fetched_at: string;
}

export interface RatesParams {
  base?: Coin;
  quotes?: string[];
}

// ---------- Credit top-ups ----------
export type TopupStatus = "pending" | "settled" | "expired";

export interface Topup {
  id: string;
  object: "credit_topup";
  amount_sats: Money;
  status: TopupStatus;
  address?: string;
  bolt11?: string;
  created: number;
}

export interface TopupCreateParams {
  amount_sats: Money;
}

export interface CreditBalance {
  balance_sats: Money;
}

// ---------- API keys ----------
export interface ApiKey {
  id: string;
  object: "api_key";
  livemode: boolean;
  scopes: string[];
  name?: string;
  created: number;
  last_used?: number;
  prefix: string;       // "sk_live_xxxx..." - never the full key
  revealed?: string;    // only returned on create / rotate
}

export interface ApiKeyCreateParams {
  name?: string;
  scopes?: string[];
  livemode?: boolean;
}

// ---------- Deletion confirmations ----------
export interface Deleted {
  id: string;
  deleted: true;
}

export interface Revoked {
  id: string;
  revoked: true;
}
