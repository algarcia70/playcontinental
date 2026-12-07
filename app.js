"use strict";

const combinations = {
  en: [
    ["2 Three of a kind"], ["1 Straight", "1 Three of a kind"], ["2 Straights"], ["3 Three of a kind"],
    ["1 Straight", "2 Three of a kind"], ["2 Straights", "1 Three of a kind"], ["3 Straights"], ["4 Three of a kind"]
  ],
  es: [
    ["2 tríos"], ["1 escalera", "1 trío"], ["2 escaleras"], ["3 tríos"],
    ["1 escalera", "2 tríos"], ["2 escaleras", "1 trío"], ["3 escaleras"], ["4 tríos"]
  ]
};
const languageKey = "continental-language";
let siteLanguage = "en";
try {
  if (localStorage.getItem(languageKey) === "es") siteLanguage = "es";
} catch {
  // The page can still switch languages when storage is unavailable.
}
const tr = (english, spanish) => siteLanguage === "es" ? spanish : english;
const handNames = () => combinations[siteLanguage].map(lines => lines.join(tr(" and ", " y ")));
const storageKey = "continental-scorecard-v1";
const maxPoints = 9999;
const byId = id => document.getElementById(id);
const normalize = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
const status = message => { byId("status").textContent = message; };
const counted = (round, player) => round.points[player] * (round.doublette ? 2 : 1);
const validPoints = value => Number.isInteger(value) && value >= 0 && value <= maxPoints;
function playerName(value) {
  return value.trim().replace(/^(?:and|y)\s+/i, "").replace(/(?:\.{2,}|…)$/, "").trim()
    .replace(/\p{L}/u, first => first.toLocaleUpperCase());
}

let match = null;
let editing = null;
let handWinner = null;
let doubleWin = false;
try {
  match = JSON.parse(localStorage.getItem(storageKey));
  if (match) {
    const names = match.names.map(playerName);
    if (names.every(Boolean) && new Set(names.map(normalize)).size === names.length) match.names = names;
  }
} catch {
  status(tr("This browser could not load the saved match.", "No se pudo abrir la partida guardada en este navegador."));
}

function persist(next) {
  try {
    if(next?.displayKey) next={...next,displayRevision:Math.max(Date.now(),(next.displayRevision||0)+1)};
    localStorage.setItem(storageKey, JSON.stringify(next));
    match = next;
    window.dispatchEvent(new Event("continental-saved"));
    return true;
  } catch {
    status(tr("This browser could not save the match. Your entries are still on screen.", "No se pudo guardar la partida. Los datos que ingresaste siguen en pantalla."));
    return false;
  }
}

const smallNumbers = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split(" ");
const tens = "treinta cuarenta cincuenta sesenta setenta ochenta noventa".split(" ");
const hundreds = "doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos".split(" ");

function spanishNumber(value) {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === "mil") return 1000;
  const thousands = value.match(/^(?:(un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve) )?mil(?: (.+))?$/);
  if (thousands) return 1000 * (smallNumbers.indexOf(thousands[1]) > 0 ? smallNumbers.indexOf(thousands[1]) : 1) + (thousands[2] ? underThousand(thousands[2]) : 0);
  return underThousand(value);
}

function underThousand(value) {
  if (value === "cien") return 100;
  const words = value.split(" ");
  const hundred = words[0] === "ciento" ? 100 : (hundreds.indexOf(words[0]) + 2) * 100;
  const hasHundred = words[0] === "ciento" || hundreds.includes(words[0]);
  if (hasHundred) words.shift();
  const rest = words.join(" ");
  const small = smallNumbers.indexOf(rest === "un" ? "uno" : rest);
  if (small >= 0) return (hasHundred ? hundred : 0) + small;
  if (!rest && hasHundred) return hundred;
  const ten = tens.indexOf(words[0]);
  const unit = smallNumbers.indexOf(words[2] === "un" ? "uno" : words[2]);
  if (ten >= 0 && (words.length === 1 || (words.length === 3 && words[1] === "y" && unit > 0 && unit < 10))) {
    return (hasHundred ? hundred : 0) + (ten + 3) * 10 + (words.length === 1 ? 0 : unit);
  }
  return NaN;
}

