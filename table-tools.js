"use strict";
function clockwise(table) {
  return table.order ?? table.names.map((_, i) => i);
}
function nextMatchOrder(table) {
  const order = clockwise(table);
  const shift =
    (table.rounds.length + (table.rounds.length < 8 ? 1 : 0)) % order.length;
  return order.slice(shift).concat(order.slice(0, shift));
}
function dealText(table, hand) {
  if (table.locked)
    return tr(
      "Room closed before all seats were filled.",
      "La sala cerró antes de que llegaran todos.",
    );
  if (table.names.length < (table.capacity ?? table.names.length))
    return tr(
      "Waiting for the table to fill.",
      "Esperando a los demás jugadores.",
    );
  if (hand >= 8) return tr("Match complete", "Partida terminada");
  const order = clockwise(table);
  const dealer = table.names[order[hand % order.length]];
  const first = table.names[order[(hand + 1) % order.length]];
  return tr(
    `Dealer · ${dealer}   |   Plays first · ${first}`,
    `Reparte · ${dealer}   |   Empieza · ${first}`,
  );
}
async function tableRequest(path, payload) {
  const response = await fetch(window.CONTINENTAL_SHARED_API + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
function seatingControls(prefix, table, save) {
  const node = byId(prefix + "-seating");
  const fingerprint = JSON.stringify([
    siteLanguage,
    table.names,
    clockwise(table),
    table.matchNumber,
    table.player,
    table.capacity,
  ]);
  if (node.dataset.state === fingerprint) return;
  node.dataset.state = fingerprint;
  node.replaceChildren();
  const order=clockwise(table);
  const editor=element("details");
  editor.className="seat-editor";
  editor.append(element("summary",tr("Change player order","Cambiar orden de jugadores")));
  editor.append(element("p",tr("Choose the first dealer, then the remaining players clockwise. Selecting a name swaps the two seats.","Elige quién reparte primero y luego los demás en sentido horario. Al elegir un nombre se intercambian los dos lugares.")));
  const form = element("form");
  const selects = order.map((seat, i) => {
    const label = element(
      "label",
      i === 0
        ? tr("First dealer", "Reparte primero")
        : tr(`Seat ${i + 1} clockwise`, `Lugar ${i + 1} en sentido horario`),
    );
    const select = element("select");
    table.names.forEach((name, index) =>
      select.add(new Option(name, String(index))),
    );
    select.value = String(seat);
    label.append(select);
    form.append(label);
    return select;
  });
  let draft = order.slice();
  selects.forEach(
    (select, position) =>
      (select.onchange = () => {
        const other = draft.indexOf(Number(select.value));
        [draft[position], draft[other]] = [draft[other], draft[position]];
        selects.forEach((s, i) => (s.value = String(draft[i])));
      }),
  );
  const button = element("button", tr("Save seating order", "Guardar orden"));
  button.className = "secondary";
  const note = element("span");
  note.setAttribute("role", "status");
  form.append(button, note);
  editor.append(form);
  node.append(editor);
  form.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      const wasOpen=editor.open;
      await save(draft,order);
      const refreshed=node.querySelector("details");
      if(refreshed)refreshed.open=wasOpen;
      const current = node.querySelector("[role=status]");
      if (current) current.textContent = tr("Order saved.", "Orden guardado.");
    } catch {
      note.textContent = tr(
        "Could not save the order. Try again.",
        "No se pudo guardar el orden. Inténtalo de nuevo.",
      );
    } finally {
      button.disabled = false;
    }
  };
}
function monitorButton(prefix, getCode, tableId) {
  const button = byId(prefix + "-display"),
    box = byId(prefix + "-link");
  if (box.dataset.table !== tableId) {
    box.replaceChildren();
    box.dataset.table = tableId;
  }
  button.onclick = async () => {
    button.disabled = true;
    try {
      const code = await getCode();
      if (box.dataset.table !== tableId) return;
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set("watch", code);
      const title = element(
        "p",
        tr(
          "On the other device, open Manual game tools → Scorecard monitor and enter this code.",
          "En el otro dispositivo, abre Herramientas de mesa → Monitor del marcador e introduce este código.",
        ),
      );
      const output = element("strong", code);
      output.className = "monitor-code";
      const link = element("a", tr("Open monitor", "Abrir monitor"));
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener";
      const copy = element(
        "button",
        tr("Copy monitor link", "Copiar enlace del monitor"),
      );
      copy.type = "button";
      copy.className = "secondary";
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(url.href);
          copy.textContent = tr("Copied", "Copiado");
        } catch {
          link.focus();
        }
      };
      box.replaceChildren(title, output, link, copy);
    } catch {
      box.textContent = tr(
        "Could not connect the monitor. Try again.",
        "No se pudo conectar el monitor. Inténtalo de nuevo.",
      );
    } finally {
      button.disabled = false;
    }
  };
}
function renderSharedTable(table, save, code) {
  seatingControls("shared", table, save);
  monitorButton("shared", code, table.code);
}
let lastPublished = "",
  retryDisplay;
