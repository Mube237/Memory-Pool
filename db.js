const TileDB = {
  db: null,
  async init() {
    return new Promise((res, rej) => {
      const req = indexedDB.open("VisitorMosaicDB", 1);
      req.onupgradeneeded = e => e.target.result.createObjectStore("tiles", { autoIncrement: true });
      req.onsuccess = e => { this.db = e.target.result; res(); };
      req.onerror = rej;
    });
  },
  async add(lum, dataUrl) {
    const tx = this.db.transaction("tiles", "readwrite");
    tx.objectStore("tiles").add({ lum, dataUrl, ts: Date.now() });
    const countReq = tx.objectStore("tiles").count();
    countReq.onsuccess = () => { if (countReq.result > 1200) this.trimOldest(); };
  },
  trimOldest() {
    const store = this.db.transaction("tiles", "readwrite").objectStore("tiles");
    store.openCursor().onsuccess = e => { if (e.target.result) e.target.result.delete(); };
  },
  async loadAll() {
    return new Promise(res => {
      this.db.transaction("tiles").objectStore("tiles").getAll().onsuccess = e => res(e.target.result);
    });
  },
  async clear() {
    return new Promise(res => {
      this.db.transaction("tiles", "readwrite").objectStore("tiles").clear().onsuccess = () => res();
    });
  },
  exportCollage(pool) {
    if (!pool.length) return;
    const cols = Math.ceil(Math.sqrt(pool.length)), sz = 64;
    const c = document.createElement("canvas"); c.width = c.height = cols * sz;
    const ctx = c.getContext("2d");
    pool.forEach((t, i) => ctx.drawImage(t.img.canvas, (i % cols) * sz, Math.floor(i / cols) * sz, sz, sz));
    const a = document.createElement("a"); a.download = `visitor-pool-${Date.now()}.png`;
    a.href = c.toDataURL("image/png"); a.click();
  }
};
