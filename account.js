(()=>{
 if(document.documentElement.dataset.page==='watch')return;
 const returning=/^#(access_token|error)=/.test(location.hash);
 const client=supabase.createClient('https://zfftwaupolssoplbjxbs.supabase.co','sb_publishable_x1Dtj5jD0IvB9G4_AxMGIg_9Ie2HShk');
 const tr=(en,es)=>document.documentElement.lang==='es'?es:en;
 const btn=document.createElement('button'),d=document.createElement('dialog');
 btn.type='button';btn.style.marginRight='auto';
 (document.querySelector('.language-switch')||document.querySelector('main nav div')).prepend(btn);
 d.setAttribute('aria-labelledby','account-title');
 d.innerHTML=`<style>#player-account{width:min(92vw,390px);padding:24px;background:#fffdf6;color:#153c31;border:0;border-radius:18px;box-shadow:0 20px 70px #0004;font:16px/1.5 system-ui}#player-account::backdrop{background:#031f19aa}#player-account h2{font: bold 25px Georgia;margin:0 0 14px;color:inherit}#player-account input,#player-account select,#player-account button{box-sizing:border-box;width:100%;font:inherit;padding:10px;border-radius:9px;margin:5px 0 12px;border:1px solid #aec4b7;background:white;color:inherit}#player-account button[type=submit]{background:#14523f;color:white}#player-account p{font:inherit;color:inherit;margin:8px 0}#player-account [hidden]{display:none}</style>
 <h2 id="account-title"></h2><p id="intro"></p><section id="account-info"></section><form><label><span></span><input required></label><label id="suit"><span></span><select aria-label="Avatar"><option>♠</option><option>♥</option><option>♦</option><option>♣</option></select></label><button type="submit"></button></form><p role="status"></p><button type="button" id="logout"></button><button type="button" id="close-account"></button>`;
 d.id='player-account';document.body.append(d);
 const q=s=>d.querySelector(s),form=q('form'),field=q('input'),suit=q('select'),send=q('[type=submit]'),status=q('[role=status]'),logout=q('#logout');
 let user=null,profile=null,ready=false;
 const info=q('#account-info');
 function cell(tag,text){const element=document.createElement(tag);element.textContent=text;return element}
 function showBenefits(){
  const table=document.createElement('table');
  table.append(cell('caption',tr('Membership Benefits','Beneficios de la membresía')));
  const header=table.createTHead().insertRow();
  for(const title of [tr('Feature','Función'),tr('Free','Gratis'),'Premium'])header.append(cell('th',title));
  const body=table.createTBody();
  const features=[
    ['Solo gameplay','Juego individual',true],['Manual scoring','Anotación manual',true],
    ['Join multiplayer games','Unirse a partidas multijugador',true],['Basic statistics','Estadísticas básicas',true],
    ['Ad-free experience','Juego sin anuncios'],['Unlimited private hosting','Crear salas privadas sin límite'],
    ['Custom house rules','Reglas personalizadas'],['Historical statistics','Estadísticas históricas'],
    ['Custom card designs','Diseños de cartas personalizados'],['Family leagues','Ligas familiares']
  ];
  function row(label,free,premium){const line=body.insertRow();line.append(cell('th',label),cell('td',free),cell('td',premium))}
  for(const [en,es,included] of features)row(tr(en,es),included?'✓':'—','✓');
  row(tr('Monthly price','Precio mensual'),tr('Free','Gratis'),'$2.99');
  row(tr('Annual price','Precio anual'),tr('Free','Gratis'),'$24.99');
  info.replaceChildren(cell('p',tr('Planned memberships after beta. All available services are free through March 2027.','Planes previstos después de la beta. Todos los servicios disponibles son gratis hasta marzo de 2027.')),table);
 }
 window.continentalPlayerId=()=>user?.id;
 const queueKey=id=>'continental-pending-hands-'+id;
 const loadQueue=id=>JSON.parse(localStorage.getItem(queueKey(id))||'{}');
 const inFlight=new Set();
 async function syncHand(result){
  if(!user || result.player_id!==user.id)return;
  const id=user.id, key=result.match_id+'/'+result.hand_number;
  if(inFlight.has(key))return;
  inFlight.add(key);
  try{
   const {error}=await client.from('solo_hand_results').upsert(result,{onConflict:'player_id,match_id,hand_number',ignoreDuplicates:true});
   if(error)return;
   const queue=loadQueue(id);delete queue[key];localStorage.setItem(queueKey(id),JSON.stringify(queue));
   if(user?.id===id && d.open)showStats();
  }finally{inFlight.delete(key)}
 }
 window.continentalRecordHand=result=>{
  if(!result.player_id)return;
  const queue=loadQueue(result.player_id);
  queue[result.match_id+'/'+result.hand_number]=result;
  localStorage.setItem(queueKey(result.player_id),JSON.stringify(queue));
  syncHand(result).catch(()=>{});
 };
 function flushQueue(){if(user)Object.values(loadQueue(user.id)).forEach(result=>syncHand(result).catch(()=>{}))}
 window.addEventListener('online',flushQueue);
 async function showStats(){
  const id=user?.id;if(!id)return;
  const title=cell('h3',tr('Solo game statistics','Estadísticas de juego individual'));
  info.replaceChildren(title,cell('p',tr('Loading…','Cargando…')));
  const {data,error}=await client.from('my_solo_statistics').select('*').single();
  if(user?.id!==id)return;
  if(error){info.replaceChildren(title,cell('p',tr('Statistics are temporarily unavailable.','Las estadísticas no están disponibles por el momento.')));return}
  if(!data.hands){info.replaceChildren(title,cell('p',tr('Finish a solo hand while signed in to see your statistics here.','Completa una mano individual con tu sesión iniciada para ver tus estadísticas.')));return}
  const list=document.createElement('table');
  for(const [label,value] of [[tr('Completed hands','Manos completadas'),data.hands],[tr('Hands won','Manos ganadas'),data.hands_won],[tr('Average points per hand','Promedio de puntos por mano'),data.average_points],[tr('Completed matches','Partidas completadas'),data.matches],[tr('Matches won or tied for first','Partidas ganadas o empatadas en primer lugar'),data.matches_won]]){
   const row=list.insertRow();row.append(cell('th',label),cell('td',String(value)));
  }
  info.replaceChildren(title,list);
 }
 const label=()=>btn.textContent=user?(profile?.avatar||'♠')+' '+tr('Profile','Perfil'):tr('Sign in','Entrar');
 new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function show(){
  label();status.textContent='';
  q('h2').textContent=user?tr('Player profile','Perfil de jugador'):tr('Sign in by email','Entrar por correo');
  q('#intro').textContent=user?user.email:tr('Register with an email link to save your solo game statistics.','Regístrate con un enlace por correo para guardar tus estadísticas de juego individual.');
  q('label span').textContent=user?tr('Display name','Nombre de jugador'):tr('Email','Correo electrónico');
  field.type=user?'text':'email';field.autocomplete=user?'nickname':'email';field.maxLength=user?32:254;field.value=profile?.display_name||'';
  q('#suit').hidden=logout.hidden=!user;suit.value=profile?.avatar||'♠';q('#suit span').textContent='Avatar';
  send.textContent=user?tr('Save profile','Guardar perfil'):tr('Email me a link','Enviar enlace');
  logout.textContent=tr('Sign out','Cerrar sesión');q('#close-account').textContent=tr('Close','Cerrar');
  if(user)showStats();else showBenefits();
  if(!d.open)d.showModal();
 }
 btn.onclick=show;q('#close-account').onclick=()=>d.close();
 logout.onclick=async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)status.textContent=error.message;else d.close()};
 form.onsubmit=async e=>{
  e.preventDefault();const value=field.value.trim();if(!value){field.focus();return}
  send.disabled=true;status.textContent='…';
  try{
   if(!user){
    const {error}=await client.auth.signInWithOtp({email:value,options:{emailRedirectTo:'https://playcontinental.com'}});
    if(error)throw error;status.textContent=tr('Check your inbox for a sign-in link.','Revisa tu correo para entrar.');
   }else{
    const values={display_name:value,avatar:suit.value};
    const table=client.from('player_profiles');
    const {error}=await (profile?table.update(values).eq('id',user.id):table.insert(values)).select().single();
    if(error)throw error;profile=values;label();status.textContent=tr('Profile saved.','Perfil guardado.');
   }
  }catch{status.textContent=tr('Unable to complete this request. Check your connection or try again later.','No se pudo completar. Revisa tu conexión o inténtalo más tarde.')}
  finally{send.disabled=false}
 };
 label();btn.disabled=true;
 client.auth.onAuthStateChange((event,session)=>{
  if(ready&&user?.id===session?.user?.id)return;
  ready=true;user=session?.user||null;profile=null;label();btn.disabled=false;
  if(!user){if(d.open)d.close();if(returning&&event==='INITIAL_SESSION'){show();status.textContent=tr('Link expired or invalid. Request a new one.','Enlace vencido o inválido. Solicita otro.')}return}
  const id=user.id;
  setTimeout(async()=>{
   flushQueue();
   const {data,error}=await client.from('player_profiles').select('display_name,avatar').eq('id',id).maybeSingle();
   if(user?.id!==id)return;profile=data;label();if(returning||d.open)show();
   if(error)status.textContent=tr('Unable to load your profile.','No se pudo cargar tu perfil.');
  },0)
 });
})();
