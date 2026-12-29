// Deteksi pose berjalan di sini (Web Worker) supaya game tetap mulus.
// Gambar kamera hanya diproses di perangkat ini dan tidak disimpan.
self.exports = {}; importScripts('../lib/vision_bundle.js');
(() => {
const { PoseLandmarker } = self.exports; let landmarker = null;
// berdua: ambang lebih longgar supaya anak kedua cepat dikenali
const opts = n => ({ numPoses: n || 1, minPoseDetectionConfidence: n === 2 ? .35 : .5, minPosePresenceConfidence: n === 2 ? .4 : .5, minTrackingConfidence: n === 2 ? .4 : .5 });
onmessage = async e => {
  const d = e.data;
  if (d.init) {
    const f = { wasmLoaderPath: d.base + 'lib/vision_wasm_internal.js', wasmBinaryPath: d.base + 'lib/vision_wasm_internal.wasm' };
    for (const delegate of d.cpu ? ['CPU'] : ['GPU', 'CPU']) {
      try {
        landmarker = await PoseLandmarker.createFromOptions(f, { baseOptions: { modelAssetBuffer: d.model.slice(), delegate }, runningMode: 'VIDEO', ...opts(d.num) });
        const c = new OffscreenCanvas(64, 48); c.getContext('2d').fillRect(0, 0, 64, 48); landmarker.detectForVideo(c.transferToImageBitmap(), 1); // pemanasan
        postMessage({ ready: delegate }); return;
      } catch (err) { landmarker = null; self.lastErr = String(err && err.message || err); }
    }
    postMessage({ error: self.lastErr || 'gagal' }); return;
  }
  if (d.num) { await landmarker?.setOptions(opts(d.num)); return; }
  if (d.frame) {
    let lm = null; try { const r = landmarker.detectForVideo(d.frame, d.t); lm = r.landmarks.map(l => l.map(p => [p.x, p.y, p.visibility])); } catch (err) { postMessage({ frameError: String(err) }); }
    d.frame.close(); postMessage({ lm, t: d.t });
  }
};
})();
