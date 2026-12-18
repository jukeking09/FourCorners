# Art credits (Four Corners, dark gothic art pass)

## 3D models (all CC0 1.0, public domain)
- **KayKit Character Pack: Adventurers 1.0** by Kay Lousberg (kaylousberg.com), CC0. Heroes, hero animations, and the
  held weapons, shields and books in `models/weapons.glb` (sword_1handed, sword_2handed(_color), axe_1handed, axe_2handed,
  dagger, crossbow_1handed/2handed, staff, wand, spellbook_open/closed, shield_round/spikes/badge/square(+_color variants)).
- **KayKit Character Pack: Skeletons 1.0** by Kay Lousberg, CC0. Enemies, enemy animations, skeleton weapons.
- **KayKit Dungeon Remastered 1.0** by Kay Lousberg, CC0. Props, torches, banners, chests (`models/props.glb`).

## Textures, lighting, effects
All stone, floor, wall, rug, rune, crack, beam and fog textures are procedural (canvas, generated at runtime). No third-party
texture files are shipped. Fonts used for loot labels are the page's existing "Cormorant Garamond" (Google Fonts, OFL).

## Realistic-proportion characters: searched, not used
We looked for freely licensed, animated, realistically proportioned fantasy characters reachable from GitHub/npm:
- three.js `manual/examples/resources/models/knight` (Quaternius knight, CC0): only 6 clips (no attack/hit/death/cast).
- pmndrs/market-assets characters (Kenney, CC0): blocky/toy-like, no combat clips.
- three.js `Soldier.glb`, `Xbot.glb`, `Michelle.glb`: Mixamo-derived, redistribution terms unclear, not used.
None covered idle/run/attack/hit/death/dodge/cast, so the KayKit rigs were kept and restyled instead: smaller heads,
longer legs and a slightly longer spine (bone scaling at runtime), desaturated/darkened albedo, stronger rim light.
