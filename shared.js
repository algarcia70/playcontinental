"use strict";

(() => {
  const base = window.CONTINENTAL_SHARED_API;
  if (!base || document.documentElement.dataset.page!=="shared") return;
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
  const countdown = byId("shared-countdown");
  const discard = byId("shared-discard");
  const rematch = byId("shared-rematch");
  const copy = byId("shared-copy");
  let session;
  let room;
  let presentedHand = "";
  let localDeadline = null;
  let countdownTimer;
  let active = false;
  let freshSetup = false;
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
      full: ["All seats in this match are taken.", "Todos los lugares están ocupados."],
      duplicate: ["Choose a different player name.", "Elige otro nombre de jugador."],
      code: ["Enter the 4-digit match code.", "Escribe el código de 4 dígitos."],
      locked: ["The 90-second join window ended. Discard this room and start a new one.", "Terminó el plazo de 90 segundos. Descarta esta sala y crea otra."],
      rematch: ["The match has changed. Check the shared scorecard.", "La partida cambió. Revisa el marcador compartido."],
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
    byId("shared-scan").hidden = !enterPoints;
    const double = kind.value === "double";
    win.textContent = enterPoints ? "□" : double ? "✓✓" : "✓";
    win.dataset.win = enterPoints ? "" : kind.value;
    win.setAttribute("aria-label", enterPoints ? tr("Mark single win", "Marcar victoria simple")
      : double ? tr("Double Win. Clear winner mark", "Victoria doble. Quitar la marca")
      : tr("Win. Mark double win", "Victoria simple. Marcar victoria doble"));
    const result = byId("shared-zero");
    result.hidden = enterPoints;
    result.textContent = double
      ? tr("Double Win · 0 points", "Victoria doble · 0 puntos")
      : tr("Win · 0 points", "Victoria simple · 0 puntos");
  }

  function isLocked() {
    return room && room.names.length < (room.capacity ?? 3) && localDeadline !== null && Date.now() >= localDeadline;
  }

  function updateJoinTimer() {
    clearTimeout(countdownTimer);
    if (!active || !room) return;
    const capacity = room.capacity ?? 3;
    const seconds = Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000));
    const full = room.names.length === capacity;
    const locked = isLocked();
    countdown.hidden = false;
    discard.hidden = !locked;
    rematch.hidden = locked;
    copy.disabled = locked || room.names.length === (room.capacity ?? 3);
    const clock = byId("join-clock");
    const progress = byId("join-progress");
    clock.textContent = seconds > 0 ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : "";
    progress.textContent = tr(`${room.names.length} of ${capacity} joined`, `${room.names.length} de ${capacity} se unieron`);
    if (full) {
      clock.textContent = tr("Table ready", "Mesa lista");
      return;
    }
    if (localDeadline === null) return;
    if (locked) {
      clock.textContent = "0:00";
      progress.textContent += " · " + message("locked");
      form.hidden = true;
      return;
    }
    progress.textContent += tr(" · Time to join", " · Tiempo para unirse");
    countdownTimer = setTimeout(updateJoinTimer, 250);
  }

  function showRoom() {
    updateSizeField();
    byId("shared-start").hidden = active;
    byId("shared-room").hidden = !active;
    if (!active && !freshSetup) return;
    byId("setup").hidden = byId("entry").hidden = byId("board").hidden = true;
    if (!room) return;
    byId("shared-room-code").textContent = room.code;
    byId("shared-players").replaceChildren(...clockwise(room).map(index => {
      const name=room.names[index];
      const you = index === room.player ? tr(" (you)", " (tú)") : "";
      const progress = room.submitted[index] ? tr(" — submitted", " — enviado") : "";
      return element("li", name + you + progress);
    }));
    renderSharedTable(room, async (order,previous)=>{
      const current=session;
      const data=await request("/seating",{...current,order,previous,matchNumber:room.matchNumber??1});
      if(active && current===session)receive(data);
    },async()=> (await request("/monitor-link",session)).code);
    const hand = room.rounds.length;
    const completed = hand === handNames().length;
    const playing = !completed && !isLocked();
    updateJoinTimer();
    const roomReady = room.names.length === (room.capacity ?? 3);
    form.hidden = !playing;
    if (playing) {
      showHandTitle(byId("shared-hand"), hand);
      byId("shared-turn").textContent=dealText(room,hand);
      const handKey = `${room.matchNumber ?? 1}:${hand}`;
      if (presentedHand !== handKey) {
        presentedHand = handKey;
        kind.value = room.mine?.kind ?? "points";
        score.value = room.mine?.kind === "points" ? room.mine.points : "";
      }
      configureInput();
      lobby.textContent = roomReady ? "" : tr(
        `The hand advances after all ${room.capacity ?? 3} players save their scores.`,
        `La mano avanza cuando los ${room.capacity ?? 3} jugadores guarden sus puntos.`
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
    if (!room || room.code !== data.code) {
      localDeadline = null;
    }
    if (data.joinUntil && Number.isFinite(data.serverNow)) {
      const inferred = Date.now() + data.joinUntil - data.serverNow;
      localDeadline = localDeadline === null ? inferred : Math.min(localDeadline, inferred);
    }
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
    clearTimeout(countdownTimer);
    active = false;
    room = null;
    presentedHand = "";
    localDeadline = null;
    if (forget) {
      session = null;
      try { localStorage.removeItem(sessionKey); } catch {}
    }
    render();
    showRoom();
    statusNode.textContent = "";
  }

  const updateSizeField = () => { byId("shared-size-field").hidden = Boolean(byId("shared-code").value.trim()); };
  byId("shared-code").addEventListener("input", updateSizeField);
  updateSizeField();
  connect.onsubmit = async event => {
    event.preventDefault();
    const button = connect.querySelector("button");
    button.disabled = true;
    const code = byId("shared-code").value.trim().toUpperCase();
    const name = playerName(byId("shared-name").value);
    const key = code && session?.code === code ? session.key : makeKey();
    try {
      const data = await request(code ? "/join" : "/create", { name, code, key, capacity: Number(byId("shared-size").value) });
      session = { code: data.code, key };
      window.trackContinental?.(code?'room_joined':'room_created');
      try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch {}
      const url = new URL(location.href);
      url.searchParams.delete("join");
      url.searchParams.set("tools","shared");
      history.replaceState(null, "", url);
      active = true;
      freshSetup = false;
      receive(data);
      byId("shared-room-code").scrollIntoView({ block: "center" });
      timer = setTimeout(poll, 4000);
    } catch (error) {
      statusNode.textContent = message(error.message);
    } finally {
      button.disabled = false;
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submitting || !active || !room || form.hidden || isLocked()) return;
    const current = session;
    const hand = room.rounds.length;
    submitting = submitButton.disabled = true;
    scoreStatus.textContent = tr("Saving…", "Guardando…");
    try {
      const data = await request("/submit", { ...current, hand, matchNumber: room.matchNumber ?? 1, kind: kind.value, points: kind.value === "points" ? score.valueAsNumber : 0 });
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

  byId("shared-scan").onclick = () => {
    const current = session;
    const hand = presentedHand;
    openCardScanner(score, () => active && session === current && hand === presentedHand && !form.hidden && !score.disabled);
  };
  win.onclick = () => {
    kind.value = kind.value === "points" ? "single" : kind.value === "single" ? "double" : "points";
    configureInput();
  };
  copy.onclick = async () => {
    if (!room || isLocked()) return;
    const url = new URL("/", location.origin);
    url.searchParams.set("join", room.code);
    try {
      await navigator.clipboard.writeText(url.href);
      statusNode.textContent = tr("Invite link copied.", "Se copió el enlace de invitación.");
    } catch {
      statusNode.textContent = tr(`Share the match code ${room.code}.`, `Comparte el código ${room.code}.`);
    }
  };
  discard.onclick = async () => {
    if (!active || !isLocked() || discard.disabled) return;
    const current = session;
    discard.disabled = true;
    try {
      const data = await request("/state", current);
      if (session !== current || !active) return;
      receive(data);
      if (data.names.length === (data.capacity ?? 3) || !isLocked()) return;
      byId("shared-name").value = data.names[data.player];
      byId("shared-code").value = "";
      leave(true);
      byId("shared-name").focus();
    } catch (error) {
      if (session === current && active) statusNode.textContent = message(error.message);
    } finally {
      discard.disabled = false;
    }
  };
  byId("shared-new-players").onclick = () => {
    if (!active || !room) return;
    if (!confirm(tr("Leave this room and set up a match with new players?", "¿Salir de esta sala y preparar una partida con jugadores nuevos?"))) return;
    freshSetup = true;
    leave(true);
    connect.reset();
    updateSizeField();
    byId("shared-code").value = "";
    byId("shared-name").value = "";
    byId("shared-players").replaceChildren();
    statusNode.textContent = tr("Enter your name and leave the code blank to create a fresh room.", "Escribe tu nombre y deja el código vacío para crear una sala nueva.");
    byId("shared-name").focus();
  };
  rematch.onclick = async () => {
    if (!active || !room || rematch.disabled || isLocked()) return;
    const current = session;
    const endEarly = room.rounds.length < handNames().length;
    if (endEarly && !confirm(tr("End this match for everyone? Scores will be cleared and the same players will start again at the first hand.", "¿Terminar esta partida para todos? Se borrarán los puntos y los mismos jugadores empezarán de nuevo en la primera mano."))) return;
    rematch.disabled = true;
    try {
      const data = await request("/rematch", { ...current, endEarly, matchNumber: room.matchNumber ?? 1 });
      if (session === current && active) receive(data);
    } catch (error) {
      if (session === current && active) statusNode.textContent = message(error.message);
    } finally {
      rematch.disabled = false;
    }
  };
  byId("shared-leave").onclick = () => {
    byId("shared-code").value = room?.code ?? "";
    byId("shared-name").value = room?.names[room.player] ?? "";
    leave(false);
    location.assign("?tools=single");
  };
  window.addEventListener("continental-language", showRoom);
  panel.hidden = false;
  if (session && (!invite || invite.toUpperCase() === session.code)) {
    active = true;
    void poll();
  }
})();
