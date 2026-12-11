#!/usr/bin/env node
/**
 * Importa el CSV de "Páginas" de Google Search Console a content/rendimiento.yml.
 *
 * Uso:   npm run rendimiento -- <archivo.csv> <AAAA-MM>
 * Ej.:   npm run rendimiento -- ~/Descargas/Páginas.csv 2026-12
 *
 * Cómo exportarlo: Search Console → Rendimiento → Resultados de búsqueda → filtra por fechas
 * (el mes completo) → pestaña "Páginas" → Exportar → Descargar CSV (dentro del zip está Páginas.csv).
 *
 * Solo se guardan las URLs /blog/<slug>/. Si ya existe una fila del mismo artículo y periodo, se
 * actualiza (conservando el campo leads si se anotó a mano). Los leads se cuentan solos desde
 * data/leads.json (ver scripts/radar.js --rendimiento).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const FILE = path.join(__dirname, '..', 'content', 'rendimiento.yml');

// Divide una línea CSV respetando comillas.
function splitLine(line, delim) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === delim && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

// "1.234" (miles), "12,3" (decimal), "3,5 %" o "12.3" → número
function num(s) {
  let t = String(s || '').replace('%', '').replace(/\s/g, '');
  if (!t) return 0;
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.');
  else if (t.includes(',')) t = t.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('El CSV está vacío.');
  const delim = [';', '\t', ','].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const head = splitLine(lines[0], delim).map((h) => h.toLowerCase());
  const col = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const idx = {
    url: col('página', 'pagina', 'page', 'url'),
    clics: col('clic', 'click'),
    imp: col('impres'),
    pos: col('posici', 'position'),
  };
  if (idx.url < 0 || idx.clics < 0 || idx.imp < 0) {
    throw new Error('No reconozco las columnas. Esperaba: Página, Clics, Impresiones, (CTR), Posición. Cabecera: ' + head.join(' | '));
  }
  return lines.slice(1).map((l) => {
    const c = splitLine(l, delim);
    return { url: c[idx.url], clics: num(c[idx.clics]), impresiones: num(c[idx.imp]), posicion: idx.pos >= 0 ? num(c[idx.pos]) : 0 };
  });
}

function main() {
  const [csv, periodo] = process.argv.slice(2);
  if (!csv || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo || '')) {
    console.error('Uso: npm run rendimiento -- <archivo.csv> <AAAA-MM>');
    process.exit(1);
  }
  const filas = parseCsv(fs.readFileSync(path.resolve(csv), 'utf8'));
  const nuevas = [];
  filas.forEach((f) => {
    const m = /\/blog\/([a-z0-9-]+)\/?(?:[?#].*)?$/.exec(f.url || '');
    if (!m) return;
    const e = nuevas.find((x) => x.articulo === m[1]);
    if (e) { // misma página con variantes de URL: se suman
      e.posicion = (e.impresiones + f.impresiones)
        ? (e.posicion * e.impresiones + f.posicion * f.impresiones) / (e.impresiones + f.impresiones) : 0;
      e.clics += f.clics; e.impresiones += f.impresiones;
    } else {
      nuevas.push({ articulo: m[1], periodo, impresiones: f.impresiones, clics: f.clics, posicion: f.posicion });
    }
  });
  if (!nuevas.length) {
    console.error('No hay URLs /blog/<slug>/ en el CSV: no se cambia nada.');
    process.exit(1);
  }

  const texto = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
  const previo = (yaml.load(texto, { schema: yaml.JSON_SCHEMA }) || {}).articulos || [];
  const cabecera = texto.split(/^articulos:/m)[0];
  const resto = previo.filter((p) => !(p.periodo === periodo && nuevas.some((n) => n.articulo === p.articulo)));
  nuevas.forEach((n) => {
    const antes = previo.find((p) => p.articulo === n.articulo && p.periodo === periodo);
    if (antes && antes.leads != null) n.leads = antes.leads;
    n.posicion = Math.round(n.posicion * 10) / 10;
  });
  const todas = resto.concat(nuevas).sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)) || a.articulo.localeCompare(b.articulo));

  fs.writeFileSync(FILE, cabecera + yaml.dump({ articulos: todas }, { lineWidth: 120 }), 'utf8');
  console.log(`Importadas ${nuevas.length} páginas del blog para ${periodo} (de ${filas.length} filas del CSV).`);
  nuevas.forEach((n) => console.log(`  ${n.articulo.padEnd(42)} clics ${n.clics} · impresiones ${n.impresiones} · pos. ${n.posicion}`));
}

try { main(); } catch (e) { console.error('Error: ' + e.message); process.exit(1); }
