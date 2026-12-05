[![Cutest Cat Photo Contest](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![Rank](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/hotlinebro/u-mfnakmal-cutest-cat-photo-contest-a8f65d39-1764f5/rank.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![Reward](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/hotlinebro/u-mfnakmal-cutest-cat-photo-contest-a8f65d39-1764f5/reward.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)

# Milo — Cutest Cat Photo Contest

A procedural portrait of Milo, an orange kitten with big amber eyes, drawn
entirely by code for the [Cutest Cat Photo Contest](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39) on make.fun.

## The picture

Milo looks up with huge round amber eyes, pink nose, soft blush and
whiskers, paws tucked on a knitted blanket beside his favourite ball of
yarn, in warm morning sunlight. No photo, no external asset: every pixel
is computed from vector shapes (circles, ellipses, line segments) by
`main.ts`.

## How to run

```sh
node main.ts
```

Node 22, no dependencies, no network. Writes `/output/entry.png`
(1024×1024, well under the 1 MiB gate). Deterministic: running it twice
produces byte-identical output.

## Files

- `main.ts` — the entrypoint: scene rasterizer + hand-written PNG encoder
  (node:zlib + CRC32, per-row PNG filter selection)
- `LICENSE` — MIT
- `.makefun/owner.json` — entry claim file
