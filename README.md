# Jet trainer

A browser practice range for Battlefield 6 style jet flying: a fighter, an attack jet with bombs and two helicopters, BF6 control presets you can rebind, and drones, tanks, AA guns, field guns and soldiers to shoot. Three.js from a CDN, no build step, no installs.

Play it at **https://adarkeser.com/jet/**.

Not affiliated with, endorsed by or connected to Electronic Arts or DICE. Battlefield is a trademark of Electronic Arts Inc.

## Run locally

```bash
python3 -m http.server 8137
```

Open http://127.0.0.1:8137. ES modules do not load from `file://`, so a server is needed.

## Play with friends

1. Type your name (up to 30 characters), choose **Host game**, then **Copy invite link**. Send it to one or two friends.
2. Friends open the link, type their name and choose **Join game**. Everyone picks an aircraft and clicks **Start flying**.
3. Esc hides your aircraft while the menu is open, and so does switching to another tab. The match keeps running. Closing the host tab ends the game.

Names show over the aircraft and in the score list. Each pilot gets one point for downing another player. Respawning keeps your score. Leaving clears it. Training targets only appear in solo play.

Share the link only with trusted friends. Anyone with the link can join an open slot. Direct WebRTC connections can reveal IP addresses to the other end. The host accepts reports from each player's browser, so this is for friendly games.

