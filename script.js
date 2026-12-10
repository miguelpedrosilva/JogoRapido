import { MUSICAS } from './musicas.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, setDoc, updateDoc, deleteField, FieldPath, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

/* ===================== FIREBASE ===================== */
const firebaseConfig = {
  apiKey: "AIzaSyCV9cT05AdtOl2jMg4hSlVNaq5RR80fDYE",
  authDomain: "jogo-rapido-2e228.firebaseapp.com",
  projectId: "jogo-rapido-2e228",
  storageBucket: "jogo-rapido-2e228.firebasestorage.app",
  messagingSenderId: "249528555021",
  appId: "1:249528555021:web:ed9440a947e09c77d6a744"
};
const fbApp = initializeApp(firebaseConfig);
const fdb = getFirestore(fbApp);
const STATE_REF = doc(fdb, 'jogorapido', 'state');

/* ===================== CONFIGURAÇÃO ===================== */
const PINS = {
  jogador: ['JR-482','JR-917','JR-305','JR-661','JR-128','JR-774','JR-239','JR-590','JR-846','JR-013','JR-708','JR-364','JR-955','JR-472','JR-281','JR-619','JR-837','JR-156','JR-694','JR-421','JR-073','JR-530'],
  tecnico: ['TEC-X7Q2','TEC-P4W9'],
  arbitro: ['JUIZ-Q7M4']
};
const DEVK = 'jr_device_t1', SEENK = 'jr_seen_t1', ATTK = 'jr_att_t1', THEMEK = 'jr_theme_t1';
const BANNED = ['idiota','burro','imbecil','otario','lixo','merda','bosta','porra','caralho','fdp','puta','viado','arrombado','babaca','cuzao','desgraca','vagabundo','retardado'];
const LEET = { '0':'o', '1':'i', '3':'e', '4':'a', '5':'s', '7':'t', '@':'a', '$':'s' };
/* Limpa o texto para comparar: sem acento, sem troca por número, sem letra repetida */
function limpaTexto(t) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[013457@$]/g, c => LEET[c]).replace(/(.)\1+/g, '$1');
}
function temOfensa(texto) {
  const normal = limpaTexto(texto);
  /* letras separadas de propósito: "m e r d a" ou "m.e.r.d.a" viram "merda" (só nesses trechos, para não barrar "enviado") */
  const soltas = (normal.match(/(?:[a-z][\s.\-_*,]+){3,}[a-z]/g) || []).map(s => s.replace(/[^a-z]/g, ''));
  return BANNED.some(w => {
    const k = limpaTexto(w);
    return new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(normal) || soltas.some(s => s.includes(k));
  });
}
const POS = ['Goleiro','Zagueiro','Lateral direito','Lateral esquerdo','Volante','Meia',
             'Meia-atacante','Ponta esquerda','Ponta direita','Centroavante'];
const COMPAT = {
  'Goleiro': ['GOL'], 'Zagueiro': ['ZAG','LD','LE','VOL'], 'Lateral direito': ['LD','ZAG','LE'],
  'Lateral esquerdo': ['LE','ZAG','LD'], 'Volante': ['VOL','MEI','ZAG'], 'Meia': ['MEI','VOL','MAT'],
  'Meia-atacante': ['MAT','MEI','PE','PD','CA'], 'Ponta esquerda': ['PE','PD','MAT','CA'],
  'Ponta direita': ['PD','PE','MAT','CA'], 'Centroavante': ['CA','MAT','PE','PD']
};
const FORM = {
  Campo: {
    '4-3-3':   [['GOL'],['LD','ZAG','ZAG','LE'],['VOL','MEI','MEI'],['PE','CA','PD']],
    '4-4-2':   [['GOL'],['LD','ZAG','ZAG','LE'],['PE','VOL','VOL','PD'],['CA','CA']],
    '4-2-3-1': [['GOL'],['LD','ZAG','ZAG','LE'],['VOL','VOL'],['PE','MAT','PD'],['CA']],
    '3-5-2':   [['GOL'],['ZAG','ZAG','ZAG'],['LD','VOL','MEI','VOL','LE'],['CA','CA']],
    '3-4-3':   [['GOL'],['ZAG','ZAG','ZAG'],['LD','VOL','VOL','LE'],['PE','CA','PD']]
  },
  Quadra: {
    '2-2':   [['GOL'],['LD','LE'],['MEI','CA']],
    '1-2-1': [['GOL'],['ZAG','ZAG'],['MEI'],['CA']]
  }
};
const DEF_FORM = { Campo: '4-3-3', Quadra: '2-2' };
const PAGE_TITLES = { inicio:'Tela Inicial', jogador:'Jogador', tecnico:'Técnico', arbitro:'Árbitro', torcida:'Torcida & Votação', interclasse:'Interclasse' };
const JANELA_PRE_MIN = 30;

/* ===================== ÍCONES ===================== */
const SVG = inner => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const pent = (cx, cy, r, rot) => Array.from({ length: 5 }, (_, i) => {
  const a = (rot + i * 72) * Math.PI / 180;
  return (cx + r * Math.sin(a)).toFixed(2) + ',' + (cy - r * Math.cos(a)).toFixed(2);
}).join(' ');
function ballSvg() {
  let s = '<circle cx="12" cy="12" r="10.6" fill="#fff" stroke="#111" stroke-width="1.3"/>';
  for (let i = 0; i < 5; i++) {
    const a = i * 72 * Math.PI / 180, sn = Math.sin(a), cs = Math.cos(a);
    s += `<line x1="${(12 + 4.6 * sn).toFixed(2)}" y1="${(12 - 4.6 * cs).toFixed(2)}" x2="${(12 + 10.2 * sn).toFixed(2)}" y2="${(12 - 10.2 * cs).toFixed(2)}" stroke="#111" stroke-width="1.1"/>`;
    const b = (36 + i * 72) * Math.PI / 180;
    s += `<polygon points="${pent(12 + 8.7 * Math.sin(b), 12 - 8.7 * Math.cos(b), 2.7, 36 + i * 72 + 180)}" fill="#111"/>`;
  }
  s += `<polygon points="${pent(12, 12, 4.6, 0)}" fill="#111" stroke="#111" stroke-width=".6" stroke-linejoin="round"/>`;
  s += '<path d="M6 5.5a8.6 8.6 0 0 1 4-2.4" stroke="#fff" stroke-width="1.1" fill="none" opacity=".8" stroke-linecap="round"/>';
  return SVG(s);
}
const IC = {
  gol: ballSvg(),
  ass: SVG('<path d="M2.5 5.5h6.2l.5 5.6c.1 1.3 1 2.2 2.4 2.6l7.4 2c1.9.5 2.9 1.7 2.9 3.4v.4H2.5z" fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/><rect x="2.5" y="17.6" width="20.8" height="2" rx="1" fill="#111"/><rect x="5" y="19.6" width="1.8" height="2.4" rx=".6" fill="#111"/><rect x="9.4" y="19.6" width="1.8" height="2.4" rx=".6" fill="#111"/><rect x="16" y="19.6" width="1.8" height="2.4" rx=".6" fill="#111"/><rect x="20.2" y="19.6" width="1.8" height="2.4" rx=".6" fill="#111"/><path d="M10.6 11.4l2.2-1.3M12.6 12.7l2.2-1.3M14.6 14l2.2-1.3" stroke="#111" stroke-width="1" stroke-linecap="round"/><path d="M4.6 7.6v6" stroke="#cbd5e1" stroke-width="1.2" stroke-linecap="round"/>'),
  am: SVG('<g transform="rotate(8 12 12)"><rect x="6" y="2.6" width="12" height="18.8" rx="2.4" fill="#facc15" stroke="#a16207" stroke-width="1"/><rect x="7.7" y="4.3" width="2.8" height="15" rx="1.2" fill="#fff" opacity=".4"/></g>'),
  ve: SVG('<g transform="rotate(8 12 12)"><rect x="6" y="2.6" width="12" height="18.8" rx="2.4" fill="#ef4444" stroke="#7f1d1d" stroke-width="1"/><rect x="7.7" y="4.3" width="2.8" height="15" rx="1.2" fill="#fff" opacity=".35"/></g>'),
  arb: SVG('<rect x="6" y="3" width="12" height="11" rx="1" fill="#e5e7eb"/><rect x="3" y="13.5" width="18" height="3.2" rx="1.6" fill="#e5e7eb"/><rect x="6" y="10" width="12" height="2.2" fill="#111"/>'),
  vot: SVG('<path d="M3 20.5h18M3.5 3v17.5" stroke="#94a3b8" stroke-width="1.6" fill="none"/><polyline points="5.5,16 10,10.5 14,13.5 20,6" fill="none" stroke="#facc15" stroke-width="2.4" stroke-linejoin="round"/>'),
  jog: SVG('<circle cx="12" cy="12" r="10" fill="#22c55e"/><circle cx="12" cy="9.5" r="3.2" fill="#fff"/><path d="M6.5 19c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5" fill="#fff"/>'),
  tec: SVG('<rect x="5" y="4" width="14" height="17" rx="2" fill="#f97316"/><rect x="9" y="2.5" width="6" height="3" rx="1" fill="#e5e7eb"/><path d="M8 10h8M8 14h8" stroke="#fff" stroke-width="1.4"/>'),
  star: SVG('<polygon points="12,3 14.6,9 21,9.3 16,13.3 17.7,19.6 12,16.2 6.3,19.6 8,13.3 3,9.3 9.4,9" fill="#facc15"/>'),
  heart: SVG('<path d="M12 21s-7.5-4.6-9.5-9C1.2 8.4 3.2 4.5 7 4.5c2 0 3.5 1.2 5 3 1.5-1.8 3-3 5-3 3.8 0 5.8 3.9 4.5 7.5C19.5 16.4 12 21 12 21z" fill="#f43f5e"/>'),
  trofeu: SVG('<path d="M7 4h10v4a5 5 0 0 1-10 0z" fill="#facc15"/><path d="M5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4v4h2v2H8v-2h2z" fill="#facc15"/>'),
  lock: SVG('<rect x="5" y="10.5" width="14" height="10" rx="2" fill="#64748b"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="#64748b" stroke-width="2"/>')
};
const icon = k => IC[k] || '';
const CAM = SVG('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/>');
/* Foto que também é botão: toque para trocar (aparece uma câmera no canto) */
function fotoBtn(p, cls = 'xl') {
  const txt = p.photo ? 'Trocar foto' : 'Adicionar foto';
  return `<button type="button" class="photo-btn" data-act="foto" aria-label="${txt}">${avatar(p, cls)}<span class="cam">${CAM}</span></button>`;
}
function badges(s) {
  const out = [];
  if (s.gols) out.push(`<span class="bd">${IC.gol}${s.gols}</span>`);
  if (s.ass) out.push(`<span class="bd">${IC.ass}${s.ass}</span>`);
  if (s.am) out.push(`<span class="bd">${IC.am}${s.am}</span>`);
  if (s.ve) out.push(`<span class="bd">${IC.ve}${s.ve}</span>`);
  return out.join(' ');
}

/* ===================== UTILITÁRIOS ===================== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const dname = p => p.nick || p.name;
const initial = p => (dname(p) || '?').trim().charAt(0).toUpperCase();
const pad = n => String(n).padStart(2, '0');
const fmt = s => { s = Math.floor(s); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
const avatar = (p, cls = '') => p.photo
  ? `<img class="av ${cls}" src="${esc(p.photo)}" alt="${esc(p.name || '')}">`
  : `<span class="av ${cls}">${esc(initial(p))}</span>`;
const otherTeam = t => t === 'A' ? 'B' : 'A';
const teamOf = t => (db.teams[t] && db.teams[t].nome) || 'Time ' + t;
const notaTxt = n => n == null ? '—' : n.toFixed(1);
const nameOf = id => { const p = findP(id); return p ? dname(p) : '—'; };
const dev = () => device();
function pickBtn(p, id) {
  return `<button class="pick" data-id="${esc(id)}">${avatar(p, 'md')}<span>${esc(dname(p))}<small>#${p.shirt} · ${esc(p.pos)}</small></span></button>`;
}
function bindPick(scope, fn) {
  document.querySelectorAll(`${scope} [data-id]`).forEach(b => { b.onclick = () => fn(b.dataset.id); });
}
function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  $('toastBox').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 2800);
}
function openModal(html) { $('modalBody').innerHTML = html; $('modal').showModal(); }
function closeModal() { $('modal').close(); }
/* Foto nítida: 280px, qualidade alta, quadrada (corta o centro) */
function compress(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 280;
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
      const out = Math.min(S, side);
      const c = document.createElement('canvas');
      c.width = out; c.height = out;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}


/* ===================== EDITOR DE FOTO (enquadrar em círculo) ===================== */
let pendFoto = null, pendTec = null;
/* O banco guarda tudo em UM documento (limite de 1 MB). Cada foto pode ter ~28 mil caracteres:
   24 fotos ocupam ~670 KB e ainda sobra espaço para jogos, votos e comentários. */
const FOTO_MAX_CHARS = 28000;

/* Encolhe de metade em metade: sai bem mais nítido do que reduzir tudo de uma vez */
function reduzirPara(src, maxLado) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const k = Math.min(1, maxLado / Math.max(w, h));
  const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
  let cur = src, cw = w, ch = h;
  while (cw / 2 >= tw && ch / 2 >= th) {
    cw = Math.round(cw / 2); ch = Math.round(ch / 2);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, cw, ch);
    cur = c;
  }
  const out = document.createElement('canvas'); out.width = tw; out.height = th;
  const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, tw, th);
  return out;
}
/* Gera o JPEG mais nítido que cabe no limite: tenta o maior tamanho com qualidade alta e só depois vai baixando */
/* máscara de nitidez leve: devolve o detalhe que a redução da foto tira (fica nítida no celular) */
function afiar(ctx, lado, k) {
  try {
    const im = ctx.getImageData(0, 0, lado, lado), src = im.data, out = new Uint8ClampedArray(src);
    for (let y = 1; y < lado - 1; y++) for (let x = 1; x < lado - 1; x++) {
      const i = (y * lado + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = src[i + c] * (1 + 4 * k) - k * (src[i + c - 4] + src[i + c + 4] + src[i + c - lado * 4] + src[i + c + lado * 4]);
        out[i + c] = v;
      }
    }
    im.data.set(out); ctx.putImageData(im, 0, 0);
  } catch (e) { /* sem nitidez extra neste aparelho */ }
}
function jpegNitido(cv) {
  let url = '';
  for (const lado of [320, 288, 256, 224]) {
    const c = document.createElement('canvas'); c.width = lado; c.height = lado;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, lado, lado);
    afiar(x, lado, 0.3);
    for (let q = 0.92; q >= 0.5; q -= 0.03) {
      url = c.toDataURL('image/jpeg', q);
      if (url.length <= FOTO_MAX_CHARS) return url;
    }
  }
  return url;
}
function photoEditor(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file);
    const raw = new Image();
    raw.onerror = () => { URL.revokeObjectURL(url); res(null); };
    raw.onload = () => {
      const img = reduzirPara(raw, 1600);          /* foto do celular é enorme: trabalha numa versão menor e nítida */
      URL.revokeObjectURL(url);
      const S = 480;                               /* o quadro de edição tem resolução alta (fica nítido no celular) */
      const base = Math.max(S / img.width, S / img.height);
      let zoom = 1, ox = (S - img.width * base) / 2, oy = (S - img.height * base) / 2;
      openModal(`<h3>Ajuste sua foto</h3>
        <p class="muted">Arraste para enquadrar e use o zoom. O círculo é o que vai aparecer.</p>
        <div class="crop-wrap"><canvas id="crCv" width="${S}" height="${S}"></canvas><div class="crop-mask"></div></div>
        <label>Zoom<input type="range" id="crZ" min="1" max="4" step="0.01" value="1"></label>
        <div class="row wrap"><button class="btn-small" id="crOk">Usar foto</button><button class="btn-ghost" id="crNo">Cancelar</button></div>`);
      const cv = $('crCv'), ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      const clamp = () => {
        const w = img.width * base * zoom, h = img.height * base * zoom;
        ox = Math.min(0, Math.max(S - w, ox)); oy = Math.min(0, Math.max(S - h, oy));
      };
      const draw = () => {
        clamp();
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, ox, oy, img.width * base * zoom, img.height * base * zoom);
      };
      draw();
      $('crZ').oninput = () => {
        const k = base * zoom;
        const cx = (S / 2 - ox) / k, cy = (S / 2 - oy) / k;
        zoom = +$('crZ').value;
        ox = S / 2 - cx * base * zoom; oy = S / 2 - cy * base * zoom;
        draw();
      };
      let drag = null;
      cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = e => {
        if (!drag) return;
        const f = S / cv.clientWidth;
        ox += (e.clientX - drag.x) * f; oy += (e.clientY - drag.y) * f;
        drag = { x: e.clientX, y: e.clientY };
        draw();
      };
      cv.onpointerup = cv.onpointercancel = () => { drag = null; };
      let done = false;
      const onClose = () => finish(null);
      const finish = v => {
        if (done) return; done = true;
        $('modal').removeEventListener('close', onClose);
        if ($('modal').open) closeModal();
        res(v);
      };
      $('modal').addEventListener('close', onClose);
      $('crOk').onclick = () => finish(jpegNitido(cv));
      $('crNo').onclick = () => finish(null);
    };
    raw.src = url;
  });
}

/* ===================== BANCO DE DADOS (FIRESTORE) ===================== */
function emptyLineup(mod) { return { formation: DEF_FORM[mod], slots: [] }; }
function emptyTeam() { return { nome: '', lineup: { Campo: emptyLineup('Campo'), Quadra: emptyLineup('Quadra') } }; }
function defaultDb() {
  return {
    players: [], techs: [], ref: null, fans: [],
    pinsUsed: {},
    teams: { A: emptyTeam(), B: emptyTeam() },
    matches: [],
    votes: {},
    comments: [],
    escMod: 'Campo',
    musica: { pausada: false, mudo: false },
    ic: { teams: [], matches: [], votes: {}, chave: null },
    tutorialDone: false
  };
}
function normalize(d) {
  if (!d) return defaultDb();
  const out = { ...defaultDb(), ...d };
  ['A','B'].forEach(t => {
    const src = (d.teams && d.teams[t]) || {};
    out.teams[t] = {
      nome: src.nome || '',
      lineup: {
        Campo:  { ...emptyLineup('Campo'),  ...((src.lineup && src.lineup.Campo)  || {}) },
        Quadra: { ...emptyLineup('Quadra'), ...((src.lineup && src.lineup.Quadra) || {}) }
      }
    };
  });
  const ic = d.ic || {};
  out.ic = { teams: (ic.teams || []).map(t => ({ ...t, players: t.players || [] })), matches: (ic.matches || []).map(m => ({ ...m, events: m.events || [] })), votes: ic.votes || {}, chave: ic.chave || null };
  return out;
}
let db = defaultDb();
let estadoBanco = 'carregando';          /* carregando | ok | erro */
function mostraErroVeil(msg) {
  $('loadingVeil').classList.remove('hidden');
  $('veilMsg').textContent = msg;
  $('veilRetry').classList.remove('hidden');
  $('veilRetry').onclick = () => location.reload();
}
const veilTimer = setTimeout(() => { if (estadoBanco === 'carregando') mostraErroVeil('Está demorando mais que o normal. Confira a internet.'); }, 15000);

/* ---------- Gravação segura: cada aparelho grava só o que mudou ----------
   Antes, cada aparelho regravava o documento INTEIRO: dois votos (ou dois cadastros) no mesmo instante
   e um apagava o outro. Agora as listas viram "mapas por id" no banco e a gravação envia só os campos
   que mudaram, então gravações de aparelhos diferentes se somam. Por dentro do app nada muda: continuam
   sendo listas comuns (players, matches, events...). A conversão acontece só aqui. */
