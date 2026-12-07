(()=>{
 const params=new URLSearchParams(location.search);
 if(document.documentElement.dataset.page==='watch')return;
 const returning=/^#(access_token|error)=/.test(location.hash);
 // Preview until outbound mail is configured for public registration.
 if(!returning&&!params.has('account')&&!localStorage.getItem('sb-zfftwaupolssoplbjxbs-auth-token'))return;
 const client=supabase.createClient('https://zfftwaupolssoplbjxbs.supabase.co','sb_publishable_x1Dtj5jD0IvB9G4_AxMGIg_9Ie2HShk');
 const tr=(en,es)=>document.documentElement.lang==='es'?es:en;
 const btn=document.createElement('button'),d=document.createElement('dialog');
 btn.type='button';btn.style.marginRight='auto';
 (document.querySelector('.language-switch')||document.querySelector('main nav div')).prepend(btn);
 d.setAttribute('aria-labelledby','account-title');
 d.innerHTML=`<style>#player-account{width:min(92vw,390px);padding:24px;background:#fffdf6;color:#153c31;border:0;border-radius:18px;box-shadow:0 20px 70px #0004;font:16px/1.5 system-ui}#player-account::backdrop{background:#031f19aa}#player-account h2{font: bold 25px Georgia;margin:0 0 14px;color:inherit}#player-account input,#player-account select,#player-account button{box-sizing:border-box;width:100%;font:inherit;padding:10px;border-radius:9px;margin:5px 0 12px;border:1px solid #aec4b7;background:white;color:inherit}#player-account button[type=submit]{background:#14523f;color:white}#player-account p{font:inherit;color:inherit;margin:8px 0}#player-account [hidden]{display:none}</style>
 <h2 id="account-title"></h2><p id="intro"></p><form><label><span></span><input required></label><label id="suit"><span></span><select aria-label="Avatar"><option>♠</option><option>♥</option><option>♦</option><option>♣</option></select></label><button type="submit"></button></form><p role="status"></p><button type="button" id="logout"></button><button type="button" id="close-account"></button>`;
 d.id='player-account';document.body.append(d);
 const q=s=>d.querySelector(s),form=q('form'),field=q('input'),suit=q('select'),send=q('[type=submit]'),status=q('[role=status]'),logout=q('#logout');
 let user=null,profile=null,ready=false;
 const label=()=>btn.textContent=user?(profile?.avatar||'♠')+' '+tr('Profile','Perfil'):tr('Sign in','Entrar');
 new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function show(){
  label();status.textContent='';
  q('h2').textContent=user?tr('Player profile','Perfil de jugador'):tr('Sign in by email','Entrar por correo');
  q('#intro').textContent=user?user.email:tr('Preview for project team members. You can always play as a guest.','Vista previa para el equipo del proyecto. Siempre puedes jugar sin cuenta.');
  q('label span').textContent=user?tr('Display name','Nombre de jugador'):tr('Email','Correo electrónico');
  field.type=user?'text':'email';field.autocomplete=user?'nickname':'email';field.maxLength=user?32:254;field.value=profile?.display_name||'';
  q('#suit').hidden=logout.hidden=!user;suit.value=profile?.avatar||'♠';q('#suit span').textContent='Avatar';
  send.textContent=user?tr('Save profile','Guardar perfil'):tr('Email me a link','Enviar enlace');
  logout.textContent=tr('Sign out','Cerrar sesión');q('#close-account').textContent=tr('Close','Cerrar');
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
   const {data,error}=await client.from('player_profiles').select('display_name,avatar').eq('id',id).maybeSingle();
   if(user?.id!==id)return;profile=data;label();if(returning||d.open)show();
   if(error)status.textContent=tr('Unable to load your profile.','No se pudo cargar tu perfil.');
  },0)
 });
})();