[PeerJS](https://peerjs.com/) loads on demand from jsDelivr. The public PeerJS server introduces browsers and Google STUN helps them connect. No account, paid relay or game server is required. Some networks block direct connections. Try another host if joining fails. A localhost link only works on the host computer.

## Push the road

Pick **Push the road** under "Pick your map". Your base is the airfield, the enemy's is the military base. Every 32 seconds both sides send four tanks along the road between them. Two posts of three AA guns on each side stop the other side's tanks and shoot at aircraft. Destroy guns and tanks so yours get through: each tank that arrives takes 10% off the enemy base. After 12 minutes the side that did more damage or pushed farther wins. You have 100 HP, which comes back after 6 seconds without a hit. "Enemy jets" in the menu sets how good the enemy fighter is. Solo only for now.

The strip at the top left shows the road: squares are gun posts, ticks are tanks, blue is yours.

## The gorge

Pick **The gorge** in the menu (or open `?map=gorge`). Follow the river through the forest, drop off the cliff at the waterfall and fly under the first bridge. The next one has collapsed and its rubble fills the gorge up to the road. The only way on is a slanted hole in the rubble: bank to fit, then dive under the stone bridge behind it. Then the same again: a low, flat hole and a steeper dive. Yellow diamonds mark the openings. After the fifth bridge comes a crack that only fits a jet flying on its side, then a dam with closed doors. Hit the red lock with a rocket and the doors open just enough for a jet on its side. The tunnel behind them turns until you are upside down: keep your right wing on the green lamps and your left wing on the red ones. It ends over a lake.

Miss an opening and you are put back just before it. A crash does the same after a second. Respawn while flying starts the whole run again. The wings are solid on this map. The crack and the doors are too narrow for a helicopter's rotor. Every jet carries rockets here: the stealth jet has two on every map, the attack jet only in the gorge.

## Flying a helicopter

Pick **Attack helicopter** (Hornbill) or **Scout helicopter** (Wren). W climbs and S sinks. With neither key it holds its height while level. Put the nose down to go forward: the rotor only pushes where it points, so a bank swings you sideways and costs height. Speed comes from height: flat out it does about 530 km/h, a steep dive from 250 m with W about 650. A dive also gives you the speed to pull up again, but start early: from 450 km/h it takes about 80 to 90 m with W held. M switches to the older flight model and back in mid air. To land, come down gently on flat ground and hold S. It takes off again with W.

- **Attack helicopter**: 4 rockets per load on 1, a 30 mm gun that explodes on impact on 2. Heavier and tougher.
- **Scout helicopter**: 2 rockets per load on 1, twin miniguns on 2. Smaller and quicker. It starts with the guns. They spray a cone and are strongest on soldiers within about 250 m, so get close.

The two green split bars show where the rockets will land. In the scout's cockpit the small cross is the nose, the big open cross is where the guns hit and the middle of the I is where the rockets hit. Rockets reload in 4 seconds. Enemy jets on the island leave helicopters alone. In Push the road a hit costs a helicopter less health than a jet.

## Afterburner

It burns for 10 seconds and refills in 12 once you let go. The Burner bar at the bottom shows what is left. If you run it empty it goes out: let go, and it lights again from 15%. Enemy jets have no limit.

## Cobra

In the Fighter, brake and pitch hard up or down above 700 km/h, without the afterburner (Space with S or W on Mouse yaw). The attack jet has a small sideways slide instead: brake, burner and yaw together. On a controller, hold the burner button while braking, even in toggle mode.

## Files

- `src/room.js` handles invites, connections, health and scores. `src/players.js` draws remote jets. `src/track.js` keeps their movement smooth on an uneven network, with its numbers in `TRACK` at the top.

- `src/flight.js`: arcade flight model. Every feel number is in `TUNING` at the top (speeds, best turn band, turn rates, ceiling, afterburner seconds); `JET_TYPES` holds the attack jet's slower, heavier overrides. They are guesses, not measured from BF6.
- `src/heli-flight.js`: how the helicopters fly, land and crash. Shared numbers are in `HELI`, what differs per helicopter is in `HELI_TYPES`.
- `src/heli-physics.js`: the newer helicopter flight model, on by default: gravity, the rotor's push and the air, with no rules about angles. Numbers are in `PHYSICS`. M in flight switches between the two, and `?tune` has a slider for each number.
- `src/helicopter.js`: which model, weapons, pilot's eye and camera each helicopter has (`HELICOPTERS`), and its cockpit. The model files load only when somebody flies one.
- `src/rockets.js`: the rockets of the helicopters and jets, and the hit point the HUD shows. Numbers are in `ROCKETS`.
- `src/controls.js`: key bindings, mouse handling, the presets (three for jets, two for helicopters). Settings save to localStorage.
- `src/menu.js`: pause menu (Esc). Rebinding, sensitivity, preset choice.
- `src/helmet-hud.js`: the scout helicopter's HUD from the pilot's seat.
- `src/hud.js`: canvas HUD, drawn on the cockpit glass in first person, including the gun sight that fills with heat, the live input monitor at the bottom and a pin over each place that shows only from more than 1 km away (`PLACE_NEAR`).
- `src/radar.js`: the round radar. It turns with the view and shows enemy jets and other pilots within 3 km, and the way they fly. Farther away they stay at its edge. Drones are not on it. Range and sweep are in `RADAR` at the top.
- `src/world.js`: island terrain (drawn in pieces, like the trees, so what is behind the camera is skipped) with a per-pixel ground shader (fields, forest floor, rock, snow, beaches), mountain shadows and valley darkening baked at load, height haze that replaces three's fog, sky, soft billboard clouds, rippled water, trees, town. The look's defaults are `DEFAULT_LOOK`.
- `src/city.js`: the city: where every tower, street, tree and car goes, the shadows the towers throw, and the shaders that draw windows and streets. Sizes are in `CITY`, the special towers in `landmarks`. Every solid part is a plain box, so you hit exactly what you see.
- `src/tanks.js`: loads the two tanks, Boar and Viper, from `models/tanks`. Until they arrive a simple boxy tank is drawn.
- `models/tanks/`: one `.glb` and one `.webp` per tank, made by Blender scripts. Change `tanks.py` (shapes) or `build.py` (paint), then run `blender -b --python build.py` in that folder. `-- boar` builds one, `-- look /some/folder` renders pictures.
- `src/places.js`: the places on the island (city, airfield, military base, industrial area, four villages, radar station): where they go, the leveled ground under them, their buildings and collision boxes.
- `src/gorge.js`: the gorge map: look, light, water, waterfall, trees, boulders and what you can hit. `src/gorge-shape.js` is the land, where each bridge stands (`BRIDGES`) and the crack (`CRACK`). `src/gorge-heaps.js` has the two piles of rubble and the holes in them (`HEAPS`). `src/gorge-bridges.js` builds the bridges and lists the openings and restart points (`GATES`). `src/gorge-dam.js` builds the dam, the lock, the doors (`DOORS`) and the inside of the tunnel. `src/gorge-tunnel.js` is the tunnel's shape (`TUNNEL`). `src/run.js` follows a jet through them.
- `src/jet.js`: the jets: joins the stealth jet's parts, places Rook's parts, builds the two older jets in code, moves their tails and flaps, crash effect.
- `src/stealth.js`: loads the stealth jet from `models/stealth`. If that fails, the older fighter is used.
- `models/stealth/`: the stealth jet. The game loads `stealth.glb` (shape) and one `.webp` per paint. They come from Blender scripts: change `stealth.py` (shape), `paint.py` (gray paint and panel lines) or `skins.py` (Koi, Dazzle, Moth, Primer, and the five paints it shares with `models/craft/paint.py`), then run `blender -b --python game.py` in that folder. `-- quilt night` at the end builds only those pictures. `preview.py` renders one skin. A new skin also needs a line in `src/skins.js`.
- `hangar.html`, `src/hangar.js`: the hangar, opened with the Hangar button beside the menu's title. Shows every aircraft in every paint, and the older versions. A link like `hangar.html#wren-quilt` opens one directly.
- `src/old/`: the first jets and the first helicopter, models only, for the hangar.
- `src/craft.js`: loads our own three aircraft from `models/craft`: Rook (the attack jet), Hornbill (attack helicopter) and Wren (scout helicopter). If Rook fails to load, the older attack jet is used. `?jet=old` shows the older jets.
- `models/craft/`: one `.glb` per aircraft and one `.webp` per paint. They come from Blender scripts: change `rook.py`, `hornbill.py` or `wren.py` (shape), `kit.py` (shared tools) or `paint.py` (Standard, Kintsugi, Night flight, Thermal, Quilt, Cutaway), then run `blender -b --python build.py` in that folder. `preview.py` renders one. A new paint also needs a line in `PAINTS` in `src/skins.js`.
- `hangar.html` and `src/hangar.js`: a page to look at the three aircraft in every paint.
- `src/vapor.js`: the cloud over the wings in hard pulls and the trails behind the wingtips. It grows with speed and pull and builds up over about a second. All of that is in `VAPOR` at the top.
- `src/weapons.js`: the guns: `GUN` (jets), `HELI_GUN` (30 mm) and `SCOUT_GUN` (twin miniguns). Each has rate, damage, bullet speed and heat.
- `src/bombs.js`: the attack jet's unguided bombs, blast damage and the impact prediction the HUD shows. Numbers are in `BOMBS` at the top.
- `src/targets.js`: orange drones flying circles and weaves, and a garrison at every place: tanks (some driving), AA guns that track the jet, field guns and soldiers. Counts per place are in `GARRISON` at the top, one set for each menu setting (Ground units: Few or Many). Ground units beyond 1.5 km (`SEE`) are not drawn, and every part type draws as one instanced batch, so unit counts barely cost draw calls. All respawn after a kill.
- `src/bandits.js`: the enemy jets in solo play. They fly with our flight model and never shoot (only the ones in the lane game do). About twice a second each one tries a couple of dozen stick moves in a short simulation and flies the best. How many there are and how often they come after you are in `BANDITS` at the top. How good they are is in `LEVELS`, one set for each menu setting (Enemy jets: Easy, Medium or Hard).
- `src/audio.js`: every sound, made in code (no audio files): engine, wind, shaking in hard pulls, ground and walls rushing past, rotor, guns, rockets, other aircraft, explosions. Loudness of each part is in `MIX` at the top.
- `src/match.js`: the rules of the lane game ("Push the road"): waves of tanks, AA posts, bot pilots, damage and who wins. It draws nothing and always moves in steps of 1/60 s. Its numbers are in `RULES`, `TANK`, `AA` and `PILOT` at the top. `src/road.js` finds the road between the two bases.
- `src/match-view.js`: draws the lane game and connects it to the gun, bombs, HUD and radar.
- `src/graphics.js`: rendering and the Performance and High modes (bloom, shadow quality, tree and cloud counts, resolution cap).
- `src/free-camera.js`: look round a map without flying, shown only with `?free` in the address (`?map=gorge&free`). It goes through everything. The line at the bottom is the place and direction, and `&at=` with those numbers opens the same view.
- `src/tuner.js`: look, sound and helicopter tuner, shown only with `?tune` in the address. Sliders for exposure, sun, sky fill, haze and bloom, one for each part of the sound and the numbers of the newer helicopter model, with a reset button for each and a copy button for the values.
- `src/stats.js`: performance overlay (P): fps, frame, page CPU and GPU time, JS memory, draw calls and GPU object counts.

## Control presets

New players start on Mouse yaw. All presets share EA's BF6 defaults for Left Shift afterburner, left mouse fire, right mouse zoom, hold V free look and C camera. W/S is the throttle except on Mouse yaw. Respawn is Enter (R is reload in BF6). Saved settings use `jet-trainer.controls.v2` in localStorage.

- **BF6 default**: mouse pitch and roll, A/D yaw, arrow keys pitch and roll.
- **Mouse yaw** (default): mouse pitch and yaw, A/D roll, S pitch up, W pitch down, Q/E or the side mouse buttons yaw, Left Ctrl throttle up, Space air brake. Ctrl+W closes a browser tab on Windows and Linux, so flying there opens full screen, where Chrome and Edge let the game keep that key. Other browsers ask before closing the tab. On macOS Ctrl+click is a right click, so `controls.js` keeps it as fire while flying.
- **Look and turn**: BF6's simplified jet controls (added in Season 4). Space pitch up, Left Ctrl pitch down. The mouse aims and the jet flies to the aim point.

Helicopters have their own presets, and their own keys and mouse settings:

- **Mouse yaw** (default): mouse pitch and yaw, A/D roll, Left Shift yaw left, Space yaw right, W/S climb and sink.
- **BF6 default**: mouse pitch and roll, A/D yaw, W/S climb and sink, arrow keys pitch and roll.

## Controller (DualSense)

Connect a DualSense by USB or Bluetooth and press any button on it; the menu shows it as connected. Press **Options** to fly and Options again to come back to the menu. Chrome and Edge report it in the standard gamepad layout; other browsers may need the buttons rebound. Xbox pads work too, with Xbox button names. The menu works from the controller too: D-pad or left stick moves between settings, Cross chooses, left and right move a slider, the right stick scrolls and Circle starts flying.

Defaults follow EA's BF6 controller layout for jets: left stick up and down throttle and air brake, left and right yaw, L3 afterburner, right stick pitch and roll (stick down pulls the nose up, as in BF6), R2 fire, L2 zoom, R3 camera, D-pad down free look (the right stick moves the camera while it is on), Cross respawn, touchpad stats. On the attack jet Triangle switches weapon, D-pad left picks the gun and D-pad right the bombs. In a helicopter the left stick climbs and sinks, D-pad left picks the rockets and D-pad right the gun. Afterburner and free look toggle on a tap, as in BF6, or hold if you turn that off. In Look and turn the right stick moves the aim point.

The "Set the controller" step of the menu has per-axis sensitivity, deadzone, invert pitch and vibration (gun, hits, kills, afterburner, crash). Every action can be rebound in the last column of "Check your keys". "Connect DualSense" in the menu gives the page direct access to the controller through WebHID (Chrome and Edge, one browser prompt). That adds adaptive triggers (R2 breaks like a trigger with the gun, buzzes while firing, goes stiff when the gun overheats and clicks heavy with bombs; L2 has a soft stop for zoom), the light bar, and rumble where the browser itself gives none. `src/dualsense.js` builds the output report.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed, see [LICENSE](LICENSE).
