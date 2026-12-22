# Jet trainer

A browser practice range for Battlefield 6 style jet flying: a fighter and an attack jet with bombs, BF6 control presets you can rebind, and drones, tanks, AA guns, field guns and soldiers to shoot. Three.js from a CDN, no build step, no installs.

Play it at **https://adarkeser.com/jet/**.

Not affiliated with, endorsed by or connected to Electronic Arts or DICE. Battlefield is a trademark of Electronic Arts Inc.

## Run locally

```bash
python3 -m http.server 8137
```

Open http://127.0.0.1:8137. ES modules do not load from `file://`, so a server is needed.

## Play with friends

1. Type your name (up to 30 characters), choose **Host game**, then **Copy invite link**. Send it to one or two friends.
2. Friends open the link, type their name and choose **Join game**. Everyone picks a jet and clicks **Start flying**.
3. Esc hides your jet while the menu is open, and so does switching to another tab. The match keeps running. Closing the host tab ends the game.

Names show over the jets and in the score list. Each pilot gets one point for downing another player. Respawning keeps your score. Leaving clears it. Training targets only appear in solo play.

Share the link only with trusted friends. Anyone with the link can join an open slot. Direct WebRTC connections can reveal IP addresses to the other end. The host accepts reports from each player's browser, so this is for friendly games.

