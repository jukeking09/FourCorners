# Four Corners

A four-player dungeon race. Each player starts in a corner, races to their boss for a gold, silver, bronze or wooden medal, drafts artifacts, then fights the others in a 1v1 bracket.

This folder is the self-hosted version. It contains the game and a small online-play server, so anyone with your link can play together. Nobody needs a claude.ai account.

```
client/   the game's source (three.js, Vite)
server/   the online server (Node.js, Colyseus); server/public is the built game
render.yaml   one-click settings for Render's free plan
```

## Play it on your own computer

You need [Node.js](https://nodejs.org) 20 or newer.

```
cd server
npm install
npm start
```

Open http://localhost:2567. To test online play, open it in two browser tabs. In one tab choose **Play online → Host a game**, then join from the other tab with the room code.

Friends on the same Wi-Fi can join at `http://<your computer's IP>:2567`.

## Put it online for free (Render)

1. Create a free account on [GitHub](https://github.com) and put this whole folder in a new repository. The easiest way is to drag the files into the "uploading an existing file" link on the new repository's page.
2. Create a free account on [Render](https://render.com) and sign in with GitHub.
3. In Render, click **New → Blueprint** and pick your repository. Render reads `render.yaml` and sets everything up on the free plan. If you'd rather do it by hand, choose **New → Web Service** and use these settings:
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: Free
4. When it says **Live**, open the `https://….onrender.com` link and share it.

Render's free plan puts the game to sleep after 15 minutes with nobody playing. The first person to open it afterwards waits about a minute while it wakes up. After that it's fast for everyone.

## Change the game

```
cd client
npm install
npm run build      # builds the game and copies it into ../server/public
```

`npm run dev` starts a local preview that reloads when you save. Online play needs the server, so for online testing run `npm run build` and then `npm start` in `server`.

The code lives in `client/parts/`. `build.py` joins those files into `src/main.js`, packs `models/` and `textures/` into `src/models_data.js`, and Vite bundles everything:

| File | What's in it |
|---|---|
| 01_core.js | classes, items, enemies, floor generation |
| 01b_settings.js, 01c_audio.js | saved settings; synthesized sound and music |
| 02_sim.js, 02b_touch.js | input, combat, bots; touch controls |
| 03_flow.js, 03b_ui.js | menus, draft, Blood Pact, bracket, settings |
| 04_net.js | online play (claude.ai rooms or this server) |
| 05a_kit.js | surface materials, wall and floor textures, cloaks, flames |
| 05_render.js, 05b_models.js | 3D scene, models, animations, bloom |
| 06_hud.js, 07_main.js | on-screen HUD; main loop |

## Credits

The art is listed in `CREDITS-ART.md`. The skeletons come from BodyParts3D (CC BY 4.0), so keep the credit line at the bottom of the game's menu. Everything else is CC0 or made for this game by the scripts in `client/artkit/` (they need the source packs named in that file, and their folder paths at the top of each script point to where those packs were on the build machine).

Libraries: three.js (MIT), postprocessing (Zlib), Colyseus (MIT), Vite (MIT).