function englishNumber(value) {
  if (/^\d+$/.test(value)) return Number(value);
  const small = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
  const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  const readSmall = words => {
    const simple = small.indexOf(words);
    if (simple >= 0) return simple;
    const [ten, one, extra] = words.split(" ");
    const tenIndex = tens.indexOf(ten);
    const oneIndex = one ? small.indexOf(one) : 0;
    return tenIndex >= 0 && oneIndex >= 0 && oneIndex < 10 && !extra ? (tenIndex + 2) * 10 + oneIndex : NaN;
  };
  const words = value.replaceAll("-", " ").replace(/\band\s+/g, "");
  const large = words.match(/^(a|one|two|three|four|five|six|seven|eight|nine) (hundred|thousand)(?: (.+))?$/);
  if (!large) return readSmall(words);
  const base = (large[1] === "a" ? 1 : small.indexOf(large[1])) * (large[2] === "hundred" ? 100 : 1000);
  if (!large[3]) return base;
  const remainder = large[2] === "hundred" ? readSmall(large[3]) : englishNumber(large[3]);
  return remainder < (large[2] === "hundred" ? 100 : 1000) ? base + remainder : NaN;
}

function parseScores(transcript, names) {
  const roster = names.map(normalize);
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = roster.slice().sort((a, b) => b.length - a.length).map(escape).join("|");
  const spoken = normalize(transcript);
  const hits = [...spoken.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "gu"))];
  const first = hits[0];
  if (!first || spoken.slice(0, first.index).trim()) throw Error(tr("Start with a player’s name. Say each name followed by their points or “won”.", "Empieza con el nombre de un jugador. Di cada nombre seguido de sus puntos o de «ganó»."));
  const points = Array(names.length).fill(null);
  let winner = null;
  let doublette = false;
  hits.forEach((hit, index) => {
    const player = roster.indexOf(hit[0]);
    if (points[player] !== null) throw Error(tr(`${names[player]} was called twice.`, `Se dictó dos veces el nombre de ${names[player]}.`));
    const words = spoken.slice(hit.index + hit[0].length, hits[index + 1]?.index)
      .replace(/[\s,]+(?:y|and)[\s,]*$/, "").replace(/^[\s:,.!?;–—]+|[\s:,.!?;–—]+$/g, "");
    if (/^(gano|ganador|won(?: the (?:hand|game))?|one the (?:hand|game))(?: (?:con |with (?:a )?)?(doublette|doblete|doble|double)| (?:a )?double win)?$/.test(words)) {
      if (winner !== null) throw Error(tr("Call exactly one hand winner.", "Indica un solo ganador de la mano."));
      winner = player;
      doublette = /(?:doublette|doblete|doble|double(?: win)?)$/.test(words);
      points[player] = 0;
      return;
    }
    const number = words.replace(/^(?:got|scored|tuvo) /, "").replace(/ (puntos?|points?)$/, "");
    const spanish = spanishNumber(number);
    const point = validPoints(spanish) ? spanish : englishNumber(number);
    if (!validPoints(point)) throw Error(tr(`Check the points for ${names[player]}.`, `Revisa los puntos de ${names[player]}.`));
    points[player] = point;
  });
  const missing = names.filter((_, index) => points[index] === null);
  if (missing.length) throw Error(tr(`Missing scores for ${missing.join(", ")}.`, `Faltan los puntos de ${missing.join(", ")}.`));
  if (winner === null) throw Error(tr("Say who won. For example, “Al won”.", "Di quién ganó. Por ejemplo, «Al ganó»."));
  return { points, winner, doublette };
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

