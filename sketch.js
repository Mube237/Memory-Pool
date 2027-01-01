let cam, faceMesh, faces = [], pool = [], prevNose = null, stillFrames = 0, lastSnap = 0;
const GW = 40, GH = 30, TILE = 24;

async function setup() {
  createCanvas(GW * TILE, GH * TILE);
  cam = createCapture(VIDEO); cam.size(320, 240); cam.hide();
  faceMesh = ml5.faceMesh({ maxFaces: 2, refineLandmarks: false }, () => faceMesh.detectStart(cam, r => faces = r));
  await TileDB.init();
  const saved = await TileDB.loadAll();
  saved.forEach(item => loadImage(item.dataUrl, img => {
    let g = createGraphics(64, 64); g.image(img, 0, 0, 64, 64); pool.push({ lum: item.lum, img: g });
  }));
}

function draw() {
  background(5);
  if (faces.length > 0 && millis() - lastSnap > 4000) {
    const f = faces[0], nose = f.keypoints[1];
    stillFrames = (prevNose && dist(nose.x, nose.y, prevNose.x, prevNose.y) < 3) ? stillFrames + 1 : 0;
    prevNose = { x: nose.x, y: nose.y };
    if (stillFrames > 35) { captureVisitor(f.box); stillFrames = 0; lastSnap = millis(); }
  }
  let low = cam.get(); low.resize(GW, GH); low.loadPixels();
  if (!low.pixels.length) return;
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      let idx = ((y * GW) + (GW - 1 - x)) * 4;
      let lum = 0.299 * low.pixels[idx] + 0.587 * low.pixels[idx + 1] + 0.114 * low.pixels[idx + 2];
      if (pool.length > 0) {
        let best = pool.reduce((a, b) => Math.abs(b.lum - lum) < Math.abs(a.lum - lum) ? b : a);
        image(best.img, x * TILE, y * TILE, TILE, TILE);
      } else { fill(lum); noStroke(); rect(x * TILE, y * TILE, TILE, TILE); }
    }
  }
}

function captureVisitor(box) {
  let g = createGraphics(64, 64);
  g.translate(64, 0); g.scale(-1, 1);
  g.image(cam, 0, 0, 64, 64, box.xMin, box.yMin, box.width, box.height);
  g.loadPixels();
  let sum = 0;
  for (let i = 0; i < g.pixels.length; i += 4) sum += 0.299 * g.pixels[i] + 0.587 * g.pixels[i + 1] + 0.114 * g.pixels[i + 2];
  let lum = sum / 4096;
  pool.push({ lum, img: g });
  TileDB.add(lum, g.canvas.toDataURL("image/jpeg", 0.75));
}

function keyPressed() {
  if (keyIsDown(SHIFT) && key === "E") TileDB.exportCollage(pool);
  if (keyIsDown(SHIFT) && key === "R") TileDB.clear().then(() => { pool.forEach(p => p.img.remove()); pool = []; });
}
