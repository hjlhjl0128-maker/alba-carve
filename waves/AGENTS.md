# ALBA Waves integration notes

This guide covers the wave-only package in `waves/`. It records issues seen while building a surfing game and a small set of executable cases for other projects. A useful starting point for an AI-assisted session is to provide this file, `alba-waves.d.ts`, `minimal.html` and the task you want to accomplish. The public plain-text index is `llms.txt`.

## Boundaries

- The MIT grant covers this folder's library, documentation and examples. Retain `LICENSE` and the library header when redistributing substantial portions. The surrounding game's character, board, video, screenshots and gameplay have separate rights.
- `alba-waves.js` is the editable, unminified source. It is a classic browser script that defines `globalThis.AlbaWaves`. WebGL 2 is required. No dependency installation or code generation is needed. The original game at the repository root is a separate build.
- `minimal.html` is the baseline. `buoy.js` demonstrates geometry with depth and reflections. `index.html` and `demo.js` are the interactive viewer. `checks.html` tests the real GPU path and changes the document title to PASS or FAIL.
- Times are absolute seconds. Distances are metres. +Y is up. World X and Z form the horizontal plane. Vertical FOV is in degrees. The principal ridge moves toward negative X, approximately 6.25 m/s, with 78.125 m packet spacing.

## What went wrong in the prototype

### A board suddenly appeared on top of the barrel

At `time = 21.32`, `z = 121` and `x = AlbaWaves.ridgeAt(z, time) - 9.5`, a test machine returned three heights near −0.11, 7.69 and 8.55 m. A maximum-height query can put a floating object on the roof. Even sorting the entire curve by X can connect unrelated branches.

Preserve the material order of the displaced mesh. `layerHits` intersects a vertical line with two neighbouring rows of displaced triangles in world coordinates. The returned `layers` array is sorted by height. `bottom` selects the lower water for this case. `top` is useful for an object approaching from above. `nearest` needs `referenceY` and can help maintain local continuity. A full loop needs its own path state and normal tracking through vertical tangencies. Check `normal` and `materialX` for discontinuities before applying forces.

### A floating object shook or passed through the water

A convenient sine wave used for physics drifts from a separately animated visual surface. Keep geometry in `waterVS`, `roller` and `tubeSection` consistent. Query and render use this same vertex displacement. A CPU approximation of `ridgeAt` only locates a packet. It does not include the lateral displacement or short waves.

In each frame, call `setTime(t)`, then `sampleMany`, update the object, then `render(t, camera)` using the same value of t. `buoy.js` samples 0.30 m to each side of the centre and uses the difference across opposite points to estimate tilt. Adapt that spacing to the hull. If a query misses, consider the object's prior state and support forces. A missing value carries no information about sea level.

### The board felt glued to the wave or snapped upright during a jump

For an arcade vehicle, keep a supported state and a free-flight state. At takeoff, carry the last tangent velocity and orientation. Integrate gravity while airborne. Test for a closing contact on the intended branch before blending into the landing normal. Test at multiple frame rates. These decisions belong to the host game's physics. The buoy example simply follows the surface and has no free flight.

### Refraction looked like a cloudy overlay

Inspect the ray path and the source being sampled. A fixed, long optical distance suppresses the seabed signal in shallow water. `seaBedDepth` keeps relief fixed in world space. `transmittedBed` attenuates the bent ray with path length. `throughLip` samples light leaving a thin sheet of water. Keep foam, lip opacity, optical travel and final exposure separate. A useful comparison holds the camera and time fixed at 19.65 seconds.

### Performance collapsed after adding objects

Each call to `sample`, `sampleMany` or `section` reads back GPU memory synchronously. Group probes in one batch of at most 32. `draw` runs twice per render, with `mirrored` true and then false. Step the simulation once outside it. Keep object geometry in its own VAO. Leave the framebuffer, viewport and texture bindings intact. Prefer a smaller drawing buffer on high-DPI screens before reducing wave geometry. Low quality reduces the mesh and spray counts.

## Repeatable verification

1. Open `minimal.html` with WebGL 2. Look for an illuminated, curling wave. The distribution has no external runtime dependencies.
2. Open `checks.html`. The title should start with `PASS`. Tests include a single crossing, three crossings, layer selection, seek repeatability, invalid inputs, two drawing passes, pixel contrast and cleanup. Assert relationships, since shader arithmetic can differ across GPUs.
3. In `index.html` choose **Cross section**. Scrub the probe from −9.5 m to −17 m relative to the ridge. The reference shot changes from three crossings to one. The plotted curve is a material strip and the numeric probe is a world-space intersection. Their Z coordinates may differ slightly.
4. Choose **Buoy**. Pause and scrub the timeline. Compare the waterline to the hull and look for stale poses after a time jump. Compare the same view at different canvas sizes.
5. If changing the API, update `alba-waves.d.ts` and the runnable examples together. If the public kit changes, rebuild the ZIP from the wave-only files, keeping their relative paths.

## Known limits

The probe spans 40 m in material X with 385 samples on each of two rows at Z ±0.16 m. A thin fold can be missed between samples. The fragment shader can visually erase spray and a ragged lip edge without changing the underlying triangles. Exact collision with every visible droplet is outside this model. Long-running, very large world coordinates can lose float precision. The demo loops a short, selected interval. Other scenes need their own clock and camera path.

See [README.md](README.md) for Korean and English usage notes and [LICENSE](LICENSE) for the scope of reuse.
