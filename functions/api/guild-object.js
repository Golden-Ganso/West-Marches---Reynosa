import {json,body,requireAdmin,num} from '../_shared.js';
const TYPES={bed:[2,1,false],chest:[1,1,true],trunk:[2,1,true],desk:[2,1,false],bookshelf:[1,2,true],table:[3,2,false],chair:[1,1,false],bench:[2,1,false],wardrobe:[1,2,true],barrel:[1,1,true],rack:[2,1,true],board:[2,1,true],trophy:[1,1,false],map:[2,1,false],altar:[2,2,false],plant:[1,1,false]};
const floors=['ground','basement'];
const validInt=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
async function placement(db,data,exclude=0){
  const floor=String(data.floor||'ground'),type=String(data.type||'');
  if(!floors.includes(floor)||!TYPES[type])return 'Planta o tipo inválido';
  const rot=Number(data.rotation||0);if(![0,90,180,270].includes(rot))return 'Rotación inválida';
  const [w0,h0]=TYPES[type],w=rot%180?h0:w0,h=rot%180?w0:h0;
  const x=Number(data.x),y=Number(data.y);
  if(!validInt(x,0,99)||!validInt(y,0,99))return 'Coordenadas inválidas';
  const rr=await db.prepare('SELECT * FROM guild_rooms WHERE floor=?').bind(floor).all();
  const room=(rr.results||[]).find(r=>x>=r.x&&y>=r.y&&x+w<=r.x+r.width&&y+h<=r.y+r.height);
  if(!room)return 'El mueble debe quedar completamente dentro de una habitación';
  const oo=await db.prepare('SELECT id,x,y,width,height,rotation FROM guild_objects WHERE floor=? AND id<>?').bind(floor,exclude).all();
  if((oo.results||[]).some(o=>x<o.x+o.width&&x+w>o.x&&y<o.y+o.height&&y+h>o.y))return 'El espacio está ocupado';
  return {roomId:room.id,width:w,height:h,isContainer:TYPES[type][2]?1:0};
}
export async function onRequest(context){
  const denied=requireAdmin(context);if(denied)return denied;
  const {request,env}=context,method=request.method.toUpperCase();
  if(!['POST','PUT','DELETE'].includes(method))return json({ok:false,error:'Método no permitido'},405);
  try{
    const d=await body(request),id=num(d.id);
    if(method==='DELETE'){
      if(!id)return json({ok:false,error:'ID inválido'},400);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM guild_container_items WHERE object_id=?').bind(id),
        env.DB.prepare('DELETE FROM guild_objects WHERE id=?').bind(id)
      ]);
      return json({ok:true});
    }
    const old=id?await env.DB.prepare('SELECT * FROM guild_objects WHERE id=?').bind(id).first():null;
    if(method==='PUT'&&!old)return json({ok:false,error:'Objeto no encontrado'},404);
    const obj={...old,...d};
    const name=String(obj.name||'').trim().slice(0,100);
    if(!name)return json({ok:false,error:'Nombre requerido'},400);
    const pos=await placement(env.DB,obj,method==='PUT'?id:0);
    if(typeof pos==='string')return json({ok:false,error:pos},400);
    const owner=String(obj.owner||'').slice(0,100)||null;
    const desc=String(obj.description||'').slice(0,2000);
    if(method==='POST'){
      const r=await env.DB.prepare('INSERT INTO guild_objects(room_id,floor,type,name,owner,x,y,width,height,rotation,description,is_container) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(pos.roomId,obj.floor,obj.type,name,owner,Number(obj.x),Number(obj.y),pos.width,pos.height,Number(obj.rotation||0),desc,pos.isContainer).run();
      return json({ok:true,id:r.meta.last_row_id},201);
    }
    await env.DB.prepare('UPDATE guild_objects SET room_id=?,floor=?,type=?,name=?,owner=?,x=?,y=?,width=?,height=?,rotation=?,description=?,is_container=? WHERE id=?').bind(pos.roomId,obj.floor,obj.type,name,owner,Number(obj.x),Number(obj.y),pos.width,pos.height,Number(obj.rotation||0),desc,pos.isContainer,id).run();
    return json({ok:true,id});
  }catch(e){console.error(e);return json({ok:false,error:'No fue posible guardar el objeto'},500)}
}
