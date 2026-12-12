import {deal,act,choose,rank,suit,points,red,wild,sum,opened,fits,suggested,meldRank,straight,roundScores,nextHand,contracts} from './game-engine.mjs?v=9';
const key='continental-solo-two-trios-v1';
const root=document.querySelector('#game');
let lang='en', game=null, selection=[], first=[], timer, stealTimer, unavailable=false;
try {
  lang=localStorage.getItem('continental-language')==='es'?'es':'en';
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved?.version===1 && Array.isArray(saved.hands)&&saved.hands.length===4){
    game=saved;
    game.matchId ??= crypto.randomUUID();
    game.recent ??= [];
    if(!game.ordered){game.hands[0].sort((a,b)=>a%13-b%13||a-b);game.ordered=true;}
    if(game.phase==='claim' && opened(game,game.claimant))act(game,'pass');
    save();
  }
} catch { unavailable=true; }
const tr=(en,es)=>lang==='es'?es:en;
const name=p=>[tr('You','Tú'),'Juana','Pepe','Carmensita'][p];
const textCard=c=>rank(c)+suit(c);
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;};
function button(parent,label,fn,primary=false,disabled=false){
  const b=el('button',label,primary?'primary':'');b.type='button';b.disabled=disabled;b.onclick=fn;parent.append(b);return b;
}
function save(){try{localStorage.setItem(key,JSON.stringify(game));unavailable=false;}catch{unavailable=true;}}
function step(action,arg){
  const previous=new Set(game.hands[0]);
  const player=game.turn, claimant=game.claimant, face=game.pile.at(-1);
  const wasDrawing=game.phase==='draw'||game.phase==='claim';
  if(!act(game,action,arg))return;
  if(game.phase==='done'){
    const handNumber=(game.history?.length??0)+1;
    window.trackContinental?.('hand_completed',{hand:handNumber,winner:player===0?'human':'computer',double_win:game.double,turns:game.completedTurns??0});
    const totals=game.hands.map((_,p)=>matchScore([...game.history,roundScores(game)],p));
    game.result={player_id:game.owner,match_id:game.matchId,hand_number:handNumber,points:roundScores(game)[0],hand_won:game.winner===0,match_won:handNumber===contracts.length && totals[0]===Math.min(...totals)};
    if(handNumber===contracts.length){
      
      window.trackContinental?.('match_completed',{human_won:totals[0]===Math.min(...totals)});
    }
  }
  const hand=game.hands[0];
  game.recent=[...hand.filter(c=>!previous.has(c)),...game.recent.filter(c=>hand.includes(c))];
  selection=[];first=[];save();render();
  if(!wasDrawing || game.phase!=='play')return;
  if(action==='claim'){
    flick('discard',claimant,face);
    if(game.policy==='penalty')flick('stock',claimant,null,170);
    flick('stock',player,null,game.policy==='penalty'?340:170);
  }else if(action==='discardPile')flick('discard',player,face);
  else flick('stock',player);
}