const SCHEMA = 2;
const LIMITE_DOC = 1000000;               /* o Firestore aceita ~1 MB por documento */
let avisouTamanho = false;
let remoto = null;                         /* último estado que chegou do banco (formato do banco) */
let ordSeq = 0;
const novaOrd = () => Date.now() * 1000 + (ordSeq++ % 1000);     /* mantém a ordem de chegada dos registros */
const garanteOrd = arr => (arr || []).forEach(r => { if (r && r._o == null) r._o = novaOrd(); });
const mapaPorId = arr => Object.fromEntries((arr || []).filter(Boolean).map(r => [r.id, r]));
const listaOrdenada = v => Array.isArray(v) ? v.slice() : Object.values(v || {}).sort((a, b) => (a._o || 0) - (b._o || 0));
const chavesDe = v => Array.isArray(v) ? v.slice() : Object.keys(v || {});
const mapaTrue = arr => Object.fromEntries((arr || []).map(k => [k, true]));
const ehObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/* app (listas) -> banco (mapas) */
function paraBanco(d) {
  garanteOrd(d.players); garanteOrd(d.techs); garanteOrd(d.fans); garanteOrd(d.comments); garanteOrd(d.matches);
  (d.matches || []).forEach(m => garanteOrd(m.events));
  if (d.ic) { garanteOrd(d.ic.teams); garanteOrd(d.ic.matches); (d.ic.teams || []).forEach(t => garanteOrd(t.players)); (d.ic.matches || []).forEach(m => garanteOrd(m.events)); }
  const c = JSON.parse(JSON.stringify(d));
  c.players = mapaPorId(c.players);
  c.techs = mapaPorId(c.techs);
  c.fans = mapaPorId(c.fans);
  c.comments = mapaPorId((c.comments || []).map(x => {
    const L = x.likes || {};
    return { ...x, likes: { h: mapaTrue(L.h), g: mapaTrue(L.g) } };
  }));
  c.matches = mapaPorId((c.matches || []).map(m => ({ ...m, events: mapaPorId(m.events) })));
  const ic = c.ic || { teams: [], matches: [], votes: {}, chave: null };
  c.ic = {
    teams: mapaPorId((ic.teams || []).map(t => ({ ...t, players: mapaPorId(t.players) }))),
    matches: mapaPorId((ic.matches || []).map(m => ({ ...m, events: mapaPorId(m.events) }))),
    votes: ic.votes || {}, chave: ic.chave || null
  };
  c.v = SCHEMA;
  return c;
}
/* banco (mapas, ou listas do formato antigo) -> app (listas) */
function deBanco(data) {
  if (!data) return null;
  const d = JSON.parse(JSON.stringify(data));         /* cópia: o app altera estes objetos, o "remoto" fica intacto */
  d.players = listaOrdenada(d.players);
  d.techs = listaOrdenada(d.techs);
  d.fans = listaOrdenada(d.fans);
  d.comments = listaOrdenada(d.comments).map(c => ({ ...c, likes: { h: chavesDe(c.likes && c.likes.h), g: chavesDe(c.likes && c.likes.g) } }));
  d.matches = listaOrdenada(d.matches).map(m => ({ ...m, events: listaOrdenada(m.events) }));
  if (d.ic) {
    d.ic.teams = listaOrdenada(d.ic.teams).map(t => ({ ...t, players: listaOrdenada(t.players) }));
    d.ic.matches = listaOrdenada(d.ic.matches).map(m => ({ ...m, events: listaOrdenada(m.events) }));
  }
  return d;
}
/* lista de campos que mudaram entre o banco (a) e o app (b): [caminho, valor, caminho, valor...] */
function difere(a, b, caminho, out) {
  for (const k of Object.keys(b)) {
    const bv = b[k], av = a ? a[k] : undefined;
    if (ehObj(bv) && Object.keys(bv).length) {
      /* Mapa com conteúdo: desce até as folhas, mesmo que ele ainda não exista no banco. Assim dois aparelhos
         que criam o mesmo mapa ao mesmo tempo (ex.: o 1º voto da partida) não apagam um ao outro. */
      difere(ehObj(av) ? av : null, bv, [...caminho, k], out);
    } else if (JSON.stringify(av) !== JSON.stringify(bv)) out.push(new FieldPath(...caminho, k), bv);
  }
  for (const k of Object.keys(a || {})) if (!(k in b)) out.push(new FieldPath(...caminho, k), deleteField());
}
function falhaAoSalvar(err, bytes) {
  const code = err && err.code;
  if (bytes > LIMITE_DOC || code === 'invalid-argument') toast('Não salvou: o banco passou do limite de tamanho.', 'bad');
  else if (code === 'permission-denied') toast('Não salvou: o banco recusou a gravação (regras do Firebase).', 'bad');
  else toast('Sem conexão com o banco. Tente de novo.', 'bad');
}
function save() {
  /* Nunca grava antes do banco chegar: um aparelho que ainda não recebeu os dados tem só o estado vazio
     e, se gravasse, apagaria o jogo de todo mundo. */
  if (estadoBanco !== 'ok') { toast('Aguarde: ainda carregando o banco.', 'bad'); return; }
  const novo = paraBanco(db);
  const bytes = new Blob([JSON.stringify(novo)]).size;
  if (bytes > LIMITE_DOC * 0.9 && !avisouTamanho) {
    avisouTamanho = true;
    toast('Atenção: o banco está quase cheio. Evite novas fotos grandes.', 'bad');
  }
  /* banco vazio ou ainda no formato antigo: grava tudo uma vez (migração automática) */
  /* merge: se vários aparelhos criam o documento juntos, os campos de todos se somam em vez de um apagar o outro */
  if (!remoto || remoto.v !== SCHEMA) return setDoc(STATE_REF, novo, { merge: true }).catch(e => falhaAoSalvar(e, bytes));
  const campos = [];
  difere(remoto, novo, [], campos);
  if (!campos.length) return;
  updateDoc(STATE_REF, ...campos).catch(err => {
    if (err && err.code === 'not-found') return setDoc(STATE_REF, novo, { merge: true }).catch(e => falhaAoSalvar(e, bytes));
    falhaAoSalvar(err, bytes);
  });
}
/* Id único: data + sorteio. Só a data repetiria quando dois aparelhos gravam no mesmo milissegundo. */
const novoId = prefixo => prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function device() {
  let d = localStorage.getItem(DEVK);
  if (!d) {
    d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    localStorage.setItem(DEVK, d);
  }
  return d;
}
function me() {
  const d = device();
  const p = db.players.find(x => x.device === d); if (p) return { role: 'jogador', rec: p };
  const t = db.techs.find(x => x.device === d);   if (t) return { role: 'tecnico', rec: t };
  if (db.ref && db.ref.device === d) return { role: 'arbitro', rec: db.ref };
  const f = db.fans.find(x => x.device === d);    if (f) return { role: 'torcedor', rec: f };
  return null;
}
const ROLE_NAME = { jogador:'jogador', tecnico:'técnico', arbitro:'árbitro', torcedor:'torcedor' };
const findP = id => db.players.find(p => p.id === id);
const myTeam = () => { const r = me(); return r && r.role === 'tecnico' ? r.rec.team : null; };

