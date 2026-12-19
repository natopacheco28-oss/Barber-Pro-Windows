var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main/printing/raster.ts
var raster_exports = {};
__export(raster_exports, {
  canvasDebug: () => canvasDebug,
  containDebug: () => containDebug,
  containToBox: () => containToBox,
  erasedDebug: () => erasedDebug,
  rasterDebug: () => rasterDebug,
  rasterLogo: () => rasterLogo
});
module.exports = __toCommonJS(raster_exports);
var import_electron = require("electron");
var GS = 29;
function pyRound(value) {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}
function decodeImage(imagePath) {
  const image = import_electron.nativeImage.createFromPath(imagePath);
  if (image.isEmpty()) {
    throw new Error(`No se pudo abrir la imagen: ${imagePath}`);
  }
  const size = image.getSize();
  const bitmap = image.getBitmap();
  const pixelCount = size.width * size.height;
  if (bitmap.length < pixelCount * 4) {
    throw new Error("Imagen con datos inv\xE1lidos.");
  }
  const rgb = new Uint8Array(pixelCount * 3);
  for (let i = 0; i < pixelCount; i += 1) {
    const b = bitmap[i * 4];
    const g = bitmap[i * 4 + 1];
    const r = bitmap[i * 4 + 2];
    const a = bitmap[i * 4 + 3];
    if (a === 255) {
      rgb[i * 3] = r;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = b;
    } else {
      const alpha = a / 255;
      rgb[i * 3] = Math.round(r * alpha + 255 * (1 - alpha));
      rgb[i * 3 + 1] = Math.round(g * alpha + 255 * (1 - alpha));
      rgb[i * 3 + 2] = Math.round(b * alpha + 255 * (1 - alpha));
    }
  }
  return { width: size.width, height: size.height, rgb };
}
function lanczos(x) {
  if (x === 0) return 1;
  const ax = Math.abs(x);
  if (ax >= 3) return 0;
  const piX = Math.PI * ax;
  const piX3 = piX / 3;
  return Math.sin(piX) / piX * (Math.sin(piX3) / piX3);
}
function buildWeights(inSize, outSize) {
  const scale = inSize / outSize;
  const support = scale > 1 ? 3 * scale : 3;
  const stride = Math.max(4, Math.ceil(support * 2) + 4);
  const data = new Float64Array(outSize * stride);
  const counts = new Int32Array(outSize);
  const offsets = new Int32Array(outSize);
  for (let i = 0; i < outSize; i += 1) {
    const center = (i + 0.5) * scale;
    const xmin = Math.max(0, Math.ceil(center - support - 0.5));
    const xmax = Math.min(inSize, Math.floor(center + support - 0.5) + 1);
    const base = i * stride;
    let total = 0;
    let count = 0;
    for (let x = xmin; x < xmax; x += 1) {
      const w = lanczos((x + 0.5 - center) / scale);
      data[base + count] = w;
      total += w;
      count += 1;
    }
    if (total !== 0) {
      for (let k = 0; k < count; k += 1) {
        data[base + k] /= total;
      }
    }
    counts[i] = count;
    offsets[i] = xmin;
  }
  return { data, counts, offsets, stride };
}
function resizeHorizontalToBytes(src, srcW, srcH, outW) {
  const weights = buildWeights(srcW, outW);
  const out = new Uint8Array(outW * srcH * 3);
  for (let y = 0; y < srcH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const base = x * weights.stride;
      const count = weights.counts[x];
      const offset = weights.offsets[x];
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < count; k += 1) {
        const w = weights.data[base + k];
        if (w === 0) continue;
        const sx = offset + k;
        r += w * src[(y * srcW + sx) * 3];
        g += w * src[(y * srcW + sx) * 3 + 1];
        b += w * src[(y * srcW + sx) * 3 + 2];
      }
      const o = (y * outW + x) * 3;
      out[o] = clampRound(r);
      out[o + 1] = clampRound(g);
      out[o + 2] = clampRound(b);
    }
  }
  return out;
}
function resizeVerticalToBytes(src, srcW, srcH, outH) {
  const weights = buildWeights(srcH, outH);
  const out = new Uint8Array(srcW * outH * 3);
  const row = new Float64Array(srcW * 3);
  for (let y = 0; y < outH; y += 1) {
    row.fill(0);
    const base = y * weights.stride;
    const count = weights.counts[y];
    const offset = weights.offsets[y];
    for (let k = 0; k < count; k += 1) {
      const w = weights.data[base + k];
      if (w === 0) continue;
      const sy = offset + k;
      for (let i = 0; i < srcW * 3; i += 1) {
        row[i] += w * src[sy * srcW * 3 + i];
      }
    }
    for (let i = 0; i < srcW * 3; i += 1) {
      out[y * srcW * 3 + i] = clampRound(row[i]);
    }
  }
  return out;
}
function containToBox(image, box) {
  const ratio = image.width / image.height;
  const boxRatio = 1;
  let newW;
  let newH;
  if (ratio === boxRatio) {
    newW = box;
    newH = box;
  } else if (ratio > boxRatio) {
    newW = box;
    newH = pyRound(box / ratio);
  } else {
    newW = pyRound(box * ratio);
    newH = box;
  }
  if (newW <= 0) newW = 1;
  if (newH <= 0) newH = 1;
  const src = new Float64Array(image.width * image.height * 3);
  for (let i = 0; i < src.length; i += 1) src[i] = image.rgb[i];
  const horizontal = resizeHorizontalToBytes(src, image.width, image.height, newW);
  const vertical = resizeVerticalToBytes(horizontal, newW, image.height, newH);
  return { width: newW, height: newH, rgb: vertical };
}
function clampRound(value) {
  const rounded = Math.floor(value + 0.5);
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded;
}
function eraseEdgeBackground(img) {
  const { width, height, rgb } = img;
  if (width < 3 || height < 3) return;
  const border = [];
  for (let x = 0; x < width; x += 1) {
    border.push([rgb[x * 3], rgb[x * 3 + 1], rgb[x * 3 + 2]]);
    const bottom = (height - 1) * width + x;
    border.push([rgb[bottom * 3], rgb[bottom * 3 + 1], rgb[bottom * 3 + 2]]);
  }
  for (let y = 0; y < height; y += 1) {
    const left = y * width;
    const right = y * width + width - 1;
    border.push([rgb[left * 3], rgb[left * 3 + 1], rgb[left * 3 + 2]]);
    border.push([rgb[right * 3], rgb[right * 3 + 1], rgb[right * 3 + 2]]);
  }
  const erased = new Uint8Array(width * height);
  const flood = (bg2, seeds2) => {
    const queue = [];
    for (const [x, y] of seeds2) {
      const i = y * width + x;
      if (!erased[i]) {
        erased[i] = 1;
        queue.push([x, y]);
      }
    }
    let count = 0;
    while (queue.length) {
      const [x, y] = queue.shift();
      count += 1;
      const idx = (y * width + x) * 3;
      rgb[idx] = 255;
      rgb[idx + 1] = 255;
      rgb[idx + 2] = 255;
      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1]
      ];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const i = ny * width + nx;
        if (erased[i]) continue;
        const p = i * 3;
        const distance = (rgb[p] - bg2[0]) ** 2 + (rgb[p + 1] - bg2[1]) ** 2 + (rgb[p + 2] - bg2[2]) ** 2;
        if (distance < 70 * 70) {
          erased[i] = 1;
          queue.push([nx, ny]);
        }
      }
    }
    return count;
  };
  const median = (values) => {
    const channels = [[], [], []];
    for (const pixel of values) {
      channels[0].push(pixel[0]);
      channels[1].push(pixel[1]);
      channels[2].push(pixel[2]);
    }
    return channels.map((channel) => {
      const sorted = [...channel].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      if (sorted.length === 0) return 0;
      if (sorted.length % 2 === 1) return sorted[middle];
      return Math.floor((sorted[middle - 1] + sorted[middle]) / 2);
    });
  };
  const pixelAt = (x, y) => {
    const i = (y * width + x) * 3;
    return [rgb[i], rgb[i + 1], rgb[i + 2]];
  };
  const bg = median(border);
  const seeds = [];
  for (let x = 0; x < width; x += 1) {
    seeds.push([x, 0]);
    seeds.push([x, height - 1]);
  }
  for (let y = 0; y < height; y += 1) {
    seeds.push([0, y]);
    seeds.push([width - 1, y]);
  }
  const filteredSeeds = seeds.filter(([x, y]) => {
    const p = pixelAt(x, y);
    return (p[0] - bg[0]) ** 2 + (p[1] - bg[1]) ** 2 + (p[2] - bg[2]) ** 2 < 70 * 70;
  });
  flood(bg, filteredSeeds);
  for (let pass = 0; pass < 6; pass += 1) {
    const frontier = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (erased[y * width + x]) continue;
        const p = pixelAt(x, y);
        if (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] > 90) continue;
        const neighbors = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1]
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (erased[ny * width + nx]) {
            frontier.push([x, y]);
            break;
          }
        }
      }
    }
    if (frontier.length === 0) break;
    const bg2 = median(frontier.map(([x, y]) => pixelAt(x, y)));
    const seeds2 = frontier.filter(([x, y]) => {
      const p = pixelAt(x, y);
      return (p[0] - bg2[0]) ** 2 + (p[1] - bg2[1]) ** 2 + (p[2] - bg2[2]) ** 2 < 70 * 70;
    });
    if (flood(bg2, seeds2) === 0) break;
  }
}
function toGray(img) {
  const gray = new Uint8Array(img.width * img.height);
  for (let i = 0; i < gray.length; i += 1) {
    const r = img.rgb[i * 3];
    const g = img.rgb[i * 3 + 1];
    const b = img.rgb[i * 3 + 2];
    gray[i] = r * 19595 + g * 38470 + b * 7471 + 32768 >> 16;
  }
  return gray;
}
function rasterDebug(imagePath, logoPx) {
  const decoded = decodeImage(imagePath);
  const contained = containToBox(decoded, logoPx);
  const paddedWidth = Math.ceil(contained.width / 8) * 8;
  const canvas = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  };
  const offsetX = Math.floor((paddedWidth - contained.width) / 2);
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3;
      const dst = (y * paddedWidth + offsetX + x) * 3;
      canvas.rgb[dst] = contained.rgb[src];
      canvas.rgb[dst + 1] = contained.rgb[src + 1];
      canvas.rgb[dst + 2] = contained.rgb[src + 2];
    }
  }
  eraseEdgeBackground(canvas);
  return { width: paddedWidth, height: contained.height, gray: toGray(canvas) };
}
function containDebug(imagePath, logoPx) {
  return containToBox(decodeImage(imagePath), logoPx);
}
function erasedDebug(imagePath, logoPx) {
  const decoded = decodeImage(imagePath);
  const contained = containToBox(decoded, logoPx);
  const paddedWidth = Math.ceil(contained.width / 8) * 8;
  const canvas = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  };
  const offsetX = Math.floor((paddedWidth - contained.width) / 2);
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3;
      const dst = (y * paddedWidth + offsetX + x) * 3;
      canvas.rgb[dst] = contained.rgb[src];
      canvas.rgb[dst + 1] = contained.rgb[src + 1];
      canvas.rgb[dst + 2] = contained.rgb[src + 2];
    }
  }
  eraseEdgeBackground(canvas);
  return { width: canvas.width, height: canvas.height, rgb: canvas.rgb };
}
function canvasDebug(imagePath, logoPx) {
  const decoded = decodeImage(imagePath);
  const contained = containToBox(decoded, logoPx);
  const paddedWidth = Math.ceil(contained.width / 8) * 8;
  const canvas = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  };
  const offsetX = Math.floor((paddedWidth - contained.width) / 2);
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3;
      const dst = (y * paddedWidth + offsetX + x) * 3;
      canvas.rgb[dst] = contained.rgb[src];
      canvas.rgb[dst + 1] = contained.rgb[src + 1];
      canvas.rgb[dst + 2] = contained.rgb[src + 2];
    }
  }
  return canvas;
}
function rasterLogo(imagePath, logoPx) {
  const decoded = decodeImage(imagePath);
  const contained = containToBox(decoded, logoPx);
  const paddedWidth = Math.ceil(contained.width / 8) * 8;
  const canvas = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  };
  const offsetX = Math.floor((paddedWidth - contained.width) / 2);
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3;
      const dst = (y * paddedWidth + offsetX + x) * 3;
      canvas.rgb[dst] = contained.rgb[src];
      canvas.rgb[dst + 1] = contained.rgb[src + 1];
      canvas.rgb[dst + 2] = contained.rgb[src + 2];
    }
  }
  eraseEdgeBackground(canvas);
  const gray = toGray(canvas);
  const height = canvas.height;
  const rowBytes = paddedWidth / 8;
  const packed = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y += 1) {
    for (let byteIndex = 0; byteIndex < rowBytes; byteIndex += 1) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit += 1) {
        const x = byteIndex * 8 + bit;
        const value = gray[y * paddedWidth + x];
        byte = byte << 1 | (value < 200 ? 1 : 0);
      }
      packed[y * rowBytes + byteIndex] = byte;
    }
  }
  const header = new Uint8Array(8);
  header[0] = GS;
  header[1] = 118;
  header[2] = 48;
  header[3] = 0;
  header[4] = rowBytes & 255;
  header[5] = rowBytes >> 8 & 255;
  header[6] = height & 255;
  header[7] = height >> 8 & 255;
  const result = new Uint8Array(8 + packed.length);
  result.set(header, 0);
  result.set(packed, 8);
  return result;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  canvasDebug,
  containDebug,
  containToBox,
  erasedDebug,
  rasterDebug,
  rasterLogo
});
