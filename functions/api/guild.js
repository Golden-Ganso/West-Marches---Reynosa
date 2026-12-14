import { json, rows } from '../_shared.js';
export async function onRequestGet({env}) {
  try {
    const [r,o] = await Promise.all([
      env.DB.prepare('SELECT * FROM guild_rooms ORDER BY floor,id').all(),
      env.DB.prepare('SELECT * FROM guild_objects ORDER BY floor,id').all()
    ]);
    return json({ok:true,rooms:rows(r),objects:rows(o)});
  } catch(e) {console.error(e);return json({ok:false,error:'Error al cargar el gremio'},500)}
}