[PeerJS](https://peerjs.com/) loads on demand from jsDelivr. The public PeerJS server introduces browsers and Google STUN helps them connect. No account, paid relay or game server is required. Some networks block direct connections. Try another host if joining fails. A localhost link only works on the host computer.

## Push the road

Pick **Push the road** under "Pick your map". Your base is the airfield, the enemy's is the military base. Every 32 seconds both sides send four tanks along the road between them. Two posts of three AA guns on each side stop the other side's tanks and shoot at aircraft. Destroy guns and tanks so yours get through: each tank that arrives takes 10% off the enemy base. After 12 minutes the side that did more damage or pushed farther wins. You have 100 HP, which comes back after 6 seconds without a hit. "Enemy jets" in the menu sets how good the enemy fighter is. Solo only for now.

The strip at the top left shows the road: squares are gun posts, ticks are tanks, blue is yours.

## Trying a drift

Choose Fighter and fly level at about 600 km/h. Hold Left Shift and yaw for half a second (A/D on BF6 default, Q/E on Mouse yaw). The chase camera follows your travel path as the jet turns sideways. Release yaw and keep Shift down to accelerate out. Above 685 km/h, brake off about 50 km/h first, then release the brake (S on BF6 default, Space on Mouse yaw) and immediately press Shift and yaw.

Above 700 km/h, brake and pitch hard up or down without Shift for a Cobra (Space with S or W on Mouse yaw). The attack jet gets a smaller sideways slide with brake, burner and yaw. On a controller, hold the burner button while braking, even in toggle mode.

## Files

- `src/room.js` handles invites, connections, health and scores. `src/players.js` draws remote jets. `src/track.js` keeps their movement smooth on an uneven network, with its numbers in `TRACK` at the top.

- `src/flight.js`: arcade flight model. Every feel number is in `TUNING` at the top (speeds, best turn band, turn rates, ceiling); `JET_TYPES` holds the attack jet's slower, heavier overrides. They are guesses, not measured from BF6.
- `src/controls.js`: key bindings, mouse handling, the three presets. Settings save to localStorage.
- `src/menu.js`: pause menu (Esc). Rebinding, sensitivity, preset choice.
- `src/hud.js`: canvas HUD, drawn on the cockpit glass in first person, including the gun sight that fills with heat, the live input monitor at the bottom and a pin over each place that shows only from more than 1 km away (`PLACE_NEAR`).
- `src/radar.js`: the round radar. It turns with the view and shows enemy jets and other pilots within 3 km, and the way they fly. Farther away they stay at its edge. Drones are not on it. Range and sweep are in `RADAR` at the top.
- `src/world.js`: island terrain (drawn in pieces, like the trees, so what is behind the camera is skipped) with a per-pixel ground shader (fields, forest floor, rock, snow, beaches), mountain shadows and valley darkening baked at load, height haze that replaces three's fog, sky, soft billboard clouds, rippled water, trees, town. The look's defaults are `DEFAULT_LOOK`.
- `src/places.js`: the places on the island (town, airfield, military base, industrial area, four villages, radar station): where they go, the leveled ground under them, their buildings and collision boxes.
- `src/jet.js`: the jets: joins the stealth jet's parts, places Rook's parts, builds the two older jets in code, moves their tails and flaps, crash effect.
- `src/stealth.js`: loads the stealth jet from `models/stealth`. If that fails, the older fighter is used.
- `models/stealth/`: the stealth jet. The game loads `stealth.glb` (shape) and one `.webp` per paint. They come from Blender scripts: change `stealth.py` (shape), `paint.py` (gray paint and panel lines) or `skins.py` (Koi, Dazzle, Moth, Primer, and the five paints it shares with `models/craft/paint.py`), then run `blender -b --python game.py` in that folder. `-- quilt night` at the end builds only those pictures. `preview.py` renders one skin. A new skin also needs a line in `src/skins.js`.
- `src/craft.js`: loads our own three aircraft from `models/craft`: Rook (the attack jet), Hornbill (attack helicopter) and Wren (scout helicopter). If Rook fails to load, the older attack jet is used. `?jet=old` shows the older jets.
- `models/craft/`: one `.glb` per aircraft and one `.webp` per paint. They come from Blender scripts: change `rook.py`, `hornbill.py` or `wren.py` (shape), `kit.py` (shared tools) or `paint.py` (Standard, Kintsugi, Night flight, Thermal, Quilt, Cutaway), then run `blender -b --python build.py` in that folder. `preview.py` renders one. A new paint also needs a line in `PAINTS` in `src/skins.js`.
- `hangar.html` and `src/hangar.js`: a page to look at the three aircraft in every paint. The helicopters can only be seen here for now.
- `src/vapor.js`: the cloud over the wings in hard pulls and the trails behind the wingtips. It grows with speed and pull and builds up over about a second. All of that is in `VAPOR` at the top.
- `src/weapons.js`: nose cannon. Rate, damage, bullet speed and overheat are in `GUN` at the top.
- `src/bombs.js`: the attack jet's unguided bombs, blast damage and the impact prediction the HUD shows. Numbers are in `BOMBS` at the top.
- `src/targets.js`: orange drones flying circles and weaves, and a garrison at every place: tanks (some driving), AA guns that track the jet, field guns and soldiers. Counts per place are in `GARRISON` at the top, one set for each menu setting (Ground units: Few or Many). Ground units beyond 1.5 km (`SEE`) are not drawn, and every part type draws as one instanced batch, so unit counts barely cost draw calls. All respawn after a kill.
- `src/bandits.js`: the enemy jets in solo play. They fly with our flight model and never shoot (only the ones in the lane game do). About twice a second each one tries a couple of dozen stick moves in a short simulation and flies the best. How many there are and how often they come after you are in `BANDITS` at the top. How good they are is in `LEVELS`, one set for each menu setting (Enemy jets: Easy, Medium or Hard).
- `src/audio.js`: procedural gun, hit, explosion and engine sounds (no audio files).
- `src/match.js`: the rules of the lane game ("Push the road"): waves of tanks, AA posts, bot pilots, damage and who wins. It draws nothing and always moves in steps of 1/60 s. Its numbers are in `RULES`, `TANK`, `AA` and `PILOT` at the top. `src/road.js` finds the road between the two bases.
- `src/match-view.js`: draws the lane game and connects it to the gun, bombs, HUD and radar.
- `src/graphics.js`: rendering and the Performance and High modes (bloom, shadow quality, tree and cloud counts, resolution cap).
- `src/tuner.js`: look tuner, shown only with `?tune` in the address. Sliders for exposure, sun, sky fill, haze and bloom, with a copy button for the values.
- `src/stats.js`: performance overlay (P): fps, frame, page CPU and GPU time, JS memory, draw calls and GPU object counts.

## Control presets

New players start on Mouse yaw. All presets share EA's BF6 defaults for Left Shift afterburner, left mouse fire, right mouse zoom, hold V free look and C camera. W/S is the throttle except on Mouse yaw. Respawn is Enter (R is reload in BF6). Saved settings use `jet-trainer.controls.v2` in localStorage.

- **BF6 default**: mouse pitch and roll, A/D yaw, arrow keys pitch and roll.
- **Mouse yaw** (default): mouse pitch and yaw, A/D roll, S pitch up, W pitch down, Q/E or the side mouse buttons yaw, Left Ctrl throttle up, Space air brake. Ctrl+W closes a browser tab on Windows and Linux, so flying there opens full screen, where Chrome and Edge let the game keep that key. Other browsers ask before closing the tab. On macOS Ctrl+click is a right click, so `controls.js` keeps it as fire while flying.
- **Look and turn**: BF6's simplified jet controls (added in Season 4). Space pitch up, Left Ctrl pitch down. The mouse aims and the jet flies to the aim point.

## Controller (DualSense)

Connect a DualSense by USB or Bluetooth and press any button on it; the menu shows it as connected. Press **Options** to fly and Options again to come back to the menu. Chrome and Edge report it in the standard gamepad layout; other browsers may need the buttons rebound. Xbox pads work too, with Xbox button names. The menu works from the controller too: D-pad or left stick moves between settings, Cross chooses, left and right move a slider, the right stick scrolls and Circle starts flying.

Defaults follow EA's BF6 controller layout for jets: left stick up and down throttle and air brake, left and right yaw, L3 afterburner, right stick pitch and roll (stick down pulls the nose up, as in BF6), R2 fire, L2 zoom, R3 camera, D-pad down free look (the right stick moves the camera while it is on), Cross respawn, touchpad stats. On the attack jet Triangle switches weapon, D-pad left picks the gun and D-pad right the bombs. Afterburner and free look toggle on a tap, as in BF6, or hold if you turn that off. In Look and turn the right stick moves the aim point.

The "Set the controller" step of the menu has per-axis sensitivity, deadzone, invert pitch and vibration (gun, hits, kills, afterburner, crash). Every action can be rebound in the last column of "Check your keys". "Connect DualSense" in the menu gives the page direct access to the controller through WebHID (Chrome and Edge, one browser prompt). That adds adaptive triggers (R2 breaks like a trigger with the gun, buzzes while firing, goes stiff when the gun overheats and clicks heavy with bombs; L2 has a soft stop for zoom), the light bar, and rumble where the browser itself gives none. `src/dualsense.js` builds the output report.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed, see [LICENSE](LICENSE).
