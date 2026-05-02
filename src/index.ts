import { HttpClient, type ClientConfig } from "./http.js";
import {
  InvoicesResource,
  CustomersResource,
  PaymentLinksResource,
  WebhooksResource,
  EventsResource,
  RatesResource,
  CreditsResource,
  KeysResource,
  toArray,
} from "./resources.js";

export * from "./errors.js";
export * from "./types.js";
export { constructEvent } from "./webhooks.js";
export { toArray } from "./resources.js";
export type { RequestOptions, ClientConfig } from "./http.js";

export class NakoPay {
  readonly invoices: InvoicesResource;
  readonly customers: CustomersResource;
  readonly paymentLinks: PaymentLinksResource;
  readonly webhooks: WebhooksResource;
  readonly events: EventsResource;
  readonly rates: RatesResource;
  readonly credits: CreditsResource;
  readonly keys: KeysResource;

  constructor(config: ClientConfig) {
    const http = new HttpClient(config);
    this.invoices = new InvoicesResource(http);
    this.customers = new CustomersResource(http);
    this.paymentLinks = new PaymentLinksResource(http);
    this.webhooks = new WebhooksResource(http);
    this.events = new EventsResource(http);
    this.rates = new RatesResource(http);
    this.credits = new CreditsResource(http);
    this.keys = new KeysResource(http);
  }
}

export default NakoPay;