/* ===================== SEGURANÇA: PIN ===================== */
function attState() { try { return JSON.parse(localStorage.getItem(ATTK)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
function lockSecs() { const s = attState(); return s.until > Date.now() ? Math.ceil((s.until - Date.now()) / 1000) : 0; }
function failAttempt() {
  const s = attState(); s.n++;
  if (s.n >= 5) { s.n = 0; s.until = Date.now() + 60000; }
  localStorage.setItem(ATTK, JSON.stringify(s));
}
function validPin(pin, lista) {
  const l = lockSecs();
  if (l) return `Muitas tentativas. Aguarde ${l}s.`;
  if (!lista.includes(pin)) { failAttempt(); return 'PIN inválido para este perfil.'; }
  if (db.pinsUsed[pin]) return 'Este PIN já foi usado em outro aparelho.';
  localStorage.removeItem(ATTK);
  return null;
}

/* ===================== ESCALAÇÃO ===================== */
function curMod() { return db.escMod === 'Quadra' ? 'Quadra' : 'Campo'; }
function slotsOf(f, mod) {
  const lines = FORM[mod][f] || FORM[mod][DEF_FORM[mod]];
  const m = lines.length, out = [];
  lines.forEach((line, i) => {
    const y = i === 0 ? 90 : 72 - (i - 1) * (56 / (m - 2));
    line.forEach((code, k) => out.push({ code, x: (k + 1) * 100 / (line.length + 1), y }));
  });
  return out;
}
function tm(team, mod = curMod()) {
  const L = db.teams[team].lineup[mod];
  if (!FORM[mod][L.formation]) L.formation = DEF_FORM[mod];
  const n = slotsOf(L.formation, mod).length;
  if (!Array.isArray(L.slots) || L.slots.length !== n) L.slots = Array(n).fill(null);
  return L;
}
function membersOf(team, mod = curMod()) {
  return db.players.filter(p => p.team === team && (p.mod === 'Os dois' || p.mod === mod)).map(p => p.id);
}
function placeAuto(team, p, mod = curMod()) {
  const L = tm(team, mod);
  const codes = slotsOf(L.formation, mod).map(s => s.code);
  for (const c of (COMPAT[p.pos] || [])) {
    const i = codes.findIndex((cc, k) => cc === c && !L.slots[k]);
    if (i >= 0) { L.slots[i] = p.id; return true; }
  }
  return false;
}
function reflow(team, mod = curMod()) {
  const L = tm(team, mod);
  L.slots = Array(slotsOf(L.formation, mod).length).fill(null);
  membersOf(team, mod).forEach(id => { const p = findP(id); if (p) placeAuto(team, p, mod); });
}

/* ===================== PARTIDA ===================== */
const cur = () => { const m = db.matches[db.matches.length - 1]; return m && m.status !== 'finished' ? m : null; };
const lastMatch = () => db.matches[db.matches.length - 1] || null;
const lastFinished = () => [...db.matches].reverse().find(m => m.status === 'finished') || null;
function statusTxt(m) {
  if (!m) return 'Nenhum jogo cadastrado';
  return { idle: 'Aguardando início', live: m.current === 2 ? '2º tempo' : '1º tempo',
           paused: 'Pausado', break: 'Intervalo', finished: 'Partida encerrada' }[m.status];
}
function rosterOf(m, team) {
  if (m && m.roster) return m.roster[team];
  return membersOf(team, m ? m.info.mod : curMod());
}
function startersOf(m, team) {
  if (m && m.starters) return m.starters[team];
  return tm(team, m ? m.info.mod : curMod()).slots;
}
function formOf(m, team) {
  if (m && m.form) return m.form[team];
  return tm(team, m ? m.info.mod : curMod()).formation;
}
function elapsedCur(m) {
  return m.status === 'live' && m.startedAt ? m.base + (Date.now() - m.startedAt) / 1000 : m.base;
}
function totalSecs(m) { return m.current === 2 ? (m.h1 || 0) + elapsedCur(m) : elapsedCur(m); }
function curMinute(m) { return Math.floor(totalSecs(m) / 60) + 1; }
function scoreOf(m) {
  const s = { A: 0, B: 0 };
  (m.events || []).forEach(e => { if (e.tipo === 'goal') s[e.team]++; });
  return s;
}
function matchStats(m, pid) {
  const s = { gols: 0, ass: 0, am: 0, ve: 0 };
  if (!m) return s;
  (m.events || []).forEach(e => {
    if (e.tipo === 'goal' && e.jog === pid) s.gols++;
    if (e.tipo === 'goal' && e.ass === pid) s.ass++;
    if (e.tipo === 'yellow' && e.jog === pid) s.am++;
    if (e.tipo === 'red' && e.jog === pid) s.ve++;
  });
  return s;
}

/* ===================== VOTAÇÃO ===================== */
function preState() {
  const m = cur();
  if (!m || m.status !== 'idle') return 'sem';
  if (!m.info.date) return 'aberta';
  const t = new Date(m.info.date).getTime();
  const agora = Date.now();
  if (agora < t - JANELA_PRE_MIN * 60000) return 'antes';
  if (agora < t) return 'aberta';
  return 'fechada';
}
function postState() {
  const lf = lastFinished();
  const c = cur();
  if (!lf || (c && c.status === 'live')) return 'sem';
  const v = (db.votes[lf.id] || {})[dev()];
  if (!v) return 'post';
  return v.naoViu ? 'naoviu' : 'votou';
}
function preVotes() {
  const m = cur();
  if (!m) return {};
  return (db.votes['pre-' + m.id] || {})[dev()] || { picks: {} };
}
/* Cada aparelho vota UMA vez por fase (antes ou depois do jogo) */
function jaVotou() {
  if (preState() === 'aberta') return Object.keys(preVotes().picks || {}).length > 0;
  return postState() === 'votou';
}
let fanAssistiuId = null;
const fanAssistiu = () => { const lf = lastFinished(); return !!lf && fanAssistiuId === lf.id; };
function votacaoAberta() {
  return preState() === 'aberta' || (postState() === 'post' && fanAssistiu());
}
function votePre(pid, nota) {
  const m = cur(); if (!m) return;
  const key = 'pre-' + m.id;
  if (!db.votes[key]) db.votes[key] = {};
  if (!db.votes[key][dev()]) db.votes[key][dev()] = { picks: {} };
  const v = db.votes[key][dev()];
  if (Object.keys(v.picks).length) return toast('Você já votou antes deste jogo.', 'bad');
  v.picks[pid] = nota;
  save();
  toast('Voto registrado!', 'ok');
}
function votePost(pid, nota) {
  const lf = lastFinished(); if (!lf) return;
  if (!db.votes[lf.id]) db.votes[lf.id] = {};
  if (db.votes[lf.id][dev()]) return toast('Você já votou neste jogo.', 'bad');
  db.votes[lf.id][dev()] = { picks: { [pid]: nota } };
  save();
  toast('Voto registrado!', 'ok');
}
function voteNaoViu() {
  const lf = lastFinished(); if (!lf) return;
  if (!db.votes[lf.id]) db.votes[lf.id] = {};
  db.votes[lf.id][dev()] = { naoViu: true, picks: {} };
  save();
  toast('Ok! Você volta no próximo jogo.', 'ok');
}
function votosDe(pid) {
  let n = 0, soma = 0, qtd = 0;
  Object.entries(db.votes).forEach(([key, mv]) => {
    Object.values(mv).forEach(v => {
      if (!v.picks || v.picks[pid] == null) return;
      n++;
      if (!key.startsWith('pre-')) { qtd++; soma += v.picks[pid]; }
    });
  });
  return { n, media: qtd ? soma / qtd : null };
}

/* ===================== ESTATÍSTICAS ===================== */
function statsOf(pid) {
  const s = { gols: 0, ass: 0, am: 0, ve: 0, jogos: 0, notaTec: null, notaFan: null, nota: null, votos: 0 };
  db.matches.forEach(m => {
    const ms = matchStats(m, pid);
    s.gols += ms.gols; s.ass += ms.ass; s.am += ms.am; s.ve += ms.ve;
    if (m.roster && (m.roster.A.includes(pid) || m.roster.B.includes(pid))) s.jogos++;
  });
  const tec = [];
  db.matches.forEach(m => { if (m.techRatings && m.techRatings[pid] != null) tec.push(m.techRatings[pid]); });
  const vt = votosDe(pid);
  s.votos = vt.n;
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  s.notaTec = avg(tec);
  s.notaFan = vt.media;
  s.nota = s.notaTec != null && s.notaFan != null ? (s.notaTec + s.notaFan) / 2
         : s.notaTec != null ? s.notaTec : s.notaFan;
  return s;
}
const PONTOS = { goal: 3, yellow: -1, red: -3 };
function rankingPeriodo(dias, tipo) {
  const corte = Date.now() - dias * 86400000;
  const pts = {};
  db.matches.forEach(m => {
    if (m.status !== 'finished' || (m.createdAt || 0) < corte) return;
    (m.events || []).forEach(e => {
      if (tipo === 'ass') { if (e.tipo === 'goal' && e.ass) pts[e.ass] = (pts[e.ass] || 0) + 1; }
      else {
        pts[e.jog] = (pts[e.jog] || 0) + (PONTOS[e.tipo] || 0);
        if (e.tipo === 'goal' && e.ass) pts[e.ass] = (pts[e.ass] || 0) + 2;
      }
    });
  });
  const arr = Object.entries(pts).filter(([id, v]) => v > 0 && findP(id)).sort((a, b) => b[1] - a[1]);
  return arr.length ? { p: findP(arr[0][0]), v: arr[0][1] } : null;
}

/* ===================== CONQUISTAS ===================== */
function aggs(pid) {
  const a = { gols: 0, ass: 0, jogos: 0, maxG: 0, maxA: 0, clean: 0, semCartao: 0, craque: 0 };
  db.matches.forEach(m => {
    const ms = matchStats(m, pid);
    a.gols += ms.gols; a.ass += ms.ass;
    a.maxG = Math.max(a.maxG, ms.gols); a.maxA = Math.max(a.maxA, ms.ass);
    const jogou = m.roster && (m.roster.A.includes(pid) || m.roster.B.includes(pid));
    if (jogou && m.status === 'finished') {
      a.jogos++;
      if (!ms.am && !ms.ve) a.semCartao++;
      const sc = scoreOf(m);
      ['A','B'].forEach(t => { if (m.starters && m.starters[t][0] === pid && sc[otherTeam(t)] === 0) a.clean++; });
      const c = craqueDoJogo(m);
      if (c && c.p.id === pid) a.craque++;
    }
  });
  return a;
}
const periodo = (dias, tipo) => (a, p) => { const r = rankingPeriodo(dias, tipo); return r && r.p.id === p.id ? 1 : 0; };
const ACH = [
  { id: 'estreante', nome: 'Estreante', desc: 'Criar o perfil', ic: 'jog', meta: 1, val: () => 1 },
  { id: 'gol1', nome: 'Primeiro gol', desc: 'Marcar 1 gol', ic: 'gol', meta: 1, val: a => a.gols },
  { id: 'gols5', nome: '5 gols', desc: 'Marcar 5 gols no total', ic: 'gol', meta: 5, val: a => a.gols },
  { id: 'gols10', nome: '10 gols', desc: 'Marcar 10 gols no total', ic: 'gol', meta: 10, val: a => a.gols },
  { id: 'gols50', nome: '50 gols', desc: 'Marcar 50 gols no total', ic: 'gol', meta: 50, val: a => a.gols },
  { id: 'gols300', nome: 'Lenda', desc: 'Marcar 300 gols no total', ic: 'trofeu', meta: 300, val: a => a.gols },
  { id: 'hat', nome: 'Hat-trick', desc: '3 gols na mesma partida', ic: 'gol', meta: 3, val: a => a.maxG },
  { id: 'poker', nome: 'Poker', desc: '4 gols na mesma partida', ic: 'gol', meta: 4, val: a => a.maxG },
  { id: 'ass1', nome: 'Primeira assistência', desc: 'Dar 1 assistência', ic: 'ass', meta: 1, val: a => a.ass },
  { id: 'ass5', nome: 'Garçom', desc: 'Dar 5 assistências', ic: 'ass', meta: 5, val: a => a.ass },
  { id: 'ass10', nome: 'Garçom de ouro', desc: 'Dar 10 assistências', ic: 'ass', meta: 10, val: a => a.ass },
  { id: 'chuva', nome: 'Chuva de passes', desc: '3 assistências na mesma partida', ic: 'ass', meta: 3, val: a => a.maxA },
  { id: 'jogos5', nome: 'Presença', desc: 'Jogar 5 partidas', ic: 'jog', meta: 5, val: a => a.jogos },
  { id: 'jogos20', nome: 'Veterano', desc: 'Jogar 20 partidas', ic: 'jog', meta: 20, val: a => a.jogos },
  { id: 'craque1', nome: 'Craque do jogo', desc: 'Ser o craque de uma partida', ic: 'star', meta: 1, val: a => a.craque },
  { id: 'craque5', nome: 'Craque de 5 jogos', desc: 'Ser o craque de 5 partidas', ic: 'star', meta: 5, val: a => a.craque },
  { id: 'muralha', nome: 'Muralha', desc: 'Goleiro: terminar um jogo sem sofrer gol', ic: 'tec', meta: 1, val: a => a.clean },
  { id: 'fair', nome: 'Fair play', desc: 'Jogar 5 partidas sem cartão', ic: 'arb', meta: 5, val: a => a.semCartao },
  { id: 'popular', nome: 'Popular', desc: 'Receber 10 votos da torcida', ic: 'vot', meta: 10, val: (a, p) => votosDe(p.id).n },
  { id: 'cs', nome: 'Craque da semana', desc: 'Liderar os pontos da semana', ic: 'trofeu', meta: 1, val: periodo(7, 'pts') },
  { id: 'cm', nome: 'Craque do mês', desc: 'Liderar os pontos do mês', ic: 'trofeu', meta: 1, val: periodo(30, 'pts') },
  { id: 'gs', nome: 'Garçom da semana', desc: 'Mais assistências na semana', ic: 'ass', meta: 1, val: periodo(7, 'ass') },
  { id: 'gm', nome: 'Garçom do mês', desc: 'Mais assistências no mês', ic: 'ass', meta: 1, val: periodo(30, 'ass') }
];
function achievementsOf(p) {
  const a = aggs(p.id);
  return ACH.map(x => { const v = x.val(a, p); return { ...x, v, ok: v >= x.meta }; });
}
const trofeus = p => achievementsOf(p).filter(x => x.ok).length;
const trophyTag = n => `<span class="trophy-count">${icon('trofeu')}<b>${n}</b></span>`;

/* ===================== GOLEIROS ===================== */
function goleirosStats() {
  const map = {};
  db.matches.forEach(m => {
    if (m.status === 'idle' || !m.starters) return;
    const sc = scoreOf(m);
    ['A','B'].forEach(t => {
      const gk = m.starters[t][0];
      if (!gk) return;
      const r = map[gk] = map[gk] || { jogos: 0, sof: 0 };
      r.jogos++; r.sof += sc[otherTeam(t)];
    });
  });
  return Object.entries(map).map(([id, v]) => ({ p: findP(id), jogos: v.jogos, sof: v.sof, media: v.sof / v.jogos })).filter(x => x.p);
}
function craqueDoJogo(m) {
  if (!m || !m.events || !m.events.length) return null;
  const pts = {};
  m.events.forEach(e => {
    pts[e.jog] = (pts[e.jog] || 0) + (PONTOS[e.tipo] || 0);
    if (e.tipo === 'goal' && e.ass) pts[e.ass] = (pts[e.ass] || 0) + 2;
  });
  const arr = Object.entries(pts).map(([id, pt]) => ({ p: findP(id), pt })).filter(x => x.p);
  if (!arr.length) return null;
  arr.sort((a, b) => b.pt - a.pt || (statsOf(b.p.id).nota || 0) - (statsOf(a.p.id).nota || 0));
  return arr[0];
}
function snapshotRosters(m) {
  const mod = m.info.mod;
  m.roster = { A: membersOf('A', mod), B: membersOf('B', mod) };
  m.starters = { A: tm('A', mod).slots.slice(), B: tm('B', mod).slots.slice() };
  m.form = { A: tm('A', mod).formation, B: tm('B', mod).formation };
}
function orderedRoster(m, team) {
  const ids = rosterOf(m, team);
  const starters = startersOf(m, team) || [];
  const coords = slotsOf(formOf(m, team), m ? m.info.mod : curMod());
  const out = [];
  starters.forEach((id, i) => {
    if (id && ids.includes(id) && !out.some(o => o.id === id)) out.push({ id, tit: true, code: coords[i] ? coords[i].code : '' });
  });
  ids.forEach(id => { if (!out.some(o => o.id === id)) out.push({ id, tit: false, code: 'Banco' }); });
  return out.map(o => ({ ...o, p: findP(o.id) })).filter(o => o.p);
}

/* ===================== ROTAS ===================== */
let homeTab = 'entrar';
let voteSel = null;
let cdTimer = null;
let perfilTab = 'perfil';

function route(irAoTopo = true) {
  const h = location.hash.replace('#/', '') || 'inicio';
  const page = PAGE_TITLES[h] ? h : 'inicio';
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('hidden', s.dataset.page !== page));
  $('btnBack').classList.toggle('hidden', page === 'inicio');
  document.title = 'JR — ' + PAGE_TITLES[page];
  if (irAoTopo) window.scrollTo(0, 0);
  clearInterval(cdTimer); cdTimer = null;
  const R = { inicio: renderInicio, jogador: renderJogador, tecnico: renderTecnico,
              arbitro: renderArbitro, torcida: renderTorcida, interclasse: renderInterclasse };
  R[page]();
  if (page === 'torcida') cdTimer = setInterval(renderCountdown, 1000);
  syncLive();
}
function syncLive() {
  const m = cur();
  $('liveBadge').classList.toggle('hidden', !(m && m.status === 'live'));
}
function applyTheme() {
  document.body.classList.toggle('light', localStorage.getItem(THEMEK) === 'light');
}

/* ===================== INÍCIO ===================== */
function renderInicio() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === homeTab));
  ['entrar','quem','craques','escalacao'].forEach(t => {
    const el = t === 'entrar' ? $('tab-entrar') : $('tab-' + t);
    el.classList.toggle('hidden', t !== homeTab);
  });
  $('tutorial').classList.toggle('hidden', db.tutorialDone);
  renderStatusCard();
  if (homeTab === 'quem') renderQuem();
  if (homeTab === 'craques') renderCraques();
  if (homeTab === 'escalacao') renderEscalacao();
}
function renderStatusCard() {
  const box = $('matchStatus');
  if (estadoBanco === 'carregando') {
    box.innerHTML = '<h3>Jogo atual</h3><div class="skel" style="width:60%"></div><div class="skel" style="width:90%;height:54px;margin-top:12px"></div><div class="skel" style="width:45%;margin-top:12px"></div>';
    return;
  }
  if (estadoBanco === 'erro') {
    box.innerHTML = '<h3>Jogo atual</h3><p class="muted">Sem conexão com o banco. Confira a internet e abra de novo.</p>';
    return;
  }
  const m = cur() || lastMatch();
  if (!m) { box.innerHTML = '<h3>Jogo atual</h3><p class="muted">Nenhum jogo cadastrado ainda.</p>'; return; }
  const sc = scoreOf(m);
  const cls = m.status === 'live' ? 'live' : m.status === 'finished' ? 'end' : '';
  box.innerHTML = `
    <div class="mc-head"><h3>Jogo atual</h3>
      <span class="st ${cls}">${m.status === 'live' ? '<span class="dot-live"></span>AO VIVO · ' : ''}${esc(statusTxt(m))}</span></div>
    <div class="mc-score">
      <div class="mc-team">${esc(teamOf('A'))}</div>
      <div class="mc-num">${sc.A}<i>×</i>${sc.B}</div>
      <div class="mc-team">${esc(teamOf('B'))}</div>
    </div>
    <p class="muted mc-info">${esc(m.info.local)} · ${esc(m.info.tipo)} · ${esc(m.info.mod)}</p>`;
}
function renderQuem() {
  const votaram = new Set();
  Object.values(db.votes).forEach(mv => Object.keys(mv).forEach(d => votaram.add(d)));
  const rows = [
    ...db.players.map(p => ({ n: p.name, r: 'Jogador · ' + teamOf(p.team), p, ic: icon('jog') })),
    ...db.techs.map(t => ({ n: t.name, r: 'Técnico · ' + teamOf(t.team), p: t, ic: icon('tec') })),
    ...(db.ref ? [{ n: db.ref.name, r: 'Árbitro', p: db.ref, ic: icon('arb') }] : []),
    ...db.fans.map(f => ({ n: f.name, r: 'Torcedor', p: f, ic: icon('vot') }))
  ];
  $('tab-quem').innerHTML = `
    <div class="card">
      <h3>Quem entrou</h3>
      <div class="counts">
        <div class="count"><b>${db.players.length}</b><span>Jogadores</span></div>
        <div class="count"><b>${db.techs.length}</b><span>Técnicos</span></div>
        <div class="count"><b>${db.ref ? 1 : 0}</b><span>Árbitro</span></div>
        <div class="count"><b>${db.fans.length}</b><span>Torcedores</span></div>
      </div>
      <p class="muted" style="margin-top:12px">Aparelhos que já votaram: <b>${votaram.size}</b></p>
    </div>
    <div class="card">
      <h3>Todos cadastrados</h3>
      <div class="list">${rows.map(r => `
        <div class="item">${r.p.photo ? avatar(r.p, 'md') : `<span class="av md">${esc((r.n || '?')[0].toUpperCase())}</span>`}
          <div><b>${esc(r.n)}</b>${r.p.nick ? ` <span class="muted">“${esc(r.p.nick)}”</span>` : ''}<small>${r.ic} ${esc(r.r)}</small></div></div>`).join('') || '<p class="muted">Ninguém cadastrado ainda.</p>'}
      </div>
    </div>`;
}
function pod(list, valor, ic, rotulo) {
  if (!list.length) return '<p class="muted">Sem dados ainda.</p>';
  const ord = list.length >= 3 ? [list[1], list[0], list[2]] : list;
  return `<div class="podium">${ord.map(r => {
    const first = list.indexOf(r) === 0;
    return `<div class="pod ${first ? 'first' : ''}">
      <div>${avatar(r.p, 'md')}</div>
      <div class="ico-row">${ic}</div>
      <b>${esc(dname(r.p))}</b>
      <div class="n">${valor(r)}</div>
      <small>${rotulo}</small>
    </div>`;
  }).join('')}</div>`;
}
function renderCraques() {
  const rows = db.players.map(p => ({ p, s: statsOf(p.id) }));
  const artilharia = rows.filter(r => r.s.gols > 0).sort((a, b) => b.s.gols - a.s.gols).slice(0, 3);
  const garcons = rows.filter(r => r.s.ass > 0).sort((a, b) => b.s.ass - a.s.ass).slice(0, 3);
  const craques = rows.filter(r => r.s.nota != null).sort((a, b) => b.s.nota - a.s.nota).slice(0, 3);
  const mais = rows.filter(r => r.s.votos > 0).sort((a, b) => b.s.votos - a.s.votos).slice(0, 3);
  const gk = goleirosStats();
  const melhor = gk.length ? gk.slice().sort((a, b) => a.media - b.media || a.sof - b.sof)[0] : null;
  const pior = gk.length ? gk.slice().sort((a, b) => b.media - a.media || b.sof - a.sof)[0] : null;
  const ult = craqueDoJogo(cur() || lastMatch());
  const ds = rankingPeriodo(7, 'pts');
  const tabela = rows.slice().sort((a, b) => b.s.gols - a.s.gols || b.s.ass - a.s.ass || (b.s.nota || 0) - (a.s.nota || 0));

  $('tab-craques').innerHTML = `
    <div class="card">
      <h3>${icon('trofeu')} Destaque da semana</h3>
      <p>${ds ? `<b>${esc(dname(ds.p))}</b> · ${ds.v} pontos nos últimos 7 dias` : 'Ainda não há destaque nesta semana.'}</p>
    </div>
    <div class="card"><h3>Artilharia</h3>${pod(artilharia, r => r.s.gols, icon('gol'), 'gols')}</div>
    <div class="card"><h3>Garçons</h3>${pod(garcons, r => r.s.ass, icon('ass'), 'assistências')}</div>
    <div class="card"><h3>Mais votados</h3>${pod(mais, r => r.s.votos, icon('vot'), 'votos')}</div>
    <div class="card"><h3>Craques (nota final)</h3>${pod(craques, r => notaTxt(r.s.nota), icon('star'), 'nota')}</div>
    <div class="card">
      <h3>Goleiros</h3>
      <div class="list">
        <div class="item"><span>Melhor (menos gols sofridos)</span><b style="margin-left:auto">${melhor ? esc(dname(melhor.p)) + ' · ' + melhor.sof + ' gol(s) em ' + melhor.jogos + ' jogo(s)' : '—'}</b></div>
        <div class="item"><span>Mão de alface (mais gols sofridos)</span><b style="margin-left:auto">${pior ? esc(dname(pior.p)) + ' · ' + pior.sof + ' gol(s) em ' + pior.jogos + ' jogo(s)' : '—'}</b></div>
      </div>
    </div>
    <div class="card">
      <h3>Craque do jogo (partida atual ou última)</h3>
      <p>${ult ? `<b>${esc(dname(ult.p))}</b> · ${ult.pt} pontos` : 'Ainda não há lances nesta partida.'}</p>
    </div>
    <div class="card">
      <h3>Tabela de jogadores</h3>
      <div class="tablewrap"><table class="tab-jog">
        <thead><tr>
          <th>#</th><th>Jogador</th>
          <th class="c">Jogos</th>
          <th class="c">${icon('gol')}</th>
          <th class="c">${icon('ass')}</th>
          <th class="c">${icon('am')}</th>
          <th class="c">${icon('ve')}</th>
          <th class="c">Votos</th>
          <th class="c">Técnico</th><th class="c">Torcida</th><th class="c">Final</th>
        </tr></thead>
        <tbody>${tabela.map((r, i) => `
          <tr>
            <td class="neon">${i + 1}</td>
            <td><div class="who">${avatar(r.p, 'md')}<div>
              <b>${esc(dname(r.p))}</b>
              <small class="muted" style="display:block">${r.p.nick ? esc(r.p.name) + ' · ' : ''}${esc(teamOf(r.p.team))} · ${esc(r.p.pos)} · #${r.p.shirt}</small>
            </div></div></td>
            <td class="c">${r.s.jogos}</td>
            <td class="c"><b>${r.s.gols}</b></td>
            <td class="c"><b>${r.s.ass}</b></td>
            <td class="c">${r.s.am}</td>
            <td class="c">${r.s.ve}</td>
            <td class="c"><b>${r.s.votos}</b></td>
            <td class="c">${notaTxt(r.s.notaTec)}</td>
            <td class="c">${notaTxt(r.s.notaFan)}</td>
            <td class="c"><b>${notaTxt(r.s.nota)}</b></td>
          </tr>`).join('') || '<tr><td colspan="11" class="muted">Nenhum jogador cadastrado.</td></tr>'}
        </tbody>
      </table></div>
    </div>`;
}
function tabelaJogos() {
  const fin = db.matches.filter(m => m.status === 'finished');
  const st = { A: { j:0, v:0, e:0, d:0, gp:0, gc:0 }, B: { j:0, v:0, e:0, d:0, gp:0, gc:0 } };
  fin.forEach(m => {
    const s = scoreOf(m);
    st.A.j++; st.B.j++;
    st.A.gp += s.A; st.A.gc += s.B; st.B.gp += s.B; st.B.gc += s.A;
    if (s.A > s.B) { st.A.v++; st.B.d++; }
    else if (s.B > s.A) { st.B.v++; st.A.d++; }
    else { st.A.e++; st.B.e++; }
  });
  const pts = t => t.v * 3 + t.e;
  const linhas = ['A','B'].sort((a, b) => pts(st[b]) - pts(st[a]) || (st[b].gp - st[b].gc) - (st[a].gp - st[a].gc))
    .map(t => `<tr><td><b>${esc(teamOf(t))}</b></td><td>${st[t].j}</td><td>${st[t].v}</td><td>${st[t].e}</td><td>${st[t].d}</td><td>${st[t].gp}:${st[t].gc}</td><td><b>${pts(st[t])}</b></td></tr>`).join('');
  const jogos = fin.slice().reverse().map(m => {
    const s = scoreOf(m);
    return `<tr><td>${esc(m.info.date ? new Date(m.info.date).toLocaleDateString('pt-BR') : '-')}</td>
      <td>${esc(teamOf('A'))} <b>${s.A} x ${s.B}</b> ${esc(teamOf('B'))}</td><td>${esc(m.info.mod)}</td></tr>`;
  }).join('');
  return `
    <h3>Classificação entre os times</h3>
    <div class="tablewrap"><table>
      <thead><tr><th>Time</th><th>J</th><th>V</th><th>E</th><th>D</th><th>Gols</th><th>Pts</th></tr></thead>
      <tbody>${linhas}</tbody></table></div>
    <h3 style="margin-top:16px">Tabela de jogos</h3>
    ${fin.length ? `<div class="tablewrap"><table><thead><tr><th>Data</th><th>Placar</th><th>Modalidade</th></tr></thead><tbody>${jogos}</tbody></table></div>`
      : '<p class="muted">Nenhum jogo encerrado ainda.</p>'}`;
}
/* Cartão da escalação de um time (usado no Início e no perfil do jogador) */
function lineupCard(m, t) {
  const mod = m ? m.info.mod : curMod();
  const coords = slotsOf(formOf(m, t), mod);
  const ids = startersOf(m, t) || [];
  const tec = db.techs.find(x => x.team === t);
  const itens = ids.map((id, i) => ({ p: findP(id), c: coords[i] })).filter(x => x.p && x.c).map(({ p, c }) => {
    const s = statsOf(p.id);
    const nota = s.nota;
    const cls = nota != null && nota >= 70 ? 'ok' : 'warn';
    return `<div class="pl" style="left:${c.x}%;top:${c.y}%">
      ${nota != null ? `<span class="nota ${cls}">${(nota / 10).toFixed(2).replace('.', ',')}</span>` : ''}
      ${avatar(p, 'dot')}
      <div class="pbd">${badges(s)}</div>
      <div class="pn">${p.shirt} ${esc(dname(p))}</div>
      ${p.nick ? `<div class="pf">${esc(p.name)}</div>` : ''}
    </div>`;
  }).join('');
  const banco = rosterOf(m, t).map(findP).filter(p => p && !ids.includes(p.id));
  return `<div class="card">
    <div class="lineup-title">
      ${tec ? avatar(tec, 'md') : '<span class="av md">?</span>'}
      <div><h3 style="margin:0">${esc(teamOf(t))} · ${esc(formOf(m, t))}</h3>
      <small>Técnico: ${esc(tec ? tec.name : 'ainda não cadastrado')}</small></div>
    </div>
    <div class="pitch-esc">${itens || '<p style="position:absolute;top:45%;width:100%;text-align:center;color:#fff">Escalação ainda não montada</p>'}</div>
    ${banco.length ? '<h3>Banco</h3>' + banco.map(p => `<div class="lu-row">${avatar(p, 'md')}<div><b>${esc(dname(p))}</b>${p.nick ? `<small class="muted" style="display:block">${esc(p.name)}</small>` : ''}</div><span class="shirt">${p.shirt}</span></div>`).join('') : ''}
  </div>`;
}
function renderEscalacao() {
  const m = cur() || lastMatch();
  const sc = m ? scoreOf(m) : { A: 0, B: 0 };
  const info = m ? `
    <div class="card">
      <div class="row between"><h3 style="margin:0">Jogo</h3>${m.status === 'live' ? '<span class="tag-live">AO VIVO</span>' : ''}</div>
      <p style="margin-top:10px"><b>${esc(m.info.local)}</b></p>
      <p class="muted">${m.info.date ? new Date(m.info.date).toLocaleString('pt-BR') : 'Horário a definir'} · ${esc(m.info.periodo)} · ${esc(m.info.clima)} · gramado ${esc(m.info.gram)}</p>
      <p class="muted">${esc(m.info.tipo)} · ${esc(m.info.mod)} · ${esc(statusTxt(m))} · ${fmt(elapsedCur(m))}</p>
      <p style="font-size:22px;margin:12px 0"><b>${esc(teamOf('A'))} ${sc.A} x ${sc.B} ${esc(teamOf('B'))}</b></p>
      ${m.info.veredito ? `<div class="veredito ${m.info.veredito.ok ? 'ok' : 'no'}">${esc(m.info.veredito.texto)}${m.info.veredito.r.length ? `<small>${esc(m.info.veredito.r.join(' · '))}</small>` : ''}</div>` : ''}
      <h3 style="margin-top:12px">Lances</h3>
      ${listaLances(m)}
    </div>` : `<div class="card"><p class="muted">O árbitro ainda não cadastrou o jogo.</p></div>`;
  $('tab-escalacao').innerHTML = info + `<div class="grid2">${lineupCard(m, 'A')}${lineupCard(m, 'B')}</div><div class="card">${tabelaJogos()}</div>`;
}
function listaLances(m) {
  const ev = m && m.events ? m.events.slice().reverse() : [];
  if (!ev.length) return '<p class="muted">Nenhum lance ainda.</p>';
  return `<div class="feed">${ev.map(e => {
    const ic = e.tipo === 'goal' ? icon('gol') : e.tipo === 'yellow' ? icon('am') : icon('ve');
    const label = e.tipo === 'goal' ? 'Gol' : e.tipo === 'yellow' ? 'Amarelo' : 'Vermelho';
    return `<div class="ev"><div><span class="lic">${ic}</span> <b>${label}</b> · ${esc(nameOf(e.jog))}
      ${e.ass ? ` <span class="muted">(<span class="lic">${icon('ass')}</span> ${esc(nameOf(e.ass))})</span>` : ''}
      <div class="muted" style="font-size:12px">${esc(teamOf(e.team))}${e.note ? ` · <span class="note">${esc(e.note)}</span>` : ''}</div></div>
      <small>${e.min}'</small></div>`;
  }).join('')}</div>`;
}

/* ===================== JOGADOR ===================== */
function fillSelects() {
  $('cPos').innerHTML = POS.map(p => `<option>${p}</option>`).join('');
  $('cCamisa').innerHTML = Array.from({ length: 99 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
}
function renderJogador() {
  const r = me();
  $('jogAviso').classList.add('hidden');
  $('formJog').classList.add('hidden');
  $('jogPerfil').classList.add('hidden');
  if (r && r.role === 'jogador') return renderPerfil(r.rec);
  if (r) {
    $('jogAviso').classList.remove('hidden');
    $('jogAviso').innerHTML = `<p>Este aparelho já está cadastrado como <b>${ROLE_NAME[r.role]}</b>. Para se cadastrar como jogador, use outro aparelho.</p>`;
    return;
  }
  $('formJog').classList.remove('hidden');
}
function renderPerfil(rec) {
  const p = findP(rec.id) || rec;
  const s = statsOf(p.id);
  const ach = achievementsOf(p);
  const nTrof = ach.filter(x => x.ok).length;
  const colegas = db.players.filter(x => x.team === p.team && x.id !== p.id);
  const m = cur() || lastMatch();

  const header = `
    <div class="card">
      <div class="prof-head">
        <div class="prof-photo">${fotoBtn(p)}<span class="shirt-tag">#${p.shirt}</span>
          <div class="photo-links"><button type="button" class="link-btn" data-act="foto">${p.photo ? 'Trocar foto' : 'Adicionar foto'}</button>${p.photo ? '<span aria-hidden="true">·</span><button type="button" class="link-btn" data-act="foto-remove">Remover</button>' : ''}</div></div>
        <div class="prof-info">
          <h2 style="margin:0">${esc(dname(p))}</h2>
          ${p.nick ? `<p class="muted" style="margin:2px 0">${esc(p.name)}</p>` : ''}
          <p style="margin:6px 0"><span class="pill">${esc(p.pos)}</span><span class="pill">${esc(p.mod)}</span></p>
          <p class="muted" style="margin:0">${esc(teamOf(p.team))}</p>
          <div class="trophy-line">${trophyTag(nTrof)}<span class="muted">${nTrof === 1 ? 'troféu' : 'troféus'}</span></div>
        </div>
      </div>
    </div>
    <div class="ptabs">
      <button data-ptab="perfil" class="${perfilTab === 'perfil' ? 'on' : ''}">Perfil</button>
      <button data-ptab="conquistas" class="${perfilTab === 'conquistas' ? 'on' : ''}">Conquistas</button>
      <button data-ptab="escalacao" class="${perfilTab === 'escalacao' ? 'on' : ''}">Meu time</button>
    </div>`;

  let corpo = '';
  if (perfilTab === 'perfil') {
    corpo = `
      <div class="card">
        <div class="counts">
          <div class="count"><span class="cic">${icon('gol')}</span><b>${s.gols}</b><span>Gols</span></div>
          <div class="count"><span class="cic">${icon('ass')}</span><b>${s.ass}</b><span>Assistências</span></div>
          <div class="count"><span class="cic">${icon('am')}</span><b>${s.am}</b><span>Amarelos</span></div>
          <div class="count"><span class="cic">${icon('ve')}</span><b>${s.ve}</b><span>Vermelhos</span></div>
        </div>
        <p class="muted" style="margin-top:12px">Votos: <b>${s.votos}</b> · Nota do técnico: <b>${notaTxt(s.notaTec)}</b> · Nota da torcida: <b>${notaTxt(s.notaFan)}</b> · Nota final: <b>${notaTxt(s.nota)}</b></p>
      </div>
      <div class="card">
        <h3>Elenco de ${esc(teamOf(p.team))}</h3>
        <div class="picks">${colegas.map(c => `<div class="pick">${avatar(c, 'md')}<span>${esc(dname(c))}<small>#${c.shirt} · ${esc(c.pos)}</small></span></div>`).join('') || '<p class="muted">Você é o primeiro deste time.</p>'}</div>
      </div>`;
  } else if (perfilTab === 'conquistas') {
    corpo = `
      <div class="card">
        <h3>Conquistas · ${nTrof} de ${ach.length}</h3>
        <div class="ach-grid">${ach.map(x => `
          <div class="ach ${x.ok ? 'on' : 'lock'}">
            <span class="ach-ic">${x.ok ? icon(x.ic) : icon('lock')}</span>
            <div><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small>
              ${x.ok ? '<small class="neon">Desbloqueada</small>'
                     : `<div class="bar"><i style="width:${Math.min(100, Math.round(x.v / x.meta * 100))}%"></i></div><small>${Math.min(x.v, x.meta)} / ${x.meta}</small>`}
            </div>
          </div>`).join('')}
        </div>
      </div>`;
  } else {
    corpo = lineupCard(m, p.team);
  }
  $('jogPerfil').classList.remove('hidden');
  $('jogPerfil').innerHTML = header + corpo;
}
$('formJog').onsubmit = async e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  const pin = $('cPin').value.trim().toUpperCase();
  const erro = validPin(pin, PINS.jogador);
  if (erro) return toast(erro, 'bad');
  const nome = $('cNome').value.trim();
  if (!nome) return toast('Informe o nome completo.', 'bad');
  const temApelido = document.querySelector('input[name=apelidoSN]:checked').value === 'sim';
  const apelido = temApelido ? $('cApelido').value.trim() : '';
  if (temApelido && !apelido) return toast('Digite o apelido ou marque "Não".', 'bad');
  const team = $('cTime').value;
  const shirt = +$('cCamisa').value;
  if (db.players.some(p => p.team === team && p.shirt === shirt))
    return toast(`A camisa ${shirt} já é de outro jogador do ${teamOf(team)}.`, 'bad');
  if (pendFoto && !$('cAuth').checked) return toast('Marque a autorização para usar a foto.', 'bad');
  const photo = pendFoto || null;
  const novo = {
    id: novoId('p'), pin, name: nome, nick: apelido,
    pos: $('cPos').value, mod: $('cMod').value, shirt, team, photo,
    device: device(), conq: ['Estreante']
  };
  db.players.push(novo);
  if (pin) db.pinsUsed[pin] = novo.device;
  ['Campo','Quadra'].forEach(mod => { if (membersOf(team, mod).includes(novo.id)) placeAuto(team, novo, mod); });
  save();
  pendFoto = null;
  toast('Perfil criado! Você ganhou a conquista Estreante.', 'ok');
  renderJogador();
};

/* ===================== TÉCNICO ===================== */
function renderTecnico() {
  const r = me();
  $('tecAviso').classList.add('hidden');
  $('formTec').classList.add('hidden');
  $('tecBoard').classList.add('hidden');
  if (r && r.role === 'tecnico') { $('tecBoard').classList.remove('hidden'); return drawTecBoard(r.rec.team); }
  if (r) {
    $('tecAviso').classList.remove('hidden');
    $('tecAviso').innerHTML = `<p>Este aparelho já está cadastrado como <b>${ROLE_NAME[r.role]}</b>.</p>`;
    return;
  }
  $('tTime').innerHTML = ['A','B'].map(t => {
    const ocupado = db.techs.some(x => x.team === t);
    return `<option value="${t}" ${ocupado ? 'disabled' : ''}>${esc(teamOf(t))}${ocupado ? ' (já tem técnico)' : ''}</option>`;
  }).join('');
  $('formTec').classList.remove('hidden');
}
$('formTec').onsubmit = async e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  const pin = $('tPin').value.trim().toUpperCase();
  const erro = validPin(pin, PINS.tecnico);
  if (erro) return toast(erro, 'bad');
  const team = $('tTime').value;
  if (db.techs.some(t => t.team === team)) return toast(`${teamOf(team)} já tem técnico.`, 'bad');
  const nome = $('tNome').value.trim();
  if (!nome) return toast('Informe seu nome.', 'bad');
  const photo = pendTec || null;
  const d = device();
  db.techs.push({ id: novoId('t'), pin, name: nome, team, photo, device: d });
  if (pin) db.pinsUsed[pin] = d;
  save();
  pendTec = null;
  toast('Técnico cadastrado!', 'ok');
  renderTecnico();
};
function drawTecBoard(team) {
  const mod = curMod();
  const L = tm(team, mod);
  const tec = db.techs.find(x => x.team === team);
  $('tTitulo').textContent = `${teamOf(team)} · Técnico: ${tec ? tec.name : ''}`;
  $('tFotoBox').innerHTML = tec ? fotoBtn(tec, 'lg') + `<div class="photo-links"><button type="button" class="link-btn" data-act="foto">${tec.photo ? 'Trocar foto' : 'Adicionar foto'}</button>${tec.photo ? '<span aria-hidden="true">·</span><button type="button" class="link-btn" data-act="foto-remove">Remover</button>' : ''}</div>` : '';
  $('tNomeTime').value = db.teams[team].nome || '';
  $('tMod').value = mod;
  $('tFormation').innerHTML = Object.keys(FORM[mod]).map(f => `<option ${f === L.formation ? 'selected' : ''}>${f}</option>`).join('');
  drawMembers(team, mod);
  drawPitch(team, mod);
  drawBench(team, mod);
  drawRatings(team);
}
function drawMembers(team, mod) {
  const L = tm(team, mod);
  $('tMembers').innerHTML = membersOf(team, mod).map(findP).filter(Boolean).map(p => {
    const titular = L.slots.includes(p.id);
    return `<div class="pick ${titular ? 'on' : ''}">${avatar(p, 'md')}
      <span>${esc(dname(p))}<small>#${p.shirt} · ${esc(p.pos)}${titular ? ' · titular' : ' · banco'}</small></span></div>`;
  }).join('') || `<p class="muted">Nenhum jogador deste time joga ${mod === 'Quadra' ? 'quadra' : 'campo'} ainda.</p>`;
}
function drawPitch(team, mod) {
  const L = tm(team, mod);
  const coords = slotsOf(L.formation, mod);
  const pitch = $('tPitch');
  pitch.innerHTML = '<div class="mid"></div><div class="area"></div><div class="circle"></div>';
  coords.forEach((s, i) => {
    const p = findP(L.slots[i]);
    const b = document.createElement('button');
    b.className = 'slot';
    b.style.left = s.x + '%';
    b.style.top = s.y + '%';
    b.innerHTML = p
      ? `${avatar(p, 'dot')}<span class="nm">${esc(dname(p))}</span><span class="rl">${s.code} · #${p.shirt}</span>`
      : `<span class="av dot empty">+</span><span class="rl">${s.code}</span>`;
    b.onclick = () => slotModal(team, i, mod);
    pitch.appendChild(b);
  });
}
function drawBench(team, mod) {
  const L = tm(team, mod);
  const banco = membersOf(team, mod).map(findP).filter(p => p && !L.slots.includes(p.id));
  $('tBench').innerHTML = banco.length
    ? banco.map(p => `<span class="chip">${esc(dname(p))} · #${p.shirt} · ${esc(p.pos)}</span>`).join('')
    : '<span class="muted">Ninguém no banco.</span>';
}
function drawRatings(team) {
  const lf = lastFinished();
  if (!lf) { $('tRatings').innerHTML = '<p class="muted">As notas aparecem depois que a partida terminar.</p>'; return; }
  const rows = rosterOf(lf, team).map(findP).filter(Boolean);
  $('tRatings').innerHTML = rows.map(p => {
    const v = lf.techRatings && lf.techRatings[p.id] != null ? lf.techRatings[p.id] : 50;
    return `<div class="who" style="margin:8px 0">
      ${avatar(p, 'md')}
      <span style="width:100px;font-weight:700">${esc(dname(p))}</span>
      <input type="range" min="0" max="100" value="${v}" data-rate="${p.id}" style="flex:1">
      <b style="width:36px;text-align:right">${v}</b></div>`;
  }).join('') || '<p class="muted">Sem jogadores nesta partida.</p>';
}
/* Ao tocar numa vaga, mostra primeiro os jogadores que jogam naquela posição */
function slotModal(team, i, mod) {
  const L = tm(team, mod);
  const code = slotsOf(L.formation, mod)[i].code;
  const atual = L.slots[i];
  const todos = membersOf(team, mod).map(findP).filter(p => p && p.id !== atual);
  const daPos = todos.filter(p => (COMPAT[p.pos] || []).includes(code))
    .sort((a, b) => (COMPAT[b.pos][0] === code) - (COMPAT[a.pos][0] === code));
  const outros = todos.filter(p => !daPos.includes(p));
  openModal(`
    <h3>Vaga ${code}</h3>
    <p class="muted">Jogadores desta posição</p>
    <div class="grid-names">${daPos.map(p => pickBtn(p, p.id)).join('') || '<p class="muted">Ninguém cadastrado nesta posição.</p>'}</div>
    ${outros.length ? `<details><summary class="muted">Outros jogadores do time</summary>
      <div class="grid-names">${outros.map(p => pickBtn(p, p.id)).join('')}</div></details>` : ''}
    <div class="row wrap">
      <button class="btn-danger" data-id="">Tirar desta vaga</button>
      <button class="btn-ghost" id="mClose">Fechar</button>
    </div>`);
  bindPick('#modalBody', id => {
    const LL = tm(team, mod);            /* sempre a versão mais nova do banco */
    const antes = LL.slots[i];
    if (id) {
      const j = LL.slots.indexOf(id);
      if (j >= 0) LL.slots[j] = antes || null;
      LL.slots[i] = id;
    } else {
      LL.slots[i] = null;
    }
    save(); closeModal(); drawTecBoard(team);
  });
  $('mClose').onclick = closeModal;
}
function setupTecnicoEvents() {
  $('tFormation').onchange = () => {
    const team = myTeam(); if (!team) return;
    const mod = curMod();
    tm(team, mod).formation = $('tFormation').value;
    reflow(team, mod); save(); drawTecBoard(team);
  };
  $('tMod').onchange = () => {
    const team = myTeam(); if (!team) return;
    db.escMod = $('tMod').value;
    save(); drawTecBoard(team);
  };
  $('btnZerar').onclick = () => {
    const team = myTeam(); if (!team) return;
    if (!confirm('Zerar a escalação? Os jogadores continuam no elenco, no banco.')) return;
    const L = tm(team); L.slots = Array(L.slots.length).fill(null);
    save(); drawTecBoard(team);
  };
  $('btnEmbaralhar').onclick = () => {
    const team = myTeam(); if (!team) return;
    const mod = curMod();
    tm(team, mod).formation = pick(Object.keys(FORM[mod]));
    reflow(team, mod); save(); drawTecBoard(team);
    toast('Esquema embaralhado.', 'ok');
  };
  $('tNomeTime').onchange = () => {
    const team = myTeam(); if (!team) return;
    db.teams[team].nome = $('tNomeTime').value.trim().slice(0, 30);
    save(); drawTecBoard(team);
  };
  $('tRatings').oninput = e => {
    const pid = e.target.dataset.rate;
    if (!pid) return;
    const lf = lastFinished(); if (!lf) return;
    lf.techRatings = lf.techRatings || {};
    lf.techRatings[pid] = +e.target.value;
    e.target.nextElementSibling.textContent = e.target.value;
    save();
  };
}

