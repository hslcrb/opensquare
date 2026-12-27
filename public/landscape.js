// Paint at pixel-art resolution with a stable seed across resizes.
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
function paint() {
  if (!canvas.clientWidth) return;
  const w = (canvas.width = Math.round(canvas.clientWidth / 3)),
    h = (canvas.height = Math.round(canvas.clientHeight / 3));
  let seed = 802;
  function random() {
    return (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  function rect(x, y, a, b, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(x), Math.floor(y), a, b);
  }
  for (let n = 0; n < w / 5; n++) {
    let x = random() * w,
      y = random() * h * 0.72;
    if (x > w * 0.18 && x < w * 0.82 && y > h * 0.17) continue;
    let color = n % 3 ? "#b09aed" : "#ffad7a";
    rect(x, y, 1, 1, color);
    if (n % 6 === 0) {
      rect(x - 1, y, 3, 1, color);
      rect(x, y - 2, 1, 5, color);
    }
  }
  function cloud(x, y, size) {
    for (let j = 0; j < 2; j++) {
      let c = j ? "#ffffff" : "#ded8ff";
      for (let a = 0; a < 6; a++) {
        let b = [2, 5, 8, 11, 7, 3][a] * size;
        rect(x + a * 6 * size, y - b - j * 2, 11 * size, Math.ceil(b), c);
      }
      rect(x - 6, y - j * 2, 55 * size, 2, c);
    }
  }
  cloud(-8, h * 0.36, 2);
  cloud(w - 63, h * 0.28, 2);
  cloud(w * 0.15, h * 0.2, 1);
  cloud(w * 0.75, h * 0.42, 1);
  for (let y = -19; y <= 19; y++) {
    let r = Math.round(Math.sqrt(361 - y * y));
    rect(0.892 * w - r, h * 0.69 + y, 2 * r, 1, "#ffba84");
  }
  for (let layer = 0; layer < 4; layer++) {
    let noise = 0;
    for (let x = 0; x < w; x++) {
      let edge = Math.pow(Math.abs((x / w) * 2 - 1), 2.5);
      noise = noise * 0.91 + random() * 2 - 1;
      let y =
        h * (0.81 + layer * 0.062 - edge * 0.195) +
        noise +
        Math.sin(x / 23 + layer * 4) * 5 +
        Math.sin(x / 8 + layer) * 2;
      let c = ["#d0bcfa", "#ad96ef", "#8265d4", "#473685"][layer];
      rect(x, y, 1, h, c);
      if (layer > 0 && random() < 0.25) {
        let height = Math.floor((3 + random() * 12) * (edge + 0.24) * layer);
        for (let a = 0; a < height; a++) {
          let r = Math.floor(a * 0.22 * (0.7 + (a % 5) * 0.13));
          rect(x - r, y - height + a, 2 * r + 1, 2, c);
        }
      }
      if (layer === 3 && random() < 0.18)
        rect(
          x,
          y + random() * 13,
          1,
          2,
          random() < 0.5 ? "#ffcc90" : "#eeb6ff",
        );
    }
  }
}
new ResizeObserver(paint).observe(canvas);
