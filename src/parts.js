// The parts of the giant map that came after the canyon and the forest. Each one is its own file that
// exports create(world) and gives back an object with any of these:
//   area               { x0, x1, z0, z1 }: here it draws the ground itself, so the plateau is left out
//   distance(x, y, z)  m to its nearest solid thing (with its ground, where it has an area), less than 0 inside
//   ground(x, z, y)    the first solid height under y, -Infinity if there is none
//   light(x, y, z)     [sun, sky] from 0 to 1 for the jet, or null
//   mist(p)            0 to 1, how thick and green the air is at the camera
//   cold(p)            0 to 1, how blue the air is
//   start              { position, heading } for ?start=<name>
//   setDetail(high), update(camera, focus)
// create gets { scene, rock, water, time, haze, forest, renderer }: rock is the canyon's (canyon-rock.js),
// water the river's material, time a uniform that runs.
const PARTS = { project: './project.js', giants: './giants.js', fjord: './fjord.js', mountains: './mountains.js' };

export async function loadParts(world) {
  const parts = [];
  for (const [name, file] of Object.entries(PARTS)) {
    try {
      parts.push({ name, ...(await (await import(file)).create(world)) });
    } catch (error) {
      console.error(`The map part ${name} is missing`, error); // the rest of the map still works
    }
  }
  return parts;
}
