const TILE = 100;        // size of one tile
const CELL = TILE / 3;   // every tile is a 3x3 grid of cells
const SIZE = 11;          // the map is SIZE x SIZE tiles (use an odd number)
const MID  = Math.floor(SIZE / 2);   // middle row/col (5 when SIZE is 11), where the apple goes

// which sides of each tile are open, before rotation   [N, E, S, W]
const OPENINGS = {
  twoWay:   [1, 0, 1, 0],   // straight road
  fourway:  [1, 1, 1, 1],   // crossroads
  blocking: [0, 0, 0, 0],   // no road, blocks the worm
  corner:   [1, 1, 0, 0],   // turns from one side to the side next to it
  T:        [1, 1, 0, 1],   // T junction
  apple:    [1, 1, 1, 1],   // open on all sides, apple in the middle
};

// every color in one place
const COLORS = {
  background: '#315329',
  ground:     '#8a8f7a',
  road:       '#3b3b40',
  line:       '#f2c94c',
  building:   ['#d9c7a7', '#c98f6b', '#a7b8c9'],   // one is picked per building
  apple:      '#d62828',
  stem:       '#5a3a1e',
  leaf:       '#4caf50',
};

// grid[row][col] = { type, rot, seed }   (seed = the tile's own building look)
let grid = [];

// dragging tiles
const LIFT = 120;                   // how high a carried tile floats
let held = null;                    // { row, col, by } of the tile being carried, or null
let pointer = { x: 0, y: 0 };       // mouse or hand position, in screen pixels
let floorMap = {};                  // used to turn screen pixels into positions on the map

// hand tracking (ml5 handPose)
const PINCH_GRAB = 30;              // fingertips closer than this (video pixels) = grab
const PINCH_RELEASE = 50;           // further apart than this = let go
let video;
let handPose;
let hands = [];
let pinching = false;
let handLostFrames = 0;

// the picture that follows the hand (the hotspot is the pixel that points)
const HAND_CURSOR = 'https://cdn.cursors-4u.net/previews/wii-1-open-palm-361cf70c-32.webp';
const HOTSPOT = { x: 42, y: 34 };
let handCursor;


async function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  setupCamera();
  makeGrid();
  startHandTracking();              // not awaited, so the map shows while the model loads

  handCursor = createImg(HAND_CURSOR, 'hand cursor');
  handCursor.style('pointer-events', 'none');      // clicks go through it to the canvas
  handCursor.style('z-index', '10');
  handCursor.style('transform-origin', HOTSPOT.x + 'px ' + HOTSPOT.y + 'px');
  handCursor.hide();
}


function draw() {
  background(COLORS.background);
  updateFloorMap();

  // the hand steers the pointer when it's on camera, otherwise the mouse does
  const handOnCamera = updateHand();
  if (!handOnCamera) {
    pointer.x = mouseX;
    pointer.y = mouseY;
  }

  ambientLight(140);
  directionalLight(255, 255, 255, -0.4, 1, -0.6);
  noStroke();

  drawGrid();
  drawDragging(handOnCamera);
}


function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  setupCamera();
}


function setupCamera() {
  // from above the grid is a plain square, so fit it to the shorter
  // side of the screen (1.1 leaves a small margin)
  const zoom = (SIZE * TILE * 1.1) / min(width, height);
  ortho(-width / 2 * zoom, width / 2 * zoom, -height / 2 * zoom, height / 2 * zoom, -5000, 5000);

  // from above, tilted a little to look north: the camera sits 200 south (+z).
  // p5's "up" vector points to the BOTTOM of the screen, so up = (0, 0, 1)
  // puts south at the bottom and north (row 0) at the top
  camera(0, -1000, 200, 0, 0, 0, 0, 0, 1);
}


// ================= the grid =================

// fill the grid with random tiles, and one apple in the middle
function makeGrid() {
  grid = [];
  for (let row = 0; row < SIZE; row++) {
    grid[row] = [];
    for (let col = 0; col < SIZE; col++) {
      grid[row][col] = { type: pickTileType(), rot: floor(random(4)), seed: floor(random(100000)) };
    }
  }
  grid[MID][MID] = { type: 'apple', rot: 0, seed: 0 };
}


// how often each tile type spawns (they add up to 100, so read them as %)
const TILE_WEIGHTS = {
  fourway:  25,
  twoWay:   20,
  corner:   25,
  T:        20,
  blocking: 10,
};

// weighted random pick: roll a number from 0 to 100 and see which
// type's slice of the 100 it lands in
function pickTileType() {
  let roll = random(100);
  for (const type in TILE_WEIGHTS) {
    roll -= TILE_WEIGHTS[type];
    if (roll < 0) return type;
  }
  return 'fourway';   // backup, in case the weights add up to less than 100
}