/* ===================== ÁRBITRO: PRÉ-JOGO ===================== */
function renderArbitro() {
  const r = me();
  $('refAviso').classList.add('hidden');
  $('formRef').classList.add('hidden');
  $('refPanel').classList.add('hidden');
  if (r && r.role === 'arbitro') {
    $('refPanel').classList.remove('hidden');
    fillPre();
    return drawAll();
  }
  if (r) {
    $('refAviso').classList.remove('hidden');
    $('refAviso').innerHTML = `<p>Este aparelho já está cadastrado como <b>${ROLE_NAME[r.role]}</b>.</p>`;
    return;
  }
  $('formRef').classList.remove('hidden');
}
$('formRef').onsubmit = e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  if (db.ref) return toast('Já existe um árbitro cadastrado.', 'bad');
  const pin = $('rPin').value.trim().toUpperCase();
  const erro = validPin(pin, PINS.arbitro);
  if (erro) return toast(erro, 'bad');
  const nome = $('rNome').value.trim();
  if (!nome) return toast('Informe seu nome.', 'bad');
  const d = device();
  db.ref = { pin, name: nome, device: d };
  if (pin) db.pinsUsed[pin] = d;
  save();
  toast('Bem-vindo, árbitro!', 'ok');
};
function readPre() {
  return {
    local: $('pLocal').value.trim(), date: $('pDate').value,
    clima: $('pClima').value, gram: $('pGram').value, periodo: $('pPeriodo').value,
    ilum: $('pIlum').checked, mod: $('pMod').value, tipo: $('pTipo').value,
    tempo: Math.min(60, Math.max(5, +$('pTempo').value || 20)),
    nextDate: $('pProx').value
  };
}
function veredito(i) {
  const r = []; let ok = true;
  if (i.clima === 'Chuva') { ok = false; r.push('está chovendo'); }
  if (i.gram === 'Molhado') { ok = false; r.push('gramado molhado'); }
  if (i.periodo === 'Noite' && !i.ilum) { ok = false; r.push('à noite sem iluminação'); }
  if (i.clima === 'Calor forte') r.push('calor forte, hidratação reforçada');
  if (i.gram === 'Seco') r.push('gramado seco, bola mais rápida');
  return { ok, texto: ok ? 'Dia top para amistoso' : 'Não recomendado para amistoso', r };
}
function drawVeredito() {
  const v = veredito(readPre());
  $('pVeredito').className = 'veredito ' + (v.ok ? 'ok' : 'no');
  $('pVeredito').innerHTML = `${esc(v.texto)}${v.r.length ? `<small>${esc(v.r.join(' · '))}</small>` : ''}`;
  return v;
}
function fillPre() {
  const m = cur() || lastMatch();
  if (m && cur()) {
    $('pLocal').value = m.info.local;
    $('pDate').value = m.info.date;
    $('pClima').value = m.info.clima;
    $('pGram').value = m.info.gram;
    $('pPeriodo').value = m.info.periodo;
    $('pIlum').checked = !!m.info.ilum;
    $('pMod').value = m.info.mod;
    $('pTipo').value = m.info.tipo;
    $('pTempo').value = m.info.tempo;
    $('pProx').value = m.info.nextDate || '';
  } else {
    $('pMod').value = curMod();
  }
  drawVeredito();
}
$('btnSalvarPre').onclick = () => {
  const info = readPre();
  if (!info.local) return toast('Informe o local.', 'bad');
  info.veredito = veredito(info);
  db.escMod = info.mod;
  let m = cur();
  if (!m) {
    m = { id: novoId('m'), info, status: 'idle', current: 1, base: 0,
          startedAt: null, h1: 0, extra: 0, events: [], notes: '', link: '', techRatings: {}, createdAt: Date.now() };
    db.matches.push(m);
  }
  m.info = info;
  if (m.status === 'idle') snapshotRosters(m);
  save();
  toast('Pré-jogo salvo.', 'ok');
};

