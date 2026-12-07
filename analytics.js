(() => {
  const page = document.documentElement.dataset.page || 'solo';
  if (page === 'watch' || !['playcontinental.com','www.playcontinental.com'].includes(location.hostname)) return;
  const preference = 'continental-analytics';
  const visitor = 'continental-visitor';
  const language = () => document.documentElement.lang === 'es' ? 'es' : 'en';
  const tr = (en, es) => language() === 'es' ? es : en;
  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  const restricted = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  const enabled = () => !restricted && read(preference) === 'yes';
  const device = /iPad|Tablet/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'Tablet' : /Mobi|Android/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop';
  let recentEvents = [];
  function send(event, details, id) {
    const now = Date.now();
    recentEvents = recentEvents.filter(item => now-item.time < 60000);
    const key = event==='player_feedback' ? event : JSON.stringify([event,details,id]);
    if (recentEvents.length >= 20 || recentEvents.some(item => item.key === key && now-item.time < 3000)) {
      return Promise.resolve({ok:false});
    }
    recentEvents.push({key,time:now});
    const properties = {
      $process_person_profile: false, $device_type: device, language: language(), mode: page,
      $host: location.hostname, $pathname: location.pathname,
      $current_url: location.origin + location.pathname, ...details
    };
    return fetch('https://continental-events.ryan-phone-private-gateway.workers.dev/events', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: {'Content-Type':'text/plain;charset=UTF-8'},
      body: JSON.stringify({distinct_id:id,event,properties})
    });
  }
  window.trackContinental = (event, details = {}) => {
    if (!enabled()) return;
    try {
      let id = read(visitor);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(visitor,id);
      }
      send(event,details,id).catch(()=>{});
    } catch { /* Storage or network restrictions must never interrupt play. */ }
  };
  function view() {
    let source = '$direct';
    if (document.referrer) {
      try { source = new URL(document.referrer).hostname || source; } catch {}
    }
    window.trackContinental('$pageview', {$referring_domain:source});
  }
  const tools = document.createElement('div');
  tools.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;padding:8px;font:14px system-ui;color:#174637;background:#f3f7f3;border-radius:10px;margin:8px auto;max-width:900px';
  const dialog = document.createElement('dialog');
  dialog.style.cssText='width:min(360px,85vw);border:1px solid #aac5b8;border-radius:14px;padding:20px;color:#173f33;background:white;font:16px system-ui';
  function button(parent,label,action) {
    const b=document.createElement('button');
    b.type='button'; b.textContent=label; b.onclick=action;
    b.style.cssText='font:600 14px system-ui;padding:8px 12px;border-radius:8px;background:white;color:#17533e;border:1px solid #82a696;width:auto;margin:2px;min-height:36px';
    parent.append(b);return b;
  }
  function feedback() {
    dialog.replaceChildren();
    const title=document.createElement('strong');
    title.textContent=tr('How can we improve Continental?','¿Cómo podemos mejorar Continental?');
    const category=document.createElement('select');
    category.setAttribute('aria-label',tr('Feedback type','Tipo de comentario'));
    for(const [value,en,es] of [['bug','Report a bug','Informar de un error'],['rule','Game rule','Regla del juego'],['idea','Suggest a feature','Sugerir una función'],['other','General feedback','Comentario general']]){
      category.add(new Option(tr(en,es),value));
    }
    const message=document.createElement('textarea');
    message.maxLength=800;message.rows=4;
    message.placeholder=tr('Leave out names, emails and room codes.','Omite nombres, correos y códigos de sala.');
    message.setAttribute('aria-label',tr('Comment','Comentario'));
    for(const field of [category,message])field.style.cssText='display:block;width:100%;box-sizing:border-box;margin:12px 0;font:16px system-ui;color:#173f33;background:white;padding:8px';
    const info=document.createElement('p');
    info.setAttribute('role','status');
    info.textContent=tr('Your comment and current game mode will go to PostHog.','Tu comentario y el modo de juego se enviarán a PostHog.');
    dialog.append(title,category,message,info);
    const submit=button(dialog,tr('Send feedback','Enviar comentario'),async()=>{
      if(!message.value.trim()){message.focus();return;}
      submit.disabled=true;
      try {
        const response=await send('player_feedback',{category:category.value,comment:message.value.trim(),$geoip_disable:true},crypto.randomUUID());
        if(!response.ok)throw Error();
        message.remove();category.remove();submit.remove();
        info.textContent=tr('Thank you for your feedback!','¡Gracias por tu comentario!');
      } catch {
        info.textContent=tr('Could not send. Please try again in a minute.','No se pudo enviar. Inténtalo en un minuto.');
        submit.disabled=false;
      }
    });
    button(dialog,tr('Close','Cerrar'),()=>dialog.close());
    dialog.showModal();
  }
  function draw(change=false) {
    tools.replaceChildren();
    if(!restricted && (change || !read(preference))){
      const text=document.createElement('span');
      text.textContent=tr('Allow PostHog to measure visits, return visits and game results using a browser ID?', '¿Permites que PostHog mida visitas, regresos y resultados con un identificador del navegador?');
      tools.append(text);
      function decide(choice){
        const wasEnabled=enabled();
        try {
          localStorage.setItem(preference,choice);
          if(choice==='no')localStorage.removeItem(visitor);
        } catch {text.textContent=tr('Storage unavailable. Analytics off.','Almacenamiento no disponible. Análisis desactivado.');return;}
        if(enabled()&&!wasEnabled)view();
        draw();
      }
      button(tools,tr('Allow','Permitir'),()=>decide('yes'));
      button(tools,tr('Decline','Rechazar'),()=>decide('no'));
    } else if(!restricted){
      button(tools,enabled()?tr('Analytics on','Análisis activo'):tr('Analytics off','Análisis desactivado'),()=>draw(true));
    }
    button(tools,tr('Feedback','Comentarios'),feedback);
  }
  document.querySelector('main nav').after(tools);
  document.body.append(dialog);
  new MutationObserver(records=>{if(records.some(r=>r.oldValue!==document.documentElement.lang))draw();}).observe(document.documentElement,{attributes:true,attributeOldValue:true,attributeFilter:['lang']});
  draw();view();
})();
