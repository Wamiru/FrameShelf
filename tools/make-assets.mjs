import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
await mkdir(resolve(root, 'assets'), { recursive: true });
await mkdir(resolve(root, 'media'), { recursive: true });
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, crc]);
}
for (const size of [192, 512]) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = x / size, b = y / size;
    const letter = (a >= .235 && a < .345 && b >= .255 && b < .75) || (a >= .235 && a < .765 && b >= .255 && b < .35) || (a >= .235 && a < .67 && b >= .46 && b < .55);
    const triangle = a > .57 && a < .74 && Math.abs(b - .69) < (.74 - a) * .56;
    const color = letter ? [156,243,208] : triangle ? [102,169,255] : [16,20,28];
    const i = y * (size * 4 + 1) + 1 + x * 4; raw.set([...color,255], i);
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',header), chunk('IDAT',deflateSync(raw)), chunk('IEND',Buffer.alloc(0))]);
  await writeFile(resolve(root, `assets/icon-${size}.png`), png);
}
// Draw an original planet illustration and animate a slow camera move with ffmpeg.
const w = 960, h = 540, pixels = Buffer.alloc(w * h * 3);
let seed = 2731;
const stars = new Map();
for (let i = 0; i < 350; i++) { seed = (seed * 16807) % 2147483647; const x = seed % w; seed = (seed * 16807) % 2147483647; const y = seed % h; stars.set(y * w + x, 120 + seed % 120); }
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const t = x / w, dx = x - 650, dy = y - 270, r = Math.hypot(dx, dy), angle = -.28;
  const rx = dx * Math.cos(angle) + dy * Math.sin(angle), ry = -dx * Math.sin(angle) + dy * Math.cos(angle);
  const ring = Math.sqrt((rx / 250) ** 2 + (ry / 53) ** 2);
  let color = [20 + 40*t, 30 + 33*t, 55 + 30*t];
  if (stars.has(y*w+x)) color = Array(3).fill(stars.get(y*w+x));
  if (Math.abs(ring - 1) < .045) color = [199,134,116];
  if (r < 145) { const light = Math.max(0, 1 - Math.hypot(dx + 52,dy + 72) / 230); const band = Math.sin((dy + dx*.13 + Math.sin(dx/40)*9)/10)*5; color = [65+160*light+band,53+100*light+band,78+56*light+band]; }
  if (r >= 145 && Math.abs(ring - 1) < .045 && ry > 0) color = [210,144,119];
  pixels.set(color.map((c) => Math.max(0,Math.min(255,Math.round(c)))), (y*w+x)*3);
}
const ppm = Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),pixels]);
const ffmpeg = spawn('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','ppm','-i','pipe:0','-vf',"zoompan=z='min(zoom+0.0005,1.12)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=240:s=960x540:fps=24,format=yuv420p",'-frames:v','240','-c:v','libx264','-preset','ultrafast','-crf','26','-movflags','+faststart',resolve(root,'media/quiet-orbit.mp4')], { stdio: ['pipe','inherit','inherit'] });
ffmpeg.stdin.on('error', () => {}); ffmpeg.stdin.end(ppm);
const code = await new Promise((resolveCode, reject) => { ffmpeg.on('error', reject); ffmpeg.on('exit', resolveCode); });
if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);

async function encodeScene(filename, paint) {
  const image = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const color = paint(x / w * 800, y / h * 450).map((c) => Math.max(0, Math.min(255, Math.round(c))));
    image.set(color, (y * w + x) * 3);
  }
  const child = spawn('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','ppm','-i','pipe:0','-vf',"zoompan=z='min(zoom+0.0005,1.12)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=240:s=960x540:fps=24,format=yuv420p",'-frames:v','240','-c:v','libx264','-preset','ultrafast','-crf','26','-movflags','+faststart',resolve(root,`media/${filename}.mp4`)], { stdio: ['pipe','inherit','inherit'] });
  child.stdin.on('error', () => {});
  child.stdin.end(Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), image]));
  const result = await new Promise((done, reject) => { child.on('error', reject); child.on('exit', done); });
  if (result !== 0) throw new Error(`ffmpeg exited with ${result}`);
}
await encodeScene('tidal-light', (x, y) => {
  if (y < 225) {
    if (Math.hypot(x-510, y-170) < 58) return [255,213,163];
    return [52 + y*.75, 74 + y*.34, 119 + y*.05];
  }
  const depth = (y-225)/225, wave = Math.sin(y*.25 + Math.sin(x*.019)*1.8);
  const reflection = Math.abs(x-510) < 45 + depth*130 && wave > .65;
  return reflection ? [225-depth*65,161-depth*44,130-depth*25] : [107-depth*84+wave*5,129-depth*70+wave*5,154-depth*67+wave*5];
});
const layers = [
  [[0,270],[120,145],[215,236],[341,85],[504,245],[596,142],[800,280]],
  [[0,296],[150,198],[278,289],[404,165],[548,291],[650,203],[800,291]],
  [[0,326],[135,248],[267,334],[382,233],[552,335],[676,247],[800,325]],
  [[0,365],[110,316],[265,383],[390,314],[538,378],[672,315],[800,360]]
];
const shades = [[148,118,138],[115,93,124],[74,72,105],[48,54,79]];
await encodeScene('paper-mountains', (x, y) => {
  for (let i = layers.length-1; i >= 0; i--) {
    const points = layers[i];
    for (let j = 1; j < points.length; j++) if (x <= points[j][0]) {
      const [ax,ay] = points[j-1], [bx,by] = points[j];
      if (y >= ay + (by-ay)*(x-ax)/(bx-ax)) return shades[i];
      break;
    }
  }
  if (Math.hypot(x-610,y-112) < 47) return [242,185,146];
  return [53+y*.35,54+y*.21,89+y*.05];
});