/* ===================== ÁRBITRO: CRONÔMETRO ===================== */
let ticker = null;
function startTicker() { if (!ticker) ticker = setInterval(tickLoop, 1000); }
function stopTicker() { clearInterval(ticker); ticker = null; }
function tickLoop() { drawClock(); syncLive(); notifyCheck(); }
function pausePlay() {
  const m = cur(); if (!m || m.status !== 'live') return;
  m.base = elapsedCur(m); m.status = 'paused'; m.startedAt = null;
  save(); stopTicker();
}
function togglePlay() {
  const m = cur();
  if (!m) return toast('Salve o pré-jogo primeiro.', 'bad');
  if (m.status === 'live') return pausePlay();
  if (m.status === 'break') return toast('Use o Recomeçar 2º tempo.', 'bad');
  if (m.status === 'idle') { m.current = 1; m.base = 0; }
  m.status = 'live';
  m.startedAt = Date.now();
  save(); startTicker();
}
function intervalo() {
  const m = cur();
  if (!m || m.current !== 1 || !['live', 'paused'].includes(m.status))
    return toast('O intervalo só vale durante o 1º tempo.', 'bad');
  if (m.status === 'live') m.base = elapsedCur(m);
  m.h1 = m.base;
  m.current = 2; m.base = 0; m.startedAt = null; m.status = 'break';
  save(); stopTicker();
  toast('Intervalo.', 'ok');
}
function recomecar() {
  const m = cur();
  if (!m || m.status !== 'break') return toast('O recomeço vale depois do intervalo.', 'bad');
  m.status = 'live'; m.startedAt = Date.now();
  save(); startTicker();
  toast('2º tempo iniciado.', 'ok');
}
function acrescimo() {
  const m = cur(); if (!m) return toast('Não há jogo em andamento.', 'bad');
  m.extra = (m.extra || 0) + 300;
  save();
  toast('+5 minutos de acréscimo.', 'ok');
}
function encerrar() {
  const m = cur(); if (!m) return;
  if (!confirm('Encerrar a partida? A torcida poderá votar.')) return;
  if (m.status === 'live') m.base = elapsedCur(m);
  m.status = 'finished'; m.startedAt = null;
  save(); stopTicker();
  toast('Partida encerrada.', 'ok');
}
function drawClock() {
  const m = lastMatch();
  $('clock').textContent = m ? fmt(elapsedCur(m)) : '00:00';
  let txt = statusTxt(m);
  if (m && m.status === 'live') {
    const previsto = (m.info.tempo || 20) * 60 + (m.extra || 0);
    if (elapsedCur(m) > previsto) txt = 'Tempo previsto acabou: acrescente +5 ou encerre';
  }
  $('halfLabel').textContent = txt;
  const m2 = cur();
  $('bPlay').textContent = m2 && m2.status === 'live' ? 'Pausar' : 'Iniciar';
}
function drawScore() {
  const m = lastMatch(); const s = m ? scoreOf(m) : { A: 0, B: 0 };
  $('scoreA').textContent = s.A;
  $('scoreB').textContent = s.B;
  $('lblA').textContent = teamOf('A');
  $('lblB').textContent = teamOf('B');
  $('lblRA').textContent = teamOf('A');
  $('lblRB').textContent = teamOf('B');
}

/* ===================== ÁRBITRO: PLACAR ===================== */
function podeLancar() {
  const m = cur();
  if (!m) { toast('Salve o pré-jogo primeiro.', 'bad'); return null; }
  if (!['live', 'paused', 'break'].includes(m.status)) { toast('Inicie o jogo para lançar.', 'bad'); return null; }
  return m;
}
function startGoal(team) {
  const m = podeLancar(); if (!m) return;
  const list = rosterOf(m, team).map(findP).filter(Boolean);
  if (!list.length) return toast(`${teamOf(team)} não tem jogadores escalados.`, 'bad');
  openModal(`<h3>Gol do ${esc(teamOf(team))}</h3><p class="muted">Quem marcou?</p>
    <div class="grid-names">${list.map(p => pickBtn(p, p.id)).join('')}</div>
    <button class="btn-ghost" id="mClose">Cancelar</button>`);
  bindPick('#modalBody', scorer => goalAssist(team, scorer));
  $('mClose').onclick = closeModal;
}
function goalAssist(team, scorer) {
  const m = cur();
  const outros = rosterOf(m, team).filter(x => x !== scorer).map(findP).filter(Boolean);
  openModal(`<h3>Teve assistência?</h3><p class="muted">Gol de ${esc(nameOf(scorer))}</p>
    <div class="grid-names">${outros.map(p => pickBtn(p, p.id)).join('')}</div>
    <div class="row wrap">
      <button class="btn-ghost" data-id="">Sem assistência</button>
      <button class="btn-ghost" id="mBack">Voltar</button>
    </div>`);
  bindPick('#modalBody', ass => goalConfirm(team, scorer, ass || null));
  $('mBack').onclick = () => startGoal(team);
}
function goalConfirm(team, scorer, ass) {
  openModal(`<h3>Confirmar gol?</h3>
    <p><b>${esc(nameOf(scorer))}</b> marcou para ${esc(teamOf(team))}</p>
    <p class="muted">${ass ? 'Assistência: ' + esc(nameOf(ass)) : 'Sem assistência'}</p>
    <label>Minuto (opcional, vazio = agora)<input id="gMin" type="number" min="0" max="200"></label>
    <div class="row wrap">
      <button class="btn-small" id="gOk">Confirmar gol</button>
      <button class="btn-ghost" id="gNo">Cancelar</button>
    </div>`);
  $('gOk').onclick = () => {
    const min = $('gMin').value;
    closeModal();
    addEvent({ tipo: 'goal', team, jog: scorer, ass, min });
  };
  $('gNo').onclick = closeModal;
}
/* Tirar gol: o árbitro escolhe qual gol do time será removido */
function removeGoalModal(team) {
  const m = cur(); if (!m) return toast('Não há jogo em andamento.', 'bad');
  const gols = (m.events || []).filter(e => e.tipo === 'goal' && e.team === team).reverse();
  if (!gols.length) return toast(`${teamOf(team)} ainda não tem gols.`, 'bad');
  openModal(`<h3>Tirar gol do ${esc(teamOf(team))}</h3><p class="muted">Toque no gol que deve sair.</p>
    <div class="list">${gols.map(e => `
      <button class="jrow" data-gid="${e.id}"><span class="lic">${icon('gol')}</span>
        <span class="jn"><b>${esc(nameOf(e.jog))}</b><small>${e.min}'${e.ass ? ' · assist. ' + esc(nameOf(e.ass)) : ' · sem assistência'}</small></span></button>`).join('')}
    </div>
    <button class="btn-ghost" id="mClose" style="margin-top:10px">Cancelar</button>`);
  document.querySelectorAll('#modalBody [data-gid]').forEach(b => {
    b.onclick = () => {
      const mm = cur(); if (!mm) return;
      const e = mm.events.find(x => x.id === b.dataset.gid); if (!e) return;
      if (!confirm(`Remover o gol de ${nameOf(e.jog)} (${e.min}')?`)) return;
      mm.events = mm.events.filter(x => x.id !== e.id);
      save(); closeModal(); toast('Gol removido.', 'ok');
    };
  });
  $('mClose').onclick = closeModal;
}

/* ===================== ÁRBITRO: ELENCOS, CARTÕES E LANCES ===================== */
function drawRosters() {
  const m = cur() || lastMatch();
  ['A','B'].forEach(t => {
    const rows = orderedRoster(m, t);
    $(t === 'A' ? 'rosterA' : 'rosterB').innerHTML = rows.length
      ? rows.map(r => rowJog(m, r, t)).join('')
      : '<p class="muted">Nenhum jogador escolheu este time ainda.</p>';
  });
}
function rowJog(m, r, team) {
  const s = matchStats(m, r.id);
  return `<button class="jrow ${r.tit ? 'tit' : 'ban'}" data-pid="${esc(r.id)}" data-team="${team}">
    ${avatar(r.p, 'md')}
    <span class="jn"><b>${esc(dname(r.p))}</b><small>#${r.p.shirt} · ${esc(r.p.pos)} · ${esc(r.code)}</small></span>
    <span class="jb">${badges(s)}</span></button>`;
}
function onRosterClick(e) {
  const b = e.target.closest('[data-pid]'); if (!b) return;
  const m = cur();
  if (!m || m.status === 'idle') return toast('Inicie o jogo para lançar cartão.', 'bad');
  cardModal(b.dataset.team, b.dataset.pid);
}
function cardModal(team, pid) {
  const p = findP(pid); if (!p) return;
  openModal(`<h3>${esc(dname(p))} <span class="muted">#${p.shirt}</span></h3>
    <div class="row wrap">
      <button class="btn-ghost" id="cAm">${icon('am')} Amarelo</button>
      <button class="btn-danger" id="cVe">${icon('ve')} Vermelho</button>
      <button class="btn-ghost" id="cX">Cancelar</button>
    </div>`);
  $('cAm').onclick = () => { closeModal(); addEvent({ tipo: 'yellow', team, jog: pid, ass: null, min: '' }); };
  $('cVe').onclick = () => { closeModal(); addEvent({ tipo: 'red', team, jog: pid, ass: null, min: '' }); };
  $('cX').onclick = closeModal;
}
function addEvent({ tipo, team, jog, ass, min }) {
  const m = podeLancar(); if (!m) return;
  const agora = curMinute(m);
  const minute = (min === '' || min == null) ? agora : parseInt(min, 10);
  if (isNaN(minute) || minute < 0) return toast('Minuto inválido.', 'bad');
  if (minute > agora) return toast(`O minuto não pode passar de ${agora}'.`, 'bad');
  const note = minute < agora ? `Registrado com atraso: lance aos ${minute}' (registrado aos ${agora}').` : '';
  m.events.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tipo, team, jog, ass: ass || null, min: minute, note });
  save();
  toast(tipo === 'goal' ? 'Gol registrado.' : 'Cartão registrado.', 'ok');
}
function drawFeed() {
  const m = lastMatch();
  const list = m ? (m.events || []).slice().reverse() : [];
  $('feed').innerHTML = list.length ? list.map(e => `
    <div class="ev">
      <div><span class="lic">${e.tipo === 'goal' ? icon('gol') : e.tipo === 'yellow' ? icon('am') : icon('ve')}</span>
        <b>${e.tipo === 'goal' ? 'Gol' : e.tipo === 'yellow' ? 'Amarelo' : 'Vermelho'}</b> · ${esc(nameOf(e.jog))}
        ${e.ass ? `<span class="muted">(<span class="lic">${icon('ass')}</span> ${esc(nameOf(e.ass))})</span>` : ''}
        <div class="muted" style="font-size:12px">${esc(teamOf(e.team))}</div>
        ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
      </div>
      <div class="row">
        <small>${e.min}'</small>
        <button class="btn-ghost" data-edit="${e.id}">Editar</button>
        <button class="btn-danger" data-del="${e.id}">Apagar</button>
      </div>
    </div>`).join('') : '<p class="muted">Nenhum lance registrado ainda.</p>';
}
function findEvent(id) {
  const m = lastMatch();
  return { m, e: m ? (m.events || []).find(x => x.id === id) : null };
}
function removeEvent(id) {
  const { m, e } = findEvent(id);
  if (!e) return;
  if (!confirm(`Apagar este lance (${e.min}' · ${nameOf(e.jog)})?`)) return;
  m.events = m.events.filter(x => x.id !== id);
  save();
  toast('Lance apagado.', 'ok');
}
function editModal(id) {
  const { m, e } = findEvent(id);
  if (!e) return;
  const roster = rosterOf(m, e.team).map(findP).filter(Boolean);
  const opts = (arr, sel, vazio) => (vazio ? `<option value="">${vazio}</option>` : '') +
    arr.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(dname(p))} #${p.shirt}</option>`).join('');
  openModal(`
    <h3>Editar lance</h3>
    <label>Tipo
      <select id="eTipo">
        <option value="goal" ${e.tipo === 'goal' ? 'selected' : ''}>Gol</option>
        <option value="yellow" ${e.tipo === 'yellow' ? 'selected' : ''}>Amarelo</option>
        <option value="red" ${e.tipo === 'red' ? 'selected' : ''}>Vermelho</option>
      </select>
    </label>
    <label>Jogador<select id="eJog">${opts(roster, e.jog)}</select></label>
    <label>Assistência (só gol)<select id="eAss">${opts(roster.filter(p => p.id !== e.jog), e.ass, 'Sem assistência')}</select></label>
    <label>Minuto<input id="eMin" type="number" min="0" max="200" value="${e.min}"></label>
    <div class="row wrap">
      <button class="btn-small" id="eSave">Salvar</button>
      <button class="btn-danger" id="eDel">Apagar</button>
      <button class="btn-ghost" id="mClose">Cancelar</button>
    </div>`);
  $('eSave').onclick = () => {
    const tipo = $('eTipo').value;
    const jog = $('eJog').value;
    let ass = tipo === 'goal' ? ($('eAss').value || null) : null;
    if (ass === jog) ass = null;
    const min = parseInt($('eMin').value, 10);
    if (isNaN(min) || min < 0) return toast('Minuto inválido.', 'bad');
    const atual = findEvent(id).e;        /* versão mais nova do lance */
    if (!atual) { closeModal(); return toast('Esse lance não existe mais.', 'bad'); }
    Object.assign(atual, { tipo, jog, ass, min });
    save(); closeModal(); toast('Lance atualizado.', 'ok');
  };
  $('eDel').onclick = () => { closeModal(); removeEvent(id); };
  $('mClose').onclick = closeModal;
}
function drawSeguranca() {
  const pins = Object.keys(db.pinsUsed);
  $('segList').innerHTML = pins.length ? pins.map(pin => {
    const p = db.players.find(x => x.pin === pin) || db.techs.find(x => x.pin === pin) || (db.ref && db.ref.pin === pin ? db.ref : null);
    const quem = p ? (p.nick || p.name) : '—';
    const papel = db.players.some(x => x.pin === pin) ? 'Jogador' : db.techs.some(x => x.pin === pin) ? 'Técnico' : 'Árbitro';
    return `<div class="item"><span class="av sm">${esc(pin.slice(0, 2))}</span>
      <div><b>${esc(pin)}</b><small>${papel} · ${esc(quem)}</small></div></div>`;
  }).join('') : '<p class="muted">Nenhum PIN usado ainda.</p>';
}
function drawAll() {
  drawScore(); drawClock(); drawRosters(); drawFeed(); drawSeguranca(); drawMusica(); syncLive();
}
function setupArbitroEvents() {
  $('btnMaisA').onclick = () => startGoal('A');
  $('btnMaisB').onclick = () => startGoal('B');
  $('btnMenosA').onclick = () => removeGoalModal('A');
  $('btnMenosB').onclick = () => removeGoalModal('B');
  $('bPlay').onclick = togglePlay;
  $('bInt').onclick = intervalo;
  $('bRec').onclick = recomecar;
  $('bAcr').onclick = acrescimo;
  $('bEnd').onclick = encerrar;
  $('btnMusPausa').onclick = () => {
    db.musica = { ...musicaEstado(), pausada: !musicaEstado().pausada };
    save(); if (musicaCtl) musicaCtl.aplica(); drawMusica();
  };
  $('btnMusMudo').onclick = () => {
    db.musica = { ...musicaEstado(), mudo: !musicaEstado().mudo };
    save(); if (musicaCtl) musicaCtl.aplica(); drawMusica();
  };
  $('rosterA').onclick = onRosterClick;
  $('rosterB').onclick = onRosterClick;
  $('feed').onclick = e => {
    const ed = e.target.closest('[data-edit]');
    const dl = e.target.closest('[data-del]');
    if (ed) return editModal(ed.dataset.edit);
    if (dl) return removeEvent(dl.dataset.del);
  };
  $('btnDesfazer').onclick = () => {
    const m = cur(); if (!m || !m.events.length) return;
    if (!confirm('Desfazer o último lance?')) return;
    m.events.pop(); save();
  };
  $('btnSalvarNotas').onclick = () => {
    const m = cur() || lastMatch();
    if (!m) return toast('Cadastre o jogo primeiro.', 'bad');
    m.notes = $('notas').value.slice(0, 800);
    m.link = $('link').value.trim();
    save(); toast('Salvo.', 'ok');
  };
  $('btnZap').onclick = () => {
    const m = lastMatch(); if (!m) return toast('Sem jogo para enviar.', 'bad');
    window.open('https://wa.me/?text=' + encodeURIComponent(resumo(m)), '_blank');
  };
  $('btnPrint').onclick = () => {
    const m = lastMatch(); if (!m) return toast('Sem jogo para imprimir.', 'bad');
    $('printArea').innerHTML = `<h1>Súmula Oficial — JR</h1><pre style="white-space:pre-wrap">${esc(resumo(m))}</pre>`;
    window.print();
  };
}
function resumo(m) {
  const sym = { goal: 'Gol', yellow: 'Amarelo', red: 'Vermelho' };
  const linhas = (m.events || []).map(e => `${e.min}' ${sym[e.tipo]} · ${nameOf(e.jog)}${e.ass ? ' (assist. ' + nameOf(e.ass) + ')' : ''}`);
  const s = scoreOf(m);
  const data = m.info.date ? new Date(m.info.date).toLocaleString('pt-BR') : '-';
  return `*JR — Súmula*\n${m.info.local} | ${m.info.tipo}\n${data}\n${teamOf('A')} ${s.A} x ${s.B} ${teamOf('B')}\n\n` +
    `${linhas.join('\n') || 'Sem lances'}\n${m.notes ? '\n' + m.notes : ''}${m.link ? '\n' + m.link : ''}\n\n@jogorapido`;
}

/* ===================== NOTIFICAÇÕES DE LANCE ===================== */
function notifyCheck() {
  const m = lastMatch(); if (!m || !m.events) return;
  const ids = m.events.map(e => e.id);
  const seen = JSON.parse(localStorage.getItem(SEENK) || 'null');
  if (!seen) { localStorage.setItem(SEENK, JSON.stringify(ids)); return; }
  const fresh = m.events.filter(e => !seen.includes(e.id));
  if (!fresh.length) return;
  localStorage.setItem(SEENK, JSON.stringify(ids));
  const r = me();
  const mine = r && r.role === 'jogador' ? r.rec : null;
  if (mine && mine.mod !== 'Os dois' && mine.mod !== m.info.mod) return;
  const e = fresh[fresh.length - 1];
  const html = e.tipo === 'goal'
    ? `${icon('gol')} Gol de ${esc(nameOf(e.jog))}${e.ass ? ' · ' + icon('ass') + ' ' + esc(nameOf(e.ass)) : ' · sem assistência'} (${e.min}')`
    : `${e.tipo === 'yellow' ? icon('am') + ' Amarelo' : icon('ve') + ' Vermelho'} para ${esc(nameOf(e.jog))} (${e.min}')`;
  showNotify(html);
}
let notifyTimer = null;
function showNotify(html) {
  const b = $('notifyBar');
  b.innerHTML = html;
  b.classList.remove('hidden');
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => b.classList.add('hidden'), 5000);
}

