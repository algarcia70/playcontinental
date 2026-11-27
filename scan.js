"use strict";

// Read the exposed indices of a fan or the corners of individually laid-out cards.
const ContinentalScanner = (() => {
  const ranks = [
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
    "J",
    "Q",
    "K",
    "A",
  ];
  const canvas = (w, h) =>
    Object.assign(document.createElement("canvas"), { width: w, height: h });
  let templates;

  function components(mask, w, h) {
    const queue = new Int32Array(mask.length);
    const result = [];
    for (let start = 0; start < mask.length; start++) {
      if (!mask[start]) continue;
      let tail = 1,
        left = w,
        right = 0,
        top = h,
        bottom = 0;
      queue[0] = start;
      mask[start] = 0;
      for (let head = 0; head < tail; head++) {
        const i = queue[head],
          x = i % w,
          y = Math.floor(i / w);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);

        if (x && mask[i - 1]) {
          mask[i - 1] = 0;
          queue[tail++] = i - 1;
        }
        if (x + 1 < w && mask[i + 1]) {
          mask[i + 1] = 0;
          queue[tail++] = i + 1;
        }
        if (y && mask[i - w]) {
          mask[i - w] = 0;
          queue[tail++] = i - w;
        }
        if (y + 1 < h && mask[i + w]) {
          mask[i + w] = 0;
          queue[tail++] = i + w;
        }
      }
      if (tail < 600 || bottom - top < 25 || right - left < 20) continue;
      // Estimate orientation from the long straight edge, away from rounded corners.
      const y1 = Math.round(top + (bottom - top) * 0.24),
        y2 = Math.round(top + (bottom - top) * 0.76);
      let x1 = w,
        x2 = w;
      for (let k = 0; k < tail; k++) {
        const y = Math.floor(queue[k] / w),
          x = queue[k] % w;
        if (y === y1) x1 = Math.min(x1, x);
        if (y === y2) x2 = Math.min(x2, x);
      }
      const tilt = Math.atan2(x1 - x2, y2 - y1),
        cos = Math.cos(tilt),
        sin = Math.sin(tilt);
      if (Math.abs(tilt) > 0.52) continue;
      let west = Infinity,
        east = -Infinity,
        north = Infinity,
        south = -Infinity;
      for (let k = 0; k < tail; k++) {
        const x = queue[k] % w,
          y = Math.floor(queue[k] / w);
        const u = x * cos + y * sin,
          v = y * cos - x * sin;
        west = Math.min(west, u);
        east = Math.max(east, u);
        north = Math.min(north, v);
        south = Math.max(south, v);
      }
      const u = (west + east) / 2,
        v = (north + south) / 2;
      result.push({
        cx: u * cos - v * sin,
        cy: u * sin + v * cos,
        tilt,
        fw: east - west + 1,
        fh: south - north + 1,
        left,
        right,
        top,
        bottom,
        area: tail,
      });
    }
    return result;
  }

  // Normalize ink to a fixed grid so different print sizes can be compared.
  function descriptor(data, w, h, ink) {
    let l = w,
      r = -1,
      t = h,
      b = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (ink(data, 4 * (y * w + x))) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          b = Math.max(b, y);
        }
    if (r < l || b < t) return null;
    const glyph = canvas(r - l + 1, b - t + 1),
      g = glyph.getContext("2d");
    const pixels = g.createImageData(glyph.width, glyph.height);
    for (let y = t; y <= b; y++)
      for (let x = l; x <= r; x++) {
        pixels.data[4 * ((y - t) * glyph.width + x - l) + 3] = ink(
          data,
          4 * (y * w + x),
        )
          ? 255
          : 0;
      }
    g.putImageData(pixels, 0, 0);
    const grid = canvas(24, 32).getContext("2d");
    grid.drawImage(glyph, 0, 0, 24, 32);
    return {
      pixels: grid.getImageData(0, 0, 24, 32).data,
      aspect: glyph.width / glyph.height,
    };
  }
  function referenceGlyphs() {
    if (templates) return templates;
    templates = [];
    const c = canvas(140, 90),
      ctx = c.getContext("2d");
    for (const family of [
      "Georgia",
      "Times New Roman",
      "Arial",
      "Courier New",
      "Helvetica Neue",
      "Trebuchet MS",
    ])
      for (const weight of ["normal", "bold"])
        for (const rank of ranks) {
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.font = weight + " 64px " + JSON.stringify(family);
          ctx.fillText(rank, 5, 66);
          templates.push({
            rank,
            ...descriptor(
              ctx.getImageData(0, 0, c.width, c.height).data,
              c.width,
              c.height,
              (d, i) => d[i + 3] > 100,
            ),
          });
        }
    // Many printed decks use a narrow loop with a diagonal stroke through its base.
    const narrowQueen = [
      ".....###....",
      "....######..",
      "..########..",
      "..###...###.",
      "..###...###.",
      "..###...###.",
      "..###...###.",
      "..###...###.",
      "..###...###.",
      "#####...###.",
      ".######.###.",
      "..#########.",
      "..###.#####.",
      "..###.#####.",
      "..##########",
      "...#########",
    ];
    ctx.clearRect(0, 0, c.width, c.height);
    narrowQueen.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (pixel === "#") ctx.fillRect(x, y * 2, 1, 2);
      }),
    );
    templates.push({
      rank: "Q",
      ...descriptor(
        ctx.getImageData(0, 0, 12, 32).data,
        12,
        32,
        (d, i) => d[i + 3] > 100,
      ),
    });
    return templates;
  }
  function readCorner(face) {
    const w = Math.round(face.width * 0.34),
      h = Math.round(face.height * 0.27);
    const ctx = face.getContext("2d"),
      data = ctx.getImageData(2, 2, w, h).data;
    const bright = [];
    for (let i = 0; i < data.length; i += 16)
      bright.push((data[i] + data[i + 1] + data[i + 2]) / 3);
    bright.sort((a, b) => a - b);
    const limit = bright[Math.floor(bright.length * 0.8)] * 0.7;
    const ink = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3 < limit;
    // Isolate the corner index from central pips and court-card artwork.
    const mask = new Uint8Array(w * h);
    for (let k = 0; k < mask.length; k++) mask[k] = ink(data, k * 4);
    const glyphs = [];
    for (let k = 0; k < mask.length; k++) {
      if (!mask[k]) continue;
      const pixels = [k];
      mask[k] = 0;
      let l = w,
        r = 0,
        t = h,
        b = 0;
      for (let n = 0; n < pixels.length; n++) {
        const pos = pixels[n],
          x = pos % w,
          y = Math.floor(pos / w);
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy,
              next = ny * w + nx;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[next]) {
              mask[next] = 0;
              pixels.push(next);
            }
          }
      }
      if (
        !(t === 0 && l === 0) &&
        pixels.length >= 9 &&
        b - t >= 7 &&
        b - t < h * 0.75 &&
        r - l < w * 0.86 &&
        b < h - 1 &&
        r < w - 1
      )
        glyphs.push({ l, r, t, b, pixels });
    }
    glyphs.sort((a, b) => a.t - b.t || a.l - b.l);
    const first = glyphs.find((g) => g.l < w * 0.32 && g.t < h * 0.36);
    if (!first) return "?";
    const group = glyphs.filter(
      (g) =>
        Math.abs(g.t - first.t) < (first.b - first.t) * 0.22 &&
        Math.abs(g.b - first.b) < (first.b - first.t) * 0.25 &&
        g.l <= first.r + (first.b - first.t) * 0.48 &&
        g.r >= first.l - (first.b - first.t) * 0.48,
    );
    if (group.length === 2) return "10";
    const strip = new Uint8ClampedArray(data.length).fill(255);
    for (const g of group)
      for (const pos of g.pixels)
        strip.set(data.subarray(pos * 4, pos * 4 + 4), pos * 4);
    const shape = descriptor(strip, w, h, ink);
    if (!shape) return "?";
    let best = Infinity,
      rank = "?";
    for (const ref of referenceGlyphs()) {
      let diff = 0;
      for (let i = 3; i < shape.pixels.length; i += 4)
        diff += Math.abs(shape.pixels[i] - ref.pixels[i]);
      const distance =
        diff / (255 * 24 * 32) +
        0.065 * Math.abs(Math.log(shape.aspect / ref.aspect));
      if (distance < best) {
        best = distance;
        rank = ref.rank;
      }
    }
    if (best > 0.29) return "?";
    if (rank !== "A") return rank;
    let red = 0,
      total = 0;
    for (let i = 0; i < strip.length; i += 4)
      if (ink(strip, i)) {
        total++;
        if (
          strip[i] > strip[i + 1] * 1.35 + 12 &&
          strip[i] > strip[i + 2] * 1.2 + 8
        )
          red++;
      }
    return red > total * 0.45 ? "AR" : "AB";
  }
  // A fanned card exposes a rank and the small, same-color suit below it.
  // Use local paper-to-ink contrast instead of segmenting the background.
  function fanBlobs(data, w, h) {
    const mask = new Uint8Array(w * h),
      stride = w + 1,
      sums = new Float64Array(stride * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        row += data[4 * i + 1];
        sums[(y + 1) * stride + x + 1] = row + sums[y * stride + x + 1];
      }
    }
    const radius = Math.max(8, Math.round(Math.min(w, h) * 0.035));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = Math.max(0, x - radius),
          b = Math.min(w, x + radius + 1);
        const c = Math.max(0, y - radius),
          d = Math.min(h, y + radius + 1);
        const mean =
          (sums[d * stride + b] -
            sums[c * stride + b] -
            sums[d * stride + a] +
            sums[c * stride + a]) /
          ((b - a) * (d - c));
        const i = y * w + x;
        const green = data[4 * i + 1],
          isRed = data[4 * i] > green * 1.18 + 8;
        mask[i] =
          green < mean * (isRed ? 0.77 : 0.67) && green < (isRed ? 163 : 145);
      }
    const blobs = [],
      queue = new Int32Array(mask.length);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      let left = w,
        top = h,
        right = 0,
        bottom = 0,
        count = 1,
        red = 0;
      queue[0] = i;
      mask[i] = 0;
      for (let n = 0; n < count; n++) {
        const pos = queue[n],
          x = pos % w,
          y = Math.floor(pos / w);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (data[pos * 4] > data[pos * 4 + 1] * 1.35 + 12) red++;
        for (let ny = Math.max(y - 1, 0); ny <= Math.min(h - 1, y + 1); ny++)
          for (
            let nx = Math.max(x - 1, 0);
            nx <= Math.min(w - 1, x + 1);
            nx++
          ) {
            const next = ny * w + nx;
            if (mask[next]) {
              mask[next] = 0;
              queue[count++] = next;
            }
          }
      }
      const height = bottom - top + 1,
        width = right - left + 1;
      if (
        height < 5 ||
        height > Math.min(w, h) * 0.25 ||
        width > height * 1.9 ||
        count < 8 ||
        width < 2
      )
        continue;
      blobs.push({
        left,
        right,
        top,
        bottom,
        height,
        width,
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
        red: red > count * 0.2,
        density: count / (height * width),
        pixels: queue.slice(0, count),
      });
    }
    return blobs;
  }
  function matchFanRank(parts, suit, w) {
    const left = Math.min(...parts.map((p) => p.left)),
      right = Math.max(...parts.map((p) => p.right));
    const top = Math.min(...parts.map((p) => p.top)),
      bottom = Math.max(...parts.map((p) => p.bottom));
    const cx = (left + right) / 2,
      cy = (top + bottom) / 2,
      angle = Math.atan2(suit.cx - cx, suit.cy - cy);
    const glyph = canvas(right - left + 1, bottom - top + 1),
      g = glyph.getContext("2d");
    for (const part of parts)
      for (const pos of part.pixels)
        g.fillRect((pos % w) - left, Math.floor(pos / w) - top, 1, 1);
    const scaled = canvas(80, 80),
      s = scaled.getContext("2d");
    const scale = 47 / Math.max(glyph.height, glyph.width);
    let best = Infinity,
      rank = "?";
    for (const offset of [0, -0.18, 0.18]) {
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.clearRect(0, 0, 80, 80);
      s.translate(40, 40);
      s.rotate(angle + offset);
      s.scale(scale, scale);
      s.drawImage(glyph, -glyph.width / 2, -glyph.height / 2);
      const shape = descriptor(
        s.getImageData(0, 0, 80, 80).data,
        80,
        80,
        (d, i) => d[i + 3] > 114,
      );
      if (!shape) continue;

      for (const ref of referenceGlyphs()) {
        if (parts.length === 2 && ref.rank !== "10") continue;
        let difference = 0;
        for (let i = 3; i < shape.pixels.length; i += 4)
          difference += Math.abs(shape.pixels[i] - ref.pixels[i]);
        const error =
          difference / (255 * 24 * 32) +
          0.035 * Math.abs(Math.log(shape.aspect / ref.aspect));
        if (error < best) {
          best = error;
          rank = ref.rank;
        }
      }
    }
    if (parts.length === 2 && best < 0.46) {
      rank = "10";
      best = Math.min(best, 0.16);
    }
    if (rank === "A") rank = suit.red ? "AR" : "AB";
    return {
      left,
      right,
      top,
      bottom,
      cx,
      cy,
      paired: parts.length === 2,
      rank: best > 0.32 ? "?" : rank,
      error: best,
      angle,
      height: bottom - top + 1,
    };
  }
  function fanCandidates(data, w, h) {
    const blobs = fanBlobs(data, w, h);
    const candidates = [];
    for (const suit of blobs) {
      if (
        suit.density < 0.39 ||
        suit.width / suit.height < 0.48 ||
        suit.width / suit.height > 1.45
      )
        continue;
      const nearby = blobs.filter(
        (p) =>
          p !== suit &&
          p.red === suit.red &&
          p.height >= suit.height * 1.1 &&
          p.height <= suit.height * 2.2 &&
          p.width <= p.height * 1.65 &&
          Math.abs(p.cx - suit.cx) < p.height * 1.4 &&
          suit.cy - p.cy > p.height * 0.65 &&
          suit.cy - p.cy < p.height * 1.85,
      );
      for (const p of nearby) {
        // A ten can have two detached, similarly tall digits.
        const neighbor = nearby.find(
          (q) =>
            q !== p &&
            q.cx < p.cx &&
            q.width < q.height * 1.14 &&
            Math.abs(q.cy - p.cy) < p.height * 0.64 &&
            Math.abs(q.height - p.height) < p.height * 0.45 &&
            p.cx - q.cx < p.height * 0.85,
        );
        const read = matchFanRank(neighbor ? [neighbor, p] : [p], suit, w);
        if (!read || read.error > 0.395 || Math.abs(read.angle) > 1.22)
          continue;
        candidates.push({ ...read, suit });
      }
    }
    return candidates;
  }

  // Restore local ink contrast in a second view of soft camera frames.
  // The original pixels are kept for the photo preview and the other passes.
  function sharpenIndices(image) {
    const { data, width, height } = image;
    const radius = 2,
      stride = width + 1,
      sums = new Float64Array(stride * (height + 1));
    for (let channel = 0; channel < 3; channel++) {
      for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) {
          row += data[(y * width + x) * 4 + channel];
          sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
        }
      }
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const l = Math.max(0, x - radius),
            r = Math.min(width, x + radius + 1);
          const t = Math.max(0, y - radius),
            b = Math.min(height, y + radius + 1);
          const mean =
            (sums[b * stride + r] -
              sums[t * stride + r] -
              sums[b * stride + l] +
              sums[t * stride + l]) /
            ((r - l) * (b - t));
          const i = (y * width + x) * 4 + channel;
          data[i] += 1.5 * (data[i] - mean);
        }
    }
  }

  function recognizeFan(photo) {
    const candidates = [];
    // Deskew in both directions so tilted, overlapping corner indices can be
    // segmented while upright. Map every hypothesis back into photo space.
    for (const [pass, rotation] of [0, 0.5, -0.5, 0].entries()) {
      const scale = Math.min(
        rotation === 0 ? 1 : 1.4,
        840 / Math.max(photo.width, photo.height),
      );
      const cos = Math.cos(rotation),
        sin = Math.sin(rotation);
      const frame = canvas(
        Math.ceil(scale * (photo.width * cos + photo.height * Math.abs(sin))),
        Math.ceil(scale * (photo.height * cos + photo.width * Math.abs(sin))),
      );
      const ctx = frame.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#bbb";
      ctx.fillRect(0, 0, frame.width, frame.height);
      ctx.translate(frame.width / 2, frame.height / 2);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);
      ctx.drawImage(photo, -photo.width / 2, -photo.height / 2);
      const toOriginal = (x, y) => {
        const dx = (x - frame.width / 2) / scale,
          dy = (y - frame.height / 2) / scale;
        return {
          x: dx * cos + dy * sin + photo.width / 2,
          y: dy * cos - dx * sin + photo.height / 2,
        };
      };
      const pixels = ctx.getImageData(0, 0, frame.width, frame.height);
      if (pass === 3) sharpenIndices(pixels);
      for (const candidate of fanCandidates(
        pixels.data,
        frame.width,
        frame.height,
      )) {
        const center = toOriginal(candidate.cx, candidate.cy);
        const suit = toOriginal(candidate.suit.cx, candidate.suit.cy);
        // Estimate character size along the index axis, independent of tilt.
        const size = Math.hypot(suit.x - center.x, suit.y - center.y) * 0.85;
        const angle = candidate.angle + rotation;
        if (Math.abs(angle) > 1.3) continue;
        const corners = [
          [candidate.left, candidate.top],
          [candidate.right, candidate.top],
          [candidate.left, candidate.bottom],
          [candidate.right, candidate.bottom],
        ].map(([x, y]) => toOriginal(x, y));
        candidates.push({
          ...candidate,
          cx: center.x,
          cy: center.y,
          angle,
          height: size,
          left: Math.min(...corners.map((v) => v.x)),
          right: Math.max(...corners.map((v) => v.x)),
          top: Math.min(...corners.map((v) => v.y)),
          bottom: Math.max(...corners.map((v) => v.y)),
          pass,
        });
      }
    }
    const ordinary = candidates.filter((c) => c.pass !== 3);
    const original = bestFanPath(ordinary);
    const enhanced = bestFanPath(candidates);
    if (!original.length) return enhanced;
    // Sharpening can split the ink of a 7 into two blobs. Keep an existing
    // rank at its position and use the enhanced view to recover missing ones.
    const merged = enhanced.map((c) => ({ ...c }));
    const matched = new Set();
    for (const card of original) {
      if (card.rank === "?") continue;
      let closest = null,
        distance = Infinity;
      for (const c of merged) {
        const gap = Math.hypot(card.cx - c.cx, card.cy - c.cy);
        if (!matched.has(c) && gap < card.height * 0.62 && gap < distance) {
          closest = c;
          distance = gap;
        }
      }
      if (!closest) return original;
      closest.rank = card.rank;
      matched.add(closest);
    }
    while (merged.length && merged[0].pass === 3 && merged[0].rank === "?")
      merged.shift();
    while (
      merged.length &&
      merged.at(-1).pass === 3 &&
      merged.at(-1).rank === "?"
    )
      merged.pop();
    return merged.length >= original.length ? merged : original;
  }
  function bestFanPath(observations) {
    const candidates = observations.map((c) => ({ ...c }));
    // When both digits were independently segmented, a second pass can see
    // just the leaning stem of the 1 and call it a 7. Keep the complete index.
    const tens = candidates.filter((c) => c.paired && c.rank === "10");
    const singles = candidates.filter(
      (c) =>
        !c.paired &&
        ["7", "J", "?"].includes(c.rank) &&
        tens.some((t) => Math.hypot(t.cx - c.cx, t.cy - c.cy) < t.height * 0.5),
    );
    const partial = new Set(singles);
    for (let i = candidates.length - 1; i >= 0; i--)
      if (partial.has(candidates[i])) candidates.splice(i, 1);
    for (const c of candidates) {
      const agrees = new Set(
        candidates
          .filter(
            (q) =>
              q.rank === c.rank &&
              Math.hypot(q.cx - c.cx, q.cy - c.cy) < c.height * 0.48,
          )
          .map((q) => q.pass),
      );
      c.error += 0.11 * (3 - Math.min(3, agrees.size));
    }
    // Choose a left-to-right arc of similarly sized indices. This excludes
    // printed artwork, inverted bottom corners, and lettering in the room.
    candidates.sort((a, b) => a.cx - b.cx);
    const paths = candidates.map((c) => ({ score: 1 - c.error, path: [c] }));
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      for (let j = 0; j < i; j++) {
        const prev = candidates[j],
          size = (prev.height + c.height) / 2,
          dx = c.cx - prev.cx,
          dy = c.cy - prev.cy;
        if (
          prev.suit === c.suit ||
          dx < size * 0.82 ||
          dx > size * 5.8 ||
          Math.abs(dy) > size * 2.9 ||
          c.height / prev.height < 0.63 ||
          c.height / prev.height > 1.6 ||
          c.angle - prev.angle > 0.42 ||
          prev.angle - c.angle > 0.95
        )
          continue;
        const slope = dy / dx,
          expected = -Math.tan((prev.angle + c.angle) / 2);
        if (Math.abs(slope - expected) > 1.05) continue;
        const last = paths[j].path.at(-2);
        if (
          last &&
          Math.abs(slope - (prev.cy - last.cy) / (prev.cx - last.cx)) > 0.9
        )
          continue;
        const score =
          paths[j].score + 1 - c.error - 0.13 * Math.abs(slope - expected);
        if (score > paths[i].score)
          paths[i] = { score, path: [...paths[j].path, c] };
      }
    }
    paths.sort((a, b) => b.score - a.score);
    return paths[0]?.path ?? [];
  }

  function recognize(photo) {
    const w = photo.width,
      h = photo.height,
      ctx = photo.getContext("2d");
    const data = ctx.getImageData(0, 0, w, h).data,
      mask = new Uint8Array(w * h);
    const levels = [];
    for (let i = 0; i < mask.length; i += 37)
      levels.push(Math.min(...data.subarray(i * 4, i * 4 + 3)));
    levels.sort((a, b) => a - b);
    const threshold = Math.min(
      210,
      Math.max(
        80,
        (levels[Math.floor(levels.length * 0.1)] +
          levels[Math.floor(levels.length * 0.93)]) /
          2,
      ),
    );
    for (let i = 0; i < mask.length; i++)
      mask[i] =
        Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) > threshold;
    const cards = [];
    for (const box of components(mask, w, h).sort(
      (a, b) =>
        (b.right - b.left) * (b.bottom - b.top) -
        (a.right - a.left) * (a.bottom - a.top),
    )) {
      if (
        cards.some(
          (card) =>
            box.left >= card.left &&
            box.right <= card.right &&
            box.top >= card.top &&
            box.bottom <= card.bottom,
        )
      )
        continue;
      if (box.area < Math.max(600, w * h * 0.002) || box.area > w * h * 0.92)
        continue;
      const width = box.right - box.left + 1,
        height = box.bottom - box.top + 1;
      if (
        height < width * 1.08 ||
        height > width * 2.2 ||
        box.area < width * height * 0.19
      )
        continue;
      const { tilt, fw, fh } = box;
      if (fw < 24 || fh / fw < 1.12 || fh / fw > 1.95) continue;
      const face = canvas(170, Math.round((170 * fh) / fw)),
        f = face.getContext("2d");
      f.translate(face.width / 2, face.height / 2);
      f.scale(170 / fw, 170 / fw);
      f.rotate(-tilt);
      f.drawImage(photo, -box.cx, -box.cy);
      cards.push({ ...box, rank: readCorner(face) });
    }
    const fan = recognizeFan(photo);
    if (
      fan.length >= 2 &&
      fan.length > cards.filter((c) => c.rank !== "?").length
    )
      return fan;
    cards.sort((a, b) => a.cy - b.cy);
    const rows = [];
    for (const card of cards) {
      let row = rows.find(
        (group) =>
          Math.abs(group[0].cy - card.cy) < (card.bottom - card.top) * 0.45,
      );
      if (!row) {
        row = [];
        rows.push(row);
      }
      row.push(card);
    }
    return rows.flatMap((row) => row.sort((a, b) => a.cx - b.cx));
  }
  function points(tokens) {
    if (!tokens.length) return null;
    let total = 0;
    for (const token of tokens) {
      if (token === "AR") total += 15;
      else if (token === "AB") total += 20;
      else if (ranks.includes(token) && token !== "A")
        total += Number(token) || 10;
      else return null;
    }
    return total;
  }
  return { recognize, points };
})();

