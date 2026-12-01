export const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const suits = ['♣','♦','♥','♠'];
export const rank = id => ranks[id % 13];
export const suit = id => suits[Math.floor(id / 13) % 4];
export const red = id => ['♥','♦'].includes(suit(id));
export const wild = id => rank(id) === 'A' && red(id);
export const points = id => wild(id) ? 15 : rank(id) === 'A' ? 20 : Math.min(10, id % 13 + 1);
export const sum = cards => cards.reduce((n,c) => n + points(c),0);
const top = cards => cards.at(-1);
const entropy = new Uint32Array(256);
let cursor = entropy.length;
function randomBelow(limit) {
  const ceiling = 0x100000000 - (0x100000000 % limit);
  let value;
  do {
    if(cursor === entropy.length){crypto.getRandomValues(entropy);cursor=0;}
    value=entropy[cursor++];
  } while(value>=ceiling);
  return value%limit;
}
function shuffle(cards) {
  for (let i=cards.length-1;i>0;i--) {
    const j=randomBelow(i+1);
    [cards[i],cards[j]]=[cards[j],cards[i]];
  }
  return cards;
}
export function deal(policy='penalty',history=[]) {
  const stock=Array.from({length:104},(_,i)=>i);
  for(let pass=0;pass<5;pass++)shuffle(stock);
  const middle=stock.splice(20+randomBelow(15),32+randomBelow(18));
  const split=1+randomBelow(middle.length-1);
  stock.unshift(...middle.splice(0,split));
  stock.push(...middle);
  for(let pass=0;pass<3;pass++)shuffle(stock);
  const hands=Array.from({length:4},()=>[]);
  for(let i=0;i<11;i++) for(const hand of hands) hand.push(stock.pop());
  return {version:1,ordered:true,recent:[],history,policy,stock,hands,pile:[stock.pop()],melds:[],turn:history.length%4,phase:'draw',claimant:null,winner:null,double:false,last:null};
}
export function meldRank(cards) {
  const naturals=cards.filter(c=>!wild(c));
  return cards.length>=3 && naturals.length>=2 && naturals.every(c=>rank(c)===rank(naturals[0])) ? rank(naturals[0]) : null;
}
export function roundScores(s){
  return s.hands.map((h,i)=>i===s.winner?0:sum(h)*(s.double?2:1));
}
export function nextHand(s){
  const history=s.history??[];
  if(s.phase==='blocked')return deal(s.policy,history);
  if(s.phase!=='done'||history.length)return null;
  return deal(s.policy,[roundScores(s)]);
}
function sequence(cards,start){
  const remaining=cards.slice(),ordered=[];
  for(let i=0;i<cards.length;i++){
    const r=ranks[(start+i-1)%13];
    let at=remaining.findIndex(c=>!wild(c)&&rank(c)===r);
    if(at<0)at=remaining.findIndex(wild);
    if(at<0)return null;
    ordered.push(remaining.splice(at,1)[0]);
  }
  return ordered;
}
export function straight(cards){
  if(cards.length<4||cards.length>13)return null;
  const naturals=cards.filter(c=>!wild(c));
  if(naturals.length<3||naturals.some(c=>suit(c)!==suit(naturals[0])))return null;
  for(let start=1;start+cards.length-1<=14;start++){
    const ordered=sequence(cards,start);
    if(ordered)return {kind:'run',rank:suit(naturals[0]),start,cards:ordered};
  }
  return null;
}
function straightAndTrio(hand){
  const wilds=hand.filter(wild);
  let best=null,bestPoints=-1;
  for(const r of ranks){
    const matches=hand.filter(c=>!wild(c)&&rank(c)===r);
    if(matches.length<2)continue;
    for(const color of suits){
      const shared=matches.find(c=>suit(c)===color);
      for(const reserve of shared!==undefined&&matches.length>2?[undefined,shared]:[undefined]){
        const trio=matches.filter(c=>c!==reserve);
        const needed=Math.max(0,3-trio.length);
        if(needed>wilds.length)continue;
        const pool=hand.filter(c=>!wild(c)&&suit(c)===color&&!trio.includes(c));
        if(pool.length<3)continue;
        for(let start=1;start<=11;start++){
          const run=[],available=wilds.slice(needed);
          let naturalCount=0;
          for(let end=start;end<=14 && end-start<13;end++){
            const c=pool.find(id=>rank(id)===ranks[(end-1)%13]);
            if(c!==undefined){run.push(c);naturalCount++;}
            else if(available.length)run.push(available.pop());
            else break;
            if(run.length<4||naturalCount<3)continue;
            const set=[...trio,...wilds.slice(0,needed),...available];
            const score=sum(set)+sum(run);
            if(score>bestPoints){bestPoints=score;best=[run.slice(),set];}
          }
        }
      }
    }
  }
  return best;
}
export function suggested(hand,second=false) {
  if(second)return straightAndTrio(hand);
  const wilds=hand.filter(wild);
  const groups=ranks.map(r=>hand.filter(c=>!wild(c)&&rank(c)===r)).filter(g=>g.length>=2);
  let best=null, value=-1;
  for(let i=0;i<groups.length;i++) for(let j=i;j<groups.length;j++) {
    const a=groups[i].slice(), b=i===j?a.splice(0,2):groups[j].slice();
    if(a.length<2)continue;
    if(i===j && a.length>3)b.push(a.pop());
    const w=wilds.slice();
    if(a.length<3 && w.length)a.push(w.pop());
    if(b.length<3 && w.length)b.push(w.pop());
    if(a.length<3 || b.length<3)continue;
    a.push(...w);
    const v=sum(a)+sum(b);
    if(v>value){best=[a,b];value=v;}
  }
  return best;
}
export const opened=(s,p)=>s.melds.some(m=>m.owner===p);
function extendRun(card,m){
  if(m.cards.length>=13 || (!wild(card)&&suit(card)!==m.rank))return null;
  const cards=m.cards.slice();
  const slot=wild(card)?-1:cards.findIndex((id,i)=>wild(id)&&rank(card)===ranks[(m.start+i-1)%13]);
  if(slot>=0){
    const joker=cards[slot];
    cards[slot]=card;
    // Keep all other ranks fixed. Move the displaced ace to the lower end when possible.
    if(m.start>1)return {start:m.start-1,cards:[joker,...cards]};
    return {start:m.start,cards:[...cards,joker]};
  }
  const end=m.start+cards.length;
  if(end<=14 && (wild(card)||rank(card)===ranks[(end-1)%13]))return {start:m.start,cards:[...cards,card]};
  if(m.start>1 && (wild(card)||rank(card)===ranks[m.start-2]))return {start:m.start-1,cards:[card,...cards]};
  return null;
}
export const fits=(card,m)=>m.kind==='run'?!!extendRun(card,m):wild(card)||rank(card)===m.rank;
const remove=(hand,c)=>hand.splice(hand.indexOf(c),1);
function stockDraw(s) {
  if(!s.stock.length && s.pile.length>1){
    const visible=s.pile.pop();
    s.stock=shuffle(s.pile);s.pile=[visible];
  }
  return s.stock.pop();
}
function takeDiscard(s,player,steal=false) {
  const card=s.pile.pop();
  s.hands[player].unshift(card);
  const turn=s.completedTurns??0;
  s.pickups=[...(s.pickups??[]),{player,rank:rank(card),turn}].slice(-16);
  if(steal)s.steals=[{player,card,at:Date.now()},...(s.steals??[])].slice(0,2);
}
function drawForTurn(s) {
  const c=stockDraw(s);
  if(c===undefined){s.phase='blocked';return;}
  s.hands[s.turn].unshift(c);s.phase='play';s.claimant=null;
}
function offerAfter(s,seat) {
  for(let next=(seat+1)%4;next!==s.turn;next=(next+1)%4){
    if(!opened(s,next)){s.phase='claim';s.claimant=next;return;}
  }
  drawForTurn(s);
}
function finish(s,p,double=false){
  if(!s.hands[p].length){s.phase='done';s.winner=p;s.double=double;}
}
export function act(s,action,arg) {
  const p=s.turn,h=s.hands[p];
  if(s.phase==='draw'){
    if(action==='discardPile' && !opened(s,p) && s.pile.length){takeDiscard(s,p);s.phase='play';return true;}
    if(action!=='stock')return false;
    if(s.policy==='off'||!s.pile.length)drawForTurn(s);
    else offerAfter(s,p);
    return true;
  }
  if(s.phase==='claim'){
    if(action==='pass'){
      offerAfter(s,s.claimant);
      return true;
    }
    if(action!=='claim'||opened(s,s.claimant))return false;
    const available=s.stock.length+Math.max(0,s.pile.length-1);
    if(available<(s.policy==='penalty'?2:1))return false;
    const receiver=s.claimant;
    if(s.policy==='penalty')s.hands[receiver].unshift(stockDraw(s));
    takeDiscard(s,receiver,true);
    s.last={type:'claim',player:receiver};
    drawForTurn(s);return true;
  }
  if(s.phase!=='play')return false;
  if(action==='open'){
    if(opened(s,p)||!Array.isArray(arg)||arg.length!==2||!arg.every(Array.isArray))return false;
    const groups=arg.map(g=>meldRank(g)?{rank:meldRank(g),cards:g.slice()}:straight(g));
    if(groups.some(g=>!g)||groups.filter(g=>g.kind==='run').length!==(s.history?.length?1:0))return false;
    const cards=arg.flat();
    if(new Set(cards).size!==cards.length||!cards.every(c=>h.includes(c)))return false;
    const first=!s.melds.length;
    groups.forEach(g=>s.melds.push({...g,owner:p}));
    cards.forEach(c=>remove(h,c));finish(s,p,first);return true;
  }
  if(action==='add'){
    const [c,i]=arg,m=s.melds[i];
    if(!opened(s,p)||!h.includes(c)||!m)return false;
    if(m.kind==='run'){
      const extended=extendRun(c,m);
      if(!extended)return false;
      Object.assign(m,extended);
    }else{
      if(!fits(c,m))return false;
      m.cards.push(c);
    }
    remove(h,c);
    finish(s,p);return true;
  }
  if(action==='discard' && h.includes(arg)){
    s.completedTurns=(s.completedTurns??0)+1;remove(h,arg);s.pile.push(arg);s.last={type:'discard',player:p,card:arg};finish(s,p);
    if(s.phase!=='done'){s.turn=(p+1)%4;s.phase='draw';}
    return true;
  }
  return false;
}
// Decisions use only the acting player's cards and the public table.
function usefulness(card,hand,laid,melds){
  if(wild(card))return 100;
  if(laid)return melds.some(m=>fits(card,m))?90:0;
  return Math.min(3,hand.filter(c=>c!==card && !wild(c)&&rank(c)===rank(card)).length)*15;
}
export function choose(s){
  const p=s.phase==='claim'?s.claimant:s.turn,h=s.hands[p],laid=opened(s,p);
  const visible=top(s.pile), plan=laid?null:suggested(h,!!s.history?.length);
  const protectedCards=new Set(plan?.flat()??[]);
  const spare=h.filter(c=>!protectedCards.has(c));
  const turn=s.completedTurns??0;
  const next=(p+1)%4;
  const keepForMeld=c=>{
    const setValue=usefulness(c,h,laid,s.melds);
    if(!s.history?.length || laid || wild(c))return setValue;
    const near=new Set(h.filter(id=>!wild(id)&&suit(id)===suit(c)&&id%13!==c%13&&Math.abs(id%13-c%13)<=3).map(rank));
    return Math.max(setValue,near.size*12);
  };
  const pickupValue=c=>{
    if(!plan)return keepForMeld(c);
    if(wild(c)||plan.some(g=>meldRank(g)===rank(c)))return 60;
    return 0;
  };
  if(s.phase==='claim')return [!(plan && s.policy==='penalty') && !laid && visible!==undefined && pickupValue(visible)>=30 && s.stock.length+Math.max(0,s.pile.length-1)>=(s.policy==='penalty'?2:1)?'claim':'pass'];
  if(s.phase==='draw')return [!laid && visible!==undefined && pickupValue(visible)>=15 && Math.random()<0.93?'discardPile':'stock'];
  if(plan){
    // Once another player opens, the double is gone and laying off becomes possible.
    const patience=[20,24,16,28][p];
    // Several costly leftovers make waiting for a double riskier as the hand progresses.
    const exposedPoints=sum(spare)-Math.max(0,...spare.map(points));
    const waitUntil=patience-(exposedPoints>=30?4:0)+(spare.length===2?4:0);
    if(spare.length<=1 || s.melds.length || turn>=waitUntil || s.stock.length<=8)return ['open',plan];
  }
  if(laid)for(const c of h){const i=s.melds.findIndex(m=>fits(c,m));if(i>=0)return ['add',[c,i]];}
  function keepValue(c){
    let risk=0;
    for(const event of s.pickups??[]){
      const age=turn-event.turn;
      if(age>=12 || event.player===p || opened(s,event.player) || event.rank!==rank(c))continue;
      if(event.player!==next && s.policy==='off')continue;
      risk=Math.max(risk,(event.player===next?22:14)*(1-age/12));
    }
    // Keep the opening intact. Surplus matching ranks may later fit a public group.
    return keepForMeld(c)+risk-points(c);
  }
  return ['discard',spare.reduce((best,c)=>keepValue(c)<keepValue(best)?c:best)];
}
