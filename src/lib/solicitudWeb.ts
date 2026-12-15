import { errorTelefono, limpiarTelefono } from './telefono';
interface Config { apiKey:string; projectId:string; appId:string; siteKey:string; endpoint:string; }

// Mensajes que sí se muestran tal cual al cliente. Cualquier otro error (en inglés,
// técnico o de Firebase) se cambia por un mensaje general en español.
class AvisoCliente extends Error {}
const MSG_TIEMPO = 'La conexión tardó demasiado. Revisa tu internet y reintenta, o escríbenos por WhatsApp.';
const MSG_RED = 'No pudimos conectarnos. Revisa tu internet y reintenta, o escríbenos por WhatsApp.';
const MSG_SERVIDOR = 'En este momento no pudimos recibir tu solicitud. Reintenta en unos minutos o escríbenos por WhatsApp.';
const MSG_GENERAL = 'No pudimos confirmar el envío. Reintenta o escríbenos por WhatsApp.';

/** Rechaza con el aviso de tiempo agotado si la señal se aborta antes de que la promesa termine. */
function antesDelLimite<T>(promesa: Promise<T>, signal: AbortSignal): Promise<T> {
 if(signal.aborted) return Promise.reject(new AvisoCliente(MSG_TIEMPO));
 return new Promise<T>((resolve,reject)=>{
  const alAbortar = () => reject(new AvisoCliente(MSG_TIEMPO));
  signal.addEventListener('abort',alAbortar,{once:true});
  promesa.then(resolve,reject).finally(()=>signal.removeEventListener('abort',alAbortar));
 });
}

function mensajeDeError(error: unknown, signal: AbortSignal): string {
 if(error instanceof AvisoCliente) return error.message;
 if(signal.aborted || (error instanceof DOMException && (error.name==='AbortError' || error.name==='TimeoutError'))) return MSG_TIEMPO;
 return MSG_GENERAL;
}