function drawGrid() {
  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      const x = (col - MID) * TILE;   // centers the grid on (0, 0)
      const z = (row - MID) * TILE;
      if (held && held.row === row && held.col === col) emptySpot(x, z);   // its tile is in the air
      else drawTile(grid[row][col], x, z);
    }
  }
}


// calls the right tile function for a tile's type
function drawTile(tile, x, z) {
  if (tile.type === 'twoWay')   twoWayTile(x, z, tile.rot, tile.seed);
  if (tile.type === 'fourway')  fourwayTile(x, z, tile.rot, tile.seed);
  if (tile.type === 'blocking') BlockingTile(x, z, tile.rot, tile.seed);
  if (tile.type === 'corner')   CornerTile(x, z, tile.rot, tile.seed);
  if (tile.type === 'T')        Ttile(x, z, tile.rot, tile.seed);
  if (tile.type === 'apple')    appleTile(x, z, tile.rot, tile.seed);
}


function isApple(spot) {
  return spot.row === MID && spot.col === MID;
}


// ================= dragging tiles (mouse + hand) =================

function mousePressed() {
  pointer.x = mouseX;
  pointer.y = mouseY;
  grabTile('mouse');
}


function mouseReleased() {
  if (held && held.by === 'mouse') dropTile();
}


// pick up the tile under the pointer (the apple stays put)
function grabTile(by) {
  const spot = tileAt(pointer.x, pointer.y);
  if (spot && !isApple(spot)) held = { row: spot.row, col: spot.col, by: by };
}


// put the carried tile down: it swaps places with the tile under the pointer.
// over the apple, off the map, or cancel = true: it goes back where it came from
function dropTile(cancel = false) {
  if (!held) return;
  const spot = tileAt(pointer.x, pointer.y);
  if (!cancel && spot && !isApple(spot)) {
    const carried = grid[held.row][held.col];
    grid[held.row][held.col] = grid[spot.row][spot.col];
    grid[spot.row][spot.col] = carried;
  }
  held = null;
}


// the camera can be tilted, so work out each frame how the map's x/z
// directions look on screen, once on the ground and once at LIFT height
function updateFloorMap() {
  floorMap.ground = floorAxes(0);
  floorMap.lifted = floorAxes(-LIFT);
}


function floorAxes(y) {
  const o  = worldToScreen(0, y, 0);       // center of the map
  const ax = worldToScreen(TILE, y, 0);    // one tile east
  const az = worldToScreen(0, y, TILE);    // one tile south
  return {
    o:  o,
    ax: { x: ax.x - o.x, y: ax.y - o.y },
    az: { x: az.x - o.x, y: az.y - o.y },
  };
}


// screen pixels -> x/z position on the map (at ground or lifted height)
function screenToFloor(px, py, height) {
  const m = floorMap[height];
  const dx = px - m.o.x;
  const dy = py - m.o.y;
  const det = m.ax.x * m.az.y - m.ax.y * m.az.x;
  const east  = (dx * m.az.y - dy * m.az.x) / det;   // in tiles
  const south = (m.ax.x * dy - m.ax.y * dx) / det;
  return { x: east * TILE, z: south * TILE };
}


// which tile is under these screen pixels? { row, col } or null off the map
function tileAt(px, py) {
  const spot = screenToFloor(px, py, 'ground');
  const col = round(spot.x / TILE) + MID;
  const row = round(spot.z / TILE) + MID;
  if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
  return { row: row, col: col };
}


function drawDragging(handOnCamera) {
  // outline the tile under the pointer (yellow while carrying)
  const spot = tileAt(pointer.x, pointer.y);
  if (spot && !(held === null && isApple(spot))) {
    push();
    translate((spot.col - MID) * TILE, -6, (spot.row - MID) * TILE);
    noFill();
    stroke(held ? '#ffd23f' : '#ffffff');
    strokeWeight(3);
    box(TILE, 12, TILE);
    pop();
  }

  const air = screenToFloor(pointer.x, pointer.y, 'lifted');

  // the carried tile floats under the pointer, a bit bigger and with a
  // yellow border so it stands out from the map below
  if (held) {
    push();
    translate(air.x, -LIFT, air.z);
    scale(1.15);
    drawTile(grid[held.row][held.col], 0, 0);
    noFill();
    stroke('#ffd23f');
    strokeWeight(4);
    box(TILE, 10, TILE);
    pop();
  }

  // the hand cursor picture follows the hand, a little smaller while pinching
  if (handOnCamera) {
    handCursor.show();
    handCursor.position(pointer.x - HOTSPOT.x, pointer.y - HOTSPOT.y, 'fixed');
    handCursor.style('transform', pinching ? 'scale(0.85)' : 'scale(1)');
  } else {
    handCursor.hide();
  }
}