/* ===================== TORCIDA ===================== */
function proximoMs() {
  const m = lastMatch();
  const d = m && m.info && m.info.nextDate;
  if (!d) return null;
  const t = new Date(d).getTime();
  return isNaN(t) ? null : t;
}
function contagem(ms) {
  if (ms <= 0) return '00:00:00';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor(ms % 86400000 / 3600000);
  const mi = Math.floor(ms % 3600000 / 60000);
  const s = Math.floor(ms % 60000 / 1000);
  return (d ? d + 'd ' : '') + pad(h) + ':' + pad(mi) + ':' + pad(s);
}
function renderCountdown() {
  const box = $('cdBox');
  if (!box) return;
  const pre = preState();
  if (pre === 'aberta') {
    if (jaVotou()) {
      box.innerHTML = '<p class="cd-msg">Parabéns! Você votou antes do jogo.</p><div class="cd-label">A votação depois do jogo abre quando a partida terminar</div>';
      return;
    }
    const m = cur();
    const t = m.info.date ? new Date(m.info.date).getTime() : null;
    box.innerHTML = t
      ? `<div class="cd-label">Votação antes do jogo fecha em</div><div class="cdbig">${contagem(t - Date.now())}</div>`
      : '<p class="cd-msg">Votação antes do jogo aberta!</p>';
    return;
  }
  if (pre === 'antes') {
    const t = new Date(cur().info.date).getTime() - JANELA_PRE_MIN * 60000;
    box.innerHTML = `<div class="cd-label">Votação antes do jogo abre em</div><div class="cdbig">${contagem(t - Date.now())}</div>`;
    return;
  }
  const t = proximoMs();
  const diff = t ? t - Date.now() : 0;
  if (postState() === 'votou') {
    box.innerHTML = '<p class="cd-msg">Parabéns! Você votou hoje.</p>' + (diff > 0
      ? `<div class="cd-label">Próximo jogo em</div><div class="cdbig">${contagem(diff)}</div>`
      : '<div class="cd-label">O próximo jogo ainda não foi marcado. Volte quando o árbitro marcar.</div>');
    return;
  }
  if (!t) { box.innerHTML = '<p class="cd-msg">Você volta no próximo jogo.</p>'; return; }
  box.innerHTML = diff > 0
    ? `<div class="cd-label">Próximo jogo em</div><div class="cdbig">${contagem(diff)}</div>`
    : '<p class="cd-msg">O próximo jogo é agora! Volte para acompanhar.</p>';
}
function drawFanColumns() {
  const mine = preVotes().picks || {};
  ['A','B'].forEach(t => {
    const tec = db.techs.find(x => x.team === t);
    $(t === 'A' ? 'fLblA' : 'fLblB').textContent = teamOf(t);
    const jogadores = db.players.filter(p => p.team === t).sort((a, b) => a.shirt - b.shirt);
    const tecHtml = tec ? `<div class="fan-tec">${avatar(tec, 'md')}<div><b>${esc(tec.name)}</b><small>Técnico</small></div></div>` : '<p class="muted">Sem técnico cadastrado.</p>';
    $(t === 'A' ? 'fColA' : 'fColB').innerHTML = tecHtml + (jogadores.length
      ? jogadores.map(p => {
          const v = votosDe(p.id);
          const ja = preState() === 'aberta' && mine[p.id] != null;
          const sel = voteSel === p.id ? ' sel' : '';
          return `<button class="fan-row${sel}${ja ? ' ja' : ''}" data-pid="${esc(p.id)}">${avatar(p, 'lgv')}
            <span class="fn"><b>#${p.shirt} ${esc(dname(p))}</b>
              <small>${p.nick ? esc(p.name) + ' · ' : ''}${esc(p.pos)}${ja ? ' · seu voto' : ''}</small></span>
            ${trophyTag(trofeus(p))}
            <span class="vc ${v.n ? '' : 'zero'}">${v.n}</span></button>`;
        }).join('')
      : '<p class="muted">Nenhum jogador neste time ainda.</p>');
  });
}
function drawFanRank() {
  const ordenado = db.players.map(p => ({ p, v: votosDe(p.id) })).sort((a, b) => b.v.n - a.v.n || (b.v.media || 0) - (a.v.media || 0));
  $('fRank').innerHTML = ordenado.length
    ? `<table><thead><tr><th>#</th><th>Jogador</th><th>Time</th><th class="c">Votos</th><th class="c">Nota da torcida</th></tr></thead><tbody>
        ${ordenado.map((r, i) => `<tr>
          <td class="neon">${i + 1}</td>
          <td><div class="who">${avatar(r.p, 'md')}<div><b>${esc(r.p.name)}</b>${r.p.nick ? ` <span class="muted">“${esc(r.p.nick)}”</span>` : ''} <span class="muted">#${r.p.shirt}</span></div></div></td>
          <td>${esc(teamOf(r.p.team))}</td>
          <td class="c"><b>${r.v.n}</b></td>
          <td class="c">${r.v.media == null ? '—' : r.v.media.toFixed(1)}</td></tr>`).join('')}
      </tbody></table>`
    : '<p class="muted">Nenhum jogador cadastrado ainda.</p>';
}
function selCard(pid) {
  const p = findP(pid);
  if (!p) return 'Toque num jogador acima para escolhê-lo.';
  const lista = achievementsOf(p).filter(x => x.ok);
  return `<div class="sel-card">${avatar(p, 'xl')}
    <div>
      <b style="font-size:17px">${esc(p.name)}</b>${p.nick ? `<div class="muted">“${esc(p.nick)}”</div>` : ''}
      <div>#${p.shirt} · ${esc(p.pos)} · ${esc(teamOf(p.team))}</div>
      <div class="trophy-line">${trophyTag(lista.length)}<span class="muted">${lista.length === 1 ? 'troféu' : 'troféus'}</span></div>
      ${lista.length ? `<div class="conq mini">${lista.slice(0, 4).map(x => `<span>${esc(x.nome)}</span>`).join('')}</div>` : ''}
    </div></div>`;
}
function renderTorcida() {
  const r = me();
  $('formFan').classList.toggle('hidden', !!r);
  $('fanBox').classList.toggle('hidden', !r);
  if (!r) return;
  const m = cur() || lastMatch();
  $('fLances').innerHTML = m
    ? `<p><b>${esc(teamOf('A'))} ${scoreOf(m).A} x ${scoreOf(m).B} ${esc(teamOf('B'))}</b> <span class="muted">· ${esc(statusTxt(m))}</span></p>${listaLances(m)}`
    : '<p class="muted">Ainda não há jogo cadastrado.</p>';
  $('fQ').classList.add('hidden');
  const pre = preState();
  const post = postState();
  if (pre === 'aberta') {
    $('fStatus').textContent = jaVotou()
      ? 'Parabéns! Seu voto antes do jogo foi registrado.'
      : 'Votação antes do jogo: toque num jogador e dê a nota. Você vota uma vez.';
    $('fVoteTitulo').textContent = 'Votação antes do jogo';
  } else if (post === 'post') {
    $('fVoteTitulo').textContent = 'Votação depois do jogo';
    if (fanAssistiu()) $('fStatus').textContent = 'Escolha um jogador e dê a nota. Você vota uma vez.';
    else { $('fStatus').textContent = 'Partida encerrada. Você assistiu o jogo?'; $('fQ').classList.remove('hidden'); }
  } else if (post === 'votou') {
    $('fStatus').textContent = 'Você já votou depois deste jogo. Obrigado!';
  } else if (post === 'naoviu') {
    $('fStatus').textContent = 'Você não assistiu este jogo. Volte no próximo jogo.';
  } else if (pre === 'antes') {
    $('fStatus').textContent = 'A votação antes do jogo abre 30 minutos antes do horário marcado.';
  } else if (pre === 'fechada') {
    $('fStatus').textContent = 'A votação antes do jogo já fechou. Volte depois do jogo.';
  } else {
    $('fStatus').textContent = 'Os times estão aqui. A votação abre quando o próximo jogo for marcado.';
  }
  const mostra = !!voteSel && votacaoAberta() && !jaVotou();
  $('fVote').classList.toggle('hidden', !mostra);
  if (mostra) $('fEscolhido').innerHTML = selCard(voteSel);
  drawFanColumns();
  drawFanRank();
  renderCountdown();
  renderMural();
}
function setupTorcidaEvents() {
  $('formFan').onsubmit = e => {
    e.preventDefault();
    if (me()) return;
    const nome = $('fNome').value.trim();
    if (!nome) return toast('Informe seu nome.', 'bad');
    db.fans.push({ id: novoId('f'), name: nome.slice(0, 60), device: device() });
    save(); toast('Bem-vindo!', 'ok');
  };
  $('btnSim').onclick = () => {
    const lf = lastFinished(); fanAssistiuId = lf ? lf.id : null;
    renderTorcida();
  };
  $('btnNao').onclick = voteNaoViu;
  document.addEventListener('click', e => {
    const b = e.target.closest('.fan-row'); if (!b) return;
    if (jaVotou()) return toast('Você já votou. Volte no próximo jogo.', 'bad');
    if (postState() === 'post' && preState() !== 'aberta' && !fanAssistiu()) return toast('Responda se você assistiu o jogo.', 'bad');
    if (!votacaoAberta()) return toast('A votação não está aberta agora.', 'bad');
    voteSel = b.dataset.pid;
    $('fVote').classList.remove('hidden');
    $('fEscolhido').innerHTML = selCard(voteSel);
    drawFanColumns();
    $('fVote').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('fRange').oninput = () => { $('fNota').textContent = $('fRange').value; };
  $('btnVotar').onclick = () => {
    if (!voteSel) return toast('Toque num jogador acima para escolhê-lo.', 'bad');
    if (jaVotou()) return toast('Você já votou.', 'bad');
    const nota = +$('fRange').value;
    if (preState() === 'aberta') votePre(voteSel, nota);
    else if (postState() === 'post') votePost(voteSel, nota);
    else return toast('A votação não está aberta agora.', 'bad');
    voteSel = null;
    $('fVote').classList.add('hidden');
  };
  $('btnComentar').onclick = () => {
    const t = $('comment').value.trim().slice(0, 200);
    if (!t) return;
    if (temOfensa(t)) return toast('Comentário bloqueado: linguagem inadequada.', 'bad');
    db.comments.push({ id: novoId('c'), text: t, at: Date.now(), device: device(), likes: { h: [], g: [] } });
    save(); $('comment').value = '';
  };
  $('mural').onclick = e => {
    const b = e.target.closest('[data-like]'); if (!b) return;
    const c = db.comments.find(x => x.id === b.dataset.cid); if (!c) return;
    const tipo = b.dataset.like;
    c.likes = c.likes || { h: [], g: [] };
    c.likes[tipo] = c.likes[tipo] || [];
    const d = device();
    c.likes[tipo] = c.likes[tipo].includes(d) ? c.likes[tipo].filter(x => x !== d) : [...c.likes[tipo], d];
    save();
  };
}
function renderMural() {
  $('mural').innerHTML = db.comments.length
    ? db.comments.slice(-50).reverse().map(c => {
        const L = c.likes || { h: [], g: [] };
        const eu = d => (L[d] || []).includes(device());
        return `<div class="msg">${esc(c.text)}
          <div class="react">
            <button data-like="h" data-cid="${c.id}" class="${eu('h') ? 'on' : ''}">${IC.heart} ${(L.h || []).length}</button>
            <button data-like="g" data-cid="${c.id}" class="${eu('g') ? 'on' : ''}">${IC.gol} ${(L.g || []).length}</button>
          </div></div>`;
      }).join('')
    : '<p class="muted">Seja o primeiro a comentar.</p>';
}

/* ===================== BOTÕES GERAIS ===================== */
function setupGerais() {
  $('btnTheme').onclick = () => {
    localStorage.setItem(THEMEK, document.body.classList.contains('light') ? 'dark' : 'light');
    applyTheme();
  };
  $('btnTut').onclick = () => {
    db.tutorialDone = true; save();
    openModal(`
      <h3>Como usar</h3>
      <ol>
        <li><b>Jogador:</b> cadastre-se com o PIN JR- uma vez, escolha o time e a modalidade.</li>
        <li><b>Técnico:</b> cadastre-se com o PIN TEC-, escolha o time e monte a escalação.</li>
        <li><b>Árbitro:</b> salve o pré-jogo, inicie o jogo e lance gols (+) e cartões.</li>
        <li><b>Torcida:</b> vote antes do jogo e de novo depois dele.</li>
      </ol>
      <button class="btn" id="mClose">Entendi</button>`);
    $('mClose').onclick = closeModal;
  };
  $('btnSkip').onclick = () => { db.tutorialDone = true; save(); };
  $('brandHome').onclick = () => { location.hash = '#/inicio'; };
  $('brandHome').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); location.hash = '#/inicio'; } };
  $('btnBack').onclick = () => { location.hash = '#/inicio'; };
  $('liveBadge').onclick = () => { homeTab = 'escalacao'; location.hash = '#/inicio'; route(); };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { homeTab = b.dataset.tab; renderInicio(); });
  document.querySelectorAll('input[name=apelidoSN]').forEach(r => r.onchange = () =>
    $('boxApelido').classList.toggle('hidden', document.querySelector('input[name=apelidoSN]:checked').value !== 'sim'));
  $('jogPerfil').onclick = e => {
    if (e.target.closest('[data-act=foto-remove]')) return removerFoto();
    if (e.target.closest('[data-act=foto]')) return $('fotoEdit').click();
    const b = e.target.closest('[data-ptab]'); if (!b) return;
    perfilTab = b.dataset.ptab;
    renderJogador();
  };
}

let removerFoto = () => {};
function setupFotos() {
  $('cFoto').onchange = async () => {
    const f = $('cFoto').files[0]; if (!f) return;
    const r = await photoEditor(f); $('cFoto').value = '';
    if (r) { pendFoto = r; $('cFotoPrev').innerHTML = `<img class="av xl" src="${r}" alt="">`; }
  };
  $('tFoto').onchange = async () => {
    const f = $('tFoto').files[0]; if (!f) return;
    const r = await photoEditor(f); $('tFoto').value = '';
    if (r) { pendTec = r; $('tFotoPrev').innerHTML = `<img class="av xl" src="${r}" alt="">`; }
  };
  /* registro de quem está usando este aparelho (jogador ou técnico), sempre da versão mais nova do banco */
  const meuRegistro = () => {
    const x = me(); if (!x) return null;
    if (x.role === 'jogador') return findP(x.rec.id) || null;
    if (x.role === 'tecnico') return db.techs.find(t => t.id === x.rec.id) || null;
    return null;
  };
  $('fotoEdit').onchange = async () => {
    const f = $('fotoEdit').files[0]; if (!f) return;
    const r = await photoEditor(f); $('fotoEdit').value = '';
    const rec = meuRegistro();
    if (!r || !rec) return;
    rec.photo = r; save(); toast('Foto atualizada!', 'ok');
  };
  removerFoto = () => {
    const rec = meuRegistro();
    if (!rec || !rec.photo) return;
    if (!confirm('Remover a sua foto?')) return;
    rec.photo = null; save(); toast('Foto removida.', 'ok');
  };
  $('tFotoBox').onclick = e => {
    if (e.target.closest('[data-act=foto-remove]')) return removerFoto();
    if (e.target.closest('[data-act=foto]')) $('fotoEdit').click();
  };
}


/* ===================== MÚSICA DE FUNDO ===================== */
/* A lista das músicas fica no arquivo musicas.js. Só o árbitro pausa ou deixa mudo (vale para todos). */
const LASTK = 'jr_last_song_t1';
let musicaCtl = null;
const musicaEstado = () => db.musica || { pausada: false, mudo: false };
function setupMusica() {
  if (!MUSICAS.length) return;
  const pill = document.createElement('div');
  pill.className = 'music-pill hidden';
  pill.innerHTML = '<span class="eq"><i></i><i></i><i></i></span><span class="mn"></span><button type="button" class="mute" aria-label="Som neste aparelho"></button>';
  document.body.appendChild(pill);
  const SOM_ON = SVG('<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
  const SOM_OFF = SVG('<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
  const MUTEK = 'jr_mute_t1';
  let mudoLocal = false; try { mudoLocal = localStorage.getItem(MUTEK) === '1'; } catch (e) {}
  const btnMute = pill.querySelector('.mute');
  const audio = new Audio();
  audio.preload = 'auto';
  audio.volume = 0.6;
  let fila = [], pos = 0, erros = 0, iniciou = false;
  const embaralha = () => {
    const a = MUSICAS.map((_, i) => i);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const tentaTocar = () => {
    const p = audio.play();
    if (p && p.catch) p.catch(() => { if (!audio.error) iniciou = false; });
  };
  /* Toca em ordem aleatória, sem repetir até acabarem todas */
  function tocar() {
    if (pos >= fila.length) {
      const ultima = fila[fila.length - 1];
      fila = embaralha();
      if (fila.length > 1 && fila[0] === ultima) fila.push(fila.shift());
      pos = 0;
    }
    const m = MUSICAS[fila[pos]];
    try { localStorage.setItem(LASTK, m.arq); } catch (e) {}
    audio.src = m.arq;
    pill.querySelector('.mn').textContent = m.nome;
    pill.classList.remove('hidden');
    if (!musicaEstado().pausada) tentaTocar();
  }
  const pintaMute = () => { btnMute.innerHTML = mudoLocal ? SOM_OFF : SOM_ON; };
  btnMute.onclick = e => {
    e.stopPropagation();
    mudoLocal = !mudoLocal;
    try { localStorage.setItem(MUTEK, mudoLocal ? '1' : '0'); } catch (err) {}
    musicaCtl.aplica(); pintaMute();
  };
  pintaMute();
  audio.onended = () => { pos++; tocar(); };
  audio.onerror = () => {
    if (++erros >= MUSICAS.length) { pill.classList.add('hidden'); return; }
    pos++; tocar();
  };
  audio.onplaying = () => { erros = 0; pill.classList.add('on'); };
  audio.onpause = () => pill.classList.remove('on');
  /* O navegador só libera o som depois do primeiro toque na tela */
  const iniciar = () => {
    if (iniciou) return;
    iniciou = true;
    fila = embaralha(); pos = 0;
    let ultima = null; try { ultima = localStorage.getItem(LASTK); } catch (e) {}
    if (fila.length > 1 && MUSICAS[fila[0]].arq === ultima) fila.push(fila.shift());
    tocar();
  };
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, iniciar));
  /* Segue o que o árbitro decidiu */
  musicaCtl = {
    aplica() {
      const st = musicaEstado();
      audio.muted = !!st.mudo || mudoLocal;
      if (st.pausada) { if (!audio.paused) audio.pause(); }
      else if (iniciou && audio.paused && audio.src) tentaTocar();
    }
  };
  musicaCtl.aplica();
}
function drawMusica() {
  const card = $('musicCard');
  if (!card) return;
  card.classList.toggle('hidden', !MUSICAS.length);
  const st = musicaEstado();
  $('btnMusPausa').textContent = st.pausada ? 'Retomar música' : 'Pausar música';
  $('btnMusMudo').textContent = st.mudo ? 'Ligar som' : 'Deixar mudo';
}

/* ===================== INICIALIZAÇÃO ===================== */
fillSelects();
setupTecnicoEvents();
setupArbitroEvents();
setupTorcidaEvents();
setupGerais();
setupFotos();
setupMusica();
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = icon(el.dataset.ic); });
applyTheme();
window.addEventListener('hashchange', () => route(true));

onSnapshot(STATE_REF, snap => {
  estadoBanco = 'ok';
  clearTimeout(veilTimer); $('loadingVeil').classList.add('hidden');
  remoto = snap.exists() ? snap.data() : null;
  db = normalize(deBanco(remoto));
  const digitando = document.activeElement && ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);
  if (!digitando) route(false);
  notifyCheck();
  if (musicaCtl) musicaCtl.aplica();
  if (cur() && cur().status === 'live') startTicker(); else stopTicker();
}, () => { estadoBanco = 'erro'; toast('Não foi possível conectar ao banco.', 'bad'); mostraErroVeil('Sem conexão com o banco. Confira a internet.'); renderStatusCard(); });

