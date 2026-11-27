"use strict";

(() => {
  const base = window.CONTINENTAL_SHARED_API;
  if (!base) return;
  const sessionKey = "continental-shared-session";
  const panel = byId("shared");
  const connect = byId("shared-connect");
  const form = byId("shared-submit");
  const kind = byId("shared-kind");
  const win = byId("shared-win");
  const score = byId("shared-score");
  const statusNode = byId("shared-status");
  const submitButton = byId("shared-send");
  const lobby = byId("shared-lobby");
  const scoreStatus = byId("shared-save-status");
  let session;
  let room;
  let presentedHand = -1;
  let active = false;
  let submitting = false;
  let timer;
  const invite = new URL(location.href).searchParams.get("join");
  if (invite) byId("shared-code").value = invite;
  try { session = JSON.parse(localStorage.getItem(sessionKey)); } catch {}

  function makeKey() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function message(code) {
    const messages = {
      missing: ["This match was not found or expired.", "No se encontró la partida o ya venció."],
      full: ["This match already has three players.", "La partida ya tiene tres jugadores."],
      duplicate: ["Choose a different player name.", "Elige otro nombre de jugador."],
      code: ["Enter the 8-character match code.", "Escribe el código de 8 caracteres."],
      name: ["Enter a name of 1 to 40 characters.", "Escribe un nombre de entre 1 y 40 caracteres."],
      moved: ["The hand already advanced. Check the new combination.", "La mano ya avanzó. Revisa la nueva combinación."],
      auth: ["This browser is no longer signed into this match.", "Este navegador ya no está conectado a la partida."],
      score: ["Enter a whole number between 0 and 9999.", "Escribe un número entero entre 0 y 9999."]
    };
    return tr(...(messages[code] ?? ["Could not reach the match. Try again.", "No se pudo conectar a la partida. Intenta de nuevo."]));
  }

  async function request(path, payload) {
    const response = await fetch(base + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(12000)
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }

  function configureInput() {
    const enterPoints = kind.value === "points";
    byId("shared-entry").hidden = !enterPoints;
    score.disabled = !enterPoints;
    const double = kind.value === "double";
    win.textContent = enterPoints ? "□" : double ? "✓✓" : "✓";
    win.dataset.win = enterPoints ? "" : kind.value;
    win.setAttribute("aria-label", enterPoints ? tr("Mark single win", "Marcar victoria simple")
      : double ? tr("Double Win. Clear winner mark", "Victoria doble. Quitar la marca")
      : tr("Single Win. Mark double win", "Victoria simple. Marcar victoria doble"));
    const result = byId("shared-zero");
    result.hidden = enterPoints;
    result.textContent = double
      ? tr("Double Win · 0 points", "Victoria doble · 0 puntos")
      : tr("Single Win · 0 points", "Victoria simple · 0 puntos");
  }

  function showRoom() {
    byId("shared-start").hidden = active;
    byId("shared-room").hidden = !active;
    if (!active || !room) return;
    byId("setup").hidden = byId("entry").hidden = byId("board").hidden = true;
    byId("shared-room-code").textContent = room.code;
    byId("shared-players").replaceChildren(...room.names.map((name, index) => {
      const you = index === room.player ? tr(" (you)", " (tú)") : "";
      const progress = room.submitted[index] ? tr(" — submitted", " — enviado") : "";
      return element("li", name + you + progress);
    }));
    const hand = room.rounds.length;
    const playing = hand < handNames().length;
    const roomReady = room.names.length === 3;
    form.hidden = !playing;
    if (playing) {
      byId("shared-hand").textContent = handNames()[hand];
      if (presentedHand !== hand) {
        presentedHand = hand;
        kind.value = room.mine?.kind ?? "points";
        score.value = room.mine?.kind === "points" ? room.mine.points : "";
      }
      configureInput();
      lobby.textContent = roomReady ? "" : tr(
        `${room.names.length} of 3 players joined. The hand advances after all three save their scores.`,
        `Se unieron ${room.names.length} de 3 jugadores. La mano avanza cuando los tres guarden sus puntos.`
      );
      submitButton.disabled = submitting;
      submitButton.textContent = room.mine
        ? tr("Update my score", "Actualizar mis puntos") : tr("Save my score", "Guardar mis puntos");
    }
    renderScorecard(room, byId("shared-table"), byId("shared-result"));
    statusNode.textContent = "";
    if (room.dispute) {
      scoreStatus.textContent = tr("Exactly one player must claim the win. Correct your submission to continue.",
        "Solo un jugador debe marcar que ganó. Corrige tu resultado para continuar.");
    } else if (room.mine) {
      scoreStatus.textContent = tr("Score saved. Waiting for the other players.", "Puntos guardados. Esperando a los demás.");
    } else {
      scoreStatus.textContent = "";
    }
  }

  function receive(data) {
    if (room && room.code === data.code && data.version < room.version) return;
    if (!room || room.code !== data.code || room.version !== data.version) {
      room = data;
      showRoom();
    }
  }

  async function poll() {
    const current = session;
    if (!active || !current) return;
    if (document.hidden || submitting) {
      timer = setTimeout(poll, 4000);
      return;
    }
    try {
      const data = await request("/state", current);
      if (session === current && active) receive(data);
    } catch (error) {
      if (session !== current || !active) return;
      if (["auth", "missing"].includes(error.message)) {
        leave(true);
        statusNode.textContent = message(error.message);
        return;
      }
      statusNode.textContent = message(error.message);
      // The next successful poll redraws the room even when its data has not changed.
      if (room) room.version = -1;
    }
    if (active && session === current) timer = setTimeout(poll, 4000);
  }

  function leave(forget) {
    clearTimeout(timer);
    active = false;
    room = null;
    presentedHand = -1;
    if (forget) {
      session = null;
      try { localStorage.removeItem(sessionKey); } catch {}
    }
    render();
    showRoom();
    statusNode.textContent = "";
  }

  connect.onsubmit = async event => {
    event.preventDefault();
    const button = connect.querySelector("button");
    button.disabled = true;
    const code = byId("shared-code").value.trim().toUpperCase();
    const name = playerName(byId("shared-name").value);
    const key = code && session?.code === code ? session.key : makeKey();
    try {
      const data = await request(code ? "/join" : "/create", { name, code, key });
      session = { code: data.code, key };
      try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch {}
      const url = new URL(location.href);
      url.searchParams.delete("join");
      history.replaceState(null, "", url);
      active = true;
      receive(data);
      timer = setTimeout(poll, 4000);
    } catch (error) {
      statusNode.textContent = message(error.message);
    } finally {
      button.disabled = false;
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submitting || !active || !room || form.hidden) return;
    const current = session;
    const hand = room.rounds.length;
    submitting = submitButton.disabled = true;
    scoreStatus.textContent = tr("Saving…", "Guardando…");
    try {
      const data = await request("/submit", { ...current, hand, kind: kind.value, points: kind.value === "points" ? score.valueAsNumber : 0 });
      if (session === current && active) {
        receive(data);
        if (data.rounds.length > hand && !form.hidden) {
          scoreStatus.textContent = tr("Score saved. The next hand is ready.", "Puntos guardados. La próxima mano está lista.");
        }
      }
    } catch (error) {
      if (session === current && active) scoreStatus.textContent = message(error.message);
    } finally {
      submitting = false;
      submitButton.disabled = !active;
    }
  };

  win.onclick = () => {
    kind.value = kind.value === "points" ? "single" : kind.value === "single" ? "double" : "points";
    configureInput();
  };
  byId("shared-copy").onclick = async () => {
    const url = new URL("/", location.origin);
    url.searchParams.set("join", room.code);
    try {
      await navigator.clipboard.writeText(url.href);
      statusNode.textContent = tr("Invite link copied.", "Se copió el enlace de invitación.");
    } catch {
      statusNode.textContent = tr(`Share the match code ${room.code}.`, `Comparte el código ${room.code}.`);
    }
  };
  byId("shared-leave").onclick = () => {
    byId("shared-code").value = room?.code ?? "";
    byId("shared-name").value = room?.names[room.player] ?? "";
    leave(false);
  };
  window.addEventListener("continental-language", showRoom);
  panel.hidden = false;
  if (session && (!invite || invite.toUpperCase() === session.code)) {
    active = true;
    void poll();
  }
})();
