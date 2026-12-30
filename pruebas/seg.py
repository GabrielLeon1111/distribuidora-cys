import subprocess,sys,json
P=['psql','-h','/tmp','-p','5544','-U','postgres','-d','cys','-AtqX','-v','ON_ERROR_STOP=1']
U=dict(adm=1,caj=2,pre=3,ven=4,ven2=5,nadie=6)
def q(u,sql,aal='aal1'):
    if u=='anon':pre="set local role anon;"
    elif u=='pg':pre=""
    else:pre="set local role authenticated;select set_config('request.jwt.claims','%s',true) \\g /dev/null\n"%json.dumps({'sub':'00000000-0000-0000-0000-00000000000%d'%U[u],'aal':aal})
    r=subprocess.run(P,input="begin;"+pre+sql+"\n;rollback;",capture_output=True,text=True)
    return ('ERR '+r.stderr.split('ERROR:')[1].split('\n')[0].strip()) if r.returncode else r.stdout.strip()
bad=0;n=0
def t(name,got,exp):
    global bad,n;n+=1
    ok=exp(got) if callable(exp) else got==str(exp)
    if not ok:bad+=1;print('FALLA',name,'->',got)
no=lambda g:g.startswith('ERR')
tabs=q('pg',"select string_agg(tablename,',' order by 1) from pg_tables where schemaname='public'").split(',')
M={}
for x in tabs:
    t('anon '+x,q('anon',f'select count(*) from {x}'),no);t('sin cuenta '+x,q('nadie',f'select count(*) from {x}'),0)
    M[x]={u:q(u,f'select count(*) from {x}') for u in('adm','caj','pre','ven')}
print(json.dumps(M,indent=None).replace('},','},\n'))
# privado
for x in('producto_costos','factura_item_costos','caja_resultados','pagos','gastos','actividad','compras','movimientos_stock','proveedores','timbrados'):
    for u in('caj','pre','ven'):t(f'{u} no ve {x}',M[x][u],0)
t('ven solo su cliente y libres',q('ven',"select string_agg(nombre,',' order by nombre) from clientes"),'Libre,San Juan')
t('ven2',q('ven2',"select string_agg(nombre,',' order by nombre) from clientes"),'Libre,Ña Elsa')
t('ven pedidos 3 meses',q('ven','select count(*) from pedidos'),1);t('ven items',q('ven','select count(*) from pedido_items'),1)
t('pre pedidos',q('pre','select count(*) from pedidos'),2);t('caj pedidos',q('caj','select count(*) from pedidos'),1);t('pre facturas',q('pre','select count(*) from facturas'),0)
t('caj facturas: vieja pagada no, vieja por cobrar si',q('caj','select string_agg(correlativo::text,\',\' order by 1) from facturas'),'2,3')
t('ven facturas',q('ven','select string_agg(correlativo::text,\',\') from facturas'),'2');t('adm facturas',q('adm','select count(*) from facturas'),3);t('ven2 facturas',q('ven2','select count(*) from facturas'),0)
t('datos personales',q('ven','select count(*) from empleado_datos'),1);t('nombres',q('ven','select count(*) from empleados'),5)
# escribir
for u in('caj','pre','ven'):
    t(u+' precio',q(u,"with x as(update productos set precio_venta=1 returning 1) select count(*) from x"),0)
    t(u+' rol',q(u,"with x as(update empleados set rol='administrador' returning 1) select count(*) from x"),0)
    t(u+' permisos',q(u,"insert into permisos_quitados values(4,'crear_cliente')"),no)
    t(u+' gasto',q(u,"insert into gastos(tipo,monto,fecha,cargado_por) values('x',1,current_date,1)"),no)
for u in('adm','caj','pre','ven'):
    for s in("update productos set stock=999","update productos set reservado=1","insert into pedidos(id,cliente_id,vendedor_id,levantado_en) values(gen_random_uuid(),'10000000-0000-0000-0000-000000000001',4,now())","update pedidos set estado='cancelado'","update facturas set total=1","delete from facturas","insert into pagos(factura_id,caja_id,metodo,monto,recibido_por) values('30000000-0000-0000-0000-000000000002',1,'efectivo',1,2)","insert into movimientos_stock(producto_id,tipo,cantidad,motivo,empleado_id) values(1,'ajuste',5,'x',1)","delete from actividad","update cajas set monto_inicial=1","delete from productos","update producto_costos set costo_promedio=1","select app.registrar()","update empleados set usuario_id=null"):
        t(u+': '+s[:50],q(u,s),no)
