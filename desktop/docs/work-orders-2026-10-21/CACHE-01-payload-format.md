# CACHE-01 stable-prefix/v1 payload

The experiment is enabled per new request with `promptExperiment: "stable-prefix/v1"`. Requests without that field keep prompt structure version 3. A saved version 3 job continues to retry from its original developer message, user content and image order.

## Ordered payload

1. A developer message contains the frozen protected policy.
2. A user message contains the saved editable guides and master-style reference descriptions and images. These stay below the protected policy and remain subordinate to current controls and corrections.
3. A second user message contains request-specific controls, corrections, notes, brief, parent evidence and other references.

One explicit cache breakpoint follows the stable user content. Master-style images are part of that content; the parent and other request evidence follow the breakpoint.

## Frozen identity

The stable-prefix identity records the ordered message roles, ordered reference roles, policy and guide hashes, reference IDs and image hashes, requested image detail, breakpoint location and cache settings. `stable_input_hash` covers the reusable prefix. `payload_identity_hash` also covers the dynamic request content and references. Changing a stable guide, master reference, role/order, image detail or cache setting changes the stable identity; changing request-specific content changes the full payload identity.

## Responses API settings

The experiment uses `prompt_cache_options: { mode: "explicit", ttl: "30m" }` and one `prompt_cache_breakpoint: { mode: "explicit" }` on the final stable-context text block. These are the existing provider's supported settings. The app's main model is GPT-6 Luna; the official [Prompt Caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) documents explicit breakpoints and cache options for GPT-5.6 and later. Caching requires at least 1,024 visible input tokens on those models, so this offline experiment does not claim a cache write or measure reuse. It does not change defaults.