async function publishSingle(table) {
  const key = table.displayKey,
    revision = table.displayRevision;
  const data = await tableRequest("/display", {
    key,
    revision,
    snapshot: {
      names: table.names,
      order: clockwise(table),
      rounds: table.rounds,
    },
  });
  if (match?.displayKey === key && match.displayRevision === revision)
    lastPublished = key + revision;
  return data.code;
}
function syncSingle() {
  clearTimeout(retryDisplay);
  if (
    !match?.displayKey ||
    document.documentElement.dataset.page !== "single" ||
    lastPublished === match.displayKey + match.displayRevision
  )
    return;
  const target = match;
  publishSingle(target).catch(() => {
    if (match === target) retryDisplay = setTimeout(syncSingle, 5000);
  });
}
function renderSingleTable(table) {
  seatingControls("single", table, (order) => {
    const draft = byId("entry").hidden ? undefined : {
        points: match.names.map((_,i)=>byId("point-"+i).value),
        winner: handWinner, doubleWin, transcript: byId("dictation").value
      };
      if (!persist({ ...match, order })) throw Error();
    render(draft);
  });
  monitorButton(
    "single",
    async () => {
      if (!match.displayKey) {
        const key = Array.from(
          crypto.getRandomValues(new Uint8Array(32)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        if (!persist({ ...match, displayKey: key })) throw Error();
      }
      return publishSingle(match);
    },
    table.displayKey ?? table.names.join("/"),
  );
}
window.addEventListener("continental-saved", syncSingle);
window.addEventListener("DOMContentLoaded", () => {
  if (document.documentElement.dataset.page === "single") {
    syncSingle();
    return;
  }
  if (document.documentElement.dataset.page !== "watch") return;
  const form = byId("monitor-connect"),
    input = byId("monitor-id"),
    status = byId("monitor-status");
  input.value = (new URL(location.href).searchParams.get("watch") || "")
    .trim()
    .toUpperCase();
  const scorecard = byId("monitor-table");
  function fitPlayerNames() {
    const headers = Array.from(scorecard.querySelectorAll("thead th:not(:first-child)"));
    for (const cell of headers) {
      const name = cell.firstElementChild;
      if (!name) continue;
      name.classList.remove("upright-column");
      name.style.fontSize = "";
      const style = getComputedStyle(cell);
      const available = cell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const size = parseFloat(style.fontSize);
      const width = name.offsetWidth;
      if (width <= available || available <= 0) continue;
      const fitted = Math.floor(size * available / width);
      if (fitted >= 12) name.style.fontSize = fitted + "px";
      else name.classList.add("upright-column");
    }
  }
  const screen = byId("monitor-screen");
  const toggle = byId("monitor-fullscreen");
  const power = byId("monitor-power");
  let presenting = false;
  let lock = null;
  let requesting = false;
  function showPower() {
    power.textContent = !presenting ? "" : lock && !lock.released
      ? tr("Screen stays awake", "Pantalla activa")
      : tr("Device may sleep", "El dispositivo puede suspenderse");
  }
  async function keepAwake() {
    if (!presenting || document.hidden || requesting || lock || !navigator.wakeLock) return;
    requesting = true;
    try {
      const acquired = await navigator.wakeLock.request("screen");
      if (!presenting || document.hidden) { await acquired.release(); return; }
      lock = acquired;
      acquired.addEventListener("release", () => {
        if (lock === acquired) lock = null;
        showPower();
      });
    } catch { /* Device power policy can decline the request. */ }
    finally { requesting = false; showPower(); }
  }
  function fitHeight() {
    if (!presenting) return;
    const space = scorecard.parentElement;
    const scale = Math.min(1, space.clientHeight / Math.max(1, scorecard.offsetHeight));
    scorecard.style.transform = "scale(" + scale + ")";
  }
  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement;
  }
  function setPresentation(active) {
    presenting = active;
    screen.classList.toggle("presenting", active);
    document.documentElement.classList.toggle("monitor-presenting", active);
    toggle.textContent = active ? tr("Exit full screen", "Salir de pantalla completa") : tr("Full screen", "Pantalla completa");
    toggle.setAttribute("aria-pressed", String(active));
    if (active) keepAwake();
    else {
      const previous = lock;
      lock = null;
      previous?.release().catch(() => {});
      scorecard.style.transform = "";
    }
    showPower();
    fitPlayerNames();
    fitHeight();
  }
  toggle.onclick = async () => {
    if (presenting) {
      if (fullscreenElement()) await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
      setPresentation(false);
    } else {
      const request = screen.requestFullscreen || screen.webkitRequestFullscreen;
      setPresentation(true);
      try { if (request) await request.call(screen); } catch { /* Keep the fitted view inside the browser. */ }
    }
  };
  function fullscreenChanged() {
    if (presenting && !fullscreenElement()) setPresentation(false);
  }
  document.addEventListener("fullscreenchange", fullscreenChanged);
  document.addEventListener("webkitfullscreenchange", fullscreenChanged);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) keepAwake(); });
  window.addEventListener("pagehide", () => { if (presenting) setPresentation(false); });
  new ResizeObserver(fitHeight).observe(scorecard);
  let monitorWidth = 0;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width !== monitorWidth) {
      monitorWidth = entry.contentRect.width;
      fitPlayerNames();
    }
    fitHeight();
  }).observe(scorecard.parentElement);
  let table = null;
  function paint() {
    if (!table) return;
    const hand = table.rounds.length;
    byId("monitor-board").hidden = false;
    if (hand < 8) showHandTitle(byId("monitor-hand"), hand);
    else
      byId("monitor-hand").textContent = tr(
        "Final scorecard",
        "Marcador final",
      );
    byId("monitor-turn").textContent = dealText(table, hand);
    renderScorecard(table, scorecard, byId("monitor-result"));
    for (const cell of scorecard.querySelectorAll("thead th:not(:first-child)")) {
      cell.replaceChildren(element("span", cell.textContent));
    }
    for (const cell of scorecard.querySelectorAll("td")) {
      cell.style.setProperty("--digits", Math.max(1, cell.textContent.length));
    }
    fitPlayerNames();
    fitHeight();
  }
  window.addEventListener("continental-language", paint);
  form.onsubmit = (e) => {
    e.preventDefault();
    location.assign(
      "?watch=" + encodeURIComponent(input.value.trim().toUpperCase()),
    );
  };
  const code = input.value;
  if (!code) return;
  async function refresh() {
    try {
      const latest = await tableRequest("/watch", { code });
      const changed = JSON.stringify(latest) !== JSON.stringify(table);
      table = latest;
      form.hidden = true;
      status.textContent = "";
      if (changed) paint();
    } catch (e) {
      status.textContent =
        e.message === "404"
          ? tr(
              "Monitor code not found or expired.",
              "Código de monitor vencido o no encontrado.",
            )
          : tr(
              "Waiting for connection. Retrying…",
              "Esperando conexión. Reintentando…",
            );
      if (e.message === "404") {
        if (presenting) {
          if (fullscreenElement()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
          setPresentation(false);
        }
        table = null;
        byId("monitor-board").hidden = true;
        form.hidden = false;
        return;
      }
    }
    setTimeout(refresh, 4000);
  }
  refresh();
});