t('adm precio',q('adm',"with x as(update productos set precio_venta=39000 where id=1 returning 1) select count(*) from x"),1)
t('adm comision',q('adm',"with x as(update producto_costos set comision_pct=4 returning 1) select count(*) from x"),2)
t('queda registrado',q('adm',"update productos set precio_venta=39000 where id=1;select empleado_id||accion||(datos->'precio_venta'->>'antes') from actividad order by id desc limit 1"),'1cambio38500')
t('adm producto nuevo',q('adm',"insert into productos(codigo,nombre,precio_venta) values('N1','Nuevo',5000);select count(*) from producto_costos"),3)
# clientes
# 05: quién lo creó lo pone el servidor; la app ya no lo manda
C="insert into clientes(nombre,ruc,vendedor_id) values('N','%s',%s);select 'ok'"
t('ven crea',q('ven',C%('1234567',4)),'ok');t('ven a nombre de otro',q('ven',C%('1234567',5)),no);t('ven finge autor',q('ven',"insert into clientes(nombre,ruc,vendedor_id,creado_por) values('N','1234567',4,5)"),no);t('ruc repetido de otro',q('ven',C%('3987112-9',4)),no);t('ruc malo',q('ven',C%('abc',4)),no)
t('autor lo pone el servidor',q('ven',C%('1234567',4)+";select creado_por from clientes where ruc='1234567'"),'ok\n4')
t('caj crea',q('caj',C%('1234567','null')),'ok');t('pre no crea',q('pre',C%('1234567','null')),no)
t('ven edita los suyos',q('ven',"with x as(update clientes set telefono='1' where vendedor_id=4 returning 1) select count(*)>0 from x"),'t');t('ven no edita ajenos',q('ven',"with x as(update clientes set telefono='1' where vendedor_id is distinct from 4 returning 1) select count(*) from x"),0)
t('ven no pasa el suyo a otro',q('ven',"update clientes set vendedor_id=5 where vendedor_id=4"),no)
t('mismo nombre sin ruc pide direccion',q('caj',"insert into clientes(nombre) values('Repetido');insert into clientes(nombre) values('repetido')"),lambda g:g.startswith('ERR NOMBRE_REPETIDO'))
def con(sql,u,s,**k):   # cambio temporal como servidor y luego como usuario
    c="begin;"+sql+";set local role authenticated;select set_config('request.jwt.claims','%s',true) \\g /dev/null\n"%json.dumps({'sub':'00000000-0000-0000-0000-00000000000%d'%U[u],**k})+s+"\n;rollback;"
    r=subprocess.run(P,input=c,capture_output=True,text=True);return ('ERR '+r.stderr.split('ERROR:')[1].split('\n')[0].strip()) if r.returncode else r.stdout.strip()
