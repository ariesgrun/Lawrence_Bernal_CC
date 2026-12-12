const TILE = 100;        // size of one tile
const CELL = TILE / 3;   // every tile is a 3x3 grid of cells

// which sides of each tile are open, before rotation   [N, E, S, W]
const OPENINGS = {
  twoWay:   [1, 0, 1, 0],   // straight road
  fourway:  [1, 1, 1, 1],   // crossroads
  blocking: [0, 0, 0, 0],   // no road, blocks the worm
  corner:   [1, 1, 0, 0],   // turns from one side to the side next to it
  T:        [1, 1, 0, 1],   // T junction
  apple:    [1, 0, 0, 0],   // dead end with the apple
};

const BUILDING_COLORS = ['#d9c7a7', '#c98f6b', '#a7b8c9', '#e3ddd0', '#b5a28a'];


async function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  ortho();
  camera(600, -600, 600, 0, 0, 0, 0, 1, 0);   // isometric angle
}


function draw() {
  background('#315329');
  orbitControl();                     // drag to orbit
  ambientLight(140);
  directionalLight(255, 255, 255, -0.4, 1, -0.6);
  noStroke();

  // show all six tiles in a row
  const gap = TILE * 1.4;
  twoWayTile (-2.5 * gap, 0, 0);
  fourwayTile(-1.5 * gap, 0, 0);
  BlockingTile(-0.5 * gap, 0, 0);
  CornerTile ( 0.5 * gap, 0, 0);
  Ttile      ( 1.5 * gap, 0, 0);
  appleTile  ( 2.5 * gap, 0, 0);
}


function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}


// ================= the six tiles =================
// x, z = where the tile's center goes
// rot  = quarter turns clockwise (0, 1, 2 or 3)

function twoWayTile(x, z, rot) {
  roadTile(OPENINGS.twoWay, x, z, rot);
}


function fourwayTile(x, z, rot) {
  roadTile(OPENINGS.fourway, x, z, rot);
}


function BlockingTile(x, z, rot) {
  roadTile(OPENINGS.blocking, x, z, rot);
}


function CornerTile(x, z, rot) {
  roadTile(OPENINGS.corner, x, z, rot);
}


function Ttile(x, z, rot) {
  roadTile(OPENINGS.T, x, z, rot);
}


function appleTile(x, z, rot) {
  roadTile(OPENINGS.apple, x, z, rot);

  // floating, spinning apple in the middle
  push();
  translate(x, -30 + sin(frameCount * 0.05) * 5, z);
  rotateY(frameCount * 0.02);
  drawApple();
  pop();
}


// ================= helpers the tiles share =================

// draws one tile: a 3x3 grid where the middle and the open sides are road,
// and every other cell is a building
function roadTile(open, x, z, rot) {
  push();
  translate(x, 0, z);
  rotateY(-rot * HALF_PI);            // negative = clockwise seen from above

  fill('#8a8f7a');                    // ground slab
  box(TILE - 2, 8, TILE - 2);

  for (let i = -1; i <= 1; i++) {     // i: -1 west, 1 east
    for (let j = -1; j <= 1; j++) {   // j: -1 north, 1 south
      push();
      translate(i * CELL, 0, j * CELL);
      if (isRoad(open, i, j)) drawRoad(i, j);
      else drawBuilding(x + i * 7 + j * 13 + z);
      pop();
    }
  }
  pop();
}


function isRoad(open, i, j) {
  if (i === 0 && j === 0)  return open.includes(1);  // middle: road if any side is open
  if (i === 0 && j === -1) return open[0] === 1;     // N
  if (i === 1 && j === 0)  return open[1] === 1;     // E
  if (i === 0 && j === 1)  return open[2] === 1;     // S
  if (i === -1 && j === 0) return open[3] === 1;     // W
  return false;                                      // corners are always buildings
}


function drawRoad(i, j) {
  translate(0, -5, 0);
  fill('#3b3b40');
  box(CELL, 2, CELL);

  // yellow lane line on the arms
  fill('#f2c94c');
  translate(0, -1.5, 0);
  if (i === 0 && j !== 0) box(2, 1, CELL * 0.6);
  if (j === 0 && i !== 0) box(CELL * 0.6, 1, 2);
}


function drawBuilding(seed) {
  const h = 20 + noise(seed * 0.37) * 70;
  const c = BUILDING_COLORS[floor(noise(seed + 100) * 10) % BUILDING_COLORS.length];

  translate(0, -4 - h / 2, 0);
  fill(c);
  box(CELL - 8, h, CELL - 8);

  translate(0, -h / 2 - 2, 0);        // roof
  fill('#5c5248');
  box(CELL - 14, 4, CELL - 14);
}


function drawApple() {
  fill('#d62828');
  sphere(12);
  fill('#5a3a1e');                    // stem
  translate(0, -14, 0);
  cylinder(1.5, 8);
  fill('#4caf50');                    // leaf
  translate(5, 0, 0);
  rotateZ(0.6);
  ellipsoid(5, 2, 3);
}
