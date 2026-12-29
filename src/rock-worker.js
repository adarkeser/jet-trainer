// A background thread for build in src/canyon-rock.js: measures rows of a shape, then makes rows of
// its surface. It must not import three, because import maps do not work in here.
import { Rock, shapeOf, STEPS, skin, FAR } from './canyon-rock.js';

const rocks = new Map(); // by the name of the shape
async function work(data) {
  const shape = await shapeOf(data.name);
  if (!rocks.has(data.name)) rocks.set(data.name, new Rock(shape));
  const rock = rocks.get(data.name);
  if (data.measure !== undefined) {
    const found = rock.measure(shape, data.measure, data.measure + 1);
    postMessage(found, found.filter(([, v]) => typeof v !== 'number').map(([, v]) => v.buffer));
  } else {
    rock.blocks.fill(FAR);
    data.blocks.forEach((v, i) => { rock.blocks[data.from + i] = v; });
    const parts = (shape.steps ?? STEPS).flatMap((step) => skin(rock, { ...shape.skin(rock), rows: data.skin, step }));
    postMessage(parts, parts.flatMap((p) => [p.position, p.normal, p.light, p.extra, p.index].map((a) => a.buffer)));
  }
}

// One after the other: the answers have to come back in the order of the questions.
let last = Promise.resolve();
onmessage = ({ data }) => {
  last = last.then(() => work(data)).catch((error) => postMessage({ error: String(error) }));
};