t('sin permiso no crea',con("insert into permisos_quitados values(4,'crear_cliente')",'ven',C%('1234567',4,4)),no)
t('bloqueado no ve nada',con("update empleados set estado='bloqueado' where id=4",'ven','select (select count(*) from productos)+(select count(*) from clientes)+(select count(*) from empleados)'),0)
t('codigo exigido aal1',con("update negocio set codigo_para_admin=true" if 0 else "alter table negocio disable trigger negocio_cuidar;update negocio set codigo_para_admin=true",'adm','select count(*) from gastos',aal='aal1'),0)
t('codigo exigido aal2',con("alter table negocio disable trigger negocio_cuidar;update negocio set codigo_para_admin=true",'adm','select count(*) from gastos',aal='aal2'),1)
t('no se encierra',q('adm','update negocio set codigo_para_admin=true'),'ERR PRIMERO_ENTRA_CON_EL_CODIGO')
# reglas, incluso con la clave del servidor
S=lambda s,e:t('servidor: '+s[:60],q('pg',s),e)
S('select costo_promedio from producto_costos where producto_id=1','32000.00');S('select stock from productos where id=1',60)
for s,e in(("update productos set stock=5 where id=1",'ERR EL_STOCK_SOLO'),("insert into movimientos_stock(producto_id,tipo,cantidad,motivo,empleado_id) values(1,'averiado',-61,'x',1)",'ERR STOCK_INSUF'),("update empleados set estado='bloqueado' where id=1",'ERR TIENE_QUE_QUEDAR'),("update empleados set estado='eliminado' where id=2",'ERR TIENE_LA_CAJA'),("update empleados set estado='eliminado' where id=4",'ERR TIENE_FACTURAS'),("update empleados set estado='eliminado' where id=5",'ERR TIENE_PEDIDOS'),("delete from empleados where id=3",'ERR NO_SE_PUEDE_BORRAR'),("update facturas set total=5",'ERR LA_FACTURA'),("update factura_items set precio=5",'ERR LA_FACTURA'),("delete from facturas",'ERR NO_SE'),("update movimientos_stock set cantidad=1",'ERR NO_SE'),("insert into cajas(cajero_id,monto_inicial) values(2,1)",'ERR duplicate'),("insert into cajas(cajero_id,monto_inicial) values(1,0)",'ERR new row'),("update cajas set cerrada_en=now()",'ERR new row'),
  ("insert into pedido_items(pedido_id,producto_id,cantidad,precio) values('20000000-0000-0000-0000-000000000001',1,1,1)",'ERR duplicate'),("insert into pedido_items(pedido_id,producto_id,forma_id,forma_nombre,unidades,cantidad,precio) values('20000000-0000-0000-0000-000000000001',1,1,'docena',12,1,1)",'ERR insert or update'),("update pedido_items set cantidad_preparada=5",'ERR new row'),
  ("insert into facturas(timbrado_id,correlativo,numero,caja_id,cliente_nombre,cliente_ruc,emitida_por,estado,total,pagada_en) values(1,3,'x',1,'x','1',2,'pagada',1,now())",'ERR duplicate'),("update facturas set estado='anulada' where correlativo=3",'ERR new row')):S(s,lambda g,e=e:g.startswith(e))
S("insert into movimientos_stock(producto_id,tipo,cantidad,motivo,empleado_id) values(1,'averiado',-2,'roto',1);select stock from productos where id=1",58)
S("update empleados set estado='bloqueado' where id=4;select 'ok'",'ok')
S("delete from auth.users where id='00000000-0000-0000-0000-000000000003';select nombre||coalesce(usuario_id::text,' sin cuenta') from empleados where id=3",'Luis sin cuenta')
# estructura
S("select count(*) from pg_class c where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity",0)
S("""select coalesce(string_agg(conrelid::regclass||'.'||conname,', '),'') from pg_constraint c where contype='f' and connamespace='public'::regnamespace and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and (i.indkey::int2[])[0:cardinality(c.conkey)-1] @> c.conkey)""",'')
S("select coalesce(string_agg(proname,','),'') from pg_proc where pronamespace='app'::regnamespace and proconfig is null",'')
S("select coalesce(string_agg(proname,',' order by proname),'') from pg_proc p where pronamespace='app'::regnamespace and has_function_privilege('authenticated',p.oid,'execute')",'abrir_caja,anular_factura,cancelar_pedido,cerrar_caja,clasificar_retiro,confirmar_pedido,desde_cuando,deshacer_cobro,devolver_a_preparacion,dia,empezar_pedido,es_admin,facturar_pedido,ganancias,guardar_pedido,mi_comision,mi_id,mi_rol,mover_stock,pasar_clientes,patron,por_cobrar,preparar_linea,puede,recibir_cobros,registrar_compra,registrar_devolucion,retirar_dinero,revisar_caja,sin_tildes,tope,vender_en_caja')
S("select count(*) from pg_proc p where pronamespace='app'::regnamespace and has_function_privilege('anon',p.oid,'execute')",0)
print(n,'pruebas,',bad,'fallas')