// Left-to-right order in the card-face image.
const deckFaces = "AS QH KC 7S 7H 7C 9S 9H 9C 3S 3H 3C 8S 8H 8C 4H 5H 6H 6S 2D 3D 4D 5D".split(" ");
const trios = [7, 9, 3, 8].map(rank => ["S", "H", "C"].map(suit => rank + suit));
const runs = [
  ["4H", "5H", "6H", "7H"],
  ["6S", "7S", "8S", "9S"],
  ["2D", "3D", "4D", "5D"]
];
const handExamples = [
  [trios[0], trios[1]], [runs[0], trios[1]], [runs[0], runs[1]],
  trios.slice(0, 3), [runs[0], trios[1], trios[2]], [runs[0], runs[1], trios[2]],
  runs, trios
];

function cardFace(code) {
  const face = element("span");
  face.className = "deck-face";
  face.dataset.card = code;
  face.style.backgroundSize = (deckFaces.length * 100) + "% 100%";
  face.style.backgroundPosition = (deckFaces.indexOf(code) / (deckFaces.length - 1) * 100) + "% 0";
  const suit = code.slice(-1);
  const corner = element("span", code.slice(0, -1));
  corner.className = "card-index";
  corner.append(element("small", { S: "♠", H: "♥", C: "♣", D: "♦" }[suit]));
  face.append(corner);
  return face;
}

function handLabel(index) {
  const label = element("span");
  label.className = "hand-label";
  for (const line of combinations[siteLanguage][index]) label.append(element("span", line));
  return label;
}

function showHandTitle(heading, index) {
  const examples = element("span");
  examples.className = "meld-examples";
  examples.setAttribute("aria-hidden", "true");
  for (const meld of handExamples[index]) {
    const group = element("span");
    group.className = "card-group";
    group.append(...meld.map(cardFace));
    examples.append(group);
  }
  heading.replaceChildren(handLabel(index), examples);
}

byId("hero-cards").append(...["AS", "QH", "KC"].map(cardFace));
byId("rule-trio").append(...trios[0].map(cardFace));
byId("rule-run").append(...runs[0].map(cardFace));

function updatePoints() {
  match.names.forEach((_, index) => {
    const input = byId(`point-${index}`);
    const win = byId(`win-${index}`);
    const winnerCheck = byId(`winner-${index}`);
    const handScore = byId(`count-${index}`);
    const won = handWinner === index;
    const raw = input.valueAsNumber;
    const countedPoints = validPoints(raw) ? raw * (doubleWin ? 2 : 1) : null;
    input.hidden = input.disabled = won;
    input.nextElementSibling.hidden = won;
    win.hidden = !won;
    const mark = won ? doubleWin ? "✓✓" : "✓" : "□";
    winnerCheck.textContent = mark;
    winnerCheck.dataset.win = won ? doubleWin ? "double" : "single" : "";
    winnerCheck.setAttribute("aria-label", `${match.names[index]}: ${won ? doubleWin ? tr("Double Win. Clear winner", "Victoria doble. Quitar la marca") : tr("Win. Mark double win", "Victoria simple. Marcar victoria doble") : tr("Mark single win", "Marcar victoria simple")}`);
    win.textContent = doubleWin ? tr("Double Win", "Victoria doble") : tr("Win", "Victoria simple");

    handScore.textContent = !won && doubleWin && countedPoints !== null ? tr(`${countedPoints} counted`, `${countedPoints} computados`) : "";
  });
}

