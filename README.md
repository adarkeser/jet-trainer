# Jet trainer

A browser practice range for Battlefield 6 style jet flying: a fighter, an attack jet with bombs and two helicopters, BF6 control presets you can rebind, and drones, tanks, AA guns, field guns and soldiers to shoot. Three.js from a CDN, no build step, no installs.

Play it at **https://adarkeser.com/jet/**.

Not affiliated with, endorsed by or connected to Electronic Arts or DICE. Battlefield is a trademark of Electronic Arts Inc.

## Run locally

```bash
python3 -m http.server 8137
```

Open http://localhost:8137. ES modules do not load from `file://`, so a server is needed.

## Play with friends

1. Type your name (up to 30 characters), choose **Host game**, then **Copy invite link**. Send it to one or two friends.
2. Friends open the link, type their name and choose **Join game**. Everyone picks an aircraft in the hangar and clicks **Start flying**.
3. Esc hides your aircraft while the menu is open, and so does switching to another tab. The match keeps running. Closing the host tab ends the game.

**Gunner**: when a friend flies an attack helicopter, the menu shows **Be (name)'s gunner**. The friend flies and has the rockets, you aim and fire the 30 mm gun under the nose. The mouse (or the right stick) aims, Zoom brings the view 3 times closer, and Switch camera changes between the gun's camera and a view from behind. The sight goes up to 10 degrees above the horizon. The gun holds 12 shells and then reloads for 3 seconds. The shells spread, so far away many of them miss. The arc at the bottom shows how far the gun can still turn. Your hits count for you. If the helicopter goes down, you ride again when your friend does. **Leave the gunner seat** gives you your own aircraft back.

To try the gun alone, open `?gunner`: a bot flies the attack helicopter you last picked in the hangar through the city, and you fire at the tanks, soldiers and enemy helicopters there.

Names show over the aircraft and in the score list. Each pilot gets one point for downing another player. Respawning keeps your score. Leaving clears it. Training targets only appear in solo play.

Share the link only with trusted friends. Anyone with the link can join an open slot. Direct WebRTC connections can reveal IP addresses to the other end. The host accepts reports from each player's browser, so this is for friendly games.

