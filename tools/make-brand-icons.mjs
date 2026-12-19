import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// FrameShelf's original, geometric brand artwork. All platform assets use these paths.
const root = fileURLToPath(new URL('../', import.meta.url));
const colors = { background: '#10141c', mint: '#9cf3d0', blue: '#66a9ff', ink: '#18232d', white: '#edf6f2' };
const back = 'M162 118 H365 Q398 118 398 151 V313';
const front = 'M137 160 H323 C341.78 160 357 175.22 357 194 V344 C357 362.78 341.78 378 323 378 H137 C118.22 378 103 362.78 103 344 V194 C103 175.22 118.22 160 137 160 Z';
const play = 'M211 223 L280 268 L211 313 Z';
const mark = (mint = colors.mint, blue = colors.blue) => `<path d="${back}" fill="none" stroke="${blue}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/><path d="${front}" fill="none" stroke="${mint}" stroke-width="28"/><path d="${play}" fill="${mint}" stroke="${mint}" stroke-width="8" stroke-linejoin="round"/>`;
const glyphs = {
  F: [39, 'M5 52 V7 H32 M5 28 H27'], r: [27, 'M5 52 V23 M5 33 Q10 20 22 23'],
  a: [36, 'M28 52 V24 M28 36 Q26 23 15 23 Q4 23 4 38 Q4 52 15 52 Q25 52 28 42'],
  m: [54, 'M5 52 V24 M5 32 Q10 21 18 23 Q26 23 26 35 V52 M26 33 Q30 22 39 23 Q47 23 47 35 V52'],
  e: [36, 'M4 37 H30 Q29 23 18 23 Q4 23 4 38 Q4 52 18 52 Q24 52 29 48'],
  S: [42, 'M32 13 Q27 6 18 6 Q5 6 5 18 Q5 25 19 29 Q34 33 34 42 Q34 53 19 53 Q9 53 3 46'],
  h: [36, 'M5 52 V7 M5 34 Q10 22 20 23 Q29 23 29 36 V52'],
  l: [18, 'M8 7 V52'], f: [25, 'M10 52 V17 Q10 5 23 7 M3 24 H21']
};
let cursor = 0;
const letters = [...'FrameShelf'].map((letter) => {
  const [advance, path] = glyphs[letter]; const result = { x: cursor, path }; cursor += advance; return result;
});
const wordmark = (color) => `<g fill="none" stroke="${color}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">${letters.map(({ x, path }) => `<path transform="translate(${x} 0)" d="${path}"/>`).join('')}</g>`;
const svg = (box, content, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-label="${title}"><title>${title}</title>${content}</svg>\n`;
async function save(path, data) { const target = resolve(root, path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, data); }
await save('assets/brand-mark.svg', svg('72 80 368 336', mark(), 'FrameShelf mark'));
await save('assets/icon.svg', svg('0 0 512 512', `<rect width="512" height="512" rx="108" fill="${colors.background}"/>${mark()}`, 'FrameShelf app icon'));
await save('assets/icon-maskable.svg', svg('0 0 512 512', `<rect width="512" height="512" fill="${colors.background}"/>${mark()}`, 'FrameShelf maskable icon'));
for (const [name, mint, blue, text] of [['logo', colors.mint, colors.blue, colors.white], ['logo-light', '#147657', '#245db0', colors.ink]]) {
  await save(`assets/${name}.svg`, svg('0 0 664 160', `<g transform="translate(0 -4) scale(.33)">${mark(mint, blue)}</g><g transform="translate(162 40) scale(1.4)">${wordmark(text)}</g>`, 'FrameShelf'));
}

const vectorPath = (path, fill, stroke, width, cap = 'round') => `<path android:fillColor="${fill}"${stroke ? ` android:strokeColor="${stroke}" android:strokeWidth="${width}" android:strokeLineCap="${cap}" android:strokeLineJoin="round"` : ''} android:pathData="${path}"/>`;
const vectorMark = () => vectorPath(back, '#00000000', colors.blue, 26) + vectorPath(front, '#00000000', colors.mint, 28) + vectorPath(play, colors.mint, colors.mint, 8);
const vector = (width, height, vw, vh, content) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${width}dp" android:height="${height}dp" android:viewportWidth="${vw}" android:viewportHeight="${vh}">${content}</vector>\n`;
const roundedBg = 'M108 0 H404 C464 0 512 48 512 108 V404 C512 464 464 512 404 512 H108 C48 512 0 464 0 404 V108 C0 48 48 0 108 0 Z';
await save('android/res/drawable/icon.xml', vector(80, 80, 512, 512, vectorPath(roundedBg, colors.background) + vectorMark()));
await save('android/res/drawable/icon_foreground.xml', vector(108, 108, 512, 512, `<group android:pivotX="256" android:pivotY="256" android:scaleX=".78" android:scaleY=".78">${vectorMark()}</group>`));
await save('android/res/drawable-v26/icon.xml', `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/icon_background"/><foreground android:drawable="@drawable/icon_foreground"/></adaptive-icon>\n`);
await save('android/res/values/colors.xml', `<resources><color name="icon_background">${colors.background}</color></resources>\n`);
const vectorLetters = letters.map(({ x, path }) => `<group android:translateX="${x}">${vectorPath(path, '#00000000', colors.white, 5.5)}</group>`).join('');
await save('android/res/drawable/banner.xml', vector(320, 180, 320, 180, vectorPath('M0 0 H320 V180 H0 Z', colors.background) + `<group android:translateX="-6" android:translateY="24" android:scaleX=".27" android:scaleY=".27">${vectorMark()}</group><group android:translateX="113" android:translateY="74" android:scaleX=".55" android:scaleY=".55">${vectorLetters}</group>`));

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, crc]);
}
function segmentDistance(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x-a[0])*dx + (y-a[1])*dy) / (dx*dx + dy*dy)));
  return Math.hypot(x-a[0]-t*dx, y-a[1]-t*dy);
}
const backPoints = [[162, 118], [365, 118]];
for (let i = 1; i <= 16; i++) { const t = i/16, u = 1-t; backPoints.push([u*u*365+2*u*t*398+t*t*398, u*u*118+2*u*t*118+t*t*151]); }
backPoints.push([398, 313]);
const triangle = [[211, 223], [280, 268], [211, 313]];
function roundRectDistance(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x-cx)-(hw-r), qy = Math.abs(y-cy)-(hh-r);
  return Math.hypot(Math.max(qx,0), Math.max(qy,0)) + Math.min(Math.max(qx,qy),0) - r;
}
function segmentNear(x, y, points, radius) {
  for (let i = 1; i < points.length; i++) if (segmentDistance(x, y, points[i-1], points[i]) <= radius) return true;
  return false;
}
function markAt(x, y) {
  if (x >= 190 && x <= 290 && y >= 210 && y <= 325) {
    const inside = x >= 211 && Math.abs(y-268) <= (280-x)*45/69;
    if (inside || segmentNear(x,y,[...triangle,triangle[0]],4)) return [156,243,208];
  }
  if (x >= 85 && x <= 375 && y >= 145 && y <= 393 && Math.abs(roundRectDistance(x,y,230,269,127,109,34)) <= 14) return [156,243,208];
  if (x >= 148 && x <= 412 && y >= 104 && y <= 327 && segmentNear(x,y,backPoints,13)) return [102,169,255];
  return null;
}
function colorAt(x, y, rounded) {
  if (rounded && roundRectDistance(x,y,256,256,256,256,108) > 0) return null;
  return markAt(x,y) || [16,20,28];
}
const images = new Map();
function encodePng(width, height, raw) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width,0); header.writeUInt32BE(height,4); header[8]=8; header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
function png(size, rounded = true) {
  const key = `${size}-${rounded}`; if (images.has(key)) return images.get(key);
  const samples = size <= 64 ? 4 : size <= 256 ? 3 : 2;
  const raw = Buffer.alloc((size*4+1)*size);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const sum = [0,0,0]; let coverage = 0;
    for (let sy=0; sy<samples; sy++) for (let sx=0; sx<samples; sx++) {
      const c = colorAt((x+(sx+.5)/samples)*512/size, (y+(sy+.5)/samples)*512/size, rounded);
      if (c) { coverage++; for (let k=0;k<3;k++) sum[k]+=c[k]; }
    }
    const i = y*(size*4+1)+1+x*4;
    if (coverage) { for (let k=0;k<3;k++) raw[i+k]=Math.round(sum[k]/coverage); raw[i+3]=Math.round(255*coverage/(samples*samples)); }
  }
  const result = encodePng(size,size,raw);
  images.set(key,result); return result;
}
for (const size of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) await save(`assets/icon-${size}.png`, png(size));
await save('assets/icon-maskable-512.png', png(512, false));
const icoSizes = [16,24,32,48,64,128,256], icoImages = icoSizes.map((size) => png(size));
const icoHead = Buffer.alloc(6+16*icoSizes.length); icoHead.writeUInt16LE(1,2); icoHead.writeUInt16LE(icoSizes.length,4);
let offset = icoHead.length;
icoSizes.forEach((size,i) => { const p=6+i*16; icoHead[p]=size%256; icoHead[p+1]=size%256; icoHead.writeUInt16LE(1,p+4); icoHead.writeUInt16LE(32,p+6); icoHead.writeUInt32LE(icoImages[i].length,p+8); icoHead.writeUInt32LE(offset,p+12); offset+=icoImages[i].length; });
await save('assets/frameshelf.ico', Buffer.concat([icoHead,...icoImages]));
const icnsParts = [[16,'icp4'],[32,'icp5'],[64,'icp6'],[128,'ic07'],[256,'ic08'],[512,'ic09'],[1024,'ic10']].map(([size,type]) => {
  const data=png(size), head=Buffer.alloc(8); head.write(type); head.writeUInt32BE(data.length+8,4); return Buffer.concat([head,data]);
});
const icnsHead=Buffer.alloc(8); icnsHead.write('icns'); icnsHead.writeUInt32BE(8+icnsParts.reduce((n,p)=>n+p.length,0),4);
await save('assets/frameshelf.icns', Buffer.concat([icnsHead,...icnsParts]));

