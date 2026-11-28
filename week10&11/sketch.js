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

let starX = [];
let starY = [];
let starSize = [];
let starSeed = [];
let numStars = 10;


let songFile = "sounds/mainTheme.mp3";
let player;
let songLoud = -14;
let songBackAt = 0; // time to fade backk
let songError = false;


let analyser;


let starAnalyser = [];
let starLevel = [];
let waveY = 400; // the height of the waveform line (stars stay above it)

// where each star is right now 
let starNowX = [];
let starNowY = [];

// every star gets its own note 
let starSynth = [];
let starNotes = ["C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5"];
let starWaves = ["sine", "triangle", "square", "sawtooth"];

async function setup() {
  createCanvas(640, 480);
  pixelDensity(1);
  noCursor();

  // the analyser comes first, because the song and the stars connect to it
  analyser = new Tone.Waveform(256);

  // the song starts by itself
  player = new Tone.Player({
    url: songFile,
    loop: true,
    autostart: true,
    onerror: function () {
      songError = true;
    },
  });
  player.volume.value = songLoud;
  player.connect(analyser);
  player.toDestination();

  // scatter the stars 
  for (let i = 0; i < numStars; i++) {
    starX[i] = random(60, width - 60);
    starY[i] = random(60, waveY - 100); // above the waveform
    starSize[i] = random(6, 14);
    starSeed[i] = random(1000); // each star gets its own spot in the noise

    // one synth per star
    // a different wave shape for each
    starSynth[i] = new Tone.Synth({
      oscillator: { type: starWaves[i % starWaves.length] },
      volume: -18,
    });
    starSynth[i].connect(analyser);

    // this star's own analyser 
    starAnalyser[i] = new Tone.Waveform(256);
    starSynth[i].connect(starAnalyser[i]);
    starLevel[i] = 0;
    starSynth[i].toDestination();
  }

  cursorImg = await loadImage("https://cdn.cursors-4u.net/previews/wii-1-open-palm-361cf70c-32.webp");
  handPose = await ml5.handPose({ maxHands: 1 });

  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();

  handPose.detectStart(video, gotHands);
}

function draw() {
  background(0);
  fill(255);
  noStroke();

  // 256
  let wave = analyser.getValue();

  for (let i = 0; i < numStars; i++) {
    let offsetX = map(noise(starSeed[i], frameCount * 0.01), 0, 1, -20, 20);
    let offsetY = map(noise(starSeed[i] + 500, frameCount * 0.01), 0, 1, -20, 20);
    let x = starX[i] + offsetX;
    let y = starY[i] + offsetY;
    starNowX[i] = x;
    starNowY[i] = y;

    // turn yellow if cursor hoverr
    fill(255);
    if (hands.length > 0 && dist(cursorX, cursorY, x, y) < starSize[i] * 2) {
      fill(255, 255, 0);
    }

    // each star's own sound
    let starWave = starAnalyser[i].getValue();
    let starTotal = 0;
    for (let j = 0; j < starWave.length; j++) {
      starTotal = starTotal + abs(starWave[j]);
    }
    starLevel[i] = lerp(starLevel[i], starTotal / starWave.length, 0.2);

    // louder = bigger (1 = normal size, 2 = twice as big)
    let pulse = 1 + starLevel[i] * 10;
    pulse = constrain(pulse, 1, 2);

    let s = starSize[i] * pulse;
    star(x, y, s * 0.4, s, 5);
  }

  // the waveform
  noFill();
  stroke(255, 150);
  strokeWeight(2);
  beginShape();
  for (let i = 0; i < wave.length; i++) {
    let x = map(i, 0, wave.length - 1, 0, width);
    let y = waveY + wave[i] * 200; // the 200 makes the wiggles bigger
    vertex(x, y);
  }
  endShape();
  noStroke();

  if (Tone.context.state != "running") {
    fill(255);
    textAlign(CENTER);
    textSize(14);
    text("click anywhere to turn the sound on", width / 2, height - 20);
  }


  // after the star's sound played, fade the song back in
  if (songBackAt > 0 && millis() > songBackAt) {
    player.volume.rampTo(songLoud, 2);
    songBackAt = 0;
  }

  if (!video) return;

  // (video is hidden, used only for tracking

  for (let i = 0; i < hands.length; i++) {
    let hand = hands[i];

    // 0 = wrist, 9 = base of middle finger
    let wrist = createVector(hand.keypoints[0].x, hand.keypoints[0].y);
    let palm = createVector(hand.keypoints[9].x, hand.keypoints[9].y);

    // the cursor follows the palm //width - x = mirror
    cursorX = lerp(cursorX, width - palm.x, 0.3);
    cursorY = lerp(cursorY, palm.y, 0.3);

    // how far are the fingertips from the wrist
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

  // draw the cursor 
  if (hands.length > 0) {
    let size = 1;
    if (closed) {
      size = 0.8;
    }
    image(cursorImg, cursorX - 42 * size, 
      cursorY - 34 * size, cursorImg.width * size, 
      cursorImg.height * size);

    if (closed) {
      noFill();
      stroke(255, 100, 160);
      strokeWeight(2);
      circle(cursorX, cursorY, 40);
    }
  } else {
    wasClosed = false;
  }
}

function star(x, y, size) {
  // pointing up
  triangle(x, y - size, x - size * 0.87, 
    y + size * 0.5, x + size * 0.87, y + size * 0.5);
  // pointing down
  triangle(x, y + size, x - size * 0.87, 
    y - size * 0.5, x + size * 0.87, y - size * 0.5);
}

// the first mouse click lets the browser play sound
function mousePressed() {
  Tone.start();

  // if the song hasn't started yet, start it now
  if (player.loaded && player.state != "started") {
    player.start();
  }
}

function gotHands(results) {
  hands = results;
}

// the hand closed anc near star
function handClick(x, y) {
  for (let i = 0; i < numStars; i++) {
    if (dist(x, y, starNowX[i], starNowY[i]) < starSize[i] * 2) {
      // fade the main song out, and bring it back 3 seconds from now
      player.volume.rampTo(-60, 0.8);
      songBackAt = millis() + 3000;

      // play this star's own sound
      starSynth[i].triggerAttackRelease(starNotes[i], "2n");
    }
  }
}