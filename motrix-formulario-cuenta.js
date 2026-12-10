import {auth, cuentaActual} from './motrix-cuenta.js';

const el=id=>document.getElementById(id);
const form=el('cuenta');
const email=form.elements.email;
const password=form.elements.password;
const status=el('estado');
let mode='entrar';
let recovery=false;

function mostrarFormulario(action){
  mode=action;
  el('perfil').hidden=true;
  form.hidden=false;
  el('correo-label').hidden=action==='nueva';
  el('clave-label').hidden=action==='recuperar';
  email.required=action!=='nueva';
  password.required=action!=='recuperar';
  password.autocomplete=action==='entrar'?'current-password':'new-password';
  el('enviar').textContent={entrar:'Entrar',registro:'Solicitar cuenta',recuperar:'Enviar enlace',nueva:'Guardar contraseña'}[action];
  el('registro').textContent=action==='entrar'?'Crear cuenta':'Volver al inicio de sesión';
  el('registro').hidden=recovery;
  el('recuperar').hidden=action==='recuperar'||recovery;
}

async function actualizar(){
  const cuenta=await cuentaActual();
  if(!cuenta){
    mostrarFormulario('entrar');
    status.textContent='Entra con tu correo o solicita una cuenta.';
    return;
  }
  form.hidden=true;
  el('perfil').hidden=false;
  el('correo').textContent=cuenta.email;
  el('abrir-reto').hidden=cuenta.estado!=='aprobado';
  status.textContent={
    pendiente:'Tu solicitud está pendiente de aprobación.',
    aprobado:'Cuenta aprobada. Tu avance del Reto se guardará en tu cuenta.',
    suspendido:'Tu acceso personal está suspendido. Comunícate con el administrador.'
  }[cuenta.estado]??'Consulta al administrador sobre tu solicitud.';
}

function errorVisible(error){
  if(error.code==='invalid_credentials')return 'Revisa tu correo y tu contraseña.';
  if(error.code==='email_not_confirmed')return 'Abre el mensaje de confirmación que enviamos a tu correo.';
  if(error.code==='weak_password')return 'Elige una contraseña más segura.';
  if(error.code==='over_email_send_rate_limit')return 'Espera unos minutos antes de solicitar otro correo.';
  return 'No se pudo completar la operación. Vuelve a intentarlo.';
}

auth.auth.onAuthStateChange(event=>{
  if(event==='PASSWORD_RECOVERY'){
    recovery=true;
    mostrarFormulario('nueva');
    status.textContent='Escribe tu nueva contraseña.';
  }
});

el('registro').onclick=()=>mostrarFormulario(mode==='entrar'?'registro':'entrar');
el('recuperar').onclick=()=>mostrarFormulario('recuperar');
el('actualizar').onclick=()=>actualizar().catch(error=>{status.textContent=errorVisible(error);});
el('salir').onclick=async()=>{
  const {error}=await auth.auth.signOut({scope:'local'});
  if(error){status.textContent=errorVisible(error);return;}
  await actualizar();
};

form.onsubmit=async event=>{
  event.preventDefault();
  el('enviar').disabled=true;
  const correo=email.value.trim();
  const clave=password.value;
  const callback=new URL('./cuenta.html',location.href).href;
  try{
    if(mode==='registro'){
      const {error}=await auth.auth.signUp({email:correo,password:clave,options:{emailRedirectTo:callback}});
      if(error)throw error;
      status.textContent='Revisa tu correo y abre el enlace para confirmar tu cuenta.';
    }else if(mode==='recuperar'){
      const {error}=await auth.auth.resetPasswordForEmail(correo,{redirectTo:callback});
      if(error)throw error;
      status.textContent='Si el correo tiene una cuenta, recibirás un enlace para cambiar tu contraseña.';
    }else if(mode==='nueva'){
      const {error}=await auth.auth.updateUser({password:clave});
      if(error)throw error;
      recovery=false;
      await actualizar();
    }else{
      const {error}=await auth.auth.signInWithPassword({email:correo,password:clave});
      if(error)throw error;
      await actualizar();
    }
  }catch(error){status.textContent=errorVisible(error);}
  finally{password.value='';el('enviar').disabled=false;}
};

await auth.auth.getSession();
if(!recovery)await actualizar().catch(error=>{mostrarFormulario('entrar');status.textContent=errorVisible(error);});
