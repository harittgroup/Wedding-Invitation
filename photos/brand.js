// Adds the small Haritt corner mark to a photo before it is saved or shared. Runs on the device.
let markP = null;
const mark = () => markP ||= fetch(new URL('../art/haritt-mark.png', import.meta.url)).then(r => r.blob()).then(b => createImageBitmap(b));
export async function brand(blob) {
  if (typeof OffscreenCanvas === 'undefined' || !self.createImageBitmap) return blob;
  try {
    const [img, m] = await Promise.all([createImageBitmap(blob, { imageOrientation: 'from-image' }), mark()]);
    const W = img.width, H = img.height, s = Math.min(W, H);
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
    x.drawImage(img, 0, 0); img.close?.();
    const mh = Math.round(s * 0.075), mw = Math.round(mh * m.width / m.height), pad = Math.round(s * 0.012);
    x.globalAlpha = 0.92; x.drawImage(m, W - mw - pad, H - mh - pad, mw, mh);
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  } catch { return blob; }
}
