/**
 * leadService.js
 * Leads de recursos descargables (lead magnets) en data/leads.json (JSON Lines).
 *
 * Flujo: formulario → registro (con consentimiento RGPD) → email con enlace de descarga
 *        → al abrir el enlace se confirma el email y se sirve el PDF (doble confirmación).
 * El token permite volver a descargar durante TOKEN_DIAS días.
 *
 * Esquema: { id, email, nombre, recurso, origen, marketing, aceptaRGPD, consentimientoEn,
 *            token, confirmado, creadoEn, confirmadoEn, descargas }
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');
const PRIVATE_DIR = path.join(__dirname, '..', 'private', 'recursos');
const TOKEN_DIAS = 30;

// Recursos descargables disponibles (el PDF se genera con npm run build:recurso)
const RECURSOS = {
  'guia-checklist-comunidades': {
    titulo: 'Checklist para comunidades de propietarios',
    archivo: path.join(PRIVATE_DIR, 'guia-checklist-comunidades.pdf'),
    nombreDescarga: 'ISAMART-checklist-comunidades-rehabilitacion.pdf',
  },
};

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(LEADS_FILE)) fs.writeFileSync(LEADS_FILE, '', 'utf8');
}

function getAll() {
  ensureFile();
  return fs.readFileSync(LEADS_FILE, 'utf8')
    .split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter(Boolean);
}

function saveAll(records) {
  ensureFile();
  fs.writeFileSync(LEADS_FILE, records.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
}

const caducado = (r) => Date.now() - new Date(r.creadoEn).getTime() > TOKEN_DIAS * 86400000;

/**
 * Registra una solicitud. Si el mismo email ya pidió el recurso y su enlace sigue vigente, lo reutiliza.
 * Devuelve { ok, message?, record? }.
 */
function add({ email, nombre, recurso, marketing, aceptaRGPD, origen }) {
  if (!RECURSOS[recurso]) return { ok: false, message: 'Recurso no disponible.' };
  const mail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || mail.length > 254) return { ok: false, message: 'Email inválido.' };
  if (aceptaRGPD !== true) return { ok: false, message: 'Debes aceptar la política de privacidad.' };

  const all = getAll();
  const previo = all.find((r) => r.email === mail && r.recurso === recurso && !caducado(r));
  if (previo) {
    if (marketing === true && !previo.marketing) {
      previo.marketing = true;
      saveAll(all);
    }
    return { ok: true, record: previo, repetido: true };
  }

  const ahora = new Date().toISOString();
  const record = {
    id: Date.now(),
    email: mail,
    nombre: String(nombre || '').trim().slice(0, 120),
    recurso,
    // slug del artículo del blog de origen (vacío si llegó directo); solo se admite un slug válido
    origen: /^[a-z0-9-]{1,100}$/.test(String(origen || '')) ? String(origen) : '',
    marketing: marketing === true,
    aceptaRGPD: true,
    consentimientoEn: ahora,
    token: crypto.randomBytes(32).toString('hex'),
    confirmado: false,
    creadoEn: ahora,
    confirmadoEn: null,
    descargas: 0,
  };
  fs.appendFileSync(LEADS_FILE, JSON.stringify(record) + '\n', 'utf8');
  return { ok: true, record };
}

/**
 * Valida el token de descarga, confirma el email la primera vez y cuenta la descarga.
 * Devuelve { ok, recurso?, record? }.
 */
function consumir(recurso, token) {
  if (!RECURSOS[recurso] || !/^[a-f0-9]{64}$/.test(String(token || ''))) return { ok: false };
  const all = getAll();
  const r = all.find((x) => x.token === token && x.recurso === recurso);
  if (!r || caducado(r)) return { ok: false };
  if (!r.confirmado) {
    r.confirmado = true;
    r.confirmadoEn = new Date().toISOString();
  }
  r.descargas = (r.descargas || 0) + 1;
  saveAll(all);
  return { ok: true, recurso: RECURSOS[recurso], record: r };
}

module.exports = { RECURSOS, TOKEN_DIAS, add, consumir, getAll };
