const trialKey='motrix:inicio-prueba-24h:v1';
const sessionKey='motrix-supabase-session';
export const unDia=24*60*60*1000;

export function pruebaHasta(storage=localStorage,ahora=Date.now()){
  try{
    const value=storage.getItem(trialKey);
    if(value===null){
      storage.setItem(trialKey,String(ahora));
      return ahora+unDia;
    }
    const inicio=Number(value);
    return Number.isSafeInteger(inicio)&&inicio>0&&inicio<=ahora?inicio+unDia:0;
  }catch{return 0;}
}

export async function comprobarAcceso(){
  let cuenta=null, error=false;
  try{
    if(localStorage.getItem(sessionKey)){
      const {cuentaActual}=await import('./motrix-cuenta.js');
      cuenta=await cuentaActual();
    }
  }catch{error=true;}
  if(cuenta?.estado==='aprobado')return {permitido:true,cuenta,hasta:null,mensaje:''};
  const hasta=pruebaHasta();
  if(Date.now()<hasta)return {permitido:true,cuenta,hasta,mensaje:''};
  const mensaje=error?'No pudimos verificar tu cuenta. Vuelve a entrar para continuar.':({
    pendiente:'Tu prueba de 24 horas terminó. Tu solicitud está pendiente de aprobación.',
    suspendido:'Tu prueba de 24 horas terminó y tu cuenta está suspendida.'
  }[cuenta?.estado]??'Tu prueba de 24 horas terminó. Crea una cuenta docente o inicia sesión para continuar.');
  return {permitido:false,cuenta,hasta,mensaje};
}

export function vigilarAcceso(acceso,recargar=()=>location.reload()){
  if(acceso.hasta&&acceso.permitido)setTimeout(recargar,Math.max(0,acceso.hasta-Date.now()));
  addEventListener('storage',event=>{
    if(event.key!==sessionKey)return;
    // Una renovación de token mantiene el acceso y la cuenta.
    const usuario=value=>{try{return JSON.parse(value)?.user?.id??null;}catch{return null;}};
    if(usuario(event.oldValue)!==usuario(event.newValue))recargar();
  });
  document.addEventListener('visibilitychange',async()=>{
    if(document.visibilityState!=='visible'||!acceso.permitido)return;
    if(acceso.hasta&&Date.now()>=acceso.hasta){recargar();return;}
    if(!acceso.hasta){
      const siguiente=await comprobarAcceso();
      if(siguiente.cuenta?.estado!=='aprobado'||siguiente.cuenta.id!==acceso.cuenta.id)recargar();
    }
  });
}
