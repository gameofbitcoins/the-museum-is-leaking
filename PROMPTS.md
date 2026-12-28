# The Museum Is Leaking · Development prompts

[Play the result](https://the-museum-is-leaking.pages.dev/) · [Art and sound prompt log](notes/PROMPTS.md) · [Source guide](README.md)

These are selected original requests from the development conversation, in order. The notes below each group point to the parts of the game they changed. The separate [asset log](notes/PROMPTS.md) includes the initial visual brief, image prompts, audio prompts and earlier studies.

## From concept to a flooded room

> lets go with The Museum Is Leaking, build the prototype and see if we can achieve the same visual quality as the concept art with real time water physics. We want it to be visually impressive and top notch - keep a separate critic which should compare it with the mockup quality and keep improving

> make sure to include accurate and immersive sound effects

> lets go ahead with the fully 3D gallery, improve the water physics and add more paintings with different physical properties. Keep the separate critic comparing it with the concept art and keep improving

The [gallery](public/src/gallery.mjs) holds the frames and the boat in one room. The [audio mixer](public/src/audio.mjs) uses the camera position to pan and filter the recordings. Press **G** and move toward a waterfall to hear it change.

## From one painting to four

> lets go ahead with multiple paintings leaking simultaneously and have the different liquids interact with each other. Improve the spray and reflections too and keep the separate critic comparing it with the concept art, also after reaching the next painting it should automatically transition and start navigation in that paining in 3rd person view .. after a while it should fall and  the user naviigates to the next one..

> can we add subtle dynamism to the skies as well

> can we make the city in background feel alive

Press **L** to see all four streams feeding the [same basin](public/src/basin.mjs). The [renderer](public/src/view.mjs) matches the boat across the frame, and the [pilot](public/src/director.mjs) can steer the entire trip. Choose **Compare liquids** to inspect the blend at the hull.

## Through the windows

> lets go ahead with Paris as the secret fifth level, make it fully 3D with a seamless transition as the windows burst open and we sail onto the Seine. keep the separate critic comparing it with the concept art and keep improving

> not all skies of the paintings have been animated

> can the collecting wheels be more realistic

> can we make the boat more realistic as well, improve the wake and spray to match the concept art and see if we can get to 60fps without compromising visual quality

> in paris the bridge supports are flickering

The [street and river views](public/src/city.mjs) run behind the windows. The [Seine course](public/src/passage.mjs) and [river scenery](public/src/seine.mjs) take over as the glass breaks. The [bridge test](tests/piers.mjs) samples each support under small camera movements. The compass roses, hull and spray have separate implementations in [rose](public/src/rose.mjs), [yacht](public/src/yacht.mjs) and [wake](public/src/wake.mjs).

## Giving Marin the helm

> can we have a small cute french looking mouse steering the boat

> can we make the mouse more expressive and have him react when he collects a wheel, hits something or falls out of a painting, with cute sound effects as well, also can we not keep the seine mission hidden

> remove the chirp sound

[Meet Marin up close](https://the-museum-is-leaking.pages.dev/?skipper=1). The [skipper](public/src/skipper.mjs) reacts to pickups, collisions and drops. A collected rose rings a bell. The opening screen now offers **Sail the Seine** directly.

## Keeping the motion connected

> the top down view of transition is confusing

> the sky animations in the paiting look like an after thought and not part of the painintg

> can we animate the waves inside the paintings as well so it actually feels like the water is spilling out of them, keep the separate critic comparing it with the concept art and maintain 60fps, also why are we not going to seine automatically after being in all 4 paintings

> can we improve the foam, spray and reflections further to match the concept art, keep the separate critic comparing it and make sure we maintain 60fps

The [weather shader](public/src/weather.mjs) samples the paintings’ own colours. The [moving crests](public/src/breakers.mjs) meet the outflow at each lower frame. Finish four different seas and the [game](public/src/app.mjs) takes you to the windows automatically. The [timing test](tests/presentation.mjs) uses the real game clock.

## Showing the journey

> can you create an X landscape trailer showcasing the explore, gameplay and exploring paris

The [landscape capture](Competition/landscape-capture.mjs) uses the same Explore cameras and pilot. Its [edit](Competition/landscape-export.mjs) follows the gallery, the four seas, the moving city and the escape onto the Seine. See the [build notes](notes/BUILD.md) to reproduce the footage.