function renderScorecard(state, table, result, onEdit) {
  const {names,rounds}=state;
  const order=clockwise(state);
  const totals = names.map((_, player) => rounds.reduce((sum, round) => sum + counted(round, player), 0));
  table.replaceChildren();
  table.classList.add("fixed-scorecard");
  table.style.setProperty("--players",names.length);
  table.style.setProperty("--edit-space",onEdit?"5rem":"0rem");
  const colgroup=element("colgroup");
  colgroup.append(element("col"));
  for(const seat of order){const col=element("col");col.className="player-column";colgroup.append(col);}
  if(onEdit){const col=element("col");col.className="edit-column";colgroup.append(col);}
  table.append(colgroup);
  const header = table.createTHead().insertRow();
  const columns = [tr("Hand", "Mano"), ...order.map(i=>names[i])];
  if (onEdit) columns.push(tr("Edit", "Editar"));
  columns.forEach(name => header.append(element("th", name)));
  const body = table.createTBody();
  handNames().forEach((hand, index) => {
    const row = body.insertRow();
    const label = element("th");
    label.append(handLabel(index));
    label.scope = "row";
    row.append(label);
    const round = rounds[index];
    order.forEach(player => row.insertCell().textContent = round
      ? round.winner === player ? round.doublette ? "XX" : "—" : counted(round, player)
      : "");
    if (!onEdit) return;
    const cell = row.insertCell();
    if (round) {
      const button = element("button", tr("Edit", "Editar"));
      button.className = "secondary";
      button.setAttribute("aria-label", tr(`Edit hand ${index + 1}`, `Editar mano ${index + 1}`));
      button.onclick = () => onEdit(index);
      cell.append(button);
    }
  });
  const footer = table.createTFoot().insertRow();
  footer.append(element("th", tr("Total", "Total")));
  order.forEach(player => footer.insertCell().textContent = totals[player]);
  if (onEdit) footer.insertCell();
  const low = Math.min(...totals);
  const leaders = names.filter((_, index) => totals[index] === low);
  const leadNames = new Intl.ListFormat(siteLanguage).format(leaders);
  result.textContent = rounds.length === handNames().length
    ? tr(`${leadNames} ${leaders.length === 1 ? "wins" : "tie"} with ${low} points.`,
      `${leadNames} ${leaders.length === 1 ? "gana" : "empatan"} con ${low} puntos.`)
    : tr(`${rounds.length} of 8 hands saved`, `${rounds.length} de 8 manos guardadas`);
  return totals;
}

function render(draft) {
  cancelVoice();
  byId("setup").hidden = Boolean(match);
  byId("board").hidden = !match;
  byId("entry").hidden = !match || (match.rounds.length === handNames().length && editing === null);
  if (!match) return;
  if(document.documentElement.dataset.page==="single") renderSingleTable(match);
  const { names, rounds } = match;
  const totals = renderScorecard(match, byId("table"), byId("result"), index => {
    editing = index;
    render();
    byId("hand").focus();
  });
  if (byId("entry").hidden) return;
  const index = editing ?? rounds.length;
  showHandTitle(byId("hand"), index);
  byId("single-turn").textContent=dealText(match,index);
  byId("dictation").value = draft?.transcript ?? "";
  const round = rounds[index];
  handWinner = draft ? draft.winner : round?.winner ?? null;
  doubleWin = draft ? draft.doubleWin : round?.doublette ?? false;
  byId("score-error").textContent = "";
  byId("cancel").hidden = editing === null;
  byId("save").textContent = editing === null ? tr("Save hand", "Guardar mano") : tr("Save changes", "Guardar cambios");
  byId("points").replaceChildren(...clockwise(match).map(player => {
    const name=names[player];
    const row = element("div");
    row.className = "point";
    const label = element("label", name);
    const input = element("input");
    input.id = label.htmlFor = `point-${player}`;
    input.type = "number";
    input.inputMode = "numeric";
    input.min = 0;
    input.max = maxPoints;
    input.step = 1;
    input.required = true;
    input.value = draft?.points[player] ?? round?.points[player] ?? "";
    const output = element("output");
    output.id = `count-${player}`;
    output.htmlFor = input.id;
    const score = element("div");
    score.className = "point-score";
    const win = element("span", tr("Win", "Victoria simple"));
    win.className = "win-type";
    win.id = `win-${player}`;
    const total = element("span", totals[player]);
    total.className = "point-total";
    total.setAttribute("aria-label", tr(`Match total ${totals[player]}`, `Total de la partida: ${totals[player]}`));
    const winnerCheck = element("button");
    winnerCheck.type = "button";
    winnerCheck.className = "winner-check";
    winnerCheck.id = `winner-${player}`;
    winnerCheck.onclick = () => {
      if (handWinner !== player) {
        handWinner = player;
        doubleWin = false;
      } else if (!doubleWin) {
        doubleWin = true;
      } else {
        handWinner = null;
        doubleWin = false;
      }
      byId("score-error").textContent = "";
      updatePoints();
    };
    const scan = element("button", tr("Auto Count", "Conteo automático"));
    scan.className = "secondary scan-small";
    scan.type = "button";
    scan.onclick = () => openCardScanner(input, () => input.isConnected && !input.disabled && !byId("entry").hidden);
    score.append(input, scan, win, output);
    row.append(label, score, total, winnerCheck);
    return row;
  }));
  updatePoints();
}

