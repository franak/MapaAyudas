#!/usr/bin/env node
/**
 * Genera los PDF de los recursos descargables (lead magnets).
 *
 *   content/recursos/<nombre>.html  ->  private/recursos/<nombre>.pdf
 *
 * Los PDF NO van en public/: solo se sirven tras confirmar el email (ver src/leadService.js
 * y la ruta /descargar/:recurso en src/server.js).
 *
 * Uso:  npm run build:recurso            (todos)
 *       npm run build:recurso -- <nombre> (uno)
 * Requiere Google Chrome, Chromium o Edge instalado (o CHROME_BIN con la ruta).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'content', 'recursos');
const OUT = path.join(ROOT, 'private', 'recursos');

const CANDIDATOS = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

const chrome = CANDIDATOS.find((p) => fs.existsSync(p));
if (!chrome) {
  console.error('No encuentro Chrome/Chromium/Edge. Indica la ruta con CHROME_BIN=/ruta/al/binario');
  process.exit(1);
}

const filtro = process.argv[2];
const fuentes = fs.readdirSync(SRC).filter((f) => f.endsWith('.html') && (!filtro || f === `${filtro}.html`));
if (!fuentes.length) {
  console.error(filtro ? `No existe content/recursos/${filtro}.html` : 'No hay recursos en content/recursos/');
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
for (const f of fuentes) {
  const nombre = f.replace(/\.html$/, '');
  const destino = path.join(OUT, `${nombre}.pdf`);
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
    `--print-to-pdf=${destino}`, `file://${path.join(SRC, f)}`,
  ], { stdio: 'ignore' });
  console.log(`PDF generado: private/recursos/${nombre}.pdf (${Math.round(fs.statSync(destino).size / 1024)} KB)`);
}