[PeerJS](https://peerjs.com/) loads on demand from jsDelivr. The public PeerJS server introduces browsers and Google STUN helps them connect. No account, paid relay or game server is required. Some networks block direct connections. Try another host if joining fails. A localhost link only works on the host computer.

## Scout duel

Pick **Scout duel** in the menu (or open `?map=duel`). One against one in scout helicopters, first to five kills. Whoever dies is back on their own pad after 2 seconds with full health, and the other one just flies on. For the first 3 seconds after that, shots do nothing to you. Press **Host game** and send the link to a friend, or fight a bot alone. **Bot** under Graphics and sound sets how good it is. Each side has a base on a roof 150 m up, with a landing pad and an anti-air gun. In the middle stands a hollow tower with nine holes at different heights: fly in, climb or dive inside, and come out somewhere else. Round it are a fallen tower you can fly through, a narrow slot with windows, open floors to climb through, four towers joined by bridges, and a row of frames. Land on your pad for 2 seconds to get all your health back. You have two repairs, and one comes back every 30 seconds. The gun shoots at an enemy who comes within 300 m of it in plain sight. It can be destroyed, and stands again when its owner comes back from a death. You change bases every match. The enemy is marked only while you can see them or they shoot, and always once nobody has died for a minute. Stay low: whoever flies more than 340 m above the street is locked after 2 seconds, and missile sites round the city fire until they come down. Nobody can break those. Flares and buildings stop a missile, and below 340 m the lock is gone in about a second. Leaving to the menu for 10 seconds costs a life.

## Push the road

Pick **Push the road** under "Pick your map". Your base is the airfield, the enemy's is the military base. Every 32 seconds both sides send four tanks along the road between them. Two posts of three AA guns on each side stop the other side's tanks and shoot at aircraft. Destroy guns and tanks so yours get through: each tank that arrives takes 10% off the enemy base. After 12 minutes the side that did more damage or pushed farther wins. You have 100 HP, which comes back after 6 seconds without a hit. "Enemy jets" in the menu sets how good the enemy fighter is. Solo only for now.

The strip at the top left shows the road: squares are gun posts, ticks are tanks, blue is yours.

## The gorge

Pick **The gorge** in the menu (or open `?map=gorge`). Follow the river through the forest, drop off the cliff at the waterfall and fly under the first bridge. The next one has collapsed and its rubble fills the gorge up to the road. The only way on is a slanted hole in the rubble: bank to fit, then dive under the stone bridge behind it. Then the same again: a low, flat hole and a steeper dive. Yellow diamonds mark the openings. After the fifth bridge comes a crack that only fits a jet flying on its side, then a dam with closed doors. Hit the red lock with a rocket and the doors open just enough for a jet on its side. The tunnel behind them turns until you are upside down: keep your right wing on the green lamps and your left wing on the red ones. It ends over a lake.

Miss an opening and you are put back just before it. A crash does the same after a second. Respawn while flying starts the whole run again. The crack and the doors are too narrow for a helicopter's rotor. Every jet carries rockets here: the stealth jets have two on every map (except Avocet, which has missiles instead), the attack jets and Avocet only in the gorge.


## Canyon and forest

Pick **Canyon and forest** in the menu (or open `?map=canyon`). A giant map, still a draft. Its parts form a loop, so you can fly all the way round. The canyon's river runs under more and more bridges to a broken dam. Behind it lies an abandoned city in a wide basin, with houses hanging on the cliffs and a spiral mine on the plateau that a tunnel joins to the city. The river turns left there and leads through a gap into a forest of giant trees. Behind the forest's lake lies the land of giants: huge skeletons that very old trees grew over, with ways through skulls, ribs and hands. From there a fjord leads up between high cliffs, and it gets colder until you reach a wall of ice. Over it (or through a tunnel in it) lie the wild mountains: a glacier, a crack like lightning through the highest peak, and a high valley whose river falls into the canyon where you began. `?map=canyon&start=project` starts right before the bridges, `start=forest` right before the forest `start=giants` right before the giants, `start=fjord` where the fjord begins and `start=mountains` in the high valley. Fly wherever you like: there is no course and there are no targets. The wings and the trunks are solid, leaves are not. A crash puts you back a few seconds before it, Respawn while flying starts at the beginning.

## Missiles and flares

**Avocet** carries two lock-on missiles on 2 instead of rockets. Four marks show where your nose points. An enemy jet, helicopter, drone or another pilot locks only inside a square 3 times as big as these marks, within 800 m and in plain sight. Smaller marks close in on it, and after about a second they turn red and the growl gets higher: press fire. Outside the square the lock runs down as fast as it built up, and goes on from there when the target is back inside. Once it is locked you can fire until it has run out. One missile takes 75 of a jet's 100 health. Each comes back after 7 seconds.

**Wren** has two of the same missiles as its third weapon, on 3 (D-pad up on a controller).

**Flares** are on every aircraft: R (L1 on a controller). Every missile that chases you goes for them, and nobody can lock on to you for 2.5 seconds. They are too late when the missile is closer than 70 m, and take 12 seconds to come back. Turning alone does not shake a missile off, but a hill, a building or a rock between you does. Enemy jets and helicopters have flares too. You hear and see three warnings: Locking, Locked, and Incoming with the distance and an arrow.

Alone on the island the enemy jets fire missiles at you, one at a time, more often on harder levels. By the time the next one comes your flares are ready again. A hit takes 75 of your 100 health, which comes back slowly after 8 seconds, so on medium and hard two hits in a row shoot you down. They leave helicopters alone.

## Flying a helicopter

Pick an attack helicopter or a scout helicopter in the hangar. Most of one kind fly the same and carry the same weapons. The look, the seat and the size differ. Stilt is lighter and much quicker, and Gannet can dash (see below). W climbs and S sinks. With neither key it holds its height while level. Put the nose down to go forward: the rotor only pushes where it points, so a bank swings you sideways and costs height. Speed comes from height: flat out it does about 530 km/h, a steep dive from 250 m with W about 650. A dive also gives you the speed to pull up again, but start early: from 450 km/h it takes about 80 to 90 m with W held. To land, come down gently on flat ground and hold S. It takes off again with W.

- **Attack helicopter**: 4 heavy rockets per load. The 30 mm gun, whose shells explode on impact, needs a friend as gunner (see Play with friends). Heavier and tougher.
- **Scout helicopter**: twin miniguns on 1 (Wren has a heavy rotary, which spreads half as much), 2 heavy rockets per load on 2 (Wren has 6 light ones instead: faster, but each does less damage). Smaller and quicker. It starts with the guns. They spray a cone and are strongest on soldiers within about 250 m, so get close.

**Stilt** is hollow, so it is light: it climbs, turns and rolls faster than the other scouts and does about 900 km/h in level flight. The wind blows through its open tail, so you can fly one way and keep the nose on something else.

**Gannet's dash**: X (R1 on a controller) makes the propeller in its tail throw it toward its nose, wherever that points. From a hover it reaches about 440 km/h in under a second. It is ready again 6 seconds later. It does not work on the ground.

The two green split bars show where the rockets will land. In the scout's cockpit the small cross is the nose, the big open cross is where the guns hit and the middle of the I is where the rockets hit. Rockets reload in 4 seconds. Enemy jets on the island leave helicopters alone. In Push the road a hit costs a helicopter less health than a jet.

## Afterburner

Only the afterburner gets past 1060 km/h, up to 1600 in the fighter (900 and 1360 in the attack jet). The faster you already are, the less it adds. It burns for 6 seconds and refills in 12 once you let go, and above 1060 the air slows you down quickly without it. Pulling up or pushing down costs speed, so fly straight to get to the top speed. The Burner bar at the bottom shows what is left. If you run it empty it goes out: let go, and it lights again from 15%. Enemy jets have no time limit, but theirs stops at 1060.

## Cobra

In the Fighter, brake and pitch hard up or down above 700 km/h, without the afterburner (Space with S or W on Mouse yaw). The pitch has to come before the brake or within 0.4 seconds after it. Later than that the brake only slows you down and the jet pitches normally, until you press the brake again. The attack jet has a small sideways slide instead: brake, burner and yaw together. On a controller, hold the burner button while braking, even in toggle mode.

## Files

- `src/room.js` handles invites, connections, health and scores. `src/players.js` draws remote jets. `src/track.js` keeps their movement smooth on an uneven network, with its numbers in `TRACK` at the top.

- `src/flight.js`: arcade flight model. Every feel number is in `TUNING` at the top (speeds, best turn band, turn rates, ceiling, afterburner seconds); `JET_TYPES` holds the attack jet's slower, heavier overrides. They are guesses, not measured from BF6.
- `src/heli-flight.js`: what the helicopters share: size, wheels, solid points and landing.
- `src/impact.js`: touching the ground, walls and other machines: the push, the spin and the health it costs. What each part can take is in `PARTS`.
- `src/heli-physics.js`: how the helicopters fly: gravity, the rotor's push and the air, with no rules about angles. Numbers are in `PHYSICS`, and `?tune` has a slider for most of them. The scout's own numbers are in `PHYSICS_TYPES`, Stilt's in `PHYSICS_CRAFTS`.
- `JET_CRAFTS` in `src/flight.js`: jets that fly differently from the rest of their kind. So far Swift: up to 2400 km/h on the afterburner, and heavy to pitch.
- `src/skills.js`: what one aircraft can do that the others cannot, on X. So far Gannet's dash. `?tune` has sliders for it.
- `src/helicopter.js`: what each kind of helicopter shoots, loading a helicopter, and the view from its seat. The model files load only when somebody flies one.
- `src/rockets.js`: the rockets of the helicopters and jets, and the hit point the HUD shows. The numbers both kinds share are in `ROCKETS`, heavy and light in `ROCKET_KINDS`. Which aircraft has which is in `src/helicopter.js`.
- `src/rocket-fx.js`: how rockets look: the rocket, the motor's fire and the smoke trail. Numbers are in `ROCKET_FX`, and how much smoke each kind makes in `ROCKET_LOOKS`.
- `src/missiles.js`: the rules of lock-on missiles and flares, and which aircraft carry missiles (`CARRIERS`). Numbers are in `SEEKER`, `MISSILE`, `FLARES` and `FOES` (enemy jets that fire at you). `src/missile-fx.js`: how they look, made of the rockets' fire and smoke.
- `src/duel-guards.js`: the missile sites round the duel's city: where they stand and how they look. Their rules are `GUARDS` in `src/missiles.js`.
- `src/hit-flash.js`: the tiny sparks where the heavy rotary's rounds land.
- `src/explosion.js`: every explosion: flash, fireball, smoke, dust and sparks. Numbers are in `BLAST`.
- `src/controls.js`: key bindings, mouse handling, the presets (three for jets, two for helicopters). Settings save to localStorage.
- `src/menu.js`: pause menu (Esc). Sound volume, rebinding, sensitivity, preset choice.
- `src/gunner.js`: the gunner's seat in a friend's attack helicopter: aiming and the two cameras. Numbers are in `SIGHT`. `src/gunner-hud.js`: its sight.
- `src/bot-pilot.js`: the bot that flies you with `?gunner`. It uses the enemy scouts' pilot (`StreetPilot` in `src/enemy-helis.js`).
- `src/chin-gun.js`: the gun under the nose as a part that turns, taken out of the finished model when it loads. Where each gun sits and how far it turns is `turret` in `src/heli-looks.js`.
- `src/helmet-hud.js`: the scout helicopter's HUD from the pilot's seat.
- `src/attack-hud.js`: the attack helicopter's HUD from the pilot's seat.
- `src/hud.js`: canvas HUD, drawn on the cockpit glass in first person, including the gun sight that fills with heat, the live input monitor at the bottom and a pin over each place that shows only from more than 1 km away (`PLACE_NEAR`).
- `src/radar.js`: the round radar. It turns with the view and shows enemy jets and other pilots within 3 km, and the way they fly. Farther away they stay at its edge. Drones are not on it. Range and sweep are in `RADAR` at the top.
- `src/world.js`: island terrain (drawn in pieces, like the trees, so what is behind the camera is skipped) with a per-pixel ground shader (fields, forest floor, rock, snow, beaches), mountain shadows and valley darkening baked at load, height haze that replaces three's fog, sky, soft billboard clouds, rippled water, trees, town. The look's defaults are `DEFAULT_LOOK`.
- `src/city.js`: the city: where every tower, street, tree and car goes, the shadows the towers throw, and the shaders that draw windows and streets. Sizes are in `CITY`, the special towers in `landmarks`. Every solid part is a plain box, so you hit exactly what you see.
- `src/tanks.js`: loads the two tanks, Boar and Viper, from `models/tanks`. Until they arrive a simple boxy tank is drawn.
- `models/tanks/`: one `.glb` and one `.webp` per tank, made by Blender scripts. Change `tanks.py` (shapes) or `build.py` (paint), then run `blender -b --python build.py` in that folder. `-- boar` builds one, `-- look /some/folder` renders pictures.
- `src/places.js`: the places on the island (city, airfield, military base, industrial area, four villages, radar station): where they go, the leveled ground under them, their buildings and collision boxes.
- `src/gorge.js`: the gorge map: look, light, water, waterfall, trees, boulders and what you can hit. `src/gorge-shape.js` is the land, where each bridge stands (`BRIDGES`) and the crack (`CRACK`). `src/gorge-heaps.js` has the two piles of rubble and the holes in them (`HEAPS`). `src/gorge-bridges.js` builds the bridges and lists the openings and restart points (`GATES`). `src/gorge-dam.js` builds the dam, the lock, the doors (`DOORS`) and the inside of the tunnel. `src/gorge-tunnel.js` is the tunnel's shape (`TUNNEL`). `src/run.js` follows a jet through them.
- `src/layout.js`: where each part of the giant map is, its borders and what the radar draws.
- `src/canyon-shape.js`: the shape of the grand canyon and everything in it, as one function. `src/canyon-rock.js` turns it into triangles, hits and baked light, `src/canyon.js` has the look, river, waterfalls and plants, `src/atmosphere.js` the sun, sky and haze, `src/trail.js` where a crash puts you back.
- `src/project-shape.js`: the abandoned project: dam, bridges, city, cliff houses, mine and tunnels, as numbers. `src/project.js` draws it and answers hits. `src/parts.js` loads the parts of the map that plug in like this.
- `src/giants-shape.js`: the land of giants: every bone, the old trees and the ways through. `src/giants.js` draws it and answers hits.
- `src/forest-shape.js`: the giant forest: its ground, where every tree stands, and the hollow logs, gates and roots. `src/forest.js` draws it and answers hits. `src/lit.js` is the light both parts share, `src/sdf.js` and `src/noise.js` small math, `src/rock-worker.js` the background thread that measures the shapes.
- `src/jet.js`: the jets: joins the stealth jet's parts, places Rook's parts, builds the two older jets in code, moves their tails and flaps, crash effect.
- `src/stealth.js`: loads the stealth jet from `models/stealth`. If that fails, the older fighter is used.
- `models/stealth/`: the stealth jet. The game loads `stealth.glb` (shape) and one `.webp` per paint. They come from Blender scripts: change `stealth.py` (shape), `paint.py` (gray paint and panel lines) or `skins.py` (Koi, Dazzle, Moth, Primer, and the five paints it shares with `models/craft/paint.py`), then run `blender -b --python game.py` in that folder. `-- quilt night` at the end builds only those pictures. `preview.py` renders one skin. A new skin also needs a line in `src/skins.js`. `lines.webp` holds only the panel lines and wear, for the skins below: `blender -b --python lines.py` makes it again after a change in `paint.py`.
- `src/paints/`: the stealth jet's other 100 skins. Each one is a small drawing in GLSL, so together they weigh less than one picture. `src/paintshop.js` draws the picked one on the graphics card, once, into the jet's picture. `kit.js` has the drawing tools and explains what a skin gets (its place on the jet in metres, which part it is on) and what it sets. To add one, write it in a group's file and add its id and name to `list.js` (ids are lowercase letters and digits). Look at it with `hangar.html#stealth-yourskin`, then make the chart's small pictures again.
- `src/paint-chart.js`: the paint chart in the hangar. Its small jets are in `models/stealth/chips`, one picture per group. `models/stealth/chips.html` makes them: open it on the local server, click a picture to save it and put it in that folder.
- `src/fleet.js`: loads the ten stealth jets from `models/fleet`, places their flames and vapor and lowers the nose for the cockpit view. Numbers per jet are in `FLEET`.
- `models/fleet/`: ten stealth jets, one `.glb` each with its pictures inside. `jets/` has one script per jet (shape, paint, panel lines), `shape.py` the modeller, `paint.py` the painter, `parts.py` cockpits, intakes, nozzles and lights. Run `blender -b --python build.py -- shrike` there to build one, or `-- shrike draft hero rear` for quick pictures in `renders/`. `pictures/` has the finished ones. A new jet also needs a line in `FLEET` and in `src/roster.js`.
- `hangar.html`, `src/hangar.js`: the hangar, where you pick what you fly, opened from the menu. Four sections (stealth jets, attack jets, attack helicopters, scout helicopters) and an archive with the same four. **Fly this one** saves the pick in the settings and goes back to the game. A link like `hangar.html#stealth-octopus` opens one directly.
- `src/roster.js`: the list of every aircraft: its section, name, hangar camera and paints. To add one, add it here and teach `loadJet` in `src/jet.js` or `loadHelicopter` in `src/helicopter.js` to load it. A helicopter also needs its places in `src/heli-looks.js`.
- `src/pad-nav.js`: moving through a card with a controller, for the menu and the hangar.
- `src/old/`: the first jets and the first helicopter. They are in the archive and can be flown.
- `src/craft.js`: loads our own three aircraft from `models/craft`: Rook (the attack jet), Hornbill (attack helicopter) and Wren (scout helicopter). If Rook fails to load, the older attack jet is used.
- `models/craft/`: one `.glb` per aircraft and one `.webp` per paint. They come from Blender scripts: change `rook.py`, `hornbill.py` or `wren.py` (shape), `kit.py` (shared tools) or `paint.py` (Standard, Kintsugi, Night flight, Thermal, Quilt, Cutaway), then run `blender -b --python build.py` in that folder. `preview.py` renders one. In `hornbill.py` and `wren.py`, `HATCH` and `TEXT` list the hatches, vents, walkways and stencils that `paint.py` draws on the skin. `old/` keeps the helicopters from before 2026-12-23 for the hangar. A new paint also needs a line in `PAINTS` in `src/skins.js`.
- `src/strike.js`: loads the five attack jets from `models/strike`: Cassowary, Shoebill, Caracara, Fregata and Ossifrage. Burner and wingtip places are in `STRIKE`.
- `models/strike/`: the scripts and files of those five. Per jet: one `.glb` (shape), `.webp` (colour), `-finish.webp` (roughness and metal) and `-depth.webp` (seams and screws). Each jet is one script (`cassowary.py` and so on) with its shape on top and its paint in `coat` below. `form.py` has the shape tools, `fit.py` the glass, cockpit, engines and weapons, `coat.py` the paint tools. Run `blender -b --python build.py -- caracara` in that folder to build one. `-- caracara look draft hero top` renders quick pictures instead (views are in `studio.py`), `clay` shows the shape only. After a change raise `VERSION` in `src/strike.js`.
- `src/glb-heli.js`: loads the helicopters whose `.glb` holds everything: the five gunships and the five scouts. Raise `VERSION` there when a file changes.
- `src/heli-looks.js`: where each of those has its wheels, solid points, pilot's eye, gun, rocket pod and camera.
- `models/gunships/`: one `.glb` per helicopter with its pictures inside, made by Blender scripts. Each has its own script with its shape and its paint (`bateleur.py` and so on). `form.py` has the shape tools, `parts.py` what they carry (crew, rotors, guns, weapons, wheels), `paint.py` the paint. Run `./run.sh clay.py skua /some/folder hero side` for a quick look without paint, `./run.sh look.py skua /some/folder 4096 hero` with paint, and `./run.sh build.py skua` to write the file. Set `GUNSHIP_CACHE` to a folder to keep the baked shadows between runs. Raise `VERSION` in `src/glb-heli.js` after a change.
- `models/scouts/`: five scout helicopters, loaded by `src/glb-heli.js`: Swallow, Potoo, Stilt, Lapwing and Hoopoe. One `.glb` each with its pictures inside. Open `models/scouts/index.html` on the local server to look at them. They come from Blender scripts: each has its own script with its shape on top and its paint below. `clay.py` has the shape tools, `bits.py` the parts (crew, rotors, guns, wheels), `paint.py` the paint tools, `studio.py` the pictures. Run `blender -b --python build.py -- potoo` in that folder to build one.
- `src/vapor.js`: the cloud over the wings in hard pulls and the trails behind the wingtips. It grows with speed and pull and builds up over about a second. All of that is in `VAPOR` at the top.
- `src/weapons.js`: the guns: `GUN` (jets), `HELI_GUN` (30 mm), `SCOUT_GUN` (twin miniguns) and `HEAVY_ROTARY` (Wren). Each has rate, damage, bullet speed, spread, and heat or a magazine.
- `src/bombs.js`: the attack jet's unguided bombs, blast damage and the impact prediction the HUD shows. Numbers are in `BOMBS` at the top.
- `src/targets.js`: orange drones flying circles and weaves, and a garrison at every place: tanks (some driving), AA guns that track the jet, field guns and soldiers. Counts per place are in `GARRISON` at the top, one set for each menu setting (Ground units: Few or Many). Ground units beyond 1.5 km (`SEE`) are not drawn, and every part type draws as one instanced batch, so unit counts barely cost draw calls. All respawn after a kill.
- `src/bandits.js`: the enemy jets in solo play. They fly with our flight model and never shoot (only the ones in the lane game do). About twice a second each one tries a couple of dozen stick moves in a short simulation and flies the best. How many there are and how often they come after you are in `BANDITS` at the top. How good they are is in `LEVELS`, one set for each menu setting (Enemy jets: Easy, Medium or Hard).
- `src/audio.js`: every sound, made in code (no audio files): engine, wind, shaking in hard pulls, ground and walls rushing past, rotor, guns, rockets, other aircraft, explosions, hits and kills. Loudness of each part is in `MIX` at the top.
- `src/duel.js`: the rules of the scout duel (kills, coming back, repairs) in `DUEL` and the anti-air guns in `FLAK`. It draws nothing. `src/duel-view.js` draws the bases and connects the duel to the room and the HUD. `src/duel-city.js` holds the places only the duel's city has. `src/duel-bot.js` flies the bot (levels in `SKILLS`), and `src/duel-ways.js` finds its way between the buildings.
- `src/match.js`: the rules of the lane game ("Push the road"): waves of tanks, AA posts, bot pilots, damage and who wins. It draws nothing and always moves in steps of 1/60 s. Its numbers are in `RULES`, `TANK`, `AA` and `PILOT` at the top. `src/road.js` finds the road between the two bases.
- `src/match-view.js`: draws the lane game and connects it to the gun, bombs, HUD and radar.
- `src/graphics.js`: rendering and the Performance and High modes (bloom, shadow quality, tree and cloud counts, resolution cap). The menu's Frames per second (30, 60 or no limit) is `drawNow` in `src/main.js`: it only skips drawing, the flying keeps the screen's own speed. The hangar and `?free` follow it too. `?fps=30` in the address sets it for one visit without saving, `?fps=0` means no limit.
- `src/free-camera.js`: look round a map without flying, shown only with `?free` in the address (`?map=gorge&free`). It goes through everything. The line at the bottom is the place and direction, and `&at=` with those numbers opens the same view.
- `src/enemy-helis.js`: five enemy scout helicopters in the city. They fly our scout's flight model along the streets, never shoot, and when you aim at one it speeds up and turns behind buildings. How many, how fast and how alert is in `ENEMY_HELIS`.
- `src/tuner.js`: look, sound and helicopter tuner, shown only with `?tune` in the address. Game speed at the top slows everything down (not online, and not the sound). Sliders for exposure, sun, sky fill, haze and bloom, one for each part of the sound and the numbers of the helicopters, with a reset button for each and a copy button for the values.
- `src/stats.js`: performance overlay (P): fps, frame, page CPU and GPU time, JS memory, draw calls and GPU object counts.

## Control presets

The number keys pick a weapon in every preset: 1 is always the gun, 2 the rockets, bombs or missiles, 3 Wren's missiles. F or the mouse wheel goes through them. The pilot of an attack helicopter only has rockets.

New players start on Mouse yaw. All presets share EA's BF6 defaults for Left Shift afterburner, left mouse fire, right mouse zoom, hold V free look and C camera. W/S is the throttle except on Mouse yaw. Respawn is Enter (R is reload in BF6). Saved settings use `jet-trainer.controls.v2` in localStorage.

- **BF6 default**: mouse pitch and roll, A/D yaw, arrow keys pitch and roll.
- **Mouse yaw** (default): mouse pitch and yaw, A/D roll, S pitch up, W pitch down, Q/E or the side mouse buttons yaw, Left Ctrl throttle up, Space air brake. Ctrl+W closes a browser tab on Windows and Linux, so flying there opens full screen, where Chrome and Edge let the game keep that key. Other browsers ask before closing the tab. On macOS Ctrl+click is a right click, so `controls.js` keeps it as fire while flying.
- **Look and turn**: BF6's simplified jet controls (added in Season 4). Space pitch up, Left Ctrl pitch down. The mouse aims and the jet flies to the aim point.

Helicopters have their own presets, and their own keys and mouse settings:

- **Mouse yaw** (default): mouse pitch and yaw, A/D roll, Left Shift yaw left, Space yaw right, W/S climb and sink.
- **BF6 default**: mouse pitch and roll, A/D yaw, W/S climb and sink, arrow keys pitch and roll.

## Controller (DualSense)

Connect a DualSense by USB or Bluetooth and press any button on it; the menu shows it as connected. Press **Options** to fly and Options again to come back to the menu. Chrome and Edge report it in the standard gamepad layout; other browsers may need the buttons rebound. Xbox pads work too, with Xbox button names. The menu works from the controller too: D-pad or left stick moves between settings, Cross chooses, left and right move a slider, the right stick scrolls and Circle starts flying.

Defaults follow EA's BF6 controller layout for jets: left stick up and down throttle and air brake, left and right yaw, L3 afterburner, right stick pitch and roll (stick down pulls the nose up, as in BF6), R2 fire, L2 zoom, R3 camera, D-pad down free look (the right stick moves the camera while it is on), Cross respawn, touchpad stats. On the attack jet Triangle switches weapon, D-pad left picks the gun and D-pad right the bombs. In a helicopter the left stick climbs and sinks, D-pad left picks the rockets, D-pad right the gun and R1 is the skill. L1 drops flares in every aircraft. Afterburner and free look toggle on a tap, as in BF6, or hold if you turn that off. In Look and turn the right stick moves the aim point.

The "Set the controller" step of the menu has per-axis sensitivity, deadzone, invert pitch and vibration (gun, hits, kills, afterburner, crash). Every action can be rebound in the last column of "Check your keys". "Connect DualSense" in the menu gives the page direct access to the controller through WebHID (Chrome and Edge, one browser prompt). That adds adaptive triggers (R2 breaks like a trigger with the gun, buzzes while firing, goes stiff when the gun overheats and clicks heavy with bombs; L2 has a soft stop for zoom), the light bar, and rumble where the browser itself gives none. `src/dualsense.js` builds the output report.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed, see [LICENSE](LICENSE).