/** Lee el cuerpo como JSON sin fallar si el servidor devolvió HTML u otra cosa. */
function leerJson(texto: string): Record<string, unknown> | null {
 try {
  const valor: unknown = JSON.parse(texto);
  return typeof valor==='object' && valor!==null ? valor as Record<string, unknown> : null;
 } catch { return null; }
}
export function initSolicitudWeb(form: HTMLFormElement) {
 const config = JSON.parse(form.dataset.config ?? '{}') as Config;
 const estado = form.querySelector<HTMLElement>('#sol-estado')!;
 const fieldset = form.querySelector<HTMLFieldSetElement>('fieldset')!;
 const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
 const buttonText = button.querySelector<HTMLElement>('.sol-btn-texto') ?? button;
 const exito = form.querySelector<HTMLElement>('.sol-exito');
 const telefono = form.querySelector<HTMLInputElement>('#sol-telefono');
 const revisarTelefono = () => telefono?.setCustomValidity(errorTelefono(telefono.value));
 telefono?.addEventListener('input',()=>{
  const limpio = limpiarTelefono(telefono.value);
  if(limpio!==telefono.value) {
   const cursor = limpiarTelefono(telefono.value.slice(0,telefono.selectionStart ?? telefono.value.length)).length;
   telefono.value = limpio;
   telefono.setSelectionRange(cursor,cursor);
  }
  revisarTelefono();
 });
 const setButton = (state: 'idle'|'enviando'|'ok') => {
  button.classList.toggle('is-enviando', state==='enviando');
  button.classList.toggle('is-ok', state==='ok');
  buttonText.textContent = state==='enviando' ? 'Enviando…' : state==='ok' ? '¡Enviada!' : 'Enviar solicitud';
 };
 let requestId = crypto.randomUUID();
 let sending = false;
 let appCheckPromise: Promise<import('firebase/app-check').AppCheck> | null = null;
 form.addEventListener('input',()=>{ if(sending) return; requestId = crypto.randomUUID(); if(estado.classList.contains('sol-estado-ok')){estado.textContent='';estado.classList.remove('sol-estado-ok');} });
 async function appCheck() {
  if(!appCheckPromise) appCheckPromise = (async()=>{
   const [{initializeApp,getApps},{initializeAppCheck,ReCaptchaEnterpriseProvider}] = await Promise.all([import('firebase/app'),import('firebase/app-check')]);
   const app = getApps().find(a=>a.name==='public-inquiries') ?? initializeApp({apiKey:config.apiKey,projectId:config.projectId,appId:config.appId},'public-inquiries');
   return initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(config.siteKey),isTokenAutoRefreshEnabled:false});
  })().catch(error=>{appCheckPromise=null;throw error;});
  return appCheckPromise;
 }
 // Confirmación visual: el botón se vuelve verde con un check y luego un panel
 // cubre el formulario desde el botón; a los pocos segundos vuelve a la forma normal.
 async function celebrar(ref: string) {
  setButton('ok');
  if(!exito) { form.reset(); return; }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { gsap } = await import('gsap');
  await new Promise(r=>setTimeout(r, reduce ? 300 : 650));
  const arriba = form.getBoundingClientRect().top;
  if(arriba < 70 || arriba > window.innerHeight*0.5) { window.scrollBy({top: arriba - 90, behavior: reduce ? 'auto' : 'smooth'}); await new Promise(r=>setTimeout(r, reduce ? 0 : 450)); }
  const strong = exito.querySelector('.sol-exito-ref strong'); if(strong) strong.textContent = ref;
  const f = form.getBoundingClientRect(), b = button.getBoundingClientRect();
  const x = b.left + b.width/2 - f.left, y = b.top + b.height/2 - f.top;
  const radio = Math.hypot(Math.max(x, f.width-x), Math.max(y, f.height-y));
  const contenido = exito.querySelectorAll('.sol-exito-titulo, .sol-exito-texto, .sol-exito-ref, .sol-exito-otra');
  const otra = exito.querySelector<HTMLButtonElement>('.sol-exito-otra');
  exito.hidden = false;
  otra?.focus({preventScroll:true});
  await new Promise<void>(resolve=>{
   let cerrado = false;
   const cerrar = () => {
    if(cerrado) return; cerrado = true;
    entrada.kill();
    form.reset(); // mientras el panel aún tapa el formulario
    otra?.removeEventListener('click', cerrar);
    gsap.to(exito, {autoAlpha:0, y: reduce ? 0 : -8, duration: reduce ? .2 : .45, ease:'power2.in', onComplete:()=>{
     exito.hidden = true; gsap.set(exito, {clearProps:'all'}); setButton('idle');
     estado.focus({preventScroll:true});
     gsap.fromTo(fieldset, {autoAlpha:0, y: reduce ? 0 : 10}, {autoAlpha:1, y:0, duration:.4, ease:'power2.out', clearProps:'all'});
     resolve();
    }});
   };
   otra?.addEventListener('click', cerrar);
   const entrada = gsap.timeline({defaults:{ease:'power3.out'}, onComplete:cerrar});
   if(reduce) {
    entrada.fromTo(exito, {autoAlpha:0}, {autoAlpha:1, duration:.25})
     .set('.sol-exito-circulo, .sol-exito-check', {strokeDashoffset:0}, 0)
     .to({}, {duration:5});
   } else {
    entrada.fromTo(exito, {clipPath:`circle(0px at ${x}px ${y}px)`}, {clipPath:`circle(${radio}px at ${x}px ${y}px)`, duration:.7, ease:'power2.inOut'})
     .fromTo(exito.querySelector('.sol-exito-icono'), {scale:.6, autoAlpha:0}, {scale:1, autoAlpha:1, duration:.5, ease:'back.out(1.8)'}, '-=.25')
     .fromTo(exito.querySelector('.sol-exito-circulo'), {strokeDashoffset:151}, {strokeDashoffset:0, duration:.6, ease:'power2.inOut'}, '<')
     .fromTo(exito.querySelector('.sol-exito-check'), {strokeDashoffset:36}, {strokeDashoffset:0, duration:.35, ease:'power2.out'}, '-=.15')
     .fromTo(exito.querySelector('.sol-exito-onda'), {scale:.8, opacity:.35}, {scale:1.9, opacity:0, duration:.9, ease:'power2.out'}, '<')
     .fromTo(contenido, {y:14, autoAlpha:0}, {y:0, autoAlpha:1, duration:.5, stagger:.08}, '-=.7')
     .fromTo(exito.querySelector('.sol-exito-barra'), {scaleX:1}, {scaleX:0, duration:5.5, ease:'none'}, '-=.2');
   }
  });
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(sending) return;
 revisarTelefono();
 if(!form.reportValidity()) return;
  const data = new FormData(form);
  const payload = {requestId,nombre:String(data.get('nombre')??'').trim(),telefono:String(data.get('telefono')??'').trim(),consulta:String(data.get('consulta')??'').trim(),consentimiento:data.get('consentimiento')==='on',website:String(data.get('website')??'')};
  sending=true;fieldset.disabled=true;form.setAttribute('aria-busy','true');setButton('enviando');estado.classList.remove('sol-estado-ok');estado.textContent='Estamos registrando tu solicitud…';
  const controller = new AbortController();
  const timeout = window.setTimeout(()=>controller.abort(),30000);
  try {
   const token = await antesDelLimite((async()=>{
    const {getToken} = await import('firebase/app-check');
    return getToken(await appCheck(),false);
   })(),controller.signal);
   const response = await fetch(config.endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Firebase-AppCheck':token.token},body:JSON.stringify(payload),signal:controller.signal,credentials:'omit'})
    .catch(error=>{ throw controller.signal.aborted ? new AvisoCliente(MSG_TIEMPO) : error instanceof TypeError ? new AvisoCliente(MSG_RED) : error; });
   const result = leerJson(await response.text());
   if(!response.ok) throw new AvisoCliente(typeof result?.error==='string' && result.error.trim() ? result.error : MSG_SERVIDOR);
   if(!result) throw new AvisoCliente(MSG_SERVIDOR);
   if(result.referencia!==requestId) throw new AvisoCliente('No recibimos confirmación del registro. Reintenta o escríbenos por WhatsApp.');
   const ref = `#${String(result.referencia).slice(0,8).toUpperCase()}`;
   estado.classList.add('sol-estado-ok');
   estado.textContent=`✓ ¡Tu solicitud fue enviada con éxito! Referencia ${ref}. Te contactaremos para cotizar; tu reserva queda pendiente de confirmación.`;
   requestId=crypto.randomUUID();estado.focus({preventScroll:true});
   clearTimeout(timeout);
   await celebrar(ref).catch(()=>{ if(exito) exito.hidden = true; form.reset(); });
  } catch(error) {
   estado.textContent=`${mensajeDeError(error,controller.signal)} Tus datos siguen en el formulario.`;
   estado.focus();
  } finally {clearTimeout(timeout);sending=false;fieldset.disabled=false;form.removeAttribute('aria-busy');setButton('idle');}
 });
}