byId("start").onsubmit = event => {
  event.preventDefault();
  const names = byId("names").value.split(/[,\n]+/).map(playerName).filter(Boolean);
  if (names.length < 3 || names.length > 8 || new Set(names.map(normalize)).size !== names.length) {
    status(tr("Enter three to eight distinct player names.", "Escribe entre tres y ocho nombres distintos."));
    return;
  }
  if (persist({ names, rounds: [] })) {
    window.trackContinental?.('match_started',{players:names.length});
    status("");
    render();
    byId("hand").focus();
  }
};
byId("review").onclick = () => {
  try {
    const draft = parseScores(byId("dictation").value, match.names);
    handWinner = draft.winner;
    doubleWin = draft.doublette;
    byId("score-error").textContent = "";
    draft.points.forEach((points, player) => { byId(`point-${player}`).value = points; });
    updatePoints();
    status(tr("Check the counted points, then save the hand.", "Revisa los puntos y guarda la mano."));
    byId(`winner-${draft.winner}`).focus();
  } catch (error) {
    status(tr(`${error.message} You can edit the transcript or enter the scores by hand.`, `${error.message} Puedes editar el texto o escribir los puntos.`));
  }
};
byId("scores").oninput = event => {
  if (event.target.type === "number") updatePoints();
};
byId("scores").onsubmit = event => {
  event.preventDefault();
  const winner = handWinner;
  if (winner === null) {
    byId("score-error").textContent = tr("Check the player who won this hand.", "Marca al jugador que ganó la mano.");
    byId("winner-0").focus();
    return;
  }
  const points = match.names.map((_, player) => player === winner ? 0 : byId(`point-${player}`).valueAsNumber);
  const rounds = match.rounds.slice();
  rounds[editing ?? rounds.length] = { points, winner, doublette: doubleWin };
  if (persist({ ...match, rounds })) {
    if(editing===null){
      window.trackContinental?.('hand_completed',{hand:rounds.length,double_win:doubleWin});
      if(rounds.length===8)window.trackContinental?.('match_completed',{players:match.names.length});
    }
    editing = null;
    status(tr("Hand saved.", "Mano guardada."));
    render();
    if (!byId("entry").hidden) byId("hand").focus();
  }
};
byId("cancel").onclick = () => { editing = null; status(""); render(); };
function restartSolo(samePlayers) {
  if (!confirm(tr("Start a new match? Download this scorecard first if you want to keep it.", "¿Iniciar una partida nueva? Descarga el marcador primero si quieres conservarlo."))) return;
  if (persist(samePlayers ? { ...match, order: nextMatchOrder(match), rounds: [] } : null)) {
    if(samePlayers)window.trackContinental?.('match_started',{players:match.names.length});
    byId("names").value = "";
    editing = null;
    status("");
    render();
    byId(samePlayers ? "hand" : "names").focus();
  }
}
byId("solo-rematch").onclick = () => restartSolo(true);
byId("reset").onclick = () => restartSolo(false);

