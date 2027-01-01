let cam, faceMesh, faces = [], pool = [], lastSnap = 0, tileSize = 10, low;

function colorDistSq(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

async function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  low = createImage(1, 1);
  cam = createCapture(VIDEO); cam.size(320, 240); cam.hide();
  faceMesh = ml5.faceMesh({ maxFaces: 6, refineLandmarks: false }, () => faceMesh.detectStart(cam, r => faces = r || []));
  try {
    await TileDB.init();
    (await TileDB.loadAll()).forEach(item => item.rgb && loadImage(item.dataUrl, img => {
      let g = createGraphics(64, 64); g.image(img, 0, 0, 64, 64); pool.push({ rgb: item.rgb, img: g });
    }));
  } catch (e) { console.warn("Storage disabled, running in-memory:", e); }
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }

function draw() {
  background(5);
  if (!cam || !cam.elt || cam.elt.readyState < 2 || !cam.width) return;
  let targetTile = 10;
  const validFaces = faces.filter(f => f && f.box && f.box.width > 10 && f.box.height > 10);
  if (validFaces.length > 0) {
    const maxW = Math.max(...validFaces.map(f => f.box.width));
    targetTile = constrain(map(maxW, 35, 150, 10, 48), 10, 48);
    if (millis() - lastSnap > 1200) {
      validFaces.forEach(f => captureVisitor(f.box));
      lastSnap = millis();
    }
  }
  tileSize = lerp(tileSize, targetTile, 0.12);
  renderMosaic(Math.max(8, Math.round(tileSize)));
}
function renderMosaic(ts) {
  const gw = Math.max(1, Math.ceil(width / ts)), gh = Math.max(1, Math.ceil(height / ts));
  const vw = cam.elt.videoWidth, vh = cam.elt.videoHeight;
  if (!vw || !vh) return;
  const camRatio = vw / vh, winRatio = width / height;
  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (winRatio > camRatio) { sh = vw / winRatio; sy = (vh - sh) / 2; }
  else { sw = vh * winRatio; sx = (vw - sw) / 2; }
  if (low.width !== gw || low.height !== gh) low = createImage(gw, gh);
  low.drawingContext.drawImage(cam.elt, sx, sy, sw, sh, 0, 0, gw, gh);
  low.loadPixels();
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
  const sx = constrain(box.xMin, 0, cam.width - 1), sy = constrain(box.yMin, 0, cam.height - 1);
  const sw = constrain(box.width, 1, cam.width - sx), sh = constrain(box.height, 1, cam.height - sy);
  let g = createGraphics(64, 64);
  g.translate(64, 0); g.scale(-1, 1);
  g.image(cam, 0, 0, 64, 64, sx, sy, sw, sh);
  g.loadPixels();
  let r = 0, gr = 0, b = 0;
  for (let i = 0; i < g.pixels.length; i += 4) { r += g.pixels[i]; gr += g.pixels[i + 1]; b += g.pixels[i + 2]; }
  let rgb = [r / 4096, gr / 4096, b / 4096];
  pool.push({ rgb, img: g });
  if (TileDB.db) TileDB.add(rgb, g.canvas.toDataURL("image/jpeg", 0.75));
}

function keyPressed() {
  if (keyIsDown(SHIFT) && key === "E") TileDB.exportCollage(pool);
  if (keyIsDown(SHIFT) && key === "R" && TileDB.db) TileDB.clear().then(() => { pool.forEach(p => p.img.remove()); pool = []; });
}