// Rasterize the same round-stroked lettering for transparent PNG exports.
function glyphSegments(path) {
  const tokens = path.match(/[A-Z]|-?(?:\d*\.?\d+)/g), segments = [];
  let i=0, x=0, y=0;
  const number = () => Number(tokens[i++]);
  const line = (nx,ny) => { segments.push([[x,y],[nx,ny]]); x=nx; y=ny; };
  while (i<tokens.length) {
    const command=tokens[i++];
    if (command==='M') { x=number(); y=number(); }
    else if (command==='H') line(number(),y);
    else if (command==='V') line(x,number());
    else if (command==='L') line(number(),number());
    else if (command==='Q') {
      const ax=x, ay=y, bx=number(), by=number(), cx=number(), cy=number();
      for (let step=1;step<=12;step++) { const t=step/12,u=1-t; line(u*u*ax+2*u*t*bx+t*t*cx,u*u*ay+2*u*t*by+t*t*cy); }
    } else throw new Error(`Unsupported lettering command ${command}`);
  }
  return segments;
}
const letterStrokes = letters.map(({x,path}) => ({ x, segments:glyphSegments(path) }));
function letterPixel(lx,ly,light) {
  if (ly<2 || ly>58 || lx<0 || lx>cursor+2) return null;
  for (const letter of letterStrokes) {
    if (lx < letter.x || lx > letter.x+54) continue;
    if (letter.segments.some(([a,b]) => segmentDistance(lx-letter.x,ly,a,b)<=2.75)) return light ? [24,35,45] : [237,246,242];
  }
  return null;
}
function logoPixel(x,y,light) {
  const mx=x/.33, my=(y+4)/.33;
  if (mx>=85 && mx<=412 && my>=104 && my<=393) {
    const c=markAt(mx,my);
    if (c) return light ? (c[0]===156 ? [20,118,87] : [36,93,176]) : c;
  }
  return letterPixel((x-162)/1.4,(y-40)/1.4,light);
}
for (const light of [false,true]) {
  const width=1328, height=320, raw=Buffer.alloc((width*4+1)*height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const sum=[0,0,0]; let count=0;
    for (let sy=0;sy<2;sy++) for (let sx=0;sx<2;sx++) {
      const c=logoPixel((x+(sx+.5)/2)/2,(y+(sy+.5)/2)/2,light);
      if (c) { count++; for (let k=0;k<3;k++) sum[k]+=c[k]; }
    }
    if (count) { const i=y*(width*4+1)+1+x*4; for (let k=0;k<3;k++) raw[i+k]=Math.round(sum[k]/count); raw[i+3]=Math.round(255*count/4); }
  }
  await save(`assets/${light ? 'logo-light' : 'logo'}.png`,encodePng(width,height,raw));
}

// Density-specific Android TV banners.
function bannerPng(width,height) {
  const raw=Buffer.alloc((width*4+1)*height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const sum=[0,0,0];
    for (let sy=0;sy<2;sy++) for (let sx=0;sx<2;sx++) {
      const bx=(x+(sx+.5)/2)*320/width, by=(y+(sy+.5)/2)*180/height;
      const c=markAt((bx+6)/.27,(by-24)/.27) || letterPixel((bx-113)/.55,(by-74)/.55,false) || [16,20,28];
      for (let k=0;k<3;k++) sum[k]+=c[k];
    }
    const i=y*(width*4+1)+1+x*4;
    for (let k=0;k<3;k++) raw[i+k]=Math.round(sum[k]/4);
    raw[i+3]=255;
  }
  return encodePng(width,height,raw);
}
for (const [density,width,height] of [['mdpi',160,90],['hdpi',240,135],['xhdpi',320,180],['xxhdpi',480,270],['xxxhdpi',640,360]]) {
  await save(`android/res/drawable-${density}/banner.png`,bannerPng(width,height));
}
console.log('FrameShelf brand assets generated.');
