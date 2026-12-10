import {comprobarAcceso,vigilarAcceso} from './motrix-acceso.js';

const aviso=document.getElementById('motrix-acceso-aviso');
try{
  const acceso=await comprobarAcceso();
  if(acceso.permitido){
    document.documentElement.removeAttribute('data-motrix-acceso');
    aviso.hidden=true;
  }else{
    aviso.querySelector('p').textContent=acceso.mensaje;
  }
  vigilarAcceso(acceso);
}catch{
  aviso.querySelector('p').textContent='No pudimos comprobar tu acceso. Vuelve a cargar la página.';
}