function spreadsheet({ names, rounds }) {
  const rows = [
    [tr("Hand", "Mano"), tr("Winner", "Ganador"), tr("Double Win", "Doublette"), ...names, ...names.map(name => tr(`Original points – ${name}`, `Puntos originales – ${name}`))],
    ...handNames().map((hand, index) => {
      const round = rounds[index];
      return [hand, round ? names[round.winner] : "", round ? round.doublette ? tr("Yes", "Sí") : tr("No", "No") : "",
        ...names.map((_, player) => round ? counted(round, player) : ""), ...(round?.points ?? names.map(() => ""))];
    }),
    [tr("Total", "Total"), "", "", ...names.map((_, player) => rounds.reduce((sum, round) => sum + counted(round, player), 0))]
  ];
  return rows.map(row => row.map(value => {
    const text = String(value);
    const safe = typeof value === "string" && /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

byId("download").onclick = () => {
  const link = element("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", spreadsheet(match)], { type: "text/csv;charset=utf-8" }));
  link.download = "continental-scorecard.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};


const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = byId("mic");
const micLabel = byId("mic-label");
const micStatus = byId("mic-status");
const micLevel = byId("mic-level");
const dictation = byId("dictation");
const keyboardFallback = () => tr("You can use the microphone on your keyboard or type the scores.", "Puedes usar el micrófono del teclado o escribir los puntos.");
let voiceSession = null;

function finishVoice(session, message) {
  if (voiceSession !== session) return;
  voiceSession = null;
  clearTimeout(session.timeout);
  micLevel.value = 0;
  mic.removeAttribute("data-listening");
  micLabel.textContent = tr("Site microphone", "Micrófono del sitio");
  micStatus.textContent = message;
  dictation.readOnly = false;
  byId("review").disabled = byId("save").disabled = false;
}

function cancelVoice() {
  const session = voiceSession;
  if (!session) return;
  finishVoice(session, tr("Tap the site microphone to start.", "Toca el micrófono del sitio para comenzar."));
  session.recognition.abort();
}

mic.onclick = () => {
  if (!SpeechRecognition) {
    micStatus.textContent = tr("Direct dictation is unavailable. ", "El dictado directo no está disponible. ") + keyboardFallback();
    dictation.focus();
    return;
  }
  if (voiceSession) {
    if (voiceSession.stopping) return;
    const session = voiceSession;
    session.stopping = true;
    micStatus.textContent = tr("Finishing dictation…", "Terminando el dictado…");
    try { session.recognition.stop(); } catch { cancelVoice(); }
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = byId("voice-language").value || "en-US";
  recognition.interimResults = true;
  // Mobile WebKit can end a continuous recognition request immediately.
  recognition.continuous = !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const original = dictation.value.trim();
  const session = { recognition, heard: false, retried: false };
  voiceSession = session;
  dictation.readOnly = true;
  byId("review").disabled = byId("save").disabled = true;
  mic.setAttribute("data-listening", "");
  micLabel.textContent = tr("Stop listening", "Dejar de escuchar");
  micStatus.textContent = tr("Starting microphone…", "Activando el micrófono…");
  function showActivity(value) {
    if (voiceSession === session && !session.stopping) micLevel.value = value;
  }
  recognition.onaudiostart = () => showActivity(18);
  recognition.onsoundstart = () => showActivity(48);
  recognition.onspeechstart = () => showActivity(100);
  recognition.onspeechend = () => showActivity(48);
  recognition.onsoundend = () => showActivity(18);
  recognition.onaudioend = () => showActivity(0);
  recognition.onstart = () => {
    if (voiceSession === session) micStatus.textContent = tr("Listening… Say each name and score.", "Escuchando… Di cada nombre y sus puntos.");
  };
  recognition.onresult = event => {
    if (voiceSession !== session) return;
    const spoken = Array.from(event.results, result => result[0].transcript.trim()).filter(Boolean).join(" ");
    session.heard = Boolean(spoken);
    dictation.value = [original, spoken].filter(Boolean).join(" ");
  };
  recognition.onerror = event => {
    if (event.error === "no-speech") return;
    const message = event.error === "not-allowed" || event.error === "service-not-allowed"
      ? tr("Microphone access is unavailable.", "No se pudo acceder al micrófono.")
      : tr("Dictation was interrupted.", "Se interrumpió el dictado.");
    finishVoice(session, message + " " + keyboardFallback());
  };
  recognition.onend = () => {
    if (voiceSession !== session) return;
    if (!session.heard && !session.stopping && !session.retried) {
      session.retried = true;
      micStatus.textContent = tr("Reconnecting microphone…", "Reconectando el micrófono…");
      try {
        recognition.start();
        return;
      } catch {
        // Some browsers require another tap to restart recognition.
      }
    }
    finishVoice(session, session.heard
      ? tr("Transcript ready. Review the spoken scores.", "El texto está listo. Revisa los puntos dictados.")
      : tr("No speech detected. Tap to try again. ", "No se detectó voz. Toca para volver a intentar. ") + keyboardFallback());
  };
  try {
    recognition.start();
    session.timeout = setTimeout(() => {
      finishVoice(session, session.heard ? tr("Transcript ready. Review the spoken scores.", "El texto está listo. Revisa los puntos dictados.") : tr("Dictation timed out. ", "Se acabó el tiempo de dictado. ") + keyboardFallback());
      recognition.abort();
    }, 45000);
  } catch {
    finishVoice(session, tr("Could not start dictation. ", "No se pudo iniciar el dictado. ") + keyboardFallback());
  }
};
byId("voice-language").onchange = () => {
  cancelVoice();
  const spanish = byId("voice-language").value === "es-US";
  dictation.lang = spanish ? "es" : "en";
  dictation.placeholder = spanish ? "Al ganó. Ben catorce. Margie ocho." : "Al won. Ben got 14. Margie got 8.";
};
byId("keyboard-mic").onclick = () => {
  cancelVoice();
  dictation.focus();
};
window.addEventListener("pagehide", cancelVoice);
byId("voice-entry").ontoggle = () => {
  if (!byId("voice-entry").open) cancelVoice();
};

const localizedText = Array.from(document.querySelectorAll("[data-es]"), node => ({
  node, english: node.innerHTML
}));
const localizedAttributes = ["aria-label", "placeholder"].flatMap(attribute => {
  const key = attribute === "aria-label" ? "data-es-label" : "data-es-placeholder";
  return Array.from(document.querySelectorAll(`[${key}]`), node => ({
    node, attribute, english: node.getAttribute(attribute), spanish: node.getAttribute(key)
  }));
});

function applyLanguage(draft, followSiteLanguage) {
  document.documentElement.lang = siteLanguage;
  document.title = tr("Continental Scorecard", "Marcador de Continental");
  byId("site-en").setAttribute("aria-pressed", String(siteLanguage === "en"));
  byId("site-es").setAttribute("aria-pressed", String(siteLanguage === "es"));
  localizedText.forEach(({ node, english }) => {
    if (siteLanguage === "es") node.textContent = node.dataset.es;
    else node.innerHTML = english;
  });
  localizedAttributes.forEach(({ node, attribute, english, spanish }) =>
    node.setAttribute(attribute, tr(english, spanish)));
  byId("hand-list").replaceChildren(...handNames().map(hand => element("li", hand)));
  if (followSiteLanguage) byId("voice-language").value = tr("en-US", "es-US");
  byId("voice-language").onchange();
  micStatus.textContent = SpeechRecognition
    ? tr("Tap the site microphone to start.", "Toca el micrófono del sitio para comenzar.")
    : tr("Use keyboard dictation on this browser.", "Usa el dictado del teclado en este navegador.");
  render(draft);
  window.dispatchEvent(new Event("continental-language"));
}

function switchLanguage(language) {
  if (language === siteLanguage) return;
  cancelVoice();
  const draft = match && !byId("entry").hidden ? {
    transcript: dictation.value,
    winner: handWinner,
    doubleWin,
    points: match.names.map((_, index) => byId(`point-${index}`).value)
  } : null;
  const followSiteLanguage = byId("voice-language").value === tr("en-US", "es-US");
  siteLanguage = language;
  try { localStorage.setItem(languageKey, language); } catch {}
  status("");
  applyLanguage(draft, followSiteLanguage);
}

byId("site-en").onclick = () => switchLanguage("en");
byId("site-es").onclick = () => switchLanguage("es");
applyLanguage(null, true);
