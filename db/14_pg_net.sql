-- =====================================================================
-- Distribuidora CyS · 14 · pg_net fuera de public
-- db/13 la creó en public (aviso de seguridad de Supabase). Sus funciones
-- siguen en el schema net, así que el trabajo de SIFEN no cambia.
-- =====================================================================
drop extension if exists pg_net;
create extension pg_net with schema extensions;
