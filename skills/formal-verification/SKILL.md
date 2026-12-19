---
name: formal-verification
description: Use when asked for formal verification or model checking, or when changing behaviour covered by an existing formal model. Concurrency or retries alone do not trigger this skill.
---

# Formal verification

State the smallest observable rule that distinguishes a correct outcome from a plausible
failure. Include progress where doing nothing would satisfy safety. For shared resources,
account for accepted operations as well as the final balance.

Model the risky ordering before implementing. Use the project's checker when available.
Otherwise for JS or TS, work in a temporary directory outside the checkout with a small
`.tla.ts` file and run `npx --yes tla@0.0.22 model.tla.ts` there. Keep dependencies and
traces out of the app unless it already maintains models. If tooling is unavailable,
enumerate the small schedules explicitly and disclose the limitation.

- Bound actors, keys and retries. Use two competing callers and the smallest useful input.
  For idempotent writes to a shared resource, distinguish a repeated key from two distinct
  keys competing for the last unit. Retry after an intervening change to check response replay.
  Where a claim and its effect can commit separately, fail the second write and retry.
  Check that an acknowledged retry actually produced the effect.
  Represent state with module-level `let`, steps with exported functions and invariants
  with exported zero-argument boolean predicates. Guard steps so exploration terminates.
- Split reads, decisions and writes wherever another caller can intervene. Include the
  failure window behind the reported symptom. Check that the broken design violates the
  intended invariant. Run both designs with identical bounds and predicates, varying only
  the transitions. Check the violating trace and completed search in the output. Justify any
  indivisible step against the real storage or runtime guarantee.
- Turn the trace into a regression against the real implementation. Check caller-visible
  results and persisted effects, including concurrent losers and later retries. Run
  project gates. A passing model alone cannot establish implementation correctness.

Report the bounds, trace, corrected result, assumptions and implementation evidence briefly.
Timeouts, unsupported constructs and incomplete searches are inconclusive.