// the empty ground left behind while a tile is carried
function emptySpot(x, z) {
  push();
  translate(x, 0, z);
  fill(COLORS.ground);
  box(TILE - 2, 8, TILE - 2);
  pop();
}


// ================= hand tracking =================

async function startHandTracking() {
  if (typeof ml5 === 'undefined') return;   // ml5 isn't loaded: mouse only
  try {
    video = createCapture(VIDEO, { flipped: true });
    video.size(640, 480);
    video.hide();
    handPose = await ml5.handPose({ flipped: true });
    handPose.detectStart(video, results => { hands = results; });
  } catch (err) {
    console.warn('Hand tracking is off:', err);
  }
}


// moves the pointer with the hand and turns pinches into grab / drop.
// returns true while a hand is on camera
function updateHand() {
  if (hands.length === 0) {
    handLostFrames++;
    // hand gone for about a quarter second: let go, and the tile goes back
    if (handLostFrames > 15) {
      if (held && held.by === 'hand') dropTile(true);
      pinching = false;
    }
    return false;
  }
  handLostFrames = 0;

  const finger = hands[0].index_finger_tip;
  const thumb  = hands[0].thumb_tip;

  // the point between finger and thumb, from video pixels to screen pixels
  const hx = (finger.x + thumb.x) / 2 * width / video.width;
  const hy = (finger.y + thumb.y) / 2 * height / video.height;
  pointer.x = lerp(pointer.x, hx, 0.4);     // smooth out the shake
  pointer.y = lerp(pointer.y, hy, 0.4);

  // two thresholds, so a shaky pinch doesn't grab and drop over and over
  const gap = dist(finger.x, finger.y, thumb.x, thumb.y);
  if (!pinching && gap < PINCH_GRAB) {
    pinching = true;
    grabTile('hand');
  } else if (pinching && gap > PINCH_RELEASE) {
    pinching = false;
    dropTile();
  }
  return true;
}


// ================= the six tiles =================
// x, z = where the tile's center goes
// rot  = quarter turns clockwise (0, 1, 2 or 3)
// seed = this tile's own building heights and colors (they move with the tile)

function twoWayTile(x, z, rot, seed) {
  roadTile(OPENINGS.twoWay, x, z, rot, seed);
}


function fourwayTile(x, z, rot, seed) {
  roadTile(OPENINGS.fourway, x, z, rot, seed);
}


function BlockingTile(x, z, rot, seed) {
  roadTile(OPENINGS.blocking, x, z, rot, seed);
}


function CornerTile(x, z, rot, seed) {
  roadTile(OPENINGS.corner, x, z, rot, seed);
}


function Ttile(x, z, rot, seed) {
  roadTile(OPENINGS.T, x, z, rot, seed);
}


function appleTile(x, z, rot, seed) {
  roadTile(OPENINGS.apple, x, z, rot, seed);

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
function roadTile(open, x, z, rot, seed) {
  push();
  translate(x, 0, z);
  rotateY(-rot * HALF_PI);            // negative = clockwise seen from above

  fill(COLORS.ground);                // ground slab
  box(TILE - 2, 8, TILE - 2);

  for (let i = -1; i <= 1; i++) {     // i: -1 west, 1 east
    for (let j = -1; j <= 1; j++) {   // j: -1 north, 1 south
      push();
      translate(i * CELL, 0, j * CELL);
      if (isRoad(open, i, j)) drawRoad(i, j);
      else drawBuilding(seed + i * 3 + j);   // different number per building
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
  fill(COLORS.road);
  box(CELL, 2, CELL);

  // yellow lane line on the arms
  fill(COLORS.line);
  translate(0, -1.5, 0);
  if (i === 0 && j !== 0) box(2, 1, CELL * 0.6);
  if (j === 0 && i !== 0) box(CELL * 0.6, 1, 2);
}


function drawBuilding(seed) {
  const h = 20 + noise(seed * 0.37) * 70; // height of building
  translate(0, -4 - h / 2, 0);
  // random color, but the same seed always gives the same pick,
  // so buildings don't flicker when draw() repeats every frame
  randomSeed(seed);
  fill(random(COLORS.building));
  box(CELL - 8, h, CELL - 8);
}


function drawApple() {
  fill(COLORS.apple);
  sphere(12);
  fill(COLORS.stem);                  // stem
  translate(0, -14, 0);
  cylinder(1.5, 8);
  fill(COLORS.leaf);                  // leaf
  translate(5, 0, 0);
  rotateZ(0.6);
  ellipsoid(5, 2, 3);
}
