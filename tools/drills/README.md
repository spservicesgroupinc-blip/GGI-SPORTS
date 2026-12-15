# Soccer drill renderer

The mobile app plays silent H.264 video inline. Chrome and Three.js are used only when regenerating the clips. The poses, durations and coaching cues come from `src/features/soccer/drillMotion.ts`. Regenerate the corresponding video after changing a pose or its timing.

From this folder, with Node and Google Chrome installed, run `npm ci` once, then `node render.mjs`. To update a subset, use the motion keys, for example `node render.mjs cuts toeTaps`. The renderer writes MP4 files and matching JPEG poster frames to `public/training/film`. The app loads one clip at a time. Its existing canvas player is the fallback for offline and unsupported playback.

Set `STILLS=1` to render only the posters. To inspect 16 evenly spaced frames per drill, set `STRIP` to an existing scratch directory outside the repo. Check framing at both contact and follow-through and scrub at half speed on a phone before shipping.

The scene uses an original articulated mesh, the shared club logo and a generated stadium background in `stadium.webp`. The renderer creates the moving geometry, shadows, target equipment, ball panels and kit in 3D. There are no member photos or external media services involved in playback.