/* ===================== INTERCLASSE ===================== */
/* Sem PIN: cada time é cadastrado pelo técnico (professor) neste aparelho; o juiz liga o "modo juiz" no próprio aparelho. */
const ICJUIZ = 'jr_ic_juiz';
let icSemAuto = false, icTab = 'chave', icSel = null, icTimer = null, icSig = '', icFotoAlvo = null;
const icJuiz = () => localStorage.getItem(ICJUIZ) === '1';
const icTeam = id => db.ic.teams.find(t => t.id === id);
const icNome = id => { const t = icTeam(id); return t ? t.nome : 'A definir'; };
const icMatch = id => db.ic.matches.find(m => m.id === id);
const icFmt = ms => { const s = Math.floor(Math.max(0, ms) / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const icDur = m => ((m && m.dur) || 20) * 60000;                    /* duração de cada tempo, em ms */
const icLimite = m => icDur(m) * (m && m.half === 2 ? 2 : 1);
const icElapsedRaw = m => !m ? 0 : Math.max(0, (m.base || 0) + (m.status === 'live' && m.t0 ? Date.now() - m.t0 : 0));
const icElapsed = m => !m ? 0 : Math.min(icElapsedRaw(m), icLimite(m));
const icAv = p => p.photo ? `<img class="av sm" src="${esc(p.photo)}" alt="">` : `<span class="av sm">${esc((p.nome || '?').trim().charAt(0).toUpperCase())}</span>`;
const icEmJogo = m => m && (m.status === 'live' || m.status === 'paused' || m.status === 'intervalo');
function icStats(m, pid) {
  const s = { g: 0, a: 0, am: 0, ve: 0 };
  ((m && m.events) || []).forEach(e => {
    if (e.type === 'gol' && !e.anulado) { if (e.player === pid) s.g++; if (e.assist === pid) s.a++; }
    else if (e.player === pid && (e.type === 'am' || e.type === 've')) s[e.type]++;
  });
  return s;
}
function icApito() {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ctx = new A();
    [0, 0.35, 0.7].forEach(t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 2900; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.2, ctx.currentTime + t); g.gain.setValueAtTime(0, ctx.currentTime + t + 0.25); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3); });
    setTimeout(() => ctx.close(), 1500);
  } catch (e) { /* sem som neste aparelho */ }
}
const icPodeEditar = t => icJuiz() || t.device === device();
function icScore(m, node) {
  let a = 0, b = 0;
  ((m && m.events) || []).forEach(e => { if (e.type === 'gol' && !e.anulado) { if (e.team === node.a) a++; else if (e.team === node.b) b++; } });
  return [a, b];
}
function icVencedor(node) {
  if (node.bye) return node.a || node.b;
  const m = node.m; if (!m || m.status !== 'fim') return null;
  const [a, b] = icScore(m, node);
  if (a > b) return node.a; if (b > a) return node.b;
  return m.pen === node.a || m.pen === node.b ? m.pen : null;
}
/* monta o chaveamento (eliminatória simples; quem sobra no 1º turno passa direto) */
function icChave() {
  const seeds = db.ic.chave && db.ic.chave.seeds; if (!seeds || seeds.length < 2) return null;
  let size = 2; while (size < seeds.length) size *= 2;
  const s = seeds.concat(Array(size - seeds.length).fill(null));
  const rounds = [], byId = {};
  for (let r = 0, n = size / 2; n >= 1; r++, n /= 2) {
    const row = [];
    for (let i = 0; i < n; i++) {
      const id = 'r' + r + 'm' + i; const node = { id, r, i };
      if (r === 0) { node.a = s[i]; node.b = s[size - 1 - i]; node.bye = !(node.a && node.b); }
      else { node.a = icVencedor(rounds[r - 1][2 * i]); node.b = icVencedor(rounds[r - 1][2 * i + 1]); node.bye = false; }
      node.m = icMatch(id);
      if (node.m && node.a && node.b && (node.m.a !== node.a || node.m.b !== node.b)) { node.m.a = node.a; node.m.b = node.b; }
      row.push(node); byId[id] = node;
    }
    rounds.push(row);
  }
  const nomes = n => n === 1 ? 'Final' : n === 2 ? 'Semifinal' : n === 4 ? 'Quartas de final' : null;
  rounds.forEach((row, r) => { row.nome = nomes(row.length) || ('Rodada ' + (r + 1)); });
  return { rounds, byId, campeao: icVencedor(rounds[rounds.length - 1][0]) };
}
/* suspensão: cartão com minutos (tempo de jogo); 0 minutos = fora do resto do jogo */
function icSuspensao(m, pid) {
  if (!m || m.status === 'fim') return null;
  const el = icElapsed(m); let res = null;
  (m.events || []).forEach(e => {
    if ((e.type !== 'am' && e.type !== 've') || e.player !== pid) return;
    if (!e.mins) res = { fora: true };
    else { const ate = e.at + e.mins * 60000; if (el < ate) res = res && res.fora ? res : { ate, resta: ate - el }; }
  });
  return res;
}
const icJogoAtivoDoTime = tid => db.ic.matches.find(m => icEmJogo(m) && (m.a === tid || m.b === tid));
function icGarante(node) {
  if (node.m) return node.m;
  const m = { id: node.id, a: node.a, b: node.b, status: 'agendado', base: 0, t0: null, dur: 20, half: 1, hora: '', events: [] };
  db.ic.matches.push(m); node.m = m; return m;
}
function icEventoTxt(e, m) {
  const t = icNome(e.team);
  const p = nm => { const tt = icTeam(e.team); const j = tt && tt.players.find(x => x.id === nm); return j ? j.nome : '?'; };
  if (e.type === 'gol') return (e.anulado ? '<s>' : '') + `Gol de <b>${esc(p(e.player))}</b> (${esc(t)})` + (e.assist ? ` · assistência de ${esc(p(e.assist))}` : '') + (e.anulado ? '</s> <span class="muted">(anulado)</span>' : '');
  const cor = e.type === 'am' ? 'Cartão amarelo' : 'Cartão vermelho';
  const suspTxt = e.mins ? ` — fora por ${e.mins} min` : ' — fora do jogo';
  return `${cor}: <b>${esc(p(e.player))}</b> (${esc(t)})${suspTxt}`;
}

function renderInterclasse() {
  clearInterval(icTimer); icTimer = null;
  const root = $('icRoot'), j = icJuiz();
  const tabs = [['chave', 'Chaveamento'], ['jogo', 'Jogo'], ['times', 'Times'], ['rank', 'Destaques']];
  root.innerHTML = `<div class="row between wrap"><h2 style="margin:0">Interclasse</h2>
    <button class="${j ? 'btn-small' : 'btn-ghost'}" data-ica="juiz">${j ? 'Modo juiz: ligado' : 'Sou o juiz'}</button></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button data-ictab="${k}" class="${icTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="icBody" class="stack"></div>`;
  const body = $('icBody');
  ({ chave: icViewChave, jogo: icViewJogo, times: icViewTimes, rank: icViewRank })[icTab](body);
  root.onclick = icClick;
  $('icFoto').onchange = async () => {
    const f = $('icFoto').files[0]; $('icFoto').value = ''; if (!f || !icFotoAlvo) return;
    const r = await photoEditor(f); if (!r) return;
    const t = icTeam(icFotoAlvo.t), p = t && t.players.find(x => x.id === icFotoAlvo.p);
    if (p && icPodeEditar(t)) { p.photo = r; save(); toast('Foto atualizada!', 'ok'); }
  };
  if (icTab === 'jogo' && icSel) { icSig = icAssinatura(); icTimer = setInterval(icTick, 1000); }
}
function icAssinatura() {
  const m = icMatch(icSel); if (!m) return '';
  const ch = icChave(); const node = ch && ch.byId[icSel]; if (!node) return '';
  return [m.status, m.events.length, ...[node.a, node.b].flatMap(id => ((icTeam(id) || {}).players || []).map(p => { const s = icSuspensao(m, p.id); return s ? (s.fora ? 'F' : 'S') : '-'; }))].join('');
}
const icApitou = {};
/* o aparelho do juiz grava o fim de cada tempo, em qualquer aba do site */
function icAutoFim() {
  if (!icJuiz() || estadoBanco !== 'ok') return;
  let mudou = false;
  db.ic.matches.forEach(m => {
    if (m.status !== 'live' || icElapsedRaw(m) < icLimite(m)) return;
    m.base = icLimite(m); m.t0 = null;
    if ((m.half || 1) === 1) { m.status = 'intervalo'; toast('Apito! Fim do 1º tempo.'); } else { m.status = 'fim'; toast('Apito final! Jogo encerrado.'); }
    const k = m.id + ':' + (m.half || 1); if (!icApitou[k]) { icApitou[k] = 1; icApito(); }
    mudou = true;
  });
  if (mudou) save();
}
setInterval(icAutoFim, 2000);
function icTick() {
  if (location.hash !== '#/interclasse' || icTab !== 'jogo') { clearInterval(icTimer); icTimer = null; return; }
  const m = icMatch(icSel); const c = $('icClock'); if (c) c.textContent = icFmt(icElapsed(m));
  document.querySelectorAll('[data-susp]').forEach(el => {
    const s = icSuspensao(m, el.dataset.susp); if (s && s.resta != null) el.textContent = 'volta em ' + icFmt(s.resta);
  });
  if (m && m.status === 'live' && icElapsedRaw(m) >= icLimite(m)) {
    const k = m.id + ':' + (m.half || 1);
    if (!icApitou[k]) { icApitou[k] = 1; icApito(); }
  }
  icAutoFim();
  if (icAssinatura() !== icSig && !$('modal').open) renderInterclasse();
}

/* ---- Chaveamento ---- */
function icCardJogo(node) {
  const [a, b] = icScore(node.m, node);
  const st = node.bye ? 'Passa direto' : !node.m || node.m.status === 'agendado' ? ('Agendado' + (node.m && node.m.hora ? ' · ' + esc(node.m.hora) : '')) : node.m.status === 'live' ? 'Ao vivo' : node.m.status === 'paused' ? 'Pausado' : node.m.status === 'intervalo' ? 'Intervalo' : 'Encerrado';
  const w = icVencedor(node);
  const lado = (id, g) => `<div class="row between"><span ${w && w === id ? 'class="neon"' : ''}>${esc(id ? icNome(id) : 'A definir')}</span><b>${node.bye || !node.m ? '' : g}</b></div>`;
  const abrir = node.a && node.b && !node.bye;
  return `<div class="card ic-match"><div class="row between"><span class="muted">${st}</span>${abrir ? `<button class="btn-ghost" data-ica="abrir" data-id="${node.id}">Abrir</button>` : ''}</div>${lado(node.a, a)}${lado(node.b, b)}</div>`;
}
function icViewChave(el) {
  const ch = icChave(), j = icJuiz(), n = db.ic.teams.length;
  let h = '';
  if (!ch) {
    h = `<div class="card"><h3>Chaveamento</h3><p class="muted">O chaveamento é montado automaticamente com os times cadastrados (${n} até agora). ${n < 2 ? 'Cadastre pelo menos 2 times na aba Times.' : ''}</p>
      ${j && n >= 2 ? '<button class="btn" data-ica="gerar">Gerar chaveamento (sorteio)</button>' : (n >= 2 ? '<p class="muted">Peça ao juiz para gerar o chaveamento.</p>' : '')}</div>`;
  } else {
    if (ch.campeao) h += `<div class="card"><h3>Campeão</h3><p class="neon" style="font-size:22px;margin:0"><b>${esc(icNome(ch.campeao))}</b></p></div>`;
    ch.rounds.forEach(row => { h += `<div class="card"><h3>${esc(row.nome)}</h3><div class="stack">${row.map(icCardJogo).join('')}</div></div>`; });
    if (j) h += '<button class="btn-danger" data-ica="gerar">Refazer sorteio (apaga os jogos)</button>';
  }
  el.innerHTML = h;
}

