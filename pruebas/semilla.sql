insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,6) i;
insert into empleados(usuario_id,nombre,rol) values
 ('00000000-0000-0000-0000-000000000001','Enson','administrador'),('00000000-0000-0000-0000-000000000002','Ana','cajero'),
 ('00000000-0000-0000-0000-000000000003','Luis','preparador'),('00000000-0000-0000-0000-000000000004','Marcos','vendedor'),
 ('00000000-0000-0000-0000-000000000005','Sofía','vendedor');
insert into empleado_datos(empleado_id,usuario,telefono) select id,lower(translate(nombre,'í','i')),'0981' from empleados;
insert into categorias(nombre) values('Almacén');
insert into productos(codigo,nombre,precio_venta,categoria_id) values('A001','Arroz',38500,1),('Z001','Zapatilla',15000,1);
insert into producto_formas(producto_id,nombre,unidades,precio) values(2,'docena',12,174000);
insert into proveedores(nombre) values('Prov'); insert into compras(proveedor_id,factura,fecha,total,cargada_por) values(1,'1',current_date,1,1);
insert into movimientos_stock(producto_id,tipo,cantidad,costo_unitario,empleado_id) values(1,'inicial',40,31000,1),(2,'inicial',60,10500,1);
insert into movimientos_stock(producto_id,tipo,cantidad,costo_unitario,empleado_id,compra_id) values(1,'compra',20,34000,1,1);
insert into clientes(id,nombre,ruc,vendedor_id) values('10000000-0000-0000-0000-000000000001','San Juan','4521367-0',4),('10000000-0000-0000-0000-000000000002','Ña Elsa','3987112-3',5),('10000000-0000-0000-0000-000000000003','Libre','80012345-6',null);
insert into pedidos(id,cliente_id,vendedor_id,estado,levantado_en,recibido_en,preparador_id,confirmado_en) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',4,'enviado',now(),now(),null,null),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',5,'preparado',now(),now(),3,now()),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',4,'facturado',now()-interval '5 months',now()-interval '5 months',3,now()),
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001',4,'facturado',now()-interval '5 months',now()-interval '5 months',3,now());
insert into pedido_items(pedido_id,producto_id,cantidad,precio) select id,1,2,38500 from pedidos;
insert into timbrados(numero,establecimiento,punto,desde,hasta,siguiente,vence_el) values('12345678','001','001',1,9999,1,'2027-12-31');
insert into cajas(cajero_id,monto_inicial) values(2,100000);
insert into facturas(id,timbrado_id,correlativo,numero,pedido_id,cliente_id,cliente_nombre,cliente_ruc,vendedor_id,emitida_por,emitida_en,estado,total,pagada_en) values
 ('30000000-0000-0000-0000-000000000001',1,1,'001-001-0000001','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','San Juan','4521367-0',4,2,now()-interval '5 months','pagada',77000,now()),
 ('30000000-0000-0000-0000-000000000002',1,2,'001-001-0000002','20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','San Juan','4521367-0',4,2,now()-interval '5 months','por_cobrar',77000,null);
insert into facturas(id,timbrado_id,correlativo,numero,caja_id,cliente_nombre,cliente_ruc,emitida_por,estado,total,pagada_en) values('30000000-0000-0000-0000-000000000003',1,3,'001-001-0000003',1,'Consumidor final','44444401-7',2,'pagada',38500,now());
insert into factura_items(factura_id,producto_id,descripcion,cantidad,precio,iva_pct) select id,1,'Arroz',2,38500,10 from facturas;
insert into factura_item_costos select id,31000,0 from factura_items;
insert into pagos(factura_id,caja_id,metodo,monto,recibido_por) values('30000000-0000-0000-0000-000000000003',1,'efectivo',38500,2);
insert into gastos(tipo,monto,fecha,cargado_por) values('Luz',165000,current_date,1);
