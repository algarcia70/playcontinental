"use strict";

// Locate separate light card faces, then read the rank in each upper-left corner.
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
      ctx.fillText(String(i + 1), card.left + 4, card.bottom - 4);
    });
    cards.value = found.map((card) => card.rank).join(" ");
    status.textContent = found.length
      ? tr(
          "Check the outlined cards against your hand.",
          "Compara las cartas marcadas con tu mano.",
        )
      : tr(
          "No cards detected. Separate the cards on a dark surface and retake the photo, or enter their ranks below.",
          "No se detectaron cartas. Sepáralas sobre un fondo oscuro y toma otra foto, o escribe los valores abajo.",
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
