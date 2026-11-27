//reference
//https://docs.ml5js.org/#/reference/handpose

let handPose;
let video;
let hands = [];

let cursorImg;
let cursorX = 320;
let cursorY = 240;

let closed = false;
let wasClosed = false;

async function setup() {
  createCanvas(640, 480);
  pixelDensity(1);
  noCursor();

  cursorImg = await loadImage("https://cdn.cursors-4u.net/previews/wii-1-open-palm-361cf70c-32.webp");
  handPose = await ml5.handPose({ maxHands: 1 });

  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();

  handPose.detectStart(video, gotHands);
}

function draw() {
  if (!video) return;

  //FLIP THE VIDEO LIKE A MIRROR
  push();
  scale(-1, 1);
  translate(-width, 0);
  image(video, 0, 0, width, height);
  pop();

  for (let i = 0; i < hands.length; i++) {
    let hand = hands[i];

    // 0 = wrist, 9 = base of the middle finger
    let wrist = createVector(hand.keypoints[0].x, hand.keypoints[0].y);
    let palm = createVector(hand.keypoints[9].x, hand.keypoints[9].y);

    // the cursor follows the palm (width - x because the video is flipped)
    cursorX = lerp(cursorX, width - palm.x, 0.3);
    cursorY = lerp(cursorY, palm.y, 0.3);

    // how far are the fingertips from the wrist, compared to the size of the palm?
    // open hand = about 2, fist = about 1
    let palmSize = wrist.dist(palm);
    let tipDistance = 0;
    let tips = [8, 12, 16, 20]; // index, middle, ring, pinky tips
    for (let t = 0; t < tips.length; t++) {
      let tip = createVector(hand.keypoints[tips[t]].x, hand.keypoints[tips[t]].y);
      tipDistance += wrist.dist(tip);
    }
    tipDistance = tipDistance / tips.length;

    closed = tipDistance < palmSize * 1.5;

    // the moment the hand closes = one click
    if (closed && !wasClosed) {
      handClick(cursorX, cursorY);
    }
    wasClosed = closed;
  }

  // draw the cursor (only when a hand is on screen)
  if (hands.length > 0) {
    let size = closed ? 0.8 : 1;
    image(cursorImg, cursorX - 42 * size, cursorY - 34 * size, cursorImg.width * size, cursorImg.height * size);

    if (closed) {
      noFill();
      stroke(255, 100, 160);
      strokeWeight(2);
      circle(cursorX, cursorY, 36);
    }
  } else {
    wasClosed = false;
  }
}

function gotHands(results) {
  hands = results;
}

// put whatever a click should do in here
function handClick(x, y) {
  console.log("click", round(x), round(y));
}