exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'flu.py')).read().split("S=lambda p")[0])
q('pg',"""insert into productos(codigo,nombre,marca,precio_venta) select 'P'||g,case when g%3=0 then 'Café ' else 'Igual' end||(g/7),'M_'||g%5,1000+g from generate_series(1,250) g;
insert into clientes(nombre,ruc,vendedor_id) select 'Cliente '||(g/4),(5000000+g)::text,case when g%2=0 then 4 else 5 end from generate_series(1,120) g;
insert into pedidos(id,cliente_id,vendedor_id,levantado_en,recibido_en) select gen_random_uuid(),'10000000-0000-0000-0000-000000000001',4,now(),date_trunc('hour',now())-((g/10)||' minutes')::interval from generate_series(1,95) g;
insert into pedido_items(pedido_id,producto_id,cantidad,precio) select id,1,1,1000 from pedidos p where not exists(select 1 from pedido_items where pedido_id=p.id);
insert into facturas(timbrado_id,correlativo,numero,caja_id,cliente_nombre,cliente_ruc,emitida_por,emitida_en,estado,total,pagada_en) select 1,100+g,'001-001-'||lpad((100+g)::text,7,'0'),1,'Señor Ñandú','1',2,date_trunc('hour',now())-((g/10)||' minutes')::interval,'pagada',1000,now() from generate_series(1,95) g;
insert into factura_items(factura_id,producto_id,descripcion,cantidad,precio,iva_pct) select id,1,'x',1,1000,10 from facturas f where correlativo>=100;insert into factura_item_costos select id,500,0 from factura_items i where not exists(select 1 from factura_item_costos where factura_item_id=i.id)""")
def todas(u,f,args='',lim=30,mitad=None):
    ids=[];cur=None;k=0
    while 1:
        c="null" if cur is None else (f"'{json.dumps(cur)}'" if isinstance(cur,dict) else str(cur))
        r=q(u,f"select {f}({args}p_despues=>{c},p_limite=>{lim})")
        if r[:3]=='ERR':return r
        r=json.loads(r);ids+=[x['id'] for x in r['filas']];cur=r['siguiente'];k+=1
        if len(r['filas'])>lim or k>60:return 'ERR largo'
        if mitad and k==1:q('pg',mitad)
        if cur is None:return ids
def cmp(n,u,f,sql,args='',**k):
    a=todas(u,f,args,**k);t(n+' completa y sin repetir',isinstance(a,list) and len(a)==len(set(a)) and len(a),int(q(u,sql)))
for u in('adm','ven'):
    cmp(u+' productos',u,'lista_productos','select count(*) from productos where activo',lim=7);cmp(u+' clientes',u,'lista_clientes','select count(*) from clientes',lim=9)
    cmp(u+' pedidos',u,'lista_pedidos','select count(*) from pedidos',lim=8);cmp(u+' facturas',u,'lista_facturas','select count(*) from facturas',lim=10)
cmp('caj facturas','caj','lista_facturas','select count(*) from facturas',lim=95);cmp('movs','adm','lista_movimientos','select count(*) from movimientos_stock',lim=1);cmp('actividad','adm','lista_actividad','select count(*) from actividad')
t('caj sin movimientos',todas('caj','lista_movimientos'),[]);t('ven sin actividad',todas('ven','lista_actividad'),[])
a=todas('adm','lista_facturas',lim=20,mitad="insert into facturas(timbrado_id,correlativo,numero,caja_id,cliente_nombre,cliente_ruc,emitida_por,emitida_en,estado,total,pagada_en) values(1,900,'n',1,'x','1',2,now(),'pagada',1,now())");t('entra una nueva en el medio',(len(a),len(set(a))),(98,98))
t('busca sin tilde',len(todas('ven','lista_productos',"p_texto=>'CAFE',")),83);t('comodin es letra',len(todas('ven','lista_productos',"p_texto=>'m_1',")),50);t('porcentaje',todas('ven','lista_productos',"p_texto=>'%',"),[]);t('comilla',todas('ven','lista_productos',"p_texto=>'''; drop table x;--',"),[])
t('ñ',len(todas('caj','lista_facturas',"p_texto=>'nandu',",lim=100)),95);t('limite tope',len(json.loads(q('ven','select lista_productos(p_limite=>99999)'))['filas']),100);t('filtro malo',q('ven',"select lista_productos(p_aviso=>'x')"),'ERR FILTRO')
t('estado',len(todas('adm','lista_pedidos',"p_estados=>'{preparado}',")),1);t('ajena',q('ven2',"select ver_pedido('20000000-0000-0000-0000-000000000001')"),'');d=json.loads(q('ven',"select ver_pedido('20000000-0000-0000-0000-000000000001')"));t('detalle',(d['cliente']['nombre'],len(d['items'])),('San Juan',1))
F="'30000000-0000-0000-0000-000000000003'";t('pagos solo admin',(len(json.loads(q('adm',f'select ver_factura({F})'))['pagos']),len(json.loads(q('caj',f'select ver_factura({F})'))['pagos'])),(1,0));t('compra',q('caj','select ver_compra(1)'),'')
H="(now() at time zone 'America/Asuncion')::date";R=f"{H}-30,{H}"
for f in('ventas_por_vendedor','productos_mas_vendidos','ventas_por_dia'):t(f+' cajero vacio',q('caj',f'select count(*) from {f}({R})'),0)
g=json.loads(q('adm',f'select ganancias({R})'));t('cuadra vendedor',q('adm',f'select sum(vendido)||\' \'||sum(ganancia) from ventas_por_vendedor({R})'),f"{g['vendido']} {g['ganancia_ventas']}");t('cuadra productos',q('adm',f'select sum(vendido) from productos_mas_vendidos({R})'),g['vendido']);t('cuadra dias',q('adm',f"select sum(vendido)||' '||max(acumulado)||' '||count(*) from ventas_por_dia({R})"),f"{g['vendido']} {g['vendido']} 31")
t('anon',q('pg',"select count(*) from pg_proc p where pronamespace='public'::regnamespace and (has_function_privilege('anon',oid,'execute') or prosecdef)"),0)
print(n,'pruebas,',bad,'fallas')
