import {comprobarAcceso,vigilarAcceso} from './motrix-acceso.js';

const aviso=document.getElementById('motrix-acceso-aviso');

function mostrarReloj(hasta){
  const contenido=document.getElementById('contenido');
  if(!contenido)return;
  let texto='';
  function pintar(){
    const reloj=contenido.querySelector('[data-tiempo-prueba]');
    if(!reloj)return;
    if(reloj.textContent!==texto)reloj.textContent=texto;
    reloj.hidden=false;
  }
  function actualizar(){
    const segundos=Math.max(0,Math.ceil((hasta-Date.now())/1000));
    const horas=Math.floor(segundos/3600);
    const minutos=Math.floor(segundos%3600/60);
    const resto=segundos%60;
    texto=segundos?'Te quedan '+horas+' h '+String(minutos).padStart(2,'0')+' min '+String(resto).padStart(2,'0')+' s de prueba.':'La prueba gratuita ha terminado.';
    pintar();
    if(!segundos)clearInterval(intervalo);
  }
  const intervalo=setInterval(actualizar,1000);
  new MutationObserver(pintar).observe(contenido,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',actualizar);
  actualizar();
}

try{
  const acceso=await comprobarAcceso();
  if(acceso.permitido){
    document.documentElement.removeAttribute('data-motrix-acceso');
    aviso.hidden=true;
    if(acceso.hasta)mostrarReloj(acceso.hasta);
  }else{
    aviso.querySelector('p').textContent=acceso.mensaje;
  }
  vigilarAcceso(acceso);
}catch{
  aviso.querySelector('p').textContent='No pudimos comprobar tu acceso. Vuelve a cargar la página.';
}
