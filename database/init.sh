#!/bin/sh
# Primeira subida do Postgres local: cria o role somente leitura `relatorios`
# (o mesmo do VR real), o banco de desenvolvimento `vr` com dados fictícios
# e o banco vazio dos testes e2e `vr_test`
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<SQL
CREATE ROLE relatorios LOGIN PASSWORD 'relatorios';
CREATE DATABASE vr_test;
SQL

for database in vr vr_test; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$database" \
    -f /docker-entrypoint-initdb.d/sql/vr-schema.sql
done

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname vr \
  -f /docker-entrypoint-initdb.d/sql/seed.sql
