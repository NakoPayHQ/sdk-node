# Changelog

## [0.2.0] - 2026-05-01

### Added
- Retry logic with exponential backoff (configurable)
- Request timeout support
- Idempotency key helper for POST requests
- `X-NakoPay-Version: 2025-04-20` header
- Pagination iterator helpers (`toArray`)
- `NakoPayAuthenticationError`, `NakoPayRateLimitError`, `NakoPayIdempotencyError`
- `NakoPayConnectionError` for network failures
- `constructEvent` for webhook signature verification
- Comprehensive test coverage

### Changed
- Reject publishable keys (`pk_*`) in constructor

## [0.1.0] - 2026-04-01

### Added
- Initial SDK scaffold with invoices, payment links, customers, webhooks, events, credits, keys, rates resources
