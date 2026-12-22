# Security Headers

In this checkout, `next.config.mjs` does not configure response headers and
there is no `proxy.ts`. The API middleware sets the following rate-limit
headers in [middleware.ts](./middleware.ts):

| Header                  | Value                                                                                 | Where it is set                                            | Why                                                   |
| ----------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| `X-RateLimit-Limit`     | The request limit returned by Upstash (`100` requests per one-minute sliding window). | API middleware responses, including rate-limit rejections. | Tells clients the request limit for the window.       |
| `X-RateLimit-Remaining` | The remaining-request count returned by Upstash.                                      | API middleware responses, including rate-limit rejections. | Tells clients how many requests remain in the window. |
| `X-RateLimit-Reset`     | The reset timestamp returned by Upstash.                                              | API middleware responses, including rate-limit rejections. | Tells clients when the rate-limit window resets.      |
| `Retry-After`           | On rate-limit rejections, the seconds until reset, rounded up.                        | API middleware responses with status `429` only.           | Tells clients how long to wait before retrying.       |
