# The Museum Is Leaking

**[Play in your browser](https://the-museum-is-leaking.pages.dev/)** · [Meet Marin](https://the-museum-is-leaking.pages.dev/?skipper=1) · [Development prompts](PROMPTS.md) · [Art and sound prompts](notes/PROMPTS.md) · [Build and test notes](notes/BUILD.md)

Marin is a tiny mouse in a red sailboat. Four seascapes are flooding a Paris museum. Tilt a frame to move its waterfall, catch the current and sail **up** into the painting. Cross all four seas and the last wave carries you through the windows onto the Seine.

<p align="center">
  <a href="https://the-museum-is-leaking.pages.dev/"><img alt="The Tempest" src="public/art/storm.webp" width="24%"></a>
  <a href="https://the-museum-is-leaking.pages.dev/"><img alt="Polar Surge" src="public/art/aurora.webp" width="24%"></a>
  <a href="https://the-museum-is-leaking.pages.dev/"><img alt="The Midas Flood" src="public/art/midas.webp" width="24%"></a>
  <a href="https://the-museum-is-leaking.pages.dev/"><img alt="Moon’s Undertow" src="public/art/moon.webp" width="24%"></a>
</p>

## Try this first

1. Choose **Save Marin**. As the boat drifts past the blue waterfall, tap the frame or press **2**. The dashed route shows where the boat was heading. Watch the new stream catch it.
2. Choose **Watch a run** to see the whole route. **Take the helm** at any point to keep sailing from that exact position.
3. Choose **Compare liquids** to give two boats the same steering inputs. One basin contains liquid gold. The other replaces that gold with water. Switch between them and use **Inspect mix** to see what flows under the hull.

## Run it locally

Use a recent Node.js release and a browser with WebGL 2. All runtime dependencies, artwork and sound ship in [public/](public). No package installation or API key is needed to play.

```sh
git clone https://github.com/gameofbitcoins/the-museum-is-leaking.git
cd the-museum-is-leaking
node serve.mjs
```

Open [localhost:4319](http://127.0.0.1:4319/). For an offline copy, run `node pack.mjs` and open the resulting `The Museum Is Leaking - Voyage.html` in Chrome.

## Can one tilt change the winner?

Run the [paired experiment](Competition/physics-test.mjs) from the repository root. It uses the same solver as the game and runs without a browser.

```sh
node Competition/physics-test.mjs
```

| Steering and frame input | Water reaches the falls | Gold reaches the falls |
| --- | ---: | ---: |
| Original crossing | 4.17 s | Still outside at 8 s |
| Tilt both frames at 1.90 s | 5.02 s | **4.52 s** |

The first row is the in-game comparison. The second is a scripted variation. The test changes the same frame on tick 114 in both copies. Gold arrives on tick 271 and water on tick 301. At 60 simulation steps per second, that gives gold a **half-second lead**. This measures the combined effects of the current, hull and material model.

## How it works

| System | What to look for |
| --- | --- |
| [Basin](public/src/basin.mjs) and [hull](public/src/physics.mjs) | Four streams feed a 128 × 128 shallow-water grid. Fluid fractions travel together, change drag and influence the current. The hull samples five surface points and pushes back on the water. |
| [Gallery](public/src/gallery.mjs) and [camera](public/src/view.mjs) | The renderer aligns the boat across the gallery and ocean cameras as it crosses the gilded lip. A reflected camera captures the room in the floodwater. |
| [Painted waves](public/src/breakers.mjs), [sky](public/src/weather.mjs) and [wake](public/src/wake.mjs) | The paintings supply the sky colour. Their moving seas feed the spill, and a history of hull positions shapes the wake. |
| [Pilot](public/src/director.mjs) and [controls](public/src/app.mjs) | The automatic pilot steers the live game. Taking over preserves motion, route and collectibles. |
| [Paris views](public/src/city.mjs) and [Seine](public/src/seine.mjs) | Look through the windows to spot the train and riverboat. The final passage takes the boat out between the quays and under the bridges. |
| [Sound](public/src/audio.mjs) | Seventeen effects follow the camera and boat. The mixer filters city sounds behind glass and changes the reflections as the boat leaves the gallery. |

The gallery uses a depth-averaged simulation. Each open sea uses its own wave model. The renderer adds whitecaps, spray and foam. [The build notes](notes/BUILD.md) cover the checks, measured frame times and how the films were captured.

## Controls

| Action | Input |
| --- | --- |
| Tilt and launch | Drag sideways and release, or hold and release an arrow key |
| Steer and accelerate | Hold either side of the screen or use **A / D**. Hold **W** or **↑** for speed |
| Turn a waterfall while sailing | Drag its frame. Use **1–4** to choose a painting |
| Explore the gallery or Paris | **G** opens Explore, **C** opens the city, **V** cycles viewpoints there |
| Inspect currents or revisit a completed route | **L** shows the current chart. **K** opens recorded routes |
| Watch a run or compare liquids | **J** or **I** |
| Pause, sound, frame counter | **P**, **M**, **F** |

Built for Astra Games. The bundled Three.js r170 library carries its [MIT license](public/vendor/THREE-LICENSE.txt).
