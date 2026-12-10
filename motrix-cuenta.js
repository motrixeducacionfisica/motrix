import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

const storageKey = 'motrix-supabase-session';
export const auth = createClient(
  'https://ksllnpgbteldidzbwmbj.supabase.co',
  'sb_publishable_hbFxmNQNGHBmWF6AE75dtw_FXOeCjo9',
  {auth:{storageKey, flowType:'pkce'}}
);

export async function cuentaActual() {
  const {data:{session},error} = await auth.auth.getSession();
  if (error) throw error;
  if (!session) return null;
  const {data:estado,error:requestError}=await auth.rpc('motrix_solicitar_acceso');
  if (requestError) throw requestError;
  return {id:session.user.id,email:session.user.email,estado};
}

async function leerAvance(id) {
  const {data,error}=await auth.from('motrix_avance').select('datos,actualizado_en')
    .eq('user_id',id).eq('seccion','reto').maybeSingle();
  if(error)throw error;
  return data;
}

function combinarAvances(local, remoto) {
  const solved=[...new Set([...(local.solved??[]),...(remoto.solved??[])])];
  const seen=[...new Set([...(local.seen??[]),...(remoto.seen??[]),...solved])];
  const turn=Math.max(local.turn??0,remoto.turn??0);
  const review={};
  for(const state of [local,remoto]){
    for(const [id,due] of Object.entries(state.review??{})){
      const shifted=turn+Math.max(0,due-(state.turn??0));
      review[id]=Math.min(review[id]??shifted,shifted);
    }
  }
  for(const id of solved)delete review[id];
  return {...local,solved,seen,turn,review};
}

export async function conectarReto() {
  const cuenta=await cuentaActual();
  if(cuenta?.estado!=='aprobado')return null;
  let remoto=await leerAvance(cuenta.id);
  let cola=Promise.resolve();
  async function actualizar(datos) {
    for(let intento=0;intento<3;intento++){
      const merged=remoto?combinarAvances(datos,remoto.datos):datos;
      const query=auth.from('motrix_avance');
      const result=remoto
        ?await query.update({datos:merged}).eq('user_id',cuenta.id).eq('seccion','reto')
          .eq('actualizado_en',remoto.actualizado_en).select('datos,actualizado_en').maybeSingle()
        :await query.insert({user_id:cuenta.id,seccion:'reto',datos:merged}).select('datos,actualizado_en').single();
      if(result.error&&result.error.code!=='23505')throw result.error;
      if(result.data){remoto=result.data;return;}
      remoto=await leerAvance(cuenta.id);
      if(!remoto&&intento>0)throw Error('No se pudo confirmar el permiso para guardar el avance.');
    }
    throw Error('No se pudo sincronizar el avance.');
  }
  return {id:cuenta.id,estado:remoto?.datos??null,combinar:combinarAvances,
    guardar(datos){const snapshot=structuredClone(datos);cola=cola.catch(()=>{}).then(()=>actualizar(snapshot));return cola;}};
}
