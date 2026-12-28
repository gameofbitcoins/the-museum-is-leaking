# Build and verification

[Play the game](https://the-museum-is-leaking.pages.dev/) · [Source guide](../README.md) · [Development prompts](../PROMPTS.md) · [Asset prompts](PROMPTS.md)

## Run or package the game

From the repository root, run `node serve.mjs`. Open [the gallery](http://127.0.0.1:4319/) in a WebGL 2 browser. The server binds to loopback, serves JavaScript modules, and compresses text responses when the browser accepts Brotli. Pass a port to override the default, for example `node serve.mjs 8080`.

To host the game, publish the contents of [public](../public) with `index.html` at the root. Serve `.mjs` as JavaScript. The browser downloads Opus effects when supported and can fall back to WAV. Entering a scene can briefly wait for its artwork on a slow link.

For a portable edition run `node pack.mjs`. The packer embeds the artwork, WAVs, stylesheet, Three.js and game modules into one HTML file. Opening that file in Chrome works offline.

## Reproduce the physics checks

These three checks use Node.js alone. The project was tested with Node 24.

```sh
node Competition/physics-test.mjs
node tests/mixing.mjs
node tests/director.mjs
```

* [Paired crossing](../Competition/physics-test.mjs) verifies that steering and waterfall positions agree in both basins. At the rescue, the landing point has moved 2.73 metres, including the natural oscillation of the stream. In the scripted comparison a tilt at tick 114 changes the arrival order.
* [Liquid mixing](../tests/mixing.mjs) checks depth, volume balance and the four material fractions over 20 seconds. All six pairings appeared together in the test. A second check changes local composition with the starting flow held fixed.
* [Guided route](../tests/director.mjs) checks the predicted path, delayed rescues, paired crossings and the complete route. The pilot finished the run in 5,785 simulation steps, or 96.42 seconds, with all 12 gallery roses, eight river roses and four trials.

## Browser checks

For the optional browser tests, install Google Chrome and Playwright. The capture environment used Playwright 1.62.1 on macOS. The scripts can also use an existing installation through `PLAYWRIGHT_PATH`. Keep the local server running on port 4319 in a separate terminal. The tests save their own output under `review/`.

```sh
npm install --no-save --package-lock=false playwright
node pack.mjs
node tests/voyage.mjs
node tests/portable.mjs
node tests/parity.mjs
node tests/night.mjs
node tests/piers.mjs
```

| Test | What it exercises |
| --- | --- |
| [Voyage](../tests/voyage.mjs) | The rescue, taking the helm mid-run, inspecting the mixture, returning to the chart and reaching the end of the Seine |
| [Portable](../tests/portable.mjs) | Offline touch controls, all 17 audio buffers, steering and replay in an emulated phone viewport |
| [Parity](../tests/parity.mjs) | Eight complete WebGL framebuffers at matching simulation ticks in the served and packed game |
| [Night](../tests/night.mjs) | Window selection, all three Paris views, zoom and preserving the boat state when returning to play |
| [Piers](../tests/piers.mjs) | Colour stability at both bridges under small camera movements |

## Loading, audio and real-time performance

The following commands test the public site. Set `VOYAGE_URL` to a local server ending in a slash to target that build instead. The file check uses Python 3 and curl. The audio check records a monitoring branch after the game’s master limiter. It tests stereo output, mute, unmute and a simulated browser without Opus support.

```sh
export VOYAGE_URL=https://the-museum-is-leaking.pages.dev/
python3 tests/pages-files.py
node tests/pages-audio.mjs
MBPS=0 node tests/loading.mjs native 3 --guide --warm
node tests/loading.mjs limited 3 --guide
HEADED=1 node tests/presentation.mjs voyage opening
HEADED=1 node tests/presentation.mjs manual gallery
HEADED=1 node tests/presentation.mjs tour explore
```

Keep the timing window in the foreground. The [display test](../tests/presentation.mjs) collects Chrome presentation events separately from WebGL draws, with the regular game clock and sound active. The pilot uses the same **Watch a run** option as a player.

On 28 December 2026, Chrome 159 on an Apple M5 running on AC power used a 2041 × 1151 drawing buffer and 4× antialiasing. The first full test averaged 58.71 displayed FPS. Another local simulation overlapped the end of that test. An isolated repeat averaged 59.98 over 118.5 seconds, with a 16.67 ms 95th percentile and 27 display intervals longer than 25 ms. Manual steering and Explore averaged 60.00 FPS each in shorter runs. Averages hide individual stalls, and physical phone performance remains unmeasured.

The [loading check](../tests/loading.mjs) waits for the gallery controls and two animation callbacks. Three fresh browser contexts reached that point in a median 1.55 seconds on the test connection. Reloads took 1.25 seconds. With Chrome simulating 25 Mbps and 60 ms of latency the median was 4.67 seconds. On that slower profile the last background scenes finished loading around 8.71 seconds after navigation.

## Recreate the films

Use Chrome, Playwright and FFmpeg with libx264, AAC and libass. The landscape titles use Georgia and Avenir Next. The scripts accept the path to the executable in `FFMPEG`. Run the following from the root with the local server running. Allow several GB of scratch space per film.

```sh
export VOYAGE_URL=http://127.0.0.1:4319/
node Competition/landscape-capture.mjs
node Competition/landscape-export.mjs
```

[After Hours](../Competition/landscape-capture.mjs) uses the gallery and city cameras, the live pilot and a stereo mix of game effects. The [edit](../Competition/landscape-export.mjs) removes travel time between scenes and adds captions. It exports a 60 fps master and a 30 fps upload copy.

For the separate paired experiment, run the [capture](../Competition/capture.mjs) and [export](../Competition/export.mjs) scripts below. The game exposes the original comparison through **Compare liquids**. The second experiment applies an identical scripted tilt to both copies. The edit holds the first boat at arrival while the second completes its crossing.

```sh
node Competition/capture.mjs
node Competition/export.mjs --proof
node Competition/export.mjs
```

Both capture paths advance a fixed-step simulation to produce individual frames. Use the real-time display test above to measure browser performance.
