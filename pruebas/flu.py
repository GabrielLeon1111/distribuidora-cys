import subprocess,json,threading
P=['psql','-h','/tmp','-p','5544','-U','postgres','-d','cys','-AtqX','-v','ON_ERROR_STOP=1']
U=dict(adm=1,caj=2,pre=3,ven=4,ven2=5)
def q(u,sql):
    pre="" if u=='pg' else "set local role authenticated;select set_config('request.jwt.claims','%s',true) \\g /dev/null\n"%json.dumps({'sub':'00000000-0000-0000-0000-00000000000%d'%U[u],'aal':'aal1'})
    r=subprocess.run(P,input="begin;"+pre+sql+"\n;commit;",capture_output=True,text=True)
    return ('ERR '+r.stderr.split('ERROR:')[1].split('\n')[0].strip()) if r.returncode else r.stdout.strip()
bad=n=0
def t(name,got,exp):
    global bad,n;n+=1
    got=str(got);ok=got.startswith(exp) if str(exp).startswith('ERR') else got==str(exp)
    if not ok:bad+=1;print('FALLA',name,'->',got,'| esperaba',exp)
S=lambda p:q('pg',f"select stock||'/'||reservado from productos where id={p}")
q('pg',"update timbrados set siguiente=4;update producto_costos set comision_pct=4")
A,B,Cc='40000000-0000-0000-0000-00000000000%d'%1,'40000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000003'
C1='10000000-0000-0000-0000-000000000001';C2=C1[:-1]+'2';C3=C1[:-1]+'3'
def g(u,id,cl,items):return q(u,f"select guardar_pedido('{id}','{cl}',now(),'{json.dumps(items)}')->>'total'")
L=[dict(producto_id=1,cantidad=10),dict(producto_id=2,forma_id=1,cantidad=3,detalle='talle 38'),dict(producto_id=2,cantidad=5,precio=1)]
t('guardar',g('ven',A,C1,L),10*38500+3*174000+5*15000);t('otra vez igual, no duplica',g('ven',A,C1,L),982000);t('lineas',q('pg',f"select count(*) from pedido_items where pedido_id='{A}'"),3)
t('cliente ajeno',g('ven',B,C2,L),'ERR CLIENTE_NO');t('cajero no',g('caj',B,C1,L),'ERR NO_AUTORIZADO');t('pedido ajeno',g('ven2',A,C3,L),'ERR NO_AUTORIZADO');t('vacio',g('ven',B,C1,[]),'ERR EL_PEDIDO_ESTA')
t('repetido',g('ven',B,C1,[L[0],L[0]]),'ERR PRODUCTO_REP');t('inexistente',g('ven',B,C1,[dict(producto_id=99,cantidad=1)]),'ERR PRODUCTO_NO');t('cero',g('ven',B,C1,[dict(producto_id=1,cantidad=0)]),'ERR CANTIDAD');t('forma de otro',g('ven',B,C1,[dict(producto_id=1,forma_id=1,cantidad=1)]),'ERR PRODUCTO_NO')
q('pg','update productos set precio_venta=39000 where id=1');t('precio viejo se respeta',g('ven',A,C1,L),982000);t('nuevo usa el nuevo',g('ven',B,C1,[dict(producto_id=1,cantidad=100)]),3900000)
t('ven no empieza',q('ven',f"select empezar_pedido('{A}')"),'ERR NO_AUT');t('empezar',q('pre',f"select empezar_pedido('{A}')"),'');t('ya no se cambia',q('ven',f"select guardar_pedido('{A}','{C1}',now(),'{json.dumps(L)}')->>'guardado'"),'false');t('ni se cancela',q('ven',f"select cancelar_pedido('{A}')"),'ERR EL_PEDIDO_YA')
it=dict(x.split('|') for x in q('pg',f"select producto_id||coalesce(forma_nombre,''),id from pedido_items where pedido_id='{A}'").split('\n'))
p=lambda k,c,m='null',u='pre':q(u,f"select preparar_linea('{it[k]}',{c},{m})")
t('confirmar antes',q('pre',f"select confirmar_pedido('{A}')"),'ERR FALTAN');t('otro no mete mano',p('1',1,u='adm'),'ERR LO_PREPARA');t('de mas',p('1',11),'ERR CANTIDAD')
p('1',10);t('aparta',S(1),'60/10');p('1',4);t('baja',S(1),'60/4');p('1','null');t('desmarca',S(1),'60/0');p('1',8);p('2docena',3);p('2',5);t('aparta docenas',S(2),'60/41')
t('sin motivo',q('pre',f"select confirmar_pedido('{A}')"),'ERR FALTA_EL');p('1',8,"'no_llego'")
t('caja no vende lo apartado',q('caj',f"select vender_en_caja(gen_random_uuid(),'[{{\"producto_id\":2,\"cantidad\":20}}]','[{{\"metodo\":\"efectivo\",\"monto\":300000}}]',300000)"),'ERR STOCK_INS')
t('ajuste bajo lo apartado',q('adm',"select mover_stock(2,'ajuste',40,'conteo')"),'ERR HAY_PROD')
t('facturar antes',q('caj',f"select facturar_pedido('{A}')"),'ERR EL_PEDIDO_NO');t('confirmar',q('pre',f"select confirmar_pedido('{A}')"),'preparado')
t('devolver a prep',q('caj',f"select devolver_a_preparacion('{A}')"),'');t('sigue apartado',S(2),'60/41');t('queda libre',q('pg',f"select preparador_id is null from pedidos where id='{A}'"),'t');t('sin empezar no confirma',q('pre',f"select confirmar_pedido('{A}')"),'ERR PRIMERO_EMPEZA');q('pre',f"select empezar_pedido('{A}')");q('pre',f"select confirmar_pedido('{A}')")
t('com en pedidos',q('ven',"select mi_comision(current_date-30,current_date)->>'en_pedidos'"),8*1540+3*6960+5*600+100*1560+3080)
t('facturar',q('caj',f"select x->>'numero'||' '||(x->>'total')||' '||(x->>'pendiente') from facturar_pedido('{A}') x"),'001-001-0000004 905000 905000');t('stock1',S(1),'52/0');t('stock2',S(2),'19/0');t('dos veces',q('caj',f"select facturar_pedido('{A}')"),'ERR EL_PEDIDO_NO')
F=q('pg',f"select id from facturas where pedido_id='{A}'");I=dict(x.split('|') for x in q('pg',f"select producto_id||coalesce(forma_nombre,''),id from factura_items where factura_id='{F}'").split('\n'))
t('iva',q('pg',f"select iva_10 from facturas where id='{F}'"),round(905000/11));t('costo guardado',q('pg',f"select costo||' '||comision from factura_item_costos where factura_item_id={I['1']}"),'32000.00 12320')
# anular y volver a facturar
t('ven no anula',q('ven',f"select anular_factura('{F}','x')"),'ERR NO_AUT');t('sin motivo',q('caj',f"select anular_factura('{F}',' ')"),'ERR FALTA');q('pg',"insert into permisos_quitados values(2,'anular_factura')");t('sin permiso',q('caj',f"select anular_factura('{F}','x')"),'ERR NO_AUT');q('pg','delete from permisos_quitados')
t('anular',q('caj',f"select anular_factura('{F}','mal')"),'');t('vuelve apartado',S(2),'60/41');t('otro numero',q('caj',f"select facturar_pedido('{A}')->>'numero'"),'001-001-0000005')
F=q('pg',f"select id from facturas where pedido_id='{A}' and estado='por_cobrar'");I=dict(x.split('|') for x in q('pg',f"select producto_id||coalesce(forma_nombre,''),id from factura_items where factura_id='{F}'").split('\n'))
dev=lambda f,i,c,d='null',u='caj':q(u,f"select x->>'monto'||' '||(x->>'pendiente') from registrar_devolucion('{f}','[{{\"factura_item_id\":{i},\"cantidad\":{c}}}]','roto',{d}) x")
t('dev impaga',dev(F,I['2docena'],1,"'efectivo'"),'174000 731000');t('stock dev',S(2),'31/0');t('dev de mas',dev(F,I['2docena'],3),'ERR CANTIDAD');t('por cobrar',q('ven',"select pendiente from por_cobrar() where numero like '%5'"),731000);t('por cobrar no es ajeno',q('ven2',"select count(*) from por_cobrar() where numero like '%5'"),0)
cob=lambda f,m:q('caj',f"select x->>'total' from recibir_cobros('[{{\"factura_id\":\"{f}\",\"metodo\":\"{m}\"}}]') x")
t('com por cobrar',q('ven',"select mi_comision(current_date-30,current_date)->>'por_cobrar'"),12320+2*6960+3000)
t('cobrar',cob(F,'efectivo'),731000);t('cobrar 2',cob(F,'efectivo'),'ERR ESA_FAC');t('com ganada',q('ven',"select mi_comision(current_date-30,current_date)->>'ganada'"),29240)
t('anular cobrada',q('caj',f"select anular_factura('{F}','x')"),'ERR YA_TIENE');t('deshacer',q('caj',f"select deshacer_cobro('{F}')"),'');t('de nuevo',cob(F,'transferencia'),731000)
t('dev pagada sin elegir',dev(F,I['2'],5),'ERR ELEGI');t('credito',dev(F,I['2'],5,"'credito_a_favor'"),'75000 0');t('no deshacer',q('caj',f"select deshacer_cobro('{F}')"),'ERR YA_TIENE')
# credito aplicado solo
g('ven',Cc,C1,[dict(producto_id=1,cantidad=2)]);q('pre',f"select empezar_pedido('{Cc}')");i=q('pg',f"select id from pedido_items where pedido_id='{Cc}'");q('pre',f"select preparar_linea('{i}',2)");q('pre',f"select confirmar_pedido('{Cc}')")
t('usa credito',q('caj',f"select x->>'credito_usado'||' '||(x->>'pendiente') from facturar_pedido('{Cc}') x"),'75000 3000');G=q('pg',f"select id from facturas where pedido_id='{Cc}'");gi=q('pg',f"select id from factura_items where factura_id='{G}'")
t('dev repone credito y salda',dev(G,gi,1),'39000 0');t('queda pagada',q('pg',f"select estado from facturas where id='{G}'"),'pagada');sal=lambda c:q('caj',f"select sum(monto) from creditos_cliente where cliente_id='{c}'");t('saldo',sal(C1),36000)
# caja
V='50000000-0000-0000-0000-000000000001'
def v(id,it,pg,tot,ex='',u='caj'):return q(u,f"select x->>'total' from vender_en_caja('{id}','{json.dumps(it)}','{json.dumps(pg)}',{tot}{ex}) x")
E=lambda m,k='efectivo':dict(metodo=k,monto=m)
t('precio cambiado',v(V,[dict(producto_id=1,cantidad=1)],[E(38500)],38500),'ERR CAMBIO');t('pago corto',v(V,[dict(producto_id=1,cantidad=1)],[E(30000)],39000),'ERR EL_PAGO');t('numero no se gasta',q('pg','select siguiente from timbrados'),7)
t('mixto',v(V,[dict(producto_id=1,cantidad=1),dict(producto_id=2,forma_id=1,cantidad=1)],[E(100000),E(113000,'transferencia')],213000),213000);t('repetida',v(V,[dict(producto_id=1,cantidad=1)],[],1),213000);t('una sola',q('pg',f"select count(*) from pagos where factura_id='{V}'"),2)
W=V[:-1]+'2';t('con credito',v(W,[dict(producto_id=1,cantidad=1)],[E(3000)],39000,f",'{C1}',null,null,true"),39000);t('saldo 0',sal(C1),0)
t('preparador no vende',v(W,[],[],1,u='pre'),'ERR NO_AUT');t('admin sin caja',v(V[:-1]+'9',[dict(producto_id=1,cantidad=1)],[E(39000)],39000,u='adm'),'ERR PRIMERO')
t('dev sin nombre a credito',dev(V,q('pg',f"select min(id) from factura_items where factura_id='{V}'"),1,"'credito_a_favor'"),'ERR SIN_CLIENTE');t('dev efectivo',dev(V,q('pg',f"select min(id) from factura_items where factura_id='{V}'"),1,"'efectivo'"),'39000 0')
t('anular en caja',q('caj',f"select anular_factura('{W}','x')"),'');t('credito vuelve',sal(C1),36000)
# efectivo: 100000+38500 + 100000 - 39000 = 199500
t('efectivo',q('pg','select app.efectivo_en(1)'),199500);t('retiro grande',q('caj',"select retirar_dinero(200000,'x','Juan')"),'ERR NO_HAY');q('pg','update negocio set retiro_maximo=50000');t('limite',q('caj',"select retirar_dinero(60000,'x','Juan')"),'ERR RETIRO');t('retiro sin quien lo lleva',q('caj',"select retirar_dinero(50000,'flete','')"),'ERR FALTA_QUIEN');t('retiro',q('caj',"select retirar_dinero(50000,'flete','Juan Pérez')"),'1');t('comprobante',q('caj',"select ver_retiro(1)->>'entregado_a'"),'Juan Pérez')
t('abrir dos',q('caj','select abrir_caja(5)'),'ERR YA_TENES');t('cierra',q('caj','select cerrar_caja(149000)'),'');t('resultado',q('adm',"select efectivo_esperado||' '||diferencia||' '||transferencias from caja_resultados"),f'149500 -500 {731000+113000}');t('ciego',q('caj','select count(*) from caja_resultados'),0);t('sin caja no cobra',cob(G,'efectivo'),'ERR PRIMERO');t('cerrar de nuevo',q('caj','select cerrar_caja(1)'),'ERR PRIMERO')
t('abre otra',q('caj','select abrir_caja(80000)>1'),'t');t('anular de caja vieja',q('caj',f"select anular_factura('{V}','x')"),'ERR YA_TIENE');t('admin cierra ajena',q('adm','select cerrar_caja(80000,(select max(id) from cajas))'),'')
# admin
t('clasifica',q('adm',"select clasificar_retiro(1,true,'Flete')"),'');t('gasto',q('adm',"select monto from gastos where retiro_id=1"),50000);t('ya no',q('adm',"select clasificar_retiro(1,false);select count(*) from gastos where retiro_id=1").strip(),0);t('revisar',q('adm','select revisar_caja(1)'),'')
s0=int(S(2).split('/')[0]);t('compra docena',q('adm',"select registrar_compra(1,'77',current_date,'[{\"producto_id\":2,\"forma_id\":1,\"cantidad\":2,\"costo\":126000}]')>0"),'t');t('entra',S(2),f'{s0+24}/0');t('ultimo costo',q('adm','select ultimo_costo from producto_costos where producto_id=2'),'10500.00');t('compra repetida',q('adm',"select registrar_compra(1,'77',current_date,'[{\"producto_id\":2,\"cantidad\":2,\"costo\":1}]')"),'ERR ESA_FAC');t('caj compra',q('caj',"select registrar_compra(1,'78',current_date,'[]')"),'ERR NO_AUT')
t('ajuste',q('adm',"select mover_stock(2,'ajuste',50,'conteo')"),50);t('averiado',q('adm',"select mover_stock(2,'averiado',2,'roto')"),48);t('ganancias caj',q('caj','select ganancias(current_date,current_date)'),'ERR NO_AUT');print(q('adm',"select ganancias((now() at time zone 'America/Asuncion')::date,(now() at time zone 'America/Asuncion')::date)"))
t('mi cuenta',q('adm',"update empleados set estado='bloqueado' where id=1"),'ERR NO_PODES');t('pasar',q('adm','select pasar_clientes(4,5)'),1)
q('adm',f"select empezar_pedido('{B}')");t('admin cancela sin motivo',q('adm',f"select cancelar_pedido('{B}')"),'ERR FALTA_EL_MOTIVO');t('admin cancela',q('adm',f"select cancelar_pedido('{B}','cliente cerrado')"),'');t('motivo guardado',q('pg',f"select cancelado_motivo||' '||cancelado_por from pedidos where id='{B}'"),'cliente cerrado 1')
# todo en cero preparado
D=A[:-1]+'9';g('ven',D,C3,[dict(producto_id=1,cantidad=1)]);q('pre',f"select empezar_pedido('{D}')");i=q('pg',f"select id from pedido_items where pedido_id='{D}'");q('pre',f"select preparar_linea('{i}',0,'no_hay')");t('no cumplido',q('pre',f"select confirmar_pedido('{D}')"),'no_cumplido')
# a la vez: 20 ventas de 5 con stock limitado
q('caj','select abrir_caja(1000)');q('adm','select abrir_caja(1000)');q('adm',"select mover_stock(1,'ajuste',30,'x')");R=[]
def w(k):R.append(q('caj' if k%2 else 'adm',f"select vender_en_caja(gen_random_uuid(),'[{{\"producto_id\":1,\"cantidad\":5}}]','[{{\"metodo\":\"efectivo\",\"monto\":195000}}]',195000)->>'numero'"))
T=[threading.Thread(target=w,args=(k,)) for k in range(20)];[x.start() for x in T];[x.join() for x in T]
o=[r for r in R if r[:3]!='ERR'];t('a la vez: entran 6',len(o),6);t('numeros distintos',len(set(o)),6);t('resto por stock',sum('STOCK_INS' in r for r in R),14);t('stock 0',S(1),'0/0')
t('numeracion sin huecos',q('pg','select max(correlativo)-count(*) from facturas'),0);t('stock = suma de movimientos',q('pg','select count(*) from productos p where stock<>(select sum(cantidad) from movimientos_stock m where m.producto_id=p.id)'),0)
fs="select string_agg(p.proname,',') from pg_proc p where pronamespace='public'::regnamespace and "
t('anon no llama nada',q('pg',fs+"has_function_privilege('anon',oid,'execute')"),'');t('ninguna puerta es definer',q('pg',fs+'prosecdef'),'');t('puertas',q('pg',fs.replace("string_agg(p.proname,',')",'count(*)')+'true'),35)
t('interna cerrada',q('caj','select app.efectivo_en(1)'),'ERR permission');t('interna cerrada 2',q('ven',f"select app.usar_credito('{C1}','{F}',1)"),'ERR permission')
print(n,'pruebas,',bad,'fallas')
