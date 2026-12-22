# Lighthouse CI

Lighthouse CI is configured in the root [`lighthouserc.json`](../lighthouserc.json). Run it locally with:

```bash
npm run lighthouse
```

## URLs and assertions

The `ci.collect.url` list contains the pages Lighthouse CI checks:

- `http://localhost:3000`
- `http://localhost:3000/onramp`
- `http://localhost:3000/dashboard`

Lighthouse CI runs each URL three times. The configuration has one shared assertion group: the Lighthouse recommended preset, plus minimum scores of 0.80 for performance, 0.90 for accessibility, 0.85 for best practices, and 0.85 for SEO. These assertions apply to every URL in the list.

To check another page, add its local URL to `ci.collect.url` in `lighthouserc.json`. The page will use the same assertions as the existing URLs; there are no separate public, signed-in, or mobile assertion groups in the current configuration.

In particular, the current configuration does not skip the SEO assertion for pages marked `noindex`. A page added to the URL list must meet the configured SEO threshold like the others.
