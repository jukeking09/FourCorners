# Art and graphics credits

## Runtime libraries (no new npm dependencies were added for the graphics pass)
- three.js r187 (MIT): renderer, `three/addons/objects/Reflector.js` (planar reflection, Ultra), `three/addons/utils/BufferGeometryUtils.js`.
- postprocessing 6.x (zlib): EffectComposer, bloom, tone mapping, SMAA; the screen-space ambient occlusion is a custom `Effect` written for this game (depth-only, Poisson-disc kernel).

## Generated in code (this project)
All textures added by the graphics pass are generated procedurally at run time: fBm/turbulence/Worley noise, flow maps (curl noise),
moss, dirt, frost, bark, cracked flagstones, the decal atlas (cracks, moss, grime, puddles, cobwebs, iron grate, scorch, leaf litter)
and the foliage atlas (grass, fern, ivy, hanging moss). Fractal trees and roots are generated geometry.

## Models
KayKit character, dungeon and weapon packs (CC0), unchanged.