function cardBack(){
  return el('span','♠','card card-back');
}
function flick(pile,player,face=null,delay=0){
  const source=root.querySelector('[data-pile="'+pile+'"]');
  const destination=root.querySelector('[data-recipient="'+player+'"]');
  if(!source || !destination || !source.animate)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
    destination.animate([{outline:'2px solid #e9bd67'},{outline:'2px solid transparent'}],{duration:280,delay});
    return;
  }
  const landing=player===0?(destination.querySelector('.received')??destination):destination;
  const from=source.getBoundingClientRect(), to=landing.getBoundingClientRect();
  const dx=to.left+to.width/2-from.left-from.width/2;
  const dy=to.top+to.height/2-from.top-from.height/2;
  const sign=dx<0?-1:1;
  const flying=pile==='stock'?cardBack():card(face);
  flying.classList.add('flying-card');
  flying.setAttribute('aria-hidden','true');
  Object.assign(flying.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
  document.querySelector('#deal-effects').append(flying);
  const animation=flying.animate([
    {transform:'translate(0,0) rotate(0) scale(1)',opacity:1},
    {transform:'translate('+dx*.53+'px,'+(dy*.5-25)+'px) rotate('+sign*155+'deg) scale(.92)',opacity:1,offset:.5},
    {transform:'translate('+dx+'px,'+dy+'px) rotate('+sign*320+'deg) scale(.35)',opacity:0}
  ],{duration:670,delay,easing:'cubic-bezier(.2,.65,.38,1)',fill:'forwards'});
  animation.finished.then(()=>flying.remove(),()=>flying.remove());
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
function panel(title,cls='panel',parent=root){const box=el('section','',cls);box.append(el('h2',title));parent.append(box);return box;}
function contractTitle(index){
  const [runs,sets]=contracts[index];
  return [runs && runs+' '+tr(runs===1?'Straight':'Straights',runs===1?'escalera':'escaleras'),sets && sets+' '+tr('Three of a kind',sets===1?'trío':'tríos')].filter(Boolean).join(' + ');
}
function matchScore(history,p){return history.reduce((total,row)=>total+row[p],0);}
function setup(policy='penalty',history=[]){
  clearTimeout(timer);root.style.minHeight="";root.replaceChildren();
  const box=panel(history.length?contractTitle(history.length):tr('Start an eight-hand match','Empezar una partida de ocho manos'));
  box.append(el('p',tr('Play eight hands against Juana, Pepe, and Carmensita. The lowest total wins.','Juega ocho manos contra Juana, Pepe y Carmensita. Gana quien sume menos puntos.')));

  const label=el('label',tr('Taking a discard out of turn','Tomar un descarte fuera de turno')),select=el('select');
  for(const [v,en,es] of [['penalty','Take one extra card (family rule)','Tomar una carta de penalización (regla familiar)'],['free','Take it without a penalty','Tomarlo sin penalización'],['off','Only on your own turn','Solo en tu turno']]){
    const o=el('option',tr(en,es));o.value=v;select.append(o);
  }
  select.value=policy;label.append(select);box.append(label);
  button(box,tr('Deal 11 cards each','Repartir 11 cartas por persona'),()=>{const previous=game;game=deal(select.value,history);
    game.matchId=history.length?previous.matchId:crypto.randomUUID();
    game.owner=window.continentalPlayerId?.()||null;
    if(!history.length)window.trackContinental?.('match_started',{policy:game.policy});
    selection=[];first=[];save();render();},true);
  if(game && !game.ended)button(box,tr('Return to hand','Volver a la mano'),render);
}
function endControl(parent){
  button(parent,tr('End match','Terminar partida'),()=>{
    if(!window.confirm(tr('End this match? Completed hands keep their scores.','¿Terminar la partida? Se conservan los puntos de las manos completadas.')))return;
    game.ended=true;selection=[];first=[];save();render();
  });
}
function results(){
  const done=game.phase==='done';
  const box=panel(game.ended?tr('Match ended','Partida terminada'):done?name(game.winner)+' · '+(game.double?tr('Double Win','Victoria doble'):tr('Win','Victoria')):tr('No more plays possible','No quedan jugadas posibles'));
  if(done){
    box.append(el('p',game.double?tr('The first player to lay down went out on that same turn. Remaining points count twice.','La primera persona en bajar cerró en ese mismo turno. Los puntos restantes cuentan doble.'):tr('Points come from the cards left in each hand.','Se suman los puntos de las cartas restantes.')));
    const table=el('table'),header=table.createTHead().insertRow();
    [tr('Player','Jugador'),tr('Remaining cards','Cartas restantes'),tr('Score','Puntos')].forEach(t=>header.append(el('th',t)));
    const body=table.createTBody();
    game.hands.forEach((h,p)=>{const r=body.insertRow();r.append(el('th',name(p)));r.insertCell().textContent=h.map(c=>textCard(c)+' ('+points(c)+')').join(', ')||'—';r.insertCell().textContent=game.double?sum(h)+' × 2 = '+sum(h)*2:sum(h);});
    box.append(table);
  }
  const history=game.history??[];
  const rounds=done?[...history,roundScores(game)]:history;
  if(rounds.length){
    const chart=panel(tr('Match scorecard','Marcador de la partida'));
    const table=el('table','','match-score'),header=table.createTHead().insertRow();
    [tr('Hand','Mano'),...[0,1,2,3].map(name)].forEach(t=>header.append(el('th',t)));
    const body=table.createTBody();
    rounds.forEach((scores,i)=>{
      const row=body.insertRow(),label=el('th');
      for(const line of contractTitle(i).split(' + '))label.append(el('span',line));
      row.append(label);
      scores.forEach(score=>row.insertCell().textContent=score);
    });
    const totals=[0,1,2,3].map(p=>matchScore(rounds,p));
    const totalRow=table.createTFoot().insertRow();totalRow.append(el('th','Total'));
    totals.forEach(score=>totalRow.append(el('th',score)));
    chart.append(table);
    if(rounds.length===contracts.length){
      const low=Math.min(...totals),winners=totals.map((v,p)=>v===low?name(p):null).filter(Boolean);
      chart.append(el('p',(winners.length>1?tr('Tied for first','Empate'):tr('Match winner','Ganador'))+' · '+winners.join(', ')+' · '+low+tr(' points',' puntos'),'turn'));
    }
  }
  const controls=el('div','','controls');root.lastElementChild.append(controls);
  if(!game.ended && (!done||rounds.length<contracts.length)){
    button(controls,done?tr('Deal next hand · ','Siguiente mano · ')+contractTitle(rounds.length):tr('Redeal this hand','Volver a repartir'),()=>{
      const matchId=game.matchId;game=nextHand(game);game.matchId=matchId;game.owner=window.continentalPlayerId?.()||null;selection=[];first=[];save();render();
    },true);
  }
  if(!game.ended && rounds.length<contracts.length)endControl(controls);
  if(game.ended || (done && rounds.length===contracts.length))button(controls,tr('Start a new match','Empezar otra partida'),()=>setup(game.policy),true);
}
function handCards(box,selectable=false){
  const hand=game.hands[0];
  function row(label,cls){
    box.append(el('strong',label,'hand-row-title'));
    const list=el('div','','cards '+cls);
    list.setAttribute('aria-label',label);
    box.append(list);
    return list;
  }
  const tray=row(tr('Recently received','Recién recibidas'),'received');
  const cards=row(tr('Arranged hand','Mano ordenada'),'arranged');
  box.append(el('small',tr('Drag cards between either row or to the gold line to reorder them.','Arrastra las cartas entre las dos filas o hasta la línea dorada para ordenarlas.'),'note'));
  const visible=hand.filter(c=>!first.flat().includes(c));
  function place(c,before,toRecent){
    if(before===c)return;
    hand.splice(hand.indexOf(c),1);
    hand.splice(before==null?hand.length:hand.indexOf(before),0,c);
    game.recent=game.recent.filter(id=>id!==c);
    if(toRecent)game.recent.push(c);
    save();
  }
  for(const c of visible){
    const n=card(c,selectable);
    const recent=game.recent.includes(c);
    (recent?tray:cards).append(n);n.tabIndex=0;n.dataset.card=c;
    n.onkeydown=e=>{
      if(!e.altKey||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const rowCards=visible.filter(id=>game.recent.includes(id)===recent);
      const i=rowCards.indexOf(c);
      if(e.key==='ArrowUp'&&!recent)place(c,null,true);
      if(e.key==='ArrowDown'&&recent)place(c,visible.find(id=>!game.recent.includes(id)),false);
      if(e.key==='ArrowLeft'&&i>0)place(c,rowCards[i-1],recent);
      if(e.key==='ArrowRight'&&i<rowCards.length-1)place(c,rowCards[i+2],recent);
      render();root.querySelector('[data-card="'+c+'"]')?.focus({preventScroll:true});
    };
    n.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      clearTimeout(timer);
      const startX=e.clientX,startY=e.clientY,id=e.pointerId;
      const touch=e.pointerType!=='mouse';
      const dragThreshold=touch?14:9;
      const stickiness=touch?12:8;
      let ghost=null,target=null,before=null,zone=null;
      let previousLine=null,slot=0;
      let frame=0,x=startX,y=startY;
      n.setPointerCapture(id);
      function locate(){
        target?.classList.remove('drop-left','drop-right');
        const margin=zone?36:18;
        let nearest=null,distance=Infinity;
        for(const row of [tray,cards]){
          const r=row.getBoundingClientRect();
          const dy=Math.max(r.top-y,0,y-r.bottom);
          if(x>=r.left-margin && x<=r.right+margin && dy<=margin && dy<distance){nearest=row;distance=dy;}
        }
        if(nearest!==zone)previousLine=null;
        zone=nearest;
        for(const row of [tray,cards])row.classList.toggle('drop-zone',row===zone);
        before=null;target=null;
        if(!zone)return;
        const others=[...zone.children].filter(node=>node!==n);
        if(!others.length)return;
        // Pick a visual row first so drops near a wrapped line stay on that line.
        const rows=[];
        for(const node of others){
          const rect=node.getBoundingClientRect();
          if(!rows.length || Math.abs(rect.top-rows.at(-1).top)>2)rows.push({top:rect.top,mid:rect.top+rect.height/2,items:[]});
          rows.at(-1).items.push({node,mid:rect.left+rect.width/2});
        }
        let line=rows.reduce((best,row)=>Math.abs(row.mid-y)<Math.abs(best.mid-y)?row:best);
        const prior=rows.find(row=>row.items[0].node===previousLine);
        if(prior && Math.abs(prior.mid-y)<=Math.abs(line.mid-y)+2*stickiness)line=prior;
        if(line!==prior){
          slot=line.items.filter(item=>x>=item.mid).length;
        }else{
          while(slot<line.items.length && x>line.items[slot].mid+stickiness)slot++;
          while(slot>0 && x<line.items[slot-1].mid-stickiness)slot--;
        }
        previousLine=line.items[0].node;
        const next=line.items[slot];
        target=(next??line.items.at(-1)).node;
        const following=next?target:others[others.indexOf(target)+1];
        before=following?Number(following.dataset.card):null;
        target.classList.add(next?'drop-left':'drop-right');
      }
      let lastScroll=0;
      function scrollEdge(time){
        if(!ghost)return;
        const depth=y<28?y-28:y>innerHeight-28?y-(innerHeight-28):0;
        const elapsed=lastScroll?Math.min(32,time-lastScroll):0;
        lastScroll=time;
        if(depth && elapsed){
          const distance=Math.sign(depth)*Math.min(1,Math.abs(depth)/28)*elapsed*.22;
          window.scrollBy(0,distance);locate();
        }
        frame=requestAnimationFrame(scrollEdge);
      }
      function hover(ev){
        if(ev.pointerId!==id)return;
        x=ev.clientX;y=ev.clientY;
        if(!ghost && Math.hypot(x-startX,y-startY)<dragThreshold)return;
        if(!ghost){
          ghost=n.cloneNode(true);ghost.removeAttribute('data-card');ghost.classList.add('card-ghost');
          ghost.setAttribute('aria-hidden','true');document.body.append(ghost);n.classList.add('moving');
          frame=requestAnimationFrame(scrollEdge);
        }
        ghost.style.left=x+'px';ghost.style.top=y+'px';locate();
      }
      function end(ev){
        if(ev.pointerId!==id)return;
        n.onpointermove=n.onpointerup=n.onpointercancel=n.onlostpointercapture=null;
        if(ev.type==='pointerup')hover(ev);
        if(ghost){
          cancelAnimationFrame(frame);
          if(ev.type==='pointerup' && zone)place(c,before,zone===tray);
          ghost.remove();render();
        }else if((game.phase==='claim'?game.claimant:game.turn)!==0)scheduleBot();
      }
      n.onpointermove=hover;n.onpointerup=n.onpointercancel=n.onlostpointercapture=end;
    };
  }
}
function playControls(box){
  const h=game.hands[0],laid=opened(game,0),index=game.history?.length??0;
  const [runs,sets]=contracts[index],count=runs+sets;
  box.append(el('p',laid?tr('Select one card to discard or add to a group.','Elige una carta para descartar o añadir a un grupo.'):contractTitle(index)+tr(' · Select one group at a time.',' · Elige un grupo a la vez.')));
  first.forEach((group,i)=>box.append(el('p',tr('Group ','Grupo ')+(i+1)+' · '+group.map(textCard).join(' '))));
  handCards(box,true);const actions=el('div','','controls');box.append(actions);
  if(!first.length)button(actions,tr('Discard selected card','Descartar carta elegida'),()=>step('discard',selection[0]),true,selection.length!==1);
  if(!laid){
    const setsReady=first.filter(g=>meldRank(g)).length;
    const valid=(setsReady<sets && meldRank(selection))||(first.length-setsReady<runs && straight(selection));
    if(first.length+1===count){
      button(actions,tr('Lay down all groups','Bajar todos los grupos'),()=>step('open',[...first,selection]),true,!valid);
    }else{
      button(actions,tr('Set group ','Preparar grupo ')+(first.length+1)+' / '+count,()=>{first.push(selection);selection=[];render();},false,!valid);
    }
    if(first.length)button(actions,tr('Reset selection','Volver a elegir'),()=>{selection=[];first=[];render();});
    else{
      const plan=suggested(h,index);
      if(plan)button(actions,tr('Use suggested groups','Usar grupos sugeridos'),()=>{first=plan.slice(0,-1);selection=plan.at(-1);render();});
    }
  }else if(selection.length===1){
    game.melds.forEach((m,i)=>{if(fits(selection[0],m))button(actions,tr('Add to ','Añadir a ')+'#'+(i+1)+' · '+name(m.owner)+' · '+m.rank,()=>step('add',[selection[0],i]));});
  }
}
function showSteals(table){
  clearTimeout(stealTimer);
  const ageLimit=30000;
  const now=Date.now();
  const entries=(game.steals??[]).filter(e=>now-e.at<ageLimit);
  table.querySelector('.steal-log')?.remove();
  if(!entries.length)return;
  const log=el('aside','','steal-log');
  log.setAttribute('aria-label',tr('Recent steals','Robos recientes'));
  log.append(el('strong',tr('Recent steals','Robos recientes')));
  for(const e of entries)log.append(el('p',name(e.player)+' · '+textCard(e.card)));
  table.querySelector('.players').after(log);
  stealTimer=setTimeout(()=>{if(table.isConnected)showSteals(table);},Math.max(1,entries.at(-1).at+ageLimit-now));
}
function scheduleBot(){
  const action=choose(game);
  const delay=action[0]==='pass'?650:game.last?.type==='claim'?1900:1350;
  timer=setTimeout(()=>step(...action),delay);
}
function appendMelds(container,owner){
  const list=el('div','','laid-groups');
  for(const [i,meld] of game.melds.entries()){
    if(meld.owner!==owner)continue;
    const group=el('div','','laid-group');
    group.append(el('span','#'+(i+1),'group-number'));
    for(const c of meld.cards)group.append(el('span',textCard(c),'laid-card'+(red(c)?' red':'')));
    list.append(group);
  }
  if(list.childElementCount)container.append(list);
}
let seatObserver;
function render(){
  seatObserver?.disconnect();
  clearTimeout(timer);
  document.documentElement.lang=lang;
  for(const l of ['en','es'])document.getElementById(l).setAttribute('aria-pressed',l===lang);
  document.querySelector('#subtitle').textContent=contractTitle(game?.history?.length??0);
  document.querySelector('#storage').textContent=unavailable?tr('This browser could not save your hand.','Este navegador no pudo guardar tu mano.'):'';
  if(!game){setup();return;}
  if(game.result?.player_id)window.continentalRecordHand?.(game.result);
  if(game.ended || ['done','blocked'].includes(game.phase)){root.style.minHeight='';root.replaceChildren();results();return;}
  const viewportY=window.scrollY;
  const rulesOpen=root.querySelector('details')?.open??false;
  const view=document.createDocumentFragment();
  const s=game,actor=s.phase==='claim'?s.claimant:s.turn;
  const table=panel(tr('At the table','En la mesa'),'felt',view);
  const seats=el('div','','players');
  for(let p=1;p<4;p++){
    const seat=el('div','','seat'+(actor===p?' active':''));
    seat.dataset.recipient=p;
    const portrait=el('span','','portrait');
    portrait.setAttribute('aria-hidden','true');
    portrait.style.backgroundPositionX=((p-1)*50)+'%';
    const label=el('div',name(p));
    label.append(el('small',s.hands[p].length+tr(' cards',' cartas')));
    if(s.history?.length)label.append(el('small',tr('Score · ','Puntos · ')+matchScore(s.history,p)));
    seat.append(portrait,label);
    const column=el('div','','seat-column');
    column.append(seat);
    appendMelds(column,p);
    seats.append(column);
  }
  table.append(seats);showSteals(table);
  const piles=el('div','','piles');
  const pileButtons={};
  for(const type of ['discard','stock']){
    const isStock=type==='stock';
    const count=isStock?s.stock.length:s.pile.length;
    const stack=el('button','','pile pile-control');stack.type='button';stack.disabled=true;pileButtons[type]=stack;
    const top=count?(isStock?cardBack():card(s.pile.at(-1))):el('span','—','card empty-pile');
    top.dataset.pile=type;
    top.setAttribute('aria-hidden',isStock?'true':'false');
    if(count>1)top.classList.add('stacked');
    stack.append(top,el('strong',isStock?tr('Draw pile · ','Mazo · ')+count:tr('Discard','Descarte')));
    piles.append(stack);
  }
  table.append(piles);
  if(s.last?.type==='discard')table.append(el('p',name(s.last.player)+' · '+tr('discarded ','descartó ')+textCard(s.last.card),'note'));
  const box=panel(tr('Your hand','Tu mano')+' · '+s.hands[0].length,'panel',view);
  box.dataset.recipient=0;
  if(s.history?.length)box.append(el('small',tr('Your match score · ','Tus puntos · ')+matchScore(s.history,0)));
  appendMelds(box,0);
  let watchSeats;
  if(s.melds.length){
    const counts=el('div','','hand-counts');
    for(let p=1;p<4;p++)counts.append(el('span',name(p)+' · '+s.hands[p].length));
    counts.setAttribute('aria-label',tr('Cards remaining','Cartas restantes'));
    box.prepend(counts);
    const update=()=>{counts.hidden=seats.getBoundingClientRect().bottom>0;};
    watchSeats=()=>{update();seatObserver=new IntersectionObserver(update);seatObserver.observe(seats);};
  }
  if(actor===0 && s.phase==='play')playControls(box);
  else{
    const message=actor!==0?name(actor)+' · '+tr('thinking…','pensando…'):s.phase==='claim'?tr('The discard was passed. Take it before the draw?','Pasaron del descarte. ¿Lo tomas antes del robo?'):opened(s,0)?tr('You have laid down. Draw from the stock.','Ya bajaste. Roba del mazo.'):tr('Your turn. Choose where to draw.','Tu turno. Elige de dónde robar.');
    const prompt=el('p',message,'turn');prompt.setAttribute('role','status');box.append(prompt);
    if(actor===0){
      const actions=el('div','','controls');box.append(actions);
      const linkPile=(type,control)=>{const pile=pileButtons[type];pile.disabled=control.disabled;pile.setAttribute('aria-label',control.textContent);pile.onclick=()=>control.click()};
      if(s.phase==='claim'){
        linkPile('discard',button(actions,s.policy==='penalty'?tr('Take discard + penalty card','Tomar descarte + penalización'):tr('Take discard','Tomar descarte'),()=>step('claim'),true,s.stock.length+s.pile.length-1<(s.policy==='penalty'?2:1)));
        button(actions,tr('Pass','Pasar'),()=>step('pass'));
      }else{
        linkPile('stock',button(actions,tr('Draw from stock','Robar del mazo'),()=>step('stock'),true));
        if(!opened(s,0))linkPile('discard',button(actions,tr('Take discard','Tomar descarte'),()=>step('discardPile'),false,!s.pile.length));
      }
    }
    handCards(box);
  }
  const details=el('details'),summary=el('summary',tr('Table rules','Reglas de la mesa'));details.append(summary,el('p',tr('Two decks, 11 cards each. Clockwise from the active player, the first person to accept a passed discard gets it. After laying down, draw only from the stock. Add matching cards to any group on your turn. Empty your hand to win. If the stock runs out, older discards are shuffled back in.','Dos barajas, 11 cartas por persona. En sentido horario, quien acepte primero un descarte rechazado se lo lleva. Tras bajar tus grupos, roba solo del mazo. Añade cartas a cualquier grupo en tu turno. Gana quien se quede sin cartas. Si se agota el mazo, se barajan los descartes anteriores.')),el('p',tr('Out-of-turn discard · ','Descarte fuera de turno · ')+({penalty:tr('one penalty card','una carta de penalización'),free:tr('no penalty','sin penalización'),off:tr('disabled','desactivado')})[s.policy]));
  details.append(el('p',tr('Red aces are wild. A trio needs two natural cards. A straight needs at least three natural cards, all of one suit, in a sequence of four or more. A black ace can be low or high. Play the matching card on a red ace to move the ace to an open end of the same straight. Wilds at either end can move to the other end to fill a gap. A full 13-card straight is closed.','Los ases rojos son comodines. Un trío requiere dos cartas naturales. Una escalera requiere al menos tres cartas naturales del mismo palo en una secuencia de cuatro o más. Un as negro puede ser bajo o alto. Si juegas la carta que representa un as rojo, el as pasa a un extremo libre de la misma escalera. Los comodines de un extremo pueden pasar al otro para completar la secuencia. Una escalera de 13 cartas queda cerrada.')));
  button(details,tr('Replace this hand…','Cambiar esta mano…'),()=>setup(s.policy,s.history??[]));box.append(details);
  details.open=rulesOpen;
  endControl(box);
  // Keep enough document below the current viewport, even when turn controls shrink.
  const spareBelow=document.documentElement.scrollHeight-document.documentElement.clientHeight-viewportY;
  root.style.minHeight=viewportY>0?Math.ceil(Math.max(0,root.getBoundingClientRect().height-Math.max(0,spareBelow)))+'px':'';
  root.replaceChildren(view);
  watchSeats?.();
  if(window.scrollY!==viewportY)window.scrollTo(window.scrollX,viewportY);
  if(actor!==0)scheduleBot();
}
for(const l of ['en','es'])document.getElementById(l).onclick=()=>{lang=l;try{localStorage.setItem('continental-language',l);}catch{}render();};
render();
