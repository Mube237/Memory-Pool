let cam, faceMesh, faces = [], pool = [], prevNose = null, stillFrames = 0, lastSnap = 0, tileSize = 12;
const W = 960, H = 720;

function colorDistSq(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

async function setup() {
  createCanvas(W, H);
  cam = createCapture(VIDEO); cam.size(320, 240); cam.hide();
  faceMesh = ml5.faceMesh({ maxFaces: 2, refineLandmarks: false }, () => faceMesh.detectStart(cam, r => faces = r));
  await TileDB.init();
  (await TileDB.loadAll()).forEach(item => item.rgb && loadImage(item.dataUrl, img => {
    let g = createGraphics(64, 64); g.image(img, 0, 0, 64, 64); pool.push({ rgb: item.rgb, img: g });
  }));
}

function draw() {
  background(5);
  let targetTile = 12;
  if (faces.length > 0) {
    const f = faces[0], nose = f.keypoints[1];
    targetTile = constrain(map(f.box.width, 35, 150, 12, 48), 12, 48);
    if (millis() - lastSnap > 1000) {
      stillFrames = (prevNose && dist(nose.x, nose.y, prevNose.x, prevNose.y) < 6) ? stillFrames + 1 : 0;
      prevNose = { x: nose.x, y: nose.y };
      if (stillFrames > 10) { captureVisitor(f.box); stillFrames = 0; lastSnap = millis(); }
    }
  }
  tileSize = lerp(tileSize, targetTile, 0.12);
  renderMosaic(Math.round(tileSize));
}



function renderMosaic(ts) {
  const gw = Math.ceil(W / ts), gh = Math.ceil(H / ts);
  let low = cam.get(); low.resize(gw, gh); low.loadPixels();
  if (!low.pixels.length) return;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let idx = ((y * gw) + (gw - 1 - x)) * 4;
      let cellRgb = [low.pixels[idx], low.pixels[idx + 1], low.pixels[idx + 2]];
      if (pool.length > 0) {
        let best = pool[0], bestD = colorDistSq(cellRgb, best.rgb);
        for (let i = 1; i < pool.length; i++) {
          let d = colorDistSq(cellRgb, pool[i].rgb);
          if (d < bestD) { bestD = d; best = pool[i]; }
        }
        image(best.img, x * ts, y * ts, ts, ts);
      } else { fill(cellRgb[0], cellRgb[1], cellRgb[2]); noStroke(); rect(x * ts, y * ts, ts, ts); }
    }
  }
}

function captureVisitor(box) {
  let g = createGraphics(64, 64);
  g.translate(64, 0); g.scale(-1, 1);
  g.image(cam, 0, 0, 64, 64, box.xMin, box.yMin, box.width, box.height);
  g.loadPixels();
  let r = 0, gr = 0, b = 0;
  for (let i = 0; i < g.pixels.length; i += 4) { r += g.pixels[i]; gr += g.pixels[i + 1]; b += g.pixels[i + 2]; }
  let rgb = [r / 4096, gr / 4096, b / 4096];
  pool.push({ rgb, img: g });
  TileDB.add(rgb, g.canvas.toDataURL("image/jpeg", 0.75));
}

function keyPressed() {
  if (keyIsDown(SHIFT) && key === "E") TileDB.exportCollage(pool);
  if (keyIsDown(SHIFT) && key === "R") TileDB.clear().then(() => { pool.forEach(p => p.img.remove()); pool = []; });
}
