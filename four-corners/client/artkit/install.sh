#!/bin/sh
# copy the generated art into the game: compressed models + textures
cd "$(dirname "$0")/.." && rm -f models/*.glb && node artkit/pack.mjs artkit/out models && cp artkit/out/anim_hero.glb artkit/out/anim_skel.glb models/ && mkdir -p textures && rm -f textures/* && cp artkit/out/*.webp textures/