function openCardScanner(input, stillCurrent) {
  const dialog = byId("scan-dialog"),
    video = byId("scan-video"),
    image = byId("scan-image");
  const file = byId("scan-file"),
    review = byId("scan-review"),
    cards = byId("scan-cards");
  const apply = byId("scan-apply"),
    capture = byId("scan-capture"),
    status = byId("scan-status");
  let stream = null,
    generation = 0;
  function stopCamera() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = capture.hidden = true;
  }
  function calculate() {
    const text = cards.value.toUpperCase().trim();
    const tokens = text ? text.split(/[\s,;]+/) : [];
    const points = ContinentalScanner.points(tokens);
    const expected = byId("scan-expected");
    if (
      expected.validity.badInput ||
      (expected.value !== "" && expected.valueAsNumber !== tokens.length)
    ) {
      apply.disabled = true;
      byId("scan-total").textContent = tr(
        `Review the card list. It contains ${tokens.length} cards. Correct the list or retake the photo.`,
        `Revisa la lista. Contiene ${tokens.length} cartas. Corrige la lista o toma otra foto.`,
      );
      return null;
    }
    apply.disabled = points === null;
    byId("scan-total").textContent =
      points === null
        ? tr(
            "Enter each rank, replacing any ? before using the score.",
            "Escribe cada valor y reemplaza los signos ? antes de usar los puntos.",
          )
        : tr(
            `${tokens.length} cards · ${points} points before doubling`,
            `${tokens.length} cartas · ${points} puntos antes de duplicar`,
          );
    return points;
  }
  function analyze(source, width, height) {
    if (!width || !height) throw Error();
    const scale = Math.min(1, 1500 / Math.max(width, height));
    image.width = Math.max(1, Math.round(width * scale));
    image.height = Math.max(1, Math.round(height * scale));
    const ctx = image.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, image.width, image.height);
    stopCamera();
    image.hidden = false;
    review.hidden = true;
    const found = ContinentalScanner.recognize(image);
    ctx.lineWidth = Math.max(2, image.width / 400);
    ctx.strokeStyle = "#088957";
    ctx.font =
      "bold " + Math.max(14, Math.round(image.width / 55)) + "px sans-serif";
    found.forEach((card, i) => {
      ctx.strokeRect(
        card.left,
        card.top,
        card.right - card.left,
        card.bottom - card.top,
      );
      ctx.fillStyle = "#073d2f";
      ctx.fillText(String(i + 1), card.left, Math.max(14, card.top - 3));
    });
    cards.value = found.map((card) => card.rank).join(" ");
    status.textContent = found.length
      ? tr(
          "Check the outlined cards against your hand.",
          "Compara las cartas marcadas con tu mano.",
        )
      : tr(
          "No cards detected. Show the rank and small suit on every card, move closer and retake the photo, or enter the ranks below.",
          "No se detectaron cartas. Muestra el valor y el palo de cada esquina, acércate y toma otra foto, o escribe los valores abajo.",
        );
    review.hidden = false;
    calculate();
  }
  function failed() {
    status.textContent = tr(
      "Could not read this picture. Try another photo in JPEG or PNG.",
      "No se pudo leer la imagen. Prueba otra foto en JPEG o PNG.",
    );
  }
  function reset() {
    generation++;
    stopCamera();
    image.hidden = review.hidden = true;
    cards.value = file.value = status.textContent = "";
  }
  byId("scan-expected").value = "";
  byId("scan-expected").oninput = calculate;
  reset();
  dialog.showModal();
  byId("scan-camera").onclick = async () => {
    reset();
    const current = generation;
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      if (!dialog.open || generation !== current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = media;
      video.srcObject = media;
      video.hidden = false;
      await video.play();
      if (dialog.open && generation === current) capture.hidden = false;
    } catch {
      if (generation === current) {
        stopCamera();
        status.textContent = tr(
          "Camera unavailable. Allow camera access in your browser or choose a photo.",
          "Cámara no disponible. Permite el acceso a la cámara en tu navegador o elige una foto.",
        );
      }
    }
  };
  capture.onclick = () => {
    try {
      analyze(video, video.videoWidth, video.videoHeight);
    } catch {
      failed();
    }
  };
  byId("scan-photo").onclick = () => {
    file.value = "";
    file.click();
  };
  file.onchange = async () => {
    const photo = file.files[0];
    if (!photo) return;
    reset();
    const current = generation,
      url = URL.createObjectURL(photo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (dialog.open && current === generation)
        analyze(img, img.naturalWidth, img.naturalHeight);
    } catch {
      if (current === generation) failed();
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  cards.oninput = calculate;
  apply.onclick = () => {
    if (!stillCurrent()) {
      status.textContent = tr(
        "The hand changed. Close Auto Count and scan the current hand.",
        "La mano cambió. Cierra el conteo y escanea la mano actual.",
      );
      apply.disabled = true;
      return;
    }
    const points = calculate();
    if (points === null) return;
    input.value = String(points);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    if (input.id.startsWith("point-")) updatePoints();
    dialog.close();
    input.focus();
  };
  byId("scan-close").onclick = () => dialog.close();
  dialog.onclose = reset;
}
