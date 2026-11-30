import {deal,act,choose,rank,suit,points,red,wild,sum,opened,fits,suggested,meldRank} from './game-engine.mjs';
const key='continental-solo-two-trios-v1';
const root=document.querySelector('#game');
let lang='en', game=null, selection=[], first=[], timer, unavailable=false;
try {
  lang=localStorage.getItem('continental-language')==='es'?'es':'en';
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved?.version===1 && Array.isArray(saved.hands)&&saved.hands.length===4)game=saved;
} catch { unavailable=true; }
const tr=(en,es)=>lang==='es'?es:en;
const name=p=>[tr('You','Tú'),'Clara','Mateo','Luz'][p];
const textCard=c=>rank(c)+suit(c);
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;};
function button(parent,label,fn,primary=false,disabled=false){
  const b=el('button',label,primary?'primary':'');b.type='button';b.disabled=disabled;b.onclick=fn;parent.append(b);return b;
}
function save(){try{localStorage.setItem(key,JSON.stringify(game));unavailable=false;}catch{unavailable=true;}}
function step(action,arg){
  if(!act(game,action,arg))return;
  selection=[];first=[];save();render();
}
function card(c,selectable=false){
  const n=el(selectable?'button':'span',rank(c),'card'+(red(c)?' red':''));
  n.dataset.corner=rank(c)+suit(c);
  n.replaceChildren(el('small',suit(c)));
  const suits=tr(['clubs','diamonds','hearts','spades'],['tréboles','diamantes','corazones','picas']);
  n.setAttribute('aria-label',rank(c)+' '+suits[Math.floor(c/13)%4]+(wild(c)?tr(' · wild',' · comodín'):''));
  if(selectable){
    n.setAttribute('aria-pressed',selection.includes(c));
    n.onclick=()=>{selection=selection.includes(c)?selection.filter(x=>x!==c):selection.concat(c);render();};
  }
  return n;
}
function panel(title,cls='panel'){const box=el('section','',cls);box.append(el('h2',title));root.append(box);return box;}
function setup(policy='penalty'){
  clearTimeout(timer);root.replaceChildren();
  const box=panel(tr('Play a hand','Juega una mano'));
  box.append(el('p',tr('Play against Clara, Mateo and Luz. Draw one card each turn and collect two groups of three or more matching ranks. Red aces are wild. Each group needs two natural cards.','Juega contra Clara, Mateo y Luz. Roba una carta por turno y forma dos grupos de tres o más cartas del mismo valor. Los ases rojos son comodines. Cada grupo necesita dos cartas naturales.')));
  const label=el('label',tr('Taking a discard out of turn','Tomar un descarte fuera de turno')),select=el('select');
  for(const [v,en,es] of [['penalty','Take one extra card (family rule)','Tomar una carta de penalización (regla familiar)'],['free','Take it without a penalty','Tomarlo sin penalización'],['off','Only on your own turn','Solo en tu turno']]){
    const o=el('option',tr(en,es));o.value=v;select.append(o);
  }
  select.value=policy;label.append(select);box.append(label);
  button(box,tr('Deal 11 cards each','Repartir 11 cartas por persona'),()=>{game=deal(select.value);selection=[];first=[];save();render();},true);
  if(game)button(box,tr('Return to hand','Volver a la mano'),render);
}
function results(){
  const done=game.phase==='done';
  const box=panel(done?name(game.winner)+' · '+(game.double?tr('Double Win','Victoria doble'):tr('Win','Victoria')):tr('No cards left to draw','No quedan cartas para robar'));
  if(done){
    box.append(el('p',game.double?tr('The first player to lay down went out immediately. Remaining points count twice.','La primera persona en bajar cerró de inmediato. Los puntos restantes cuentan doble.'):tr('Points come from the cards left in each hand.','Se suman los puntos de las cartas restantes.')));
    const table=el('table'),header=table.createTHead().insertRow();
    [tr('Player','Jugador'),tr('Remaining cards','Cartas restantes'),tr('Score','Puntos')].forEach(t=>header.append(el('th',t)));
    const body=table.createTBody();
    game.hands.forEach((h,p)=>{const r=body.insertRow();r.append(el('th',name(p)));r.insertCell().textContent=h.map(c=>textCard(c)+' ('+points(c)+')').join(', ')||'—';r.insertCell().textContent=game.double?sum(h)+' × 2 = '+sum(h)*2:sum(h);});
    box.append(table);
  }
  button(box,tr('Play another hand','Jugar otra mano'),()=>setup(game.policy),true);
}
function playControls(box){
  const h=game.hands[0], laid=opened(game,0);
  box.append(el('p',laid?tr('Select one card to discard or add to a group.','Elige una carta para descartar o añadir a un grupo.'):tr('Select one card to discard, or lay down two groups before discarding.','Elige una carta para descartar o baja dos tríos antes de descartar.')));
  if(first.length)box.append(el('p',tr('First group ready · ','Primer trío listo · ')+first.map(textCard).join(' ')));
  const cards=el('div','','cards');
  for(const c of h.slice().sort((a,b)=>a%13-b%13||a-b))if(!first.includes(c))cards.append(card(c,true));
  box.append(cards);const actions=el('div','','controls');box.append(actions);
  if(!first.length)button(actions,tr('Discard selected card','Descartar carta elegida'),()=>step('discard',selection[0]),true,selection.length!==1);
  if(!laid){
    if(first.length){
      button(actions,tr('Lay down both groups','Bajar ambos tríos'),()=>step('open',[first,selection]),true,!meldRank(selection));
      button(actions,tr('Reset selection','Volver a elegir'),()=>{selection=[];first=[];render();});
    }else{
      button(actions,tr('Set first group','Preparar primer trío'),()=>{first=selection;selection=[];render();},false,!meldRank(selection));
      const plan=suggested(h);
      if(plan)button(actions,tr('Use suggested groups','Usar tríos sugeridos'),()=>{first=plan[0];selection=plan[1];render();});
    }
  }else if(selection.length===1){
    game.melds.forEach((m,i)=>{if(fits(selection[0],m))button(actions,tr('Add to ','Añadir a ')+'#'+(i+1)+' · '+name(m.owner)+' · '+m.rank,()=>step('add',[selection[0],i]));});
  }
}
function render(){
  clearTimeout(timer);
  document.documentElement.lang=lang;
  for(const l of ['en','es'])document.getElementById(l).setAttribute('aria-pressed',l===lang);
  document.querySelector('#subtitle').textContent=tr('Solo table · Two three of a kind','Mesa individual · Dos tríos');
  document.querySelector('#storage').textContent=unavailable?tr('This browser could not save your hand.','Este navegador no pudo guardar tu mano.'):'';
  if(!game){setup();return;}
  root.replaceChildren();
  if(['done','blocked'].includes(game.phase)){results();return;}
  const s=game,actor=s.phase==='claim'?s.claimant:s.turn;
  const table=panel(tr('At the table','En la mesa'),'felt');
  const seats=el('div','','players');
  for(let p=1;p<4;p++){const seat=el('div',name(p),'seat'+(actor===p?' active':''));seat.append(el('small',s.hands[p].length+tr(' cards',' cartas')));seats.append(seat);}
  table.append(seats);
  const piles=el('div','','row');piles.append(el('strong',tr('Discard','Descarte')),s.pile.length?card(s.pile.at(-1)):el('span','—'),el('span',tr('Draw pile · ','Mazo · ')+s.stock.length));table.append(piles);
  if(s.last){const e=s.last;table.append(el('p',e.type==='discard'?name(e.player)+' · '+tr('discarded ','descartó ')+textCard(e.card):name(e.player)+' · '+tr('claimed a discard','tomó un descarte'),'note'));}
  for(const [i,m] of s.melds.entries())table.append(el('p','#'+(i+1)+' · '+name(m.owner)+' · '+m.cards.map(textCard).join(' '),'meld'));
  const box=panel(tr('Your hand','Tu mano')+' · '+s.hands[0].length);
  if(actor===0 && s.phase==='play')playControls(box);
  else{
    const message=actor!==0?name(actor)+' · '+tr('thinking…','pensando…'):s.phase==='claim'?tr('The discard was passed. Take it before the draw?','Pasaron del descarte. ¿Lo tomas antes del robo?'):tr('Your turn. Choose where to draw.','Tu turno. Elige de dónde robar.');
    const prompt=el('p',message,'turn');prompt.setAttribute('role','status');box.append(prompt);
    if(actor===0){
      const actions=el('div','','controls');box.append(actions);
      if(s.phase==='claim'){
        button(actions,s.policy==='penalty'?tr('Take discard + penalty card','Tomar descarte + penalización'):tr('Take discard','Tomar descarte'),()=>step('claim'),true,s.stock.length+s.pile.length-1<(s.policy==='penalty'?2:1));
        button(actions,tr('Pass','Pasar'),()=>step('pass'));
      }else{
        button(actions,tr('Draw from stock','Robar del mazo'),()=>step('stock'),true);
        button(actions,tr('Take discard','Tomar descarte'),()=>step('discardPile'),false,!s.pile.length);
      }
    }
    const cards=el('div','','cards');s.hands[0].slice().sort((a,b)=>a%13-b%13||a-b).forEach(c=>cards.append(card(c)));box.append(cards);
  }
  const details=el('details'),summary=el('summary',tr('Table rules','Reglas de la mesa'));details.append(summary,el('p',tr('Two decks, 11 cards each. Clockwise from the active player, the first person to accept a passed discard gets it. After laying down both groups, add matching cards to any group on your turn. Empty your hand to win. If the stock runs out, older discards are shuffled back in.','Dos barajas, 11 cartas por persona. En sentido horario, quien acepte primero un descarte rechazado se lo lleva. Tras bajar tus dos tríos, añade cartas a cualquier trío en tu turno. Gana quien se quede sin cartas. Si se agota el mazo, se barajan los descartes anteriores.')),el('p',tr('Out-of-turn discard · ','Descarte fuera de turno · ')+({penalty:tr('one penalty card','una carta de penalización'),free:tr('no penalty','sin penalización'),off:tr('disabled','desactivado')})[s.policy]));
  button(details,tr('Replace this hand…','Cambiar esta mano…'),()=>setup(s.policy));box.append(details);
  if(actor!==0)timer=setTimeout(()=>step(...choose(s)),450);
}
for(const l of ['en','es'])document.getElementById(l).onclick=()=>{lang=l;try{localStorage.setItem('continental-language',l);}catch{}render();};
render();
