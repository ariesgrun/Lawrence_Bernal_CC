
let song;            // the audio file
let analyzer;        // measures how loud the music is
let biggestLevel = 0.1;  // the loudest moment heard so far

// These lists remember the strip: where each bar goes and how loud it was
let barX = [];
let barLoudness = [];

function preload() {
  
  song = loadSound('DMG-sound-clip.m4a');
}

function setup() {
  createCanvas(900, 600);
  analyzer = new p5.Amplitude();
  analyzer.setInput(song);
}

function draw() {
  background(255);

  let loudness = 0;

  // Only measure while the song is playing
  if (song.isPlaying()) {
    let level = analyzer.getLevel();

    // Remember the loudest level so we can compare everything to it
    if (level > biggestLevel) {
      biggestLevel = level;
    }

    // loudness becomes a number from 0 (quiet) to 1 (loudest)
    loudness = level / biggestLevel;

    // Save a bar for the strip at the bottom
    let x = map(song.currentTime(), 0, song.duration(), 30, 870);
    barX.push(x);
    barLoudness.push(loudness);
  }

  drawCircle(loudness);
  drawStrip();
  drawLegend();

  // Title and instructions
  noStroke();
  fill(60);
  textSize(16);
  textAlign(LEFT, TOP);
  text('DMG 11/24', 30, 24);
  textSize(12);
  fill(120);
  if (song.isPlaying()) {
    text('Click to pause', 30, 48);
  } else {
    text('Click to play', 30, 48);
  }
}

// Picks a color from the heat scale based on a number from 0 to 1
function getHeatColor(amount) {
  if (amount < 0.25) {
    return color('#FFF3B0');
  } else if (amount < 0.5) {
    return color('#FFD36B');
  } else if (amount < 0.75) {
    return color('#BA442E');
  } else {
    return color('#A8201A');
  }
}

// The glowing circle at the top
function drawCircle(loudness) {
  let size = 80 + loudness * 300;
  let c = getHeatColor(loudness);
  c.setAlpha(25);   // very see-through, so layers build up a glow

  noStroke();
  fill(c);

  // Draw 12 circles, each a little smaller than the last
  for (let i = 0; i < 12; i++) {
    let smaller = size - i * (size / 12);
    circle(450, 210, smaller);
  }
}

// The strip at the bottom that fills in as the song plays
function drawStrip() {
  // Gray background for the strip
  noStroke();
  fill(240);
  rect(30, 400, 840, 70);

  // Draw one thin bar for every moment we saved
  for (let i = 0; i < barX.length; i++) {
    fill(getHeatColor(barLoudness[i]));
    rect(barX[i], 400, 3, 70);
  }

  // A dark line showing where the song is right now
  if (song.duration() > 0) {
    let nowX = map(song.currentTime(), 0, song.duration(), 30, 870);
    stroke(40);
    strokeWeight(2);
    line(nowX, 392, nowX, 478);
  }

  noStroke();
  fill(120);
  textSize(12);
  textAlign(LEFT, TOP);
  text('Start', 30, 486);
  textAlign(RIGHT, TOP);
  text('End of clip', 870, 486);
}

// The color key, matching the floor-plan heat maps
function drawLegend() {
  noStroke();
  textSize(12);
  textAlign(LEFT, CENTER);
  fill(120);
  text('Quiet', 30, 554);

  fill('#FFF3B0');
  rect(80, 540, 28, 28);
  fill('#FFD36B');
  rect(108, 540, 28, 28);
  fill('#BA442E');
  rect(136, 540, 28, 28);
  fill('#A8201A');
  rect(164, 540, 28, 28);

  fill(120);
  text('Loud', 202, 554);
}


function mousePressed() {
  if (song.isPlaying()) {
    song.pause();
  } else {
    song.play();
  }
}