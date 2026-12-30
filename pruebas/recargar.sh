#!/bin/bash
# Crea la base de prueba "cys" en un Postgres 16+ local (puerto 5544, socket /tmp). Nunca apuntar a Supabase.
set -e; cd "$(dirname "$0")"; P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists cys"; $P -c "create database cys"
for r in "anon" "authenticated" "service_role bypassrls"; do $P -c "create role $r nologin" 2>/dev/null || true; done
grep -v '^create role' 00_supa.sql | $P -d cys
for f in ../db/0*.sql semilla.sql; do $P -d cys -f "$f"; done