/* ---- Jogo ---- */
/* time sem número na camisa: mostra nome + série (turma) */
const icRot = (p, t) => t && t.usaNum === false ? `${esc(p.nome)}${t.turma ? ' <small>(' + esc(t.turma) + ')</small>' : ''}` : `${p.num ? '#' + esc(p.num) + ' ' : ''}${esc(p.nome)}`;
const icBloq = () => { try { return JSON.parse(localStorage.getItem('jr_ic_bloq') || '{}') || {}; } catch (e) { return {}; } };
/* ---- Conquistas do Interclasse: mesmas conquistas do jogador, calculadas pelos jogos da escola ---- */
const ICACH_IDS = ['estreante', 'gol1', 'gols5', 'gols10', 'gols50', 'gols300', 'hat', 'poker', 'ass1', 'ass5', 'ass10', 'chuva', 'jogos5', 'jogos20', 'craque1', 'craque5', 'fair', 'popular'];
function icAggs(pid) {
  const a = { gols: 0, ass: 0, jogos: 0, maxG: 0, maxA: 0, clean: 0, semCartao: 0, craque: 0, votos: 0 };
  const t = db.ic.teams.find(x => x.players.some(p => p.id === pid));
  db.ic.matches.forEach(m => {
    const st = icStats(m, pid);
    a.gols += st.g; a.ass += st.a; a.maxG = Math.max(a.maxG, st.g); a.maxA = Math.max(a.maxA, st.a);
    if (m.status === 'fim' && t && (m.a === t.id || m.b === t.id)) {
      a.jogos++; if (!st.am && !st.ve) a.semCartao++;
      const cont = {}; Object.values(db.ic.votes[m.id] || {}).forEach(x => { cont[x] = (cont[x] || 0) + 1; });
      const top = Object.entries(cont).sort((x, y) => y[1] - x[1])[0];
      if (top && top[0] === pid) a.craque++;
    }
  });
  Object.values(db.ic.votes).forEach(v => Object.values(v).forEach(x => { if (x === pid) a.votos++; }));
  return a;
}
function icConquistas(p) {
  const a = icAggs(p.id);
  return ACH.filter(x => ICACH_IDS.includes(x.id)).map(x => { const v = x.id === 'popular' ? a.votos : x.val(a, p); return { ...x, v, ok: v >= x.meta }; });
}
function icModalConquistas(t, p) {
  const ach = icConquistas(p), n = ach.filter(x => x.ok).length;
  openModal(`<h3>${esc(p.nome)} <small class="muted">(${esc(t.nome)})</small></h3><h4>Conquistas do interclasse · ${n} de ${ach.length}</h4>
    <div class="ach-grid">${ach.map(x => `<div class="ach ${x.ok ? 'on' : 'lock'}"><span class="ach-ic">${x.ok ? icon(x.ic) : icon('lock')}</span><div><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small>${x.ok ? '<small class="neon">Desbloqueada</small>' : `<div class="bar"><i style="width:${Math.min(100, Math.round(x.v / x.meta * 100))}%"></i></div><small>${Math.min(x.v, x.meta)} / ${x.meta}</small>`}</div></div>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button class="btn-ghost" type="button" id="icCqX">Fechar</button></div>`);
  $('icCqX').onclick = () => $('modal').close();
}
function icPerfil() { try { return JSON.parse(localStorage.getItem('jr_ic_voter') || 'null'); } catch (e) { return null; } }
function icJogadoresDoJogo(m, node) {
  /* quem está em campo: titulares + quem teve algum lance */
  return [node.a, node.b].flatMap(id => ((icTeam(id) || {}).players || []).filter(p => p.tit !== false || (m && m.events.some(e => e.player === p.id || e.assist === p.id))).map(p => ({ ...p, teamId: id, time: icNome(id) })));
}
function icCartaoJog(p, t, m, j) {
  const st = icStats(m, p.id), s = icSuspensao(m, p.id);
  const bd = (st.g ? `<span class="bd">${IC.gol}${st.g}</span>` : '') + (st.a ? `<span class="bd">${IC.ass}${st.a}</span>` : '') + (st.am ? `<span class="bd">${IC.am}${st.am}</span>` : '') + (st.ve ? `<span class="bd">${IC.ve}${st.ve}</span>` : '');
  const btn = (act, ic, extra) => `<button class="ic-b" data-ica="${act}" data-t="${t.id}" data-p="${p.id}" ${extra || ''} aria-label="${act}">${ic}</button>`;
  return `<div class="ic-pl${s ? ' susp' : ''}"><div class="row">${icAv(p)}<div class="ic-nm"><b>${icRot(p, t)}</b>
    ${s ? `<small>${s.fora ? 'fora do jogo' : '<span data-susp="' + p.id + '">volta em ' + icFmt(s.resta) + '</span>'}</small>` : ''}<div class="ic-bd">${bd}</div></div></div>
    ${j && m && m.status !== 'fim' ? `<div class="ic-btns">${btn('gol', IC.gol)}${btn('car', IC.am, 'data-c="am"')}${btn('car', IC.ve, 'data-c="ve"')}</div>` : ''}</div>`;
}
function icColuna(id, m, j) {
  const t = icTeam(id); if (!t) return '<div></div>';
  const tit = t.players.filter(p => p.tit !== false), ban = t.players.filter(p => p.tit === false);
  return `<div class="ic-col"><h4>${esc(t.nome)}</h4>
    <small class="muted">Titulares</small>${tit.map(p => icCartaoJog(p, t, m, j)).join('') || '<p class="muted">—</p>'}
    <small class="muted">Banco</small>${ban.map(p => icCartaoJog(p, t, m, j)).join('') || '<p class="muted">—</p>'}</div>`;
}
function icViewJogo(el) {
  const ch = icChave(), j = icJuiz();
  if (!ch) { el.innerHTML = '<div class="card"><p class="muted">O chaveamento ainda não foi gerado.</p></div>'; return; }
  if (!icSel && !icSemAuto) { const v = db.ic.matches.find(x => icEmJogo(x)); if (v) icSel = v.id; }
  const node = icSel && ch.byId[icSel];
  if (!node || !node.a || !node.b || node.bye) {
    const lista = Object.values(ch.byId).filter(n => n.a && n.b && !n.bye);
    el.innerHTML = `<div class="card"><h3>Escolha o jogo</h3>${lista.length ? '<div class="stack">' + lista.map(icCardJogo).join('') + '</div>' : '<p class="muted">Nenhum jogo disponível ainda.</p>'}</div>`;
    return;
  }
  const m = node.m, status = m ? m.status : 'agendado', [ga, gb] = icScore(m, node);
  const nome = { agendado: 'Agendado', live: 'Ao vivo', paused: 'Pausado', intervalo: 'Intervalo', fim: 'Encerrado' }[status];
  const tempoTxt = status === 'fim' ? 'Fim' : (m && m.half === 2 ? '2º tempo' : '1º tempo');
  /* placar no meio, um time de cada lado */
  let h = `<div class="card"><div class="row between"><button class="btn-ghost" data-ica="voltar">← Jogos</button><span class="pill">${nome}${m && m.hora ? ' · ' + esc(m.hora) : ''}</span></div>
    <div class="ic-placar"><div><small>${esc(icNome(node.a))}</small><b>${ga}</b></div><div><div class="ic-clock" id="icClock">${icFmt(icElapsed(m))}</div><small>${tempoTxt}</small></div><div><small>${esc(icNome(node.b))}</small><b>${gb}</b></div></div>`;
  if (j && status !== 'fim') {
    if (status === 'agendado') h += `<div class="row wrap" style="margin-top:10px">${[node.a, node.b].map(id => `<label style="flex:1;min-width:140px">${esc(icNome(id))} usa número na camisa?<select data-usanum="${id}"><option value="1" ${(icTeam(id) || {}).usaNum === false ? '' : 'selected'}>Sim</option><option value="0" ${(icTeam(id) || {}).usaNum === false ? 'selected' : ''}>Não (nome e série)</option></select></label>`).join('')}</div>
      <div class="row wrap" style="margin-top:10px"><label style="flex:1;min-width:120px">Minutos por tempo<input id="icDur" type="number" min="1" max="90" value="${(m && m.dur) || 20}"></label><label style="flex:1;min-width:120px">Horário<input id="icHora" maxlength="8" placeholder="09:00" value="${esc((m && m.hora) || '')}"></label></div>`;
    h += `<div class="row wrap" style="margin-top:10px">${status === 'live' ? '<button class="btn-ghost" data-ica="pause">Pausar</button>'
      : status === 'intervalo' ? '<button class="btn-small" data-ica="play2">Iniciar 2º tempo</button>'
      : `<button class="btn-small" data-ica="play">${status === 'agendado' ? 'Iniciar jogo' : 'Continuar'}</button>`}
      ${m && m.events.length ? '<button class="btn-ghost" data-ica="desfazer">Desfazer último</button>' : ''}
      <button class="btn-danger" data-ica="fim">Encerrar jogo</button></div>
      <p class="muted">Toque na bola do jogador para marcar o gol (o site pergunta a assistência). Cartão amarelo/vermelho direto no nome. O apito toca sozinho no fim de cada tempo.</p>`;
  } else if (!j && status !== 'fim') h += '<p class="muted">O juiz controla o jogo. Esta tela atualiza sozinha.</p>';
  if (j && status === 'fim') {
    if (ga === gb && !(m.pen === node.a || m.pen === node.b)) h += `<p class="muted">Empate. Quem venceu nos pênaltis?</p><div class="row wrap"><button class="btn-small" data-ica="pen" data-team="${node.a}">${esc(icNome(node.a))}</button><button class="btn-small" data-ica="pen" data-team="${node.b}">${esc(icNome(node.b))}</button></div>`;
    h += '<div class="row" style="margin-top:8px"><button class="btn-ghost" data-ica="reabrir">Reabrir jogo (corrigir)</button></div>';
  }
  h += '</div>';
  /* elencos: titulares e banco, lado a lado */
  h += `<div class="ic-cols">${icColuna(node.a, m, j)}${icColuna(node.b, m, j)}</div>`;
  /* craques do jogo */
  const craques = icJogadoresDoJogo(m, node).map(p => ({ p, st: icStats(m, p.id) })).filter(x => x.st.g || x.st.a).sort((x, y) => (y.st.g * 2 + y.st.a) - (x.st.g * 2 + x.st.a));
  h += `<div class="card"><h3>Craques do jogo</h3>${craques.map(x => `<div class="row between"><span>${esc(x.p.nome)} <small class="muted">${esc(x.p.time)}</small></span><span class="ic-cr">${x.st.g ? IC.gol + x.st.g + ' ' : ''}${x.st.a ? IC.ass + x.st.a : ''}</span></div>`).join('') || '<p class="muted">Ainda sem gols ou assistências.</p>'}</div>`;
  /* lances (o juiz pode anular um gol) */
  const evs = (m ? m.events : []).slice().reverse();
  h += `<div class="card"><h3>Lances</h3>${evs.length ? evs.map(e => `<div class="ic-ev">${e.type === 'gol' ? IC.gol : e.type === 'am' ? IC.am : IC.ve}<span class="muted">${Math.floor(e.at / 60000)}'</span><span style="flex:1">${icEventoTxt(e, m)}</span>${j && e.type === 'gol' && status !== 'fim' ? `<button class="btn-ghost" data-ica="anular" data-e="${e.id}">${e.anulado ? 'Validar' : 'Anular'}</button>` : ''}</div>`).join('') : '<p class="muted">Nenhum lance ainda.</p>'}</div>`;
  /* votação: só quem está jogando, e nunca os alunos dos times que estão em campo */
  if (m && m.status !== 'agendado') h += icBlocoVoto(m, node);
  el.innerHTML = h;
  if (j && status === 'agendado') {
    $('icDur').onchange = () => { const mm = icGarante(node); mm.dur = Math.max(1, Math.min(90, parseInt($('icDur').value, 10) || 20)); save(); };
    el.querySelectorAll('[data-usanum]').forEach(sel => sel.onchange = () => { const t = icTeam(sel.dataset.usanum); if (t) { t.usaNum = sel.value === '1'; save(); } });
    $('icHora').onchange = () => { const mm = icGarante(node); mm.hora = $('icHora').value.trim(); save(); };
  }
  const fv = $('icFormVoter');
  if (fv) fv.onsubmit = e => {
    e.preventDefault();
    const nomeV = $('icVNome').value.trim(); if (!nomeV) return;
    if (temOfensa(nomeV)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    localStorage.setItem('jr_ic_voter', JSON.stringify({ nome: nomeV, team: $('icVTeam').value }));
    renderInterclasse();
  };
}
function icBlocoVoto(m, node) {
  const votos = db.ic.votes[m.id] || {}, meu = votos[device()], perfil = icPerfil();
  const jogadores = icJogadoresDoJogo(m, node);
  const cont = {}; Object.values(votos).forEach(pid => { cont[pid] = (cont[pid] || 0) + 1; });
  let h = `<div class="card"><h3>Votação — ${esc(icNome(node.a))} x ${esc(icNome(node.b))}</h3>`;
  if (!perfil) {
    h += `<form id="icFormVoter"><p class="muted">Para votar, diga seu nome e de qual turma/time você é. Quem é de um dos times que estão jogando não pode votar neste jogo.</p>
      <label>Seu nome<input id="icVNome" maxlength="40" required></label>
      <label>Sua turma/time<select id="icVTeam"><option value="">Outra turma / visitante</option>${db.ic.teams.map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')}</select></label>
      <button class="btn" type="submit">Continuar</button></form>`;
  } else if (!meu && (icBloq()[m.id] || perfil.team === node.a || perfil.team === node.b)) {
    h += `<p class="muted">${esc(perfil.nome)}, ${icBloq()[m.id] ? 'este aparelho não pode votar neste jogo.' : 'você é do time ' + esc(icNome(perfil.team)) + ', que está jogando. Só outras turmas votam neste jogo.'}</p>`;
  } else if (!meu) {
    h += `<p class="muted">Quem está jogando melhor? Toque no jogador. Um voto por aparelho.</p><div class="chips">${jogadores.map(p => `<button class="chip" data-ica="votar" data-p="${p.id}">${esc(p.nome)} <small>(${esc(p.time)})</small></button>`).join('')}</div>`;
  } else {
    const top = Object.entries(cont).sort((a, b) => b[1] - a[1]);
    h += '<p class="muted">Voto registrado. Resultado parcial:</p>' + top.map(([pid, n], i) => { const p = jogadores.find(x => x.id === pid); return `<div class="row between"><span ${i === 0 ? 'class="neon"' : ''}>${esc(p ? p.nome : '?')}</span><b>${n}</b></div>`; }).join('');
  }
  if (perfil) h += '<p class="muted"><button class="link-btn" data-ica="trocaPerfil">Não sou ' + esc(perfil.nome) + '</button></p>';
  return h + '</div>';
}

/* ---- Times ---- */
function icViewTimes(el) {
  const j = icJuiz();
  let h = `<form id="icFormTime" class="card"><h3>Cadastrar time</h3><p class="muted">Sem PIN. Só quem cadastra o time (neste aparelho) pode editar depois.</p>
    <label>Nome do time<input id="icTNome" maxlength="30" required></label>
    <label>Turma<input id="icTTurma" maxlength="20" placeholder="ex.: 6º ano A"></label>
    <label>Técnico (professor)<input id="icTTec" maxlength="40" required></label>
    <button class="btn" type="submit">Cadastrar time</button></form>`;
  h += db.ic.teams.map(t => {
    const ed = icPodeEditar(t), jogoAt = icJogoAtivoDoTime(t.id);
    return `<div class="card"><div class="row between"><h3 style="margin:0">${esc(t.nome)}</h3>${ed ? `<button class="btn-danger" data-ica="delTime" data-id="${t.id}">Excluir</button>` : ''}</div>
      <p class="muted">${esc(t.turma || '')} · Técnico: ${esc(t.tecnico)} · ${t.players.length} aluno(s)</p>
      <div class="stack">${t.players.map(p => {
        const s = jogoAt && icSuspensao(jogoAt, p.id);
        return `<div class="row between" style="gap:8px"><span class="row" style="gap:8px;${s ? 'opacity:.5;text-decoration:line-through' : ''}">${ed ? `<button class="photo-btn" data-ica="foto" data-id="${t.id}" data-p="${p.id}" aria-label="Foto">${icAv(p)}</button>` : icAv(p)}<span>${icRot(p, t)}${s ? ' <small>(' + (s.fora ? 'fora do jogo' : 'indisponível · volta em ' + icFmt(s.resta)) + ')</small>' : ''}</span></span>${ed ? `<span class="row" style="gap:6px"><button class="btn-ghost" data-ica="conq" data-id="${t.id}" data-p="${p.id}" aria-label="Conquistas">${IC.trofeu}${icConquistas(p).filter(x => x.ok).length}</button><button class="btn-ghost" data-ica="tit" data-id="${t.id}" data-p="${p.id}">${p.tit === false ? 'Banco' : 'Titular'}</button><button class="btn-ghost" data-ica="delJog" data-id="${t.id}" data-p="${p.id}">✕</button></span>` : `<small class="muted">${p.tit === false ? 'Banco' : 'Titular'}</small>`}</div>`;
      }).join('') || '<p class="muted">Nenhum aluno ainda.</p>'}</div>
      ${ed ? `<form class="row wrap icFormJog" data-id="${t.id}" style="margin-top:10px"><input name="nome" maxlength="40" placeholder="Nome do aluno" required style="flex:2;min-width:140px"><input name="num" maxlength="2" inputmode="numeric" placeholder="Nº" style="flex:1;min-width:60px"><button class="btn-small" type="submit">Adicionar</button></form>` : ''}</div>`;
  }).join('') || '<div class="card"><p class="muted">Nenhum time cadastrado ainda.</p></div>';
  el.innerHTML = h;
  $('icFormTime').onsubmit = e => {
    e.preventDefault();
    const nome = $('icTNome').value.trim(), tec = $('icTTec').value.trim();
    if (!nome || !tec) return;
    if (temOfensa(nome) || temOfensa(tec)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    if (db.ic.teams.some(t => t.nome.toLowerCase() === nome.toLowerCase())) return toast('Já existe um time com esse nome.', 'bad');
    db.ic.teams.push({ id: novoId('t'), nome, turma: $('icTTurma').value.trim(), tecnico: tec, device: device(), players: [] });
    save(); toast('Time cadastrado!');
    if (db.ic.chave) toast('Atenção: o chaveamento já foi gerado; este time só entra se o juiz refizer o sorteio.', 'bad');
  };
  el.querySelectorAll('.icFormJog').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const t = icTeam(f.dataset.id); if (!t || !icPodeEditar(t)) return;
    const nome = f.nome.value.trim(); if (!nome) return;
    if (temOfensa(nome)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    if (t.players.length >= 25) return toast('Máximo de 25 alunos por time.', 'bad');
    t.players.push({ id: novoId('a'), nome, num: f.num.value.replace(/\D/g, '').slice(0, 2), tit: t.players.filter(x => x.tit !== false).length < 11 });
    save();
  });
}

/* ---- Destaques ---- */
function icViewRank(el) {
  const gols = {}, ass = {}, jogadores = {};
  db.ic.teams.forEach(t => t.players.forEach(p => { jogadores[p.id] = { nome: p.nome, time: t.nome }; }));
  db.ic.matches.forEach(m => m.events.forEach(e => {
    if (e.type !== 'gol' || e.anulado) return;
    gols[e.player] = (gols[e.player] || 0) + 1; if (e.assist) ass[e.assist] = (ass[e.assist] || 0) + 1;
  }));
  const votos = {};
  Object.values(db.ic.votes).forEach(v => Object.values(v).forEach(pid => { votos[pid] = (votos[pid] || 0) + 1; }));
  const lista = (obj, tit) => { const l = Object.entries(obj).filter(([id]) => jogadores[id]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return `<div class="card"><h3>${tit}</h3>${l.map(([id, n], i) => `<div class="row between"><span>${i + 1}. ${esc(jogadores[id].nome)} <small class="muted">${esc(jogadores[id].time)}</small></span><b>${n}</b></div>`).join('') || '<p class="muted">Ainda sem dados.</p>'}</div>`; };
  const trof = {}; db.ic.teams.forEach(t => t.players.forEach(p => { trof[p.id] = icConquistas(p).filter(x => x.ok && x.id !== 'estreante').length; }));
  Object.keys(trof).forEach(k => { if (!trof[k]) delete trof[k]; });
  el.innerHTML = lista(gols, 'Artilharia') + lista(ass, 'Assistências') + lista(votos, 'Mais votados (melhor da partida)') + lista(trof, 'Mais conquistas');
}

/* ---- Ações (cliques) ---- */
function icClick(e) {
  const tb = e.target.closest('[data-ictab]');
  if (tb) { icTab = tb.dataset.ictab; icSemAuto = false; renderInterclasse(); return; }
  const b = e.target.closest('[data-ica]'); if (!b) return;
  const a = b.dataset.ica, j = icJuiz();
  if (a === 'juiz') { localStorage.setItem(ICJUIZ, j ? '0' : '1'); renderInterclasse(); toast(j ? 'Modo juiz desligado.' : 'Modo juiz ligado neste aparelho.'); return; }
  if (a === 'abrir') { icSemAuto = false; icSel = b.dataset.id; icTab = 'jogo'; renderInterclasse(); window.scrollTo(0, 0); return; }
  if (a === 'voltar') { icSel = null; icSemAuto = true; renderInterclasse(); return; }
  if (a === 'votar') {
    const m = icMatch(icSel); if (!m || m.status === 'agendado') return;
    const pf = icPerfil(); if (!pf) return toast('Diga seu nome e turma antes de votar.', 'bad');
    if (icBloq()[m.id]) return toast('Este aparelho não pode votar neste jogo.', 'bad');
    if (!icJogadoresDoJogo(m, { a: m.a, b: m.b }).some(x => x.id === b.dataset.p)) return;
    if (pf.team && (pf.team === m.a || pf.team === m.b)) return toast('Alunos dos times que estão jogando não votam neste jogo.', 'bad');
    db.ic.votes[m.id] = db.ic.votes[m.id] || {};
    if (db.ic.votes[m.id][device()]) return toast('Você já votou.', 'bad');
    db.ic.votes[m.id][device()] = b.dataset.p; save(); toast('Voto registrado!'); return;
  }
  if (a === 'delTime') {
    const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return;
    const naChave = db.ic.chave && db.ic.chave.seeds.includes(t.id);
    if (naChave && !j) return toast('Este time já está no chaveamento. Peça ao juiz.', 'bad');
    if (!confirm(naChave ? 'Excluir o time vai apagar o chaveamento e os jogos. Continuar?' : 'Excluir o time ' + t.nome + '?')) return;
    db.ic.teams = db.ic.teams.filter(x => x.id !== t.id);
    if (naChave) { db.ic.chave = null; db.ic.matches = []; db.ic.votes = {}; }
    save(); return;
  }
  if (a === 'tit') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; const p = t.players.find(x => x.id === b.dataset.p); if (p) { p.tit = p.tit === false; save(); } return; }
  if (a === 'foto') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; icFotoAlvo = { t: t.id, p: b.dataset.p }; $('icFoto').click(); return; }
  if (a === 'trocaPerfil') {
    const pf = icPerfil(), mm = icMatch(icSel);
    if (pf && pf.team && mm && (pf.team === mm.a || pf.team === mm.b)) { const bl = icBloq(); bl[mm.id] = 1; localStorage.setItem('jr_ic_bloq', JSON.stringify(bl)); }
    localStorage.removeItem('jr_ic_voter'); renderInterclasse(); return;
  }
  if (a === 'conq') { const t = icTeam(b.dataset.id), p = t && t.players.find(x => x.id === b.dataset.p); if (p) icModalConquistas(t, p); return; }
  if (a === 'delJog') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; t.players = t.players.filter(p => p.id !== b.dataset.p); save(); return; }
  /* daqui pra baixo: só o juiz */
  if (!j) return toast('Só o juiz pode fazer isso. Toque em "Sou o juiz".', 'bad');
  if (a === 'gerar') {
    if (db.ic.teams.length < 2) return toast('Cadastre pelo menos 2 times.', 'bad');
    if ((db.ic.chave || db.ic.matches.length) && !confirm('Refazer o sorteio apaga todos os jogos e votos do interclasse. Continuar?')) return;
    const ids = db.ic.teams.map(t => t.id);
    for (let i = ids.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [ids[i], ids[k]] = [ids[k], ids[i]]; }
    db.ic.chave = { seeds: ids }; db.ic.matches = []; db.ic.votes = {}; icSel = null; save(); return;
  }
  const ch = icChave(), node = ch && icSel && ch.byId[icSel]; if (!node) return;
  const m = icGarante(node);
  if (a === 'play') { if (m.status !== 'agendado' && m.status !== 'paused') return; m.status = 'live'; m.t0 = Date.now(); m.half = m.half || 1; save(); return; }
  if (a === 'play2') { if (m.status !== 'intervalo') return; m.half = 2; m.base = icDur(m); m.status = 'live'; m.t0 = Date.now(); save(); return; }
  if (a === 'pause') { if (m.status !== 'live') return; m.base = icElapsed(m); m.status = 'paused'; m.t0 = null; save(); return; }
  if (a === 'fim') { if (!confirm('Encerrar este jogo?')) return; m.base = icElapsed(m); m.status = 'fim'; m.t0 = null; save(); return; }
  if (a === 'reabrir') { m.status = 'paused'; m.pen = null; save(); return; }
  if (a === 'pen') { m.pen = b.dataset.team; save(); return; }
  if (a === 'desfazer') { m.events = m.events.slice(0, -1); save(); return; }
  if (a === 'anular') { const ev = m.events.find(x => x.id === b.dataset.e); if (ev) { ev.anulado = !ev.anulado; save(); } return; }
  if (a === 'gol') return icModalGol(node, b.dataset.t, b.dataset.p);
  if (a === 'car') return icModalCartao(node, b.dataset.t, b.dataset.p, b.dataset.c);
}
function icModalGol(node, tid, pid) {
  const t = icTeam(tid), art = t && t.players.find(x => x.id === pid); if (!art) return;
  const m = icMatch(node.id), outros = t.players.filter(x => x.id !== pid);
  const grupo = (tit, lista) => lista.length ? `<small class="muted">${tit}</small><div class="ic-ass">${lista.map(p => `<button class="ic-as" data-as="${p.id}">${icAv(p)}<span>${icRot(p, t)}</span></button>`).join('')}</div>` : '';
  openModal(`<h3>Gol de ${esc(art.nome)} <small class="muted">(${esc(t.nome)})</small></h3><p class="muted">Quem deu a assistência? Todos os jogadores do ${esc(t.nome)}:</p>
    ${grupo('Titulares', outros.filter(p => p.tit !== false))}${grupo('Banco', outros.filter(p => p.tit === false))}
    <button class="ic-as" data-as="" style="margin-top:8px;width:100%;justify-content:center">Sem assistência</button>
    <div class="row" style="margin-top:10px"><button class="btn-ghost" type="button" id="icGX">Cancelar</button></div>`);
  $('icGX').onclick = () => $('modal').close();
  $('modalBody').querySelectorAll('[data-as]').forEach(bt => bt.onclick = () => {
    const mm = icMatch(node.id) || icGarante(node);
    if (mm.status === 'fim') { $('modal').close(); return; }
    const antes = new Set(icConquistas(art).filter(x => x.ok).map(x => x.id));
    const art2 = bt.dataset.as ? t.players.find(x => x.id === bt.dataset.as) : null, antes2 = art2 ? new Set(icConquistas(art2).filter(x => x.ok).map(x => x.id)) : null;
    mm.events.push({ id: novoId('e'), type: 'gol', team: tid, player: pid, assist: bt.dataset.as || null, at: icElapsed(mm), anulado: false });
    $('modal').close();
    icConquistas(art).filter(x => x.ok && !antes.has(x.id)).forEach(x => toast(`${art.nome} desbloqueou: ${x.nome}!`, 'ok'));
    if (art2) icConquistas(art2).filter(x => x.ok && !antes2.has(x.id)).forEach(x => toast(`${art2.nome} desbloqueou: ${x.nome}!`, 'ok'));
    save();
  });
}
function icModalCartao(node, tid, pid, cor) {
  const t = icTeam(tid), p = t && t.players.find(x => x.id === pid); if (!p) return;
  openModal(`<h3>${cor === 'am' ? 'Cartão amarelo' : 'Cartão vermelho'} — ${esc(p.nome)}</h3><form id="icFCar">
    <label>Minutos fora do jogo<input id="icCM" type="number" min="0" max="60" value="${cor === 'am' ? 2 : 5}"></label>
    <p class="muted">O nome fica indisponível e volta sozinho quando o tempo (do cronômetro do jogo) acabar. 0 = fora do jogo todo.</p>
    <div class="row"><button class="btn-ghost" type="button" id="icCX">Cancelar</button><button class="btn-small" type="submit">Aplicar</button></div></form>`);
  $('icCX').onclick = () => $('modal').close();
  $('icFCar').onsubmit = e => {
    e.preventDefault();
    const mm = icMatch(node.id) || icGarante(node);
    mm.events.push({ id: novoId('e'), type: cor, team: tid, player: pid, mins: Math.max(0, Math.min(60, parseInt($('icCM').value, 10) || 0)), at: icElapsed(mm) });
    $('modal').close(); save();
  };
}


route();