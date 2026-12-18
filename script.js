import { MUSICAS } from './musicas.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, setDoc, getDoc, deleteDoc, updateDoc, deleteField, FieldPath, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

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
/* App Check: o Firebase só aceita pedidos que vêm do SEU site. Cole aqui a chave pública (site key) do reCAPTCHA v3.
   Enquanto estiver vazio, o App Check fica desligado e o site funciona normal. A chave é pública, pode ficar no código. */
const APPCHECK_SITE_KEY = '';
if (APPCHECK_SITE_KEY) {
  try {
    const ac = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js');
    ac.initializeAppCheck(fbApp, { provider: new ac.ReCaptchaV3Provider(APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check não iniciou', e); }
}
/* guarda os dados no aparelho: sem internet o site continua abrindo e as ações sobem quando a rede voltar */
let fdb;
try { fdb = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) { fdb = getFirestore(fbApp); }
const fauth = getAuth(fbApp);
const authPronta = signInAnonymously(fauth).catch(() => null);
const STATE_REF = doc(fdb, 'jogorapido', 'state');

/* ===================== CONFIGURAÇÃO ===================== */
/* O PIN do juiz NÃO fica no código: ele só existe nas regras do Firebase. O servidor decide quem é juiz. */
const ADMK = 'jr_adm_t1';
/* Turma = ano + sala. Cada turma só pode ter UM capitão/professor. */
const ANOS = [['6F','6º ano'],['7F','7º ano'],['8F','8º ano'],['9F','9º ano'],['1M','1º ano médio'],['2M','2º ano médio'],['3M','3º ano médio']];
const MODALIDADES = ['Futebol de campo','Futsal (quadra)','Vôlei','Ping-pong'];
const anoTxt = v => (ANOS.find(a => a[0] === v) || ['', ''])[1];
const turmaTxt = x => x && x.ano ? anoTxt(x.ano) + (x.sala ? ' ' + x.sala : '') : '';
const turmaKey = x => x.ano + '|' + String(x.sala || '').toUpperCase();
/* "mod" (Campo/Quadra/Os dois) continua existindo porque a escalação usa; ele sai das modalidades marcadas */
const modDeMods = mods => { const c = mods.includes('Futebol de campo'), q = mods.includes('Futsal (quadra)'); return c && q ? 'Os dois' : c ? 'Campo' : q ? 'Quadra' : 'Nenhuma'; };
const papelTec = x => !x ? 'Técnico' : x.tipo === 'capitao' ? 'Capitão' : x.tipo === 'professor' ? 'Professor' : 'Técnico';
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
const tecRate = (m, pid) => { const r = db.ratings && db.ratings[m.id]; if (r && r[pid] != null) return r[pid]; return m.techRatings && m.techRatings[pid] != null ? m.techRatings[pid] : null; };
function setTecRate(m, pid, v) { db.ratings = db.ratings || {}; db.ratings[m.id] = db.ratings[m.id] || {}; db.ratings[m.id][pid] = v; }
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
/* Links abaixo da foto: trocar/remover, ou "não quero foto" */
const fotoLinks = p => p.semFoto
  ? '<div class="photo-links"><button type="button" class="link-btn" data-act="foto-quero">Quero colocar foto</button></div>'
  : `<div class="photo-links"><button type="button" class="link-btn" data-act="foto">${p.photo ? 'Trocar foto' : 'Adicionar foto'}</button><span aria-hidden="true">·</span>${p.photo ? '<button type="button" class="link-btn" data-act="foto-remove">Remover</button>' : '<button type="button" class="link-btn" data-act="foto-sem">Não quero foto</button>'}</div>`;
/* Foto que também é botão: toque para trocar (aparece uma câmera no canto) */
function fotoBtn(p, cls = 'xl') {
  if (p.semFoto) return avatar(p, cls);                      /* quem não quer foto: só a inicial, sem câmera */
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
const avatar = (p, cls = '', ficha = false) => { const at = ficha ? ` data-ficha="${esc(p.id)}"` : ''; return p.photo
  ? `<img class="av ${cls}" src="${esc(p.photo)}" alt="${esc(p.name || '')}"${at}>`
  : `<span class="av ${cls}"${at}>${esc(initial(p))}</span>`; };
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
/* Cada foto vira um documento próprio no banco (fotos/<id>), então não divide mais o 1 MB do jogo.
   Limite de 60 mil caracteres por foto (~45 KB): sobra bem dentro dos 1 MB que o Firestore aceita por documento. */
const FOTO_MAX_CHARS = 150000;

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
  for (const lado of [512, 448, 384, 320, 256, 224]) {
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
    ratings: {},
    ic: { teams: [], matches: [], votes: {}, chave: null, torneios: {}, insc: null, agenda: [] },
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
  out.ic = { teams: (ic.teams || []).map(t => ({ ...t, players: t.players || [] })), matches: (ic.matches || []).map(m => ({ ...m, events: m.events || [] })), votes: ic.votes || {}, chave: null, torneios: ic.torneios || (ic.chave ? { t0: { id: 't0', nome: 'Interclasse', mod: 'campo', gen: 'misto', chave: ic.chave } } : {}), insc: ic.insc || null, agenda: ic.agenda || [] };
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
  if (d.ic) { garanteOrd(d.ic.teams); garanteOrd(d.ic.matches); (d.ic.teams || []).forEach(t => garanteOrd(t.players)); (d.ic.matches || []).forEach(m => garanteOrd(m.events)); garanteOrd(d.ic.agenda); }
  const c = JSON.parse(JSON.stringify(d));
  /* a imagem não vai no documento principal (fica em fotos/<id>); só uma foto antiga ainda não migrada continua aqui */
  [...(c.players || []), ...(c.techs || []), ...((c.ic && c.ic.teams) || []), ...((c.ic && c.ic.teams) || []).flatMap(x => x.players || [])].forEach(p => {
    if (!p.photo || p.fotoV || (FOTOS.get(p.id) || {}).pend) delete p.photo;
  });
  c.players = mapaPorId(c.players);
  c.techs = mapaPorId(c.techs);
  c.fans = mapaPorId(c.fans);
  c.comments = mapaPorId((c.comments || []).map(x => {
    const L = x.likes || {};
    return { ...x, likes: { h: mapaTrue(L.h), g: mapaTrue(L.g) } };
  }));
  c.matches = mapaPorId((c.matches || []).map(m => ({ ...m, events: mapaPorId(m.events) })));
  const ic = c.ic || { teams: [], matches: [], votes: {}, chave: null, torneios: {}, insc: null, agenda: [] };
  c.ic = {
    teams: mapaPorId((ic.teams || []).map(t => ({ ...t, players: mapaPorId(t.players) }))),
    matches: mapaPorId((ic.matches || []).map(m => ({ ...m, events: mapaPorId(m.events) }))),
    votes: ic.votes || {}, chave: null, torneios: ic.torneios || {}, insc: ic.insc || null, agenda: mapaPorId(ic.agenda)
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
    d.ic.agenda = listaOrdenada(d.ic.agenda);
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
    toast('Atenção: o banco está quase cheio (jogos, votos e comentários).', 'bad');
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
/* ---------- Fotos: ficam FORA do documento principal ----------
   Cada foto é um documento próprio (fotos/<id da pessoa>). No documento principal fica só o número da
   versão (fotoV) e o aviso "sem foto" (semFoto). Assim o banco comporta centenas de fotos, e o documento do
   jogo continua pequeno. Depois da 1ª vez a foto fica guardada no aparelho (IndexedDB) e não baixa de novo. */
const FOTOS = new Map();                   /* id -> { v: versão, d: imagem (data URL) ou null, pend: ainda enviando } */
const fotoRef = id => doc(fdb, 'fotos', id);
const pessoasDe = d => [...(d.players || []), ...(d.techs || []), ...((d.ic && d.ic.teams) || []), ...((d.ic && d.ic.teams) || []).flatMap(t => t.players || [])];
const achaPessoa = id => pessoasDe(db).find(p => p.id === id);
const idb = (() => {
  let abre = null;
  const open = () => abre || (abre = new Promise(res => {
    try {
      const r = indexedDB.open('jr_fotos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('f');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch (e) { res(null); }
  }));
  const run = (modo, fn) => open().then(h => !h ? null : new Promise(res => {
    try {
      const tx = h.transaction('f', modo), rq = fn(tx.objectStore('f'));
      tx.oncomplete = () => res(rq ? rq.result : null); tx.onerror = tx.onabort = () => res(null);
    } catch (e) { res(null); }
  }));
  return { get: id => run('readonly', s => s.get(id)), set: (id, v) => run('readwrite', s => s.put(v, id)), del: id => run('readwrite', s => s.delete(id)) };
})();
let fotoRender = 0;
function fotosRenderiza() {                /* redesenha a tela quando chegam fotos (sem atrapalhar quem digita) */
  clearTimeout(fotoRender);
  fotoRender = setTimeout(() => {
    const digitando = document.activeElement && ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);
    if (!digitando) route(false);
  }, 250);
}
const fotoBusca = new Set();
async function carregaFotos(lista) {
  const fila = lista.filter(x => !fotoBusca.has(x.id + ':' + x.v));
  fila.forEach(x => fotoBusca.add(x.id + ':' + x.v));
  const um = async x => {
    let d = null;
    const c = await idb.get(x.id);
    if (c && c.v === x.v && c.d) d = c.d;
    else {
      try {
        const s = await getDoc(fotoRef(x.id));
        if (s.exists()) { d = s.data().d || null; if (d) idb.set(x.id, { v: x.v, d }); }
      } catch (e) { fotoBusca.delete(x.id + ':' + x.v); return; }     /* sem rede: tenta de novo no próximo aviso do banco */
    }
    FOTOS.set(x.id, { v: x.v, d });
    const p = achaPessoa(x.id);
    if (p && p.fotoV === x.v) { p.photo = d; fotosRenderiza(); }
  };
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, fila.length) }, async () => { while (i < fila.length) await um(fila[i++]); }));
}
function hidrataFotos() {                  /* coloca a foto de volta em cada pessoa depois de cada aviso do banco */
  const falta = [];
  pessoasDe(db).forEach(p => {
    const c = FOTOS.get(p.id);
    if (!p.fotoV) { if (c && c.pend) p.photo = c.d; return; }
    if (c && c.v === p.fotoV) p.photo = c.d; else { p.photo = null; falta.push({ id: p.id, v: p.fotoV }); }
  });
  if (falta.length) carregaFotos(falta);
}
function falhaFoto(e) {
  toast(e && e.code === 'permission-denied' ? 'Não salvou a foto: publique as regras novas do Firebase.' : 'Não salvou a foto. Tente de novo.', 'bad');
}
function defineFoto(id, d) {               /* 1º envia a imagem; só depois marca a versão no documento do jogo */
  const v = Date.now();
  FOTOS.set(id, { v, d, pend: true });
  const p = achaPessoa(id); if (p) { p.photo = d; delete p.semFoto; }
  setDoc(fotoRef(id), { d, fv: v }).then(() => {
    FOTOS.set(id, { v, d }); idb.set(id, { v, d });
    const q = achaPessoa(id); if (!q) return;
    q.fotoV = v; delete q.semFoto; save();
  }).catch(e => { FOTOS.delete(id); falhaFoto(e); });
}
function tiraFoto(id) {
  FOTOS.delete(id); idb.del(id);
  const p = achaPessoa(id); if (p) { p.photo = null; delete p.fotoV; }
  deleteDoc(fotoRef(id)).catch(() => {});
  save();
}
function setSemFoto(id, on) {              /* "não quero foto": mostra só a inicial do nome e para de pedir foto */
  const p = achaPessoa(id); if (!p) return;
  if (on) { p.semFoto = true; if (p.photo || p.fotoV) return tiraFoto(id); }
  else delete p.semFoto;
  save();
}
function migraFotos() {                    /* fotos do formato antigo (dentro do documento do jogo) vão para o lugar novo */
  pessoasDe(db).forEach(p => { if (p.photo && !p.fotoV && !FOTOS.has(p.id)) defineFoto(p.id, p.photo); });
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
async function juizLogin(pin) {                 /* o servidor confere o PIN: gravar em admins/<meu id> só funciona com o PIN certo */
  const l = lockSecs(); if (l) return `Muitas tentativas. Aguarde ${l}s.`;
  pin = String(pin || '').trim().toUpperCase();
  if (!pin) return 'Digite o PIN.';
  try {
    await authPronta;
    const u = fauth.currentUser || (await signInAnonymously(fauth)).user;
    await setDoc(doc(fdb, 'admins', u.uid), { pin });
    localStorage.removeItem(ATTK); localStorage.setItem(ADMK, '1');
    return null;
  } catch (e) {
    const c = (e && e.code) || '';
    if (c === 'permission-denied') { failAttempt(); return 'PIN inválido.'; }
    if (c.startsWith('auth/')) return 'O login do Firebase não está ligado. Veja o passo a passo da segurança.';
    return 'Sem conexão. Tente de novo.';
  }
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
  db.matches.forEach(m => { const v = tecRate(m, pid); if (v != null) tec.push(v); });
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
  return ACH.filter(x => !x.soIc).map(x => { const v = x.val(a, p); return { ...x, v, ok: v >= x.meta }; });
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
              arbitro: () => { renderArbitro(); renderAgArb(); }, torcida: renderTorcida, interclasse: renderInterclasse };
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
  renderHomeExtras();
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
    <p class="muted mc-info">${esc(m.info.tipo)} · ${esc(m.info.mod)}</p>`;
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
  const craques = rows.filter(r => r.s.nota != null && notaVisivel(r.p.id)).sort((a, b) => b.s.nota - a.s.nota).slice(0, 3);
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
            <td class="c"><b>${notaVisivel(r.p.id) ? notaTxt(r.s.nota) : 'privada'}</b></td>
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
const MARCAS_CAMPO = '<div class="mid"></div><div class="circle"></div><div class="area"></div><div class="area top"></div>';
const MARCAS_QUADRA = '<div class="mid"></div><div class="circle"></div><div class="arco top"></div><div class="arco bot"></div>';
function lineupCard(m, t) {
  const mod = m ? m.info.mod : curMod();
  const quadra = mod === 'Quadra';
  const coords = slotsOf(formOf(m, t), mod);
  const ids = startersOf(m, t) || [];
  const tec = db.techs.find(x => x.team === t);
  const itens = ids.map((id, i) => ({ p: findP(id), c: coords[i] })).filter(x => x.p && x.c).map(({ p, c }) => {
    const s = statsOf(p.id);
    const nota = s.nota;
    const cls = nota != null && nota >= 70 ? 'ok' : 'warn';
    return `<div class="pl" style="left:${c.x}%;top:${c.y}%">
      ${nota != null && notaVisivel(p.id) ? `<span class="nota ${cls}">${(nota / 10).toFixed(2).replace('.', ',')}</span>` : ''}
      ${avatar(p, 'dot', true)}
      <div class="pbd">${badges(s)}</div>
      <div class="pn">${p.shirt} ${esc(dname(p))}</div>
      ${p.nick ? `<div class="pf">${esc(p.name)}</div>` : ''}
    </div>`;
  }).join('');
  const banco = rosterOf(m, t).map(findP).filter(p => p && !ids.includes(p.id));
  return `<div class="card">
    <div class="lineup-title">
      ${tec ? (tec.tipo === 'capitao' ? `<span class="av-c">${avatar(tec, 'md')}<b class="cap-c" title="Capitão">C</b></span>` : avatar(tec, 'md')) : '<span class="av md">?</span>'}
      <div><h3 style="margin:0">${esc(teamOf(t))} · ${esc(formOf(m, t))}</h3>
      <small>${papelTec(tec)}: ${esc(tec ? tec.name : 'ainda não cadastrado')}${tec && tec.ano ? ' · ' + esc(turmaTxt(tec)) : ''}</small></div>
    </div>
    <div class="pitch-esc ${quadra ? 'quadra' : 'campo'}">${quadra ? MARCAS_QUADRA : MARCAS_CAMPO}${itens || '<p style="position:absolute;top:45%;width:100%;text-align:center;color:#fff">Escalação ainda não montada</p>'}</div>
    <p class="pitch-cap">${quadra ? 'Time de quadra' : 'Time de campo'}</p>
    ${banco.length ? `<details class="banco" data-banco="p-${t}" ${icBancoOpen['p-' + t] ? 'open' : ''}><summary>Banco (${banco.length})</summary>` + banco.map(p => `<div class="lu-row">${avatar(p, 'md', true)}${notaVisivel(p.id) && notaDe(p.id).media != null ? `<span class="nb">${nTxt(notaDe(p.id).media)}</span>` : ''}<div><b>${esc(dname(p))}</b>${p.nick ? `<small class="muted" style="display:block">${esc(p.name)}</small>` : ''}</div><span class="shirt">${p.shirt}</span></div>`).join('') + '</details>' : ''}
  </div>`;
}
function renderEscalacao() {
  const m = cur() || lastMatch();
  const sc = m ? scoreOf(m) : { A: 0, B: 0 };
  const info = m ? `
    <div class="card">
      <div class="row between"><h3 style="margin:0">Jogo</h3>${m.status === 'live' ? '<span class="tag-live">AO VIVO</span>' : ''}</div>
      <p class="muted" style="margin-top:10px">${m.info.date ? new Date(m.info.date).toLocaleString('pt-BR') : 'Pelada: qualquer dia, qualquer hora'}</p>
      <p class="muted">${esc(m.info.tipo)} · ${esc(m.info.mod)} · ${esc(statusTxt(m))} · ${fmt(elapsedCur(m))}</p>
      <p style="font-size:22px;margin:12px 0"><b>${esc(teamOf('A'))} ${sc.A} x ${sc.B} ${esc(teamOf('B'))}</b></p>
      ${favCard(teamOf('A'), (startersOf(m, 'A') || []), teamOf('B'), (startersOf(m, 'B') || []))}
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
  const anos = '<option value="">Escolha…</option><optgroup label="Ensino fundamental">' + ANOS.slice(0, 4).map(a => `<option value="${a[0]}">${a[1]}</option>`).join('')
    + '</optgroup><optgroup label="Ensino médio">' + ANOS.slice(4).map(a => `<option value="${a[0]}">${a[1]}</option>`).join('') + '</optgroup>';
  $('cAno').innerHTML = anos; $('tAno').innerHTML = anos;
  $('cMods').innerHTML = MODALIDADES.map(m => `<label class="check"><input type="checkbox" value="${m}"> ${m}</label>`).join('');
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
  if (estadoBanco === 'ok' && icPPGarante(p)) save();
  const s = statsOf(p.id);
  const ach = achievementsOf(p);
  const premIc = icPremiosPorPid(p.id), nTrof = ach.filter(x => x.ok).length + premIc.length;
  const colegas = db.players.filter(x => x.team === p.team && x.id !== p.id);
  const m = cur() || lastMatch();

  const header = `
    <div class="card">
      <div class="prof-head">
        <div class="prof-photo">${fotoBtn(p)}<span class="shirt-tag">#${p.shirt}</span>
          ${fotoLinks(p)}</div>
        <div class="prof-info">
          <h2 style="margin:0">${esc(dname(p))}</h2>
          ${p.nick ? `<p class="muted" style="margin:2px 0">${esc(p.name)}</p>` : ''}
          <p style="margin:6px 0"><span class="pill">${esc(p.pos)}</span>${(p.mods && p.mods.length ? p.mods : [p.mod]).map(x => `<span class="pill">${esc(x)}</span>`).join('')}</p>
          <p class="muted" style="margin:0">${esc(teamOf(p.team))}${p.ano ? ' · ' + esc(turmaTxt(p)) : ''}${p.idade ? ' · ' + p.idade + ' anos' : ''}${p.pe ? ' · perna ' + esc(p.pe.toLowerCase()) : ''}</p>
          <div class="trophy-line">${trophyTag(nTrof)}<span class="muted">${nTrof === 1 ? 'troféu' : 'troféus'}</span></div>
        </div>
      </div>
    </div>
    <div class="ptabs">
      <button data-ptab="perfil" class="${perfilTab === 'perfil' ? 'on' : ''}">Perfil</button>
      <button data-ptab="conquistas" class="${perfilTab === 'conquistas' ? 'on' : ''}">Conquistas</button>
      <button data-ptab="jogos" class="${perfilTab === 'jogos' ? 'on' : ''}">Jogos</button>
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
        <h3>Notas</h3>
        <p class="muted">Última nota: <b>${nTxt(notaDe(p.id).ultima)}</b> · Média: <b>${nTxt(notaDe(p.id).media)}</b></p>
        <label class="switch"><input type="checkbox" id="notaPub" ${p.notaPriv ? '' : 'checked'}><span class="sw"></span><span>Minha nota é <b>${p.notaPriv ? 'privada' : 'pública'}</b></span></label>
        <p class="muted">Pública: quem tocar na sua foto vê sua nota. Privada: só você vê.</p>
      </div>
      ${histHtml(p.id, true, 6)}
      <div class="card">
        <h3>Elenco de ${esc(teamOf(p.team))}</h3>
        <div class="picks">${colegas.map(c => `<div class="pick">${avatar(c, 'md')}<span>${esc(dname(c))}<small>#${c.shirt} · ${esc(c.pos)}</small></span></div>`).join('') || '<p class="muted">Você é o primeiro deste time.</p>'}</div>
      </div>`;
  } else if (perfilTab === 'conquistas') {
    corpo = `
      <div class="card">
        <h3>Conquistas · ${ach.filter(x => x.ok).length} de ${ach.length}</h3>
        <div class="ach-grid">${ach.map(x => `
          <div class="ach ${x.ok ? 'on' : 'lock'}">
            <span class="ach-ic">${x.ok ? icon(x.ic) : icon('lock')}</span>
            <div><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small>
              ${x.ok ? '<small class="neon">Desbloqueada</small>'
                     : `<div class="bar"><i style="width:${Math.min(100, Math.round(x.v / x.meta * 100))}%"></i></div><small>${Math.min(x.v, x.meta)} / ${x.meta}</small>`}
            </div>
          </div>`).join('')}
        </div>
      </div>
      <div class="card"><h3>Troféus e medalhas do Interclasse · ${premIc.length}</h3>${premHtml(premIc)}</div>`;
  } else if (perfilTab === 'jogos') {
    corpo = meusJogosHtml(p);
  } else {
    corpo = lineupCard(m, p.team);
  }
  $('jogPerfil').classList.remove('hidden');
  $('jogPerfil').innerHTML = header + corpo;
}
/* ---- Notas: pública ou privada, ficha do jogador e favorito do jogo ---- */
const icBancoOpen = {}, icNotaDraft = {};
document.addEventListener('input', e => { const t = e.target; if (t && t.classList && t.classList.contains('nota-in')) icNotaDraft[t.dataset.nota] = t.value; });
const mediaDe = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const nTxt = n => n == null ? '—' : n.toFixed(1).replace('.', ',');
function notaDe(key) {                       /* key = id do cadastro, ou id do aluno no time */
  const ic = [];
  db.ic.matches.forEach(m => { if (m.notas && m.notas[key] != null) ic.push(+m.notas[key]); });
  const per = achaPessoa(key), pel = per ? statsOf(key).nota : null;      /* pelada: 0 a 100 */
  if (ic.length) return { media: mediaDe(ic), ultima: ic[ic.length - 1], n: ic.length };
  if (pel != null) return { media: pel / 10, ultima: pel / 10, n: 0 };
  return { media: null, ultima: null, n: 0 };
}
const notaVisivel = key => { const per = achaPessoa(key); return !(per && per.notaPriv); };
const notaBadge = key => notaVisivel(key) && notaDe(key).ultima != null ? `<span class="nb" title="Última nota">${nTxt(notaDe(key).ultima)}</span>` : '';
function favCard(nA, kA, nB, kB) {
  const med = ks => mediaDe(ks.map(k => notaDe(k).media).filter(v => v != null));
  const mA = med(kA), mB = med(kB);
  let corpo;
  if (mA == null || mB == null) corpo = '<p class="muted">Ainda não há notas dos dois times. O favorito aparece a partir do 2º jogo.</p>';
  else {
    const pa = Math.round(mA / (mA + mB) * 100), pb = 100 - pa;
    const fav = Math.abs(mA - mB) < 0.3 ? 'Jogo equilibrado' : `Favorito pelas notas: <b>${esc(mA > mB ? nA : nB)}</b>`;
    corpo = `<p>${fav}</p><div class="fav-lin"><span>${esc(nA)}</span><b>${nTxt(mA)}</b><span>${pa}%</span></div><div class="fav-bar"><i style="width:${pa}%"></i></div><div class="fav-lin"><span>${esc(nB)}</span><b>${nTxt(mB)}</b><span>${pb}%</span></div>
      <p class="muted">Média das notas dos titulares. É só uma dica: quem decide é o jogo.</p>`;
  }
  return `<div class="card fav"><h3>Favorito do jogo</h3>${corpo}</div>`;
}
function fichaPessoa(key) {
  const p = achaPessoa(key); if (!p) return;
  const s = statsOf(p.id);
  let g = s.gols, a = s.ass, am = s.am, ve = s.ve;
  db.ic.teams.forEach(t => t.players.forEach(x => { if (x.pid === p.id) db.ic.matches.forEach(m => { const st = icStats(m, x.id); g += st.g; a += st.a; am += st.am; ve += st.ve; }); }));
  const n = notaDe(p.id), vis = notaVisivel(p.id);
  const linha = (k, v) => v ? `<div class="row between"><span class="muted">${k}</span><b>${esc(v)}</b></div>` : '';
  openModal(`<div class="ficha"><div class="row" style="gap:12px">${avatar(p, 'xl')}<div><h3 style="margin:0">${esc(dname(p))}</h3>${p.nick ? `<small class="muted">${esc(p.name)}</small>` : ''}<div><span class="pill">${esc(p.pos)}</span></div></div></div>
    <div class="counts" style="margin:12px 0"><div class="count"><b>${g}</b><span>Gols</span></div><div class="count"><b>${a}</b><span>Assist.</span></div><div class="count"><b>${am}</b><span>Amarelos</span></div><div class="count"><b>${ve}</b><span>Vermelhos</span></div></div>
    ${linha('Nota (média)', vis ? nTxt(n.media) : '')}${linha('Última nota', vis ? nTxt(n.ultima) : '')}${vis ? '' : '<p class="muted">🔒 Este jogador deixou a nota privada.</p>'}
    ${linha('Idade', p.idade ? p.idade + ' anos' : '')}${linha('Camisa', p.shirt ? '#' + p.shirt : '')}${linha('Perna', p.pe)}${linha('Turma', p.ano ? turmaTxt(p) : '')}${linha('Modalidades', (p.mods || []).join(', '))}${linha('Time', teamOf(p.team))}
    ${histHtml(p.id, vis, 3)}
    <div class="row" style="margin-top:12px"><button class="btn-ghost" type="button" id="fichaX">Fechar</button></div></div>`);
  $('fichaX').onclick = () => closeModal();
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-ficha]');
  if (f) { e.stopPropagation(); fichaPessoa(f.dataset.ficha); }
}, true);
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.banco) icBancoOpen[d.dataset.banco] = d.open; }, true);
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'notaPub') {
    const x = me(); const per = x && x.role === 'jogador' ? findP(x.rec.id) : null;
    if (per) { per.notaPriv = !e.target.checked; save(); toast(per.notaPriv ? 'Sua nota agora é privada.' : 'Sua nota agora é pública.', 'ok'); renderJogador(); }
  }
});
/* ---- Time da turma no Interclasse: o capitão/professor cria, os alunos entram sozinhos ---- */
const eFutebol = p => (p.mods || []).some(m => m === 'Futebol de campo' || m === 'Futsal (quadra)');
const icTimeDaTurma = key => db.ic.teams.find(x => x.turmaKey === key);
/* campo = 11 titulares (com goleiro); quadra = 5 (com goleiro) */
const icMax = t => !t ? 11 : t.mod === 'quadra' ? 5 : t.mod === 'volei' ? (+t.vsz === 2 ? 2 : 6) : t.mod === 'pingpong' ? 1 : 11;
const icModTxt = t => {
  const g = t && t.gen === 'fem' ? ' feminino' : '';
  if (t && t.mod === 'volei') return 'Vôlei' + g + (+t.vsz === 2 ? ' · dupla (2 titulares)' : ' · 6 titulares');
  if (t && t.mod === 'pingpong') return 'Ping-pong · individual';
  return t && t.mod === 'quadra' ? 'Time de quadra' + g + ' · 5 titulares' : 'Time de campo' + g + ' · 11 titulares';
};
const icGenOk = (t, p) => t.gen === 'fem' ? p.sexo === 'F' : t.gen === 'masc' ? p.sexo !== 'F' : true;
const icAceita = (t, p) => !icGenOk(t, p) ? false : t.mod === 'volei' ? (p.mods || []).includes('Vôlei') : t.mod === 'pingpong' ? (p.mods || []).includes('Ping-pong') : t.mod === 'quadra' ? (p.mods || []).includes('Futsal (quadra)') : t.mod === 'campo' ? (p.mods || []).includes('Futebol de campo') : eFutebol(p);
function icPoeJogador(tm_, p) {
  if (!icAceita(tm_, p) || tm_.players.some(x => x.pid === p.id) || tm_.players.length >= 25) return;
  tm_.players.push({ id: novoId('a'), nome: dname(p), num: String(p.shirt || ''), tit: tm_.players.filter(x => x.tit !== false).length < icMax(tm_), pid: p.id });
}
/* ping-pong é individual: cada jogador é um "time" de 1 pessoa, sempre misto */
function icPPGarante(p) {
  if (!p || !(p.mods || []).includes('Ping-pong')) return false;
  if (db.ic.teams.some(t => t.mod === 'pingpong' && t.players.some(x => x.pid === p.id))) return false;
  db.ic.teams.push({ id: novoId('t'), nome: dname(p), turma: turmaTxt(p), mod: 'pingpong', gen: 'misto', tecnico: dname(p), device: p.device, part: 'sempre', players: [{ id: novoId('a'), nome: dname(p), num: '', tit: true, pid: p.id }] });
  return true;
}
function icCriaTimeDaTurma(tec, nomeTime, camisa, mod) {
  const key = turmaKey(tec);
  let tt = icTimeDaTurma(key);
  if (!tt) {
    tt = { id: novoId('t'), nome: nomeTime || turmaTxt(tec), turma: turmaTxt(tec), turmaKey: key, mod: mod === 'quadra' ? 'quadra' : 'campo', tecnico: tec.name, device: tec.device, usaNum: false, players: [] };
    db.ic.teams.push(tt);
    db.players.filter(p => p.ano && turmaKey(p) === key).forEach(p => icPoeJogador(tt, p));
  }
  if (tec.tipo === 'capitao' && !tt.players.some(x => x.pid === tec.id)) tt.players.unshift({ id: novoId('a'), nome: tec.name, num: camisa || '', tit: true, pid: tec.id, cap: true });
  return tt;
}
$('formJog').onsubmit = async e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  const nome = $('cNome').value.trim();
  if (!nome) return toast('Informe o nome completo.', 'bad');
  const idade = parseInt($('cIdade').value, 10);
  if (!(idade >= 5 && idade <= 99)) return toast('Informe a idade (de 5 a 99 anos).', 'bad');
  const ano = $('cAno').value;
  if (!ano) return toast('Escolha o seu ano.', 'bad');
  const sala = $('cSala').value.trim().toUpperCase().slice(0, 3);
  const mods = [...document.querySelectorAll('#cMods input:checked')].map(i => i.value);
  if (!mods.length) return toast('Marque pelo menos uma modalidade.', 'bad');
  const temApelido = document.querySelector('input[name=apelidoSN]:checked').value === 'sim';
  const apelido = temApelido ? $('cApelido').value.trim() : '';
  if (temApelido && !apelido) return toast('Digite o apelido ou marque "Não".', 'bad');
  const team = $('cTime').value;
  const shirt = +$('cCamisa').value;
  if (db.players.some(p => p.team === team && p.shirt === shirt))
    return toast(`A camisa ${shirt} já é de outro jogador do ${teamOf(team)}.`, 'bad');
  if (pendFoto && !$('cAuth').checked) return toast('Marque a autorização para usar a foto.', 'bad');
  const foto = pendFoto || null, semFoto = $('cSemFoto').checked;
  const novo = {
    id: novoId('p'), name: nome, nick: apelido, idade, ano, sala, mods,
    pos: $('cPos').value, pe: $('cPe').value, sexo: $('cSexo').value, mod: modDeMods(mods), shirt, team, photo: null,
    device: device(), conq: ['Estreante']
  };
  if (semFoto) novo.semFoto = true;
  db.players.push(novo);
  const ttJ = icTimeDaTurma(turmaKey(novo)); if (ttJ) icPoeJogador(ttJ, novo);
  icPPGarante(novo);        /* entra no time da turma no Interclasse */
  ['Campo','Quadra'].forEach(mod => { if (membersOf(team, mod).includes(novo.id)) placeAuto(team, novo, mod); });
  save();
  if (foto) defineFoto(novo.id, foto);
  pendFoto = null; $('cSemFoto').checked = false; $('cSemFoto').onchange();
  toast('Perfil criado! Você ganhou a conquista Estreante.', 'ok');
  renderJogador();
};

/* ===================== TÉCNICO ===================== */
function renderTecnico() {
  const r = me();
  renderCapPanel();
  $('tecAviso').classList.add('hidden');
  $('formTec').classList.add('hidden');
  $('tecBoard').classList.add('hidden');
  if (r && r.role === 'tecnico' && !r.rec.team) {          /* técnico só do Interclasse: o time dele fica lá */
    $('tecAviso').classList.remove('hidden');
    $('tecAviso').innerHTML = `<h2>${esc(papelTec(r.rec))} da ${esc(turmaTxt(r.rec))}</h2><p>O time da sua turma está no Interclasse: lá você coloca a foto dos alunos, define titulares e banco.</p><a class="btn" href="#/interclasse" id="tecIrIc">Abrir o Interclasse</a>`;
    $('tecIrIc').onclick = () => { icTab = 'times'; };
    return;
  }
  if (r && r.role === 'tecnico') { $('tecBoard').classList.remove('hidden'); return drawTecBoard(r.rec.team); }
  if (r) {
    $('tecAviso').classList.remove('hidden');
    $('tecAviso').innerHTML = `<p>Este aparelho já está cadastrado como <b>${ROLE_NAME[r.role]}</b>.</p>`;
    return;
  }
  $('tTime').innerHTML = '<option value="">Só o Interclasse (time da minha turma)</option>' + ['A','B'].map(t => {
    const ocupado = db.techs.some(x => x.team === t);
    return `<option value="${t}" ${ocupado ? 'disabled' : ''}>${esc(teamOf(t))}${ocupado ? ' (já tem técnico)' : ''}</option>`;
  }).join('');
  $('formTec').classList.remove('hidden');
}
$('formTec').onsubmit = async e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  const team = $('tTime').value;
  if (team && db.techs.some(t => t.team === team)) return toast(`${teamOf(team)} já tem técnico.`, 'bad');
  const nome = $('tNome').value.trim();
  if (!nome) return toast('Informe seu nome.', 'bad');
  const nomeTime = $('tNomeIc').value.trim();
  if (nomeTime && temOfensa(nomeTime)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
  if (nomeTime && db.ic.teams.some(x => x.nome.toLowerCase() === nomeTime.toLowerCase())) return toast('Já existe um time com esse nome.', 'bad');
  const tipo = document.querySelector('input[name=tTipo]:checked').value;
  const ano = $('tAno').value;
  if (!ano) return toast('Escolha o ano da turma.', 'bad');
  const sala = $('tSala').value.trim().toUpperCase().slice(0, 3);
  const outro = db.techs.find(x => x.ano && turmaKey(x) === turmaKey({ ano, sala }));
  if (outro) return toast(`A turma ${turmaTxt({ ano, sala })} já tem ${papelTec(outro).toLowerCase()}: ${outro.name}.`, 'bad');
  const foto = pendTec || null, d = device();
  const tec = { id: novoId('t'), name: nome, tipo, ano, sala, team, photo: null, device: d };
  if ($('tSemFoto').checked) tec.semFoto = true;
  db.techs.push(tec);
  icCriaTimeDaTurma(tec, nomeTime, $('tCamisa').value.replace(/\D/g, '').slice(0, 2), $('tModIc').value);
  save();
  if (foto) defineFoto(tec.id, foto);
  pendTec = null; $('tSemFoto').checked = false; $('tSemFoto').onchange();
  toast(`Cadastrado! O time da turma ${turmaTxt(tec)} já está no Interclasse.`, 'ok');
  if (!team) { icTab = 'times'; location.hash = '#/interclasse'; } else renderTecnico();
};
function drawTecBoard(team) {
  const mod = curMod();
  const L = tm(team, mod);
  const tec = db.techs.find(x => x.team === team);
  $('tTitulo').textContent = `${teamOf(team)} · ${papelTec(tec)}: ${tec ? tec.name : ''}${tec && tec.ano ? ' (' + turmaTxt(tec) + ')' : ''}`;
  $('tFotoBox').innerHTML = tec ? fotoBtn(tec, 'lg') + fotoLinks(tec) : '';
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
  pitch.className = 'pitch ' + (mod === 'Quadra' ? 'quadra' : 'campo');
  pitch.innerHTML = mod === 'Quadra' ? MARCAS_QUADRA : MARCAS_CAMPO;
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
    const v = tecRate(lf, p.id) != null ? tecRate(lf, p.id) : 50;
    return `<div class="who" style="margin:8px 0">
      ${avatar(p, 'md')}
      <span style="width:100px;font-weight:700">${esc(dname(p))}</span>
      <input type="range" min="0" max="100" value="${v}" data-rate="${p.id}" style="flex:1">
      <b style="width:36px;text-align:right">${v}</b><button type="button" class="btn-ghost qbtn" data-quest="${p.id}" data-qpel="${team}">Questionário</button></div>`;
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
    setTecRate(lf, pid, +e.target.value);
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
$('formRef').onsubmit = async e => {
  e.preventDefault();
  if (me()) return toast('Este aparelho já tem cadastro.', 'bad');
  const nome = $('rNome').value.trim();
  if (!nome) return toast('Informe seu nome.', 'bad');
  const erro = await juizLogin($('rPin').value);
  if (erro) return toast(erro, 'bad');
  $('rPin').value = '';
  localStorage.setItem(ICJUIZ, '1');               /* quem entra como juiz já vê e arruma o Interclasse */
  db.ref = { name: nome, device: device() };      /* o PIN já foi aprovado pelo servidor; nada de PIN no banco */
  save();
  toast('Bem-vindo, árbitro!', 'ok');
};
function readPre() {
  return {
    local: '', date: $('pDate').value,
    clima: '', gram: '', periodo: '',
    ilum: false, mod: $('pMod').value, tipo: $('pTipo').value,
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
    $('pDate').value = m.info.date;
    $('pMod').value = m.info.mod;
    $('pTipo').value = m.info.tipo;
    $('pTempo').value = m.info.tempo;
    $('pProx').value = m.info.nextDate || '';
  } else {
    $('pMod').value = curMod();
  }
}
$('btnSalvarPre').onclick = () => {
  const info = readPre();
  info.veredito = null;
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
  $('segList').innerHTML = `<p class="muted">Árbitro: ${esc(db.ref ? db.ref.name : '—')}. O PIN do juiz fica protegido no servidor, não aparece no site.</p>`;
  if (bkLista === null && souJuizAqui()) bkCarrega(); else bkDesenha();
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
  return `*JR — Súmula*\n${m.info.tipo}\n${data}\n${teamOf('A')} ${s.A} x ${s.B} ${teamOf('B')}\n\n` +
    `${linhas.join('\n') || 'Sem lances'}\n${m.notes ? '\n' + m.notes : ''}${m.link ? '\n' + m.link : ''}\n\n@jogorapido`;
}

/* ===================== CÓPIA DE SEGURANÇA (só o juiz) ===================== */
const BKDIAS = 7;
let bkLista = null, bkOcupado = false;
const bkId = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const bkRef = id => doc(fdb, 'backups', id);
const souJuizAqui = () => icJuiz() || !!(db.ref && db.ref.device === device());
async function bkCarrega() {
  if (!souJuizAqui()) return;
  await authPronta;
  const out = [];
  for (let i = 0; i < BKDIAS + 2; i++) {
    const d = new Date(); d.setDate(d.getDate() - i); const id = bkId(d);
    try { const sn = await getDoc(bkRef(id)); if (sn.exists()) out.push({ id, at: sn.data().at || 0 }); } catch (e) { bkLista = bkLista || []; return; }
  }
  try { const sn = await getDoc(bkRef('antes')); if (sn.exists()) out.push({ id: 'antes', at: sn.data().at || 0 }); } catch (e) { /* sem cópia "antes" */ }
  bkLista = out; bkDesenha();
}
async function bkFaz(manual) {
  if (!souJuizAqui() || !remoto || remoto.v !== SCHEMA || bkOcupado) return false;
  bkOcupado = true;
  try {
    await authPronta;
    const id = bkId();
    await setDoc(bkRef(id), { at: Date.now(), estado: JSON.parse(JSON.stringify(remoto)) });
    localStorage.setItem('jr_bk_t1', id);
    for (let i = BKDIAS; i < BKDIAS + 15; i++) { const d = new Date(); d.setDate(d.getDate() - i); deleteDoc(bkRef(bkId(d))).catch(() => {}); }
    if (manual) toast('Cópia de segurança feita.', 'ok');
    await bkCarrega(); return true;
  } catch (e) { if (manual) toast('Não consegui salvar a cópia (só o juiz com PIN pode).', 'bad'); return false; }
  finally { bkOcupado = false; }
}
function bkAuto() {                              /* o aparelho do juiz faz 1 cópia por dia, sozinho */
  if (!souJuizAqui() || estadoBanco !== 'ok' || !remoto || remoto.v !== SCHEMA) return;
  if (localStorage.getItem('jr_bk_t1') === bkId()) return;
  bkFaz(false);
}
async function bkRestaura(id) {
  if (!souJuizAqui()) return;
  if (!confirm('Voltar o site para ' + (id === 'antes' ? 'o estado de antes da última restauração' : 'a cópia de ' + id.split('-').reverse().join('/')) + '? O que foi feito depois dela será perdido.')) return;
  try {
    const sn = await getDoc(bkRef(id)); if (!sn.exists()) return toast('Essa cópia não existe mais.', 'bad');
    const estado = sn.data().estado;
    if (remoto) await setDoc(bkRef('antes'), { at: Date.now(), estado: JSON.parse(JSON.stringify(remoto)) });   /* guarda o estado de agora, caso você se arrependa */
    await setDoc(STATE_REF, estado);
    bkCarrega();
    toast('Site restaurado.', 'ok');
  } catch (e) { toast('Não consegui restaurar. Só o juiz com PIN pode.', 'bad'); }
}
function bkHtml() {
  if (!souJuizAqui()) return '';
  const l = bkLista;
  return `<div class="card" id="bkCard"><h3>Cópia de segurança</h3>
    <p class="muted">O site guarda uma cópia por dia (últimos ${BKDIAS} dias). Só o juiz vê e restaura. Foto não entra na cópia.</p>
    <div class="list">${l === null ? '<p class="muted">Carregando...</p>' : l.length ? l.slice(0, BKDIAS + 1).map(x => `<div class="row between" style="gap:8px;margin:6px 0"><span>${x.id === 'antes' ? 'Antes da última restauração' : esc(x.id.split('-').reverse().join('/'))} <small class="muted">${x.at ? new Date(x.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}</small></span><button class="btn-ghost" data-bk="rest" data-d="${esc(x.id)}">Restaurar</button></div>`).join('') : '<p class="muted">Ainda não há cópias.</p>'}</div>
    <div class="row" style="margin-top:8px"><button class="btn-small" data-bk="agora">Fazer cópia agora</button></div></div>`;
}
function bkDesenha() { document.querySelectorAll('.bk-slot').forEach(el => { el.innerHTML = bkHtml(); }); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-bk]'); if (!b) return;
  if (b.dataset.bk === 'agora') bkFaz(true); else if (b.dataset.bk === 'rest') bkRestaura(b.dataset.d);
});

/* ===================== AVISOS DO INTERCLASSE (aparece no aparelho) ===================== */
/* Funciona com o site aberto (mesmo em segundo plano, no computador). Aviso com o site FECHADO precisa de um servidor próprio. */
const AVK = 'jr_av_t1', AVON = 'jr_av_on_t1';
const avPode = () => 'Notification' in window;
const avLigado = () => avPode() && Notification.permission === 'granted' && localStorage.getItem(AVON) !== '0';
function avisa(titulo, corpo) {
  showNotify(`<b>${esc(titulo)}</b> ${esc(corpo)}`);
  try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) { /* sem vibração */ }
  if (!avLigado() || !document.hidden) return;
  try { new Notification(titulo, { body: corpo, tag: 'jr-ic' }); } catch (e) { /* celular Android não aceita este tipo de aviso sem servidor */ }
}
function avMeusTimes() {
  const ids = new Set(db.ic.teams.filter(t => t.device === device()).map(t => t.id));
  const pf = icPerfil(); if (pf && pf.team) ids.add(pf.team);
  return ids;
}
function avisoCheck() {
  if (estadoBanco !== 'ok') return;
  const agora = {}; (db.ic.matches || []).forEach(m => { agora[m.id] = m.status + '|' + (m.events || []).length; });
  let antes = null; try { antes = JSON.parse(localStorage.getItem(AVK)); } catch (e) { antes = null; }
  localStorage.setItem(AVK, JSON.stringify(agora));
  if (!antes) return;                                      /* 1ª vez neste aparelho: só aprende o que já existe, sem avisar */
  const meus = avMeusTimes();
  (db.ic.matches || []).forEach(m => {
    const k = agora[m.id]; if (antes[m.id] === k) return;
    const [st0, n0] = (antes[m.id] || 'agendado|0').split('|'), n = (m.events || []).length;
    const meu = meus.has(m.a) || meus.has(m.b), nome = id => (icTeam(id) || {}).nome || '?';
    const sc = icScore(m, { a: m.a, b: m.b }), placar = `${nome(m.a)} ${sc[0]} x ${sc[1]} ${nome(m.b)}`;
    if (m.status === 'fim' && st0 !== 'fim') return avisa('Fim de jogo', placar);
    if (!meu) return;
    if (st0 === 'agendado' && m.status === 'live') return avisa('Começou o jogo!', `${nome(m.a)} x ${nome(m.b)}`);
    if (n > +n0) {
      const e = m.events[n - 1];
      if (e && e.type === 'gol') { const t = icTeam(e.team), p = t && t.players.find(x => x.id === e.player), ponto = ['volei', 'pingpong'].includes(t && t.mod); return avisa(ponto ? 'Ponto!' : 'GOL!', `${p ? p.nome + ' · ' : ''}${placar}`); }
      if (e && (e.type === 'am' || e.type === 've')) { const t = icTeam(e.team), p = t && t.players.find(x => x.id === e.player); return avisa(e.type === 'am' ? 'Cartão amarelo' : 'Cartão vermelho', `${p ? p.nome : ''} (${nome(e.team)})`); }
    }
  });
}
function avHtml() {
  if (!avPode()) return '';
  const p = Notification.permission;
  if (p === 'granted') return `<div class="row between" style="gap:8px;margin-top:10px"><small class="muted">${avLigado() ? '🔔 Avisos do Interclasse ligados neste aparelho (com o site aberto).' : '🔕 Avisos desligados.'}</small><button class="btn-ghost" data-av="${avLigado() ? 'off' : 'on'}">${avLigado() ? 'Desligar' : 'Ligar'}</button></div>`;
  if (p === 'denied') return '<small class="muted" style="display:block;margin-top:10px">Os avisos estão bloqueados no navegador. Libere nas configurações do site.</small>';
  return '<div class="row between" style="gap:8px;margin-top:10px"><small class="muted">Receber aviso de gol e fim de jogo do seu time?</small><button class="btn-small" data-av="pedir">Ativar avisos</button></div>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('[data-av]'); if (!b) return;
  if (b.dataset.av === 'pedir') { try { const r = await Notification.requestPermission(); if (r === 'granted') { localStorage.setItem(AVON, '1'); toast('Avisos ligados.', 'ok'); } } catch (er) { toast('Este navegador não deixa ligar avisos.', 'bad'); } }
  else localStorage.setItem(AVON, b.dataset.av === 'on' ? '1' : '0');
  renderHomeExtras();
});
/* barra de "sem internet" */
function netBar() {
  let el = $('netBar');
  if (!el) { el = document.createElement('div'); el.id = 'netBar'; el.className = 'net-bar hidden'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const off = navigator.onLine === false;
  el.textContent = 'Sem internet. O que você fizer fica salvo no aparelho e sobe quando a rede voltar.';
  el.classList.toggle('hidden', !off);
}
window.addEventListener('online', () => { netBar(); toast('Internet de volta. Enviando o que ficou pendente.', 'ok'); });
window.addEventListener('offline', netBar);
document.addEventListener('DOMContentLoaded', netBar); netBar();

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
        <li><b>Jogador:</b> cadastre-se (sem senha) com nome, idade, ano e as modalidades que você joga.</li>
        <li><b>Técnico:</b> capitão ou professor da turma (só um por turma). Escolha o time e monte a escalação.</li>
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
    if (e.target.closest('[data-act=foto-sem]')) return semFotoMeu(true);
    if (e.target.closest('[data-act=foto-quero]')) { semFotoMeu(false); return $('fotoEdit').click(); }
    if (e.target.closest('[data-act=foto]')) return $('fotoEdit').click();
    const b = e.target.closest('[data-ptab]'); if (!b) return;
    perfilTab = b.dataset.ptab;
    renderJogador();
  };
}

let removerFoto = () => {}, semFotoMeu = () => {};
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
    defineFoto(rec.id, r); toast('Foto atualizada!', 'ok');
  };
  semFotoMeu = on => { const rec = meuRegistro(); if (rec) setSemFoto(rec.id, on); };
  $('cSemFoto').onchange = () => {
    const on = $('cSemFoto').checked;
    $('cFoto').disabled = on; $('cAuth').disabled = on;
    if (on) { pendFoto = null; $('cFoto').value = ''; $('cFotoPrev').innerHTML = ''; $('cAuth').checked = false; }
  };
  $('tSemFoto').onchange = () => {
    const on = $('tSemFoto').checked;
    $('tFoto').disabled = on;
    if (on) { pendTec = null; $('tFoto').value = ''; $('tFotoPrev').innerHTML = ''; }
  };
  removerFoto = () => {
    const rec = meuRegistro();
    if (!rec || !rec.photo) return;
    if (!confirm('Remover a sua foto?')) return;
    tiraFoto(rec.id); toast('Foto removida.', 'ok');
  };
  $('tFotoBox').onclick = e => {
    if (e.target.closest('[data-act=foto-remove]')) return removerFoto();
    if (e.target.closest('[data-act=foto-sem]')) return semFotoMeu(true);
    if (e.target.closest('[data-act=foto-quero]')) { semFotoMeu(false); return $('fotoEdit').click(); }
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
  hidrataFotos(); if (remoto) migraFotos();
  setTimeout(bkAuto, 3000);
  avisoCheck();
  const digitando = document.activeElement && ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);
  if (!digitando) route(false);
  notifyCheck();
  if (musicaCtl) musicaCtl.aplica();
  if (cur() && cur().status === 'live') startTicker(); else stopTicker();
}, () => { estadoBanco = 'erro'; toast('Não foi possível conectar ao banco.', 'bad'); mostraErroVeil('Sem conexão com o banco. Confira a internet.'); renderStatusCard(); });

/* ===================== INTERCLASSE ===================== */
/* Sem PIN: cada time é cadastrado pelo técnico (professor) neste aparelho; o juiz entra pela página do árbitro (com o PIN) e já vê o Interclasse como juiz. */
const ICJUIZ = 'jr_ic_juiz';
let icSemAuto = false, icTab = 'chave', icSel = null, icTimer = null, icSig = '', icFotoAlvo = null;
const icJuiz = () => localStorage.getItem(ICJUIZ) === '1' || !!(db.ref && db.ref.device === device());
const icTeam = id => db.ic.teams.find(t => t.id === id);
const icNome = id => { const t = icTeam(id); return t ? t.nome : 'A definir'; };
const icMatch = id => db.ic.matches.find(m => m.id === id);
const icFmt = ms => { const s = Math.floor(Math.max(0, ms) / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const icDur = m => ((m && m.dur) || 20) * 60000;                    /* duração de cada tempo, em ms */
const icLimite = m => icDur(m) * (m && m.half === 2 ? 2 : 1);
const icElapsedRaw = m => !m ? 0 : Math.max(0, (m.base || 0) + (m.status === 'live' && m.t0 ? Date.now() - m.t0 : 0));
const icElapsed = m => !m ? 0 : Math.min(icElapsedRaw(m), icLimite(m));
const icBase = p => (p.pid && achaPessoa(p.pid)) || p;          /* aluno vindo do cadastro: foto e "sem foto" ficam no cadastro dele */
const icAv = (p, ficha = false) => {
  const foto = icBase(p).photo;
  const at = ficha && p.pid && achaPessoa(p.pid) ? ` data-ficha="${esc(p.pid)}"` : '';
  const av = foto ? `<img class="av sm" src="${esc(foto)}" alt=""${at}>` : `<span class="av sm"${at}>${esc((p.nome || '?').trim().charAt(0).toUpperCase())}</span>`;
  return p.cap ? `<span class="av-c">${av}<b class="cap-c" title="Capitão">C</b></span>` : av;
};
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
/* Vôlei e ping-pong: o placar é em SETS. Vôlei: set de 25 pontos (o 3º de 15); ping-pong: set de 11. Diferença de 2. Vence quem fizer 2 sets. */
const icSetMod = node => { const t = icTeam(node && (node.a || node.b)); return t && (t.mod === 'volei' || t.mod === 'pingpong') ? t.mod : null; };
function icSets(m, node, mod) {
  mod = mod || icSetMod(node);
  const r = { sets: [0, 0], hist: [], cur: [0, 0], done: false, alvo: 0 };
  if (!mod) return r;
  let pa = 0, pb = 0;
  const alvoDo = n => mod === 'volei' ? (n === 2 ? 15 : 25) : 11;
  ((m && m.events) || []).forEach(e => {
    if (r.done || e.type !== 'gol' || e.anulado) return;
    if (e.team === node.a) pa++; else if (e.team === node.b) pb++; else return;
    const al = alvoDo(r.hist.length);
    if ((pa >= al || pb >= al) && Math.abs(pa - pb) >= 2) {
      r.hist.push([pa, pb]); if (pa > pb) r.sets[0]++; else r.sets[1]++; pa = 0; pb = 0;
      if (r.sets[0] === 2 || r.sets[1] === 2) r.done = true;
    }
  });
  r.cur = [pa, pb]; r.alvo = alvoDo(r.hist.length);
  return r;
}
function icScore(m, node) {
  const sm = icSetMod(node); if (sm) return icSets(m, node, sm).sets;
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
/* monta o torneio. Formatos: mata-mata (com 3º lugar), pontos corridos, grupos + mata-mata e personalizado */
const MODNOME = { campo: 'Futebol de campo', quadra: 'Futsal', volei: 'Vôlei', pingpong: 'Ping-pong' };
const GENNOME = { masc: 'Masculino', fem: 'Feminino', misto: 'Misto' };
const icTorList = () => Object.values(db.ic.torneios || {});
const icTor = id => (db.ic.torneios || {})[id];
const icPref = tid => tid === 't0' ? '' : tid + '_';
const icLocal = id => String(id).includes('_') ? String(id).split('_').slice(1).join('_') : String(id);
let icTid = null, icNovo = false, icNovoMod = 'campo', icNovoGen = 'masc', icNovoNome = '';
function icTidAtual() { if (!icTor(icTid)) { const l = icTorList(); icTid = l.length ? l[0].id : null; } return icTid; }
const icTorRot = t => t.nome || (MODNOME[t.mod] + ' ' + GENNOME[t.gen]);
/* o time entra no torneio? mesma modalidade; feminino só time feminino; masculino não leva time feminino */
const icTimeEntra = (t, tor) => t.mod === tor.mod && (tor.gen === 'misto' || (tor.gen === 'fem' ? t.gen === 'fem' : t.gen !== 'fem'));
function icTidDoNo(id) { const l = icTorList().find(x => x.id !== 't0' && String(id).startsWith(x.id + '_')); return l ? l.id : (icTor('t0') ? 't0' : null); }
function icChaveSel() { const tid = icSel ? icTidDoNo(icSel) : null; if (tid) icTid = tid; return icChave(tid || undefined); }
const ICFMT = { mata: 'Mata-mata', pontos: 'Pontos corridos', grupos: 'Grupos + mata-mata', custom: 'Personalizado' };
const icEhLiga = node => !/^(r\d|ter$|fin$|s\d$)/.test(icLocal(node.id));
function icPerdedor(node) {
  if (!node || node.bye) return null;
  const m = node.m; if (!m || m.status !== 'fim') return null;
  const w = icVencedor(node); return w ? (w === node.a ? node.b : node.a) : null;
}
function icRodadas(ids, pref) {                 /* todos contra todos (método do círculo) */
  const t = ids.slice(); if (t.length % 2) t.push(null);
  const n = t.length, rodadas = [];
  for (let r = 0; r < n - 1; r++) {
    const jogos = [];
    for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) jogos.push({ id: pref + 'r' + r + 'm' + i, a, b }); }
    rodadas.push(jogos);
    t.splice(1, 0, t.pop());
  }
  return rodadas;
}
function icTabela(nodes, ids) {
  const L = {}; ids.forEach(id => { L[id] = { id, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pts: 0 }; });
  nodes.forEach(n => {
    const m = n.m; if (!m || m.status !== 'fim' || !L[n.a] || !L[n.b]) return;
    const [a, b] = icScore(m, n), A = L[n.a], B = L[n.b];
    A.j++; B.j++; A.gp += a; A.gc += b; B.gp += b; B.gc += a;
    if (a > b) { A.v++; A.pts += 3; B.d++; } else if (b > a) { B.v++; B.pts += 3; A.d++; } else { A.e++; B.e++; A.pts++; B.pts++; }
  });
  return Object.values(L).map(x => ({ ...x, sg: x.gp - x.gc })).sort((x, y) => y.pts - x.pts || y.sg - x.sg || y.gp - x.gp || icNome(x.id).localeCompare(icNome(y.id)));
}
function icChave(tid) {
  tid = tid || icTidAtual(); const tor = icTor(tid), c0 = tor && tor.chave, pref = icPref(tid);
  if (!c0 || !c0.seeds || c0.seeds.length < 2) return null;
  const fmt = c0.formato || 'mata', seeds = c0.seeds;
  const secoes = [], byId = {}, tabelas = [];
  const add = (nome, nodes) => { if (!nodes.length) return; secoes.push({ nome, nodes }); nodes.forEach(n => { byId[n.id] = n; }); };
  const no = (id, a, b) => {
    id = pref + id; const n = { id, a: a || null, b: b || null, bye: false, m: icMatch(id), tor };
    if (n.m && n.a && n.b && (n.m.a !== n.a || n.m.b !== n.b)) { n.m.a = n.a; n.m.b = n.b; }
    return n;
  };
  const todosFim = nodes => nodes.length > 0 && nodes.every(n => n.m && n.m.status === 'fim');
  let campeao = null, rounds = null;
  const liga = (ids, pref, rotulo) => {
    const nodes = [];
    icRodadas(ids, pref).forEach((r, i) => { const ns = r.map(x => no(x.id, x.a, x.b)); nodes.push(...ns); add((rotulo ? rotulo + ' · ' : '') + 'Rodada ' + (i + 1), ns); });
    return nodes;
  };
  if (fmt === 'pontos' || (fmt === 'grupos' && seeds.length < 4)) {
    const nodes = liga(seeds, 'p', '');
    const rows = icTabela(nodes, seeds); tabelas.push({ nome: 'Classificação', rows });
    if (todosFim(nodes)) campeao = rows[0].id;
  } else if (fmt === 'custom') {
    const nodes = (c0.custom || []).map(x => no(x.id, x.a, x.b));
    add('Jogos do torneio', nodes);
    tabelas.push({ nome: 'Classificação', rows: icTabela(nodes, seeds) });
  } else if (fmt === 'grupos') {
    const gA = seeds.filter((x, i) => i % 2 === 0), gB = seeds.filter((x, i) => i % 2 === 1);
    const nA = liga(gA, 'ga', 'Grupo A'), nB = liga(gB, 'gb', 'Grupo B');
    const rA = icTabela(nA, gA), rB = icTabela(nB, gB);
    tabelas.push({ nome: 'Grupo A', rows: rA, passam: 2 }, { nome: 'Grupo B', rows: rB, passam: 2 });
    const pronto = todosFim(nA) && todosFim(nB);
    const s0 = no('s0', pronto ? rA[0].id : null, pronto ? rB[1].id : null), s1 = no('s1', pronto ? rB[0].id : null, pronto ? rA[1].id : null);
    add('Semifinais', [s0, s1]);
    if (c0.terceiro !== false) add('Disputa de 3º lugar', [no('ter', icPerdedor(s0), icPerdedor(s1))]);
    const fin = no('fin', icVencedor(s0), icVencedor(s1));
    add('Final', [fin]); campeao = icVencedor(fin);
  } else {
    let size = 2; while (size < seeds.length) size *= 2;
    const sd = seeds.concat(Array(size - seeds.length).fill(null));
    rounds = [];
    for (let r = 0, n = size / 2; n >= 1; r++, n /= 2) {
      const row = [];
      for (let i = 0; i < n; i++) {
        const id = 'r' + r + 'm' + i;
        const node = r === 0 ? no(id, sd[i], sd[size - 1 - i]) : no(id, icVencedor(rounds[r - 1][2 * i]), icVencedor(rounds[r - 1][2 * i + 1]));
        if (r === 0) node.bye = !(node.a && node.b);
        row.push(node);
      }
      rounds.push(row);
    }
    const nomes = n => n === 1 ? 'Final' : n === 2 ? 'Semifinal' : n === 4 ? 'Quartas de final' : null;
    rounds.forEach((row, r) => { row.nome = nomes(row.length) || ('Rodada ' + (r + 1)); });
    rounds.forEach(row => add(row.nome, row));
    if (c0.terceiro !== false && rounds.length >= 2 && rounds[rounds.length - 2].length === 2) {
      const sm = rounds[rounds.length - 2];
      add('Disputa de 3º lugar', [no('ter', icPerdedor(sm[0]), icPerdedor(sm[1]))]);
    }
    campeao = icVencedor(rounds[rounds.length - 1][0]);
  }
  /* "Final" fica por último, depois do 3º lugar */
  const iF = secoes.findIndex(x => x.nome === 'Final'), iT = secoes.findIndex(x => x.nome === 'Disputa de 3º lugar');
  if (iF >= 0 && iT > iF) { const [t3] = secoes.splice(iT, 1); secoes.splice(iF, 0, t3); }
  return { tid, tor, formato: fmt, secoes, rounds, byId, campeao, tabelas };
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
  if (e.type === 'gol') return (e.anulado ? '<s>' : '') + `${['volei', 'pingpong'].includes((icTeam(e.team) || {}).mod) ? 'Ponto' : 'Gol'} de <b>${esc(p(e.player))}</b> (${esc(t)})` + (e.assist ? ` · assistência de ${esc(p(e.assist))}` : '') + (e.anulado ? '</s> <span class="muted">(anulado)</span>' : '');
  const cor = e.type === 'am' ? 'Cartão amarelo' : 'Cartão vermelho';
  const suspTxt = e.mins ? ` — fora por ${e.mins} min` : ' — fora do jogo';
  return `${cor}: <b>${esc(p(e.player))}</b> (${esc(t)})${suspTxt}`;
}

function renderInterclasse() {
  clearInterval(icTimer); icTimer = null;
  const root = $('icRoot'), j = icJuiz();
  const tabs = [['chave', 'Torneio'], ['jogo', 'Jogo'], ['tabela', 'Tabela'], ['agenda', 'Agenda'], ['times', 'Times'], ['rank', 'Destaques'], ['trofeus', 'Troféus']];
  root.innerHTML = `<div class="row between wrap"><h2 style="margin:0">Interclasse</h2>
    ${j ? '<span class="btn-small" style="pointer-events:none">Juiz</span>' : ''}</div>
    <div class="tabs">${tabs.map(([k, l]) => `<button data-ictab="${k}" class="${icTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="icBody" class="stack"></div>`;
  const body = $('icBody');
  ({ chave: icViewChave, jogo: icViewJogo, tabela: icViewTabela, agenda: icViewAgenda, times: icViewTimes, rank: icViewRank, trofeus: icViewTrofeus })[icTab](body);
  root.onclick = icClick;
  $('icFoto').onchange = async () => {
    const f = $('icFoto').files[0]; $('icFoto').value = ''; if (!f || !icFotoAlvo) return;
    const r = await photoEditor(f); if (!r) return;
    const t = icTeam(icFotoAlvo.t), p = t && t.players.find(x => x.id === icFotoAlvo.p);
    if (p && icPodeEditar(t)) { defineFoto(icBase(p).id, r); toast('Foto atualizada!', 'ok'); }
  };
  if (icTab === 'jogo' && icSel) { icSig = icAssinatura(); icTimer = setInterval(icTick, 1000); }
}
function icAssinatura() {
  const m = icMatch(icSel); if (!m) return '';
  const ch = icChaveSel(); const node = ch && ch.byId[icSel]; if (!node) return '';
  return [m.status, m.events.length, ...[node.a, node.b].flatMap(id => ((icTeam(id) || {}).players || []).map(p => { const s = icSuspensao(m, p.id); return s ? (s.fora ? 'F' : 'S') : '-'; }))].join('');
}
const icApitou = {};
/* o aparelho do juiz grava o fim de cada tempo, em qualquer aba do site */
function icAutoFim() {
  if (!icJuiz() || estadoBanco !== 'ok') return;
  let mudou = false;
  db.ic.matches.forEach(m => {
    if (m.status !== 'live' || icSetMod({ a: m.a, b: m.b }) || icElapsedRaw(m) < icLimite(m)) return;
    m.base = icLimite(m); m.t0 = null;
    if ((m.half || 1) === 1) { m.status = 'intervalo'; toast('Apito! Fim do 1º tempo.'); } else { m.status = 'fim'; m.fimAt = m.fimAt || Date.now(); toast('Apito final! Jogo encerrado.'); }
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
  if (icAssinatura() !== icSig && !$('modal').open && !(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('nota-in'))) renderInterclasse();
}

/* ---- Chaveamento ---- */
function icCardJogo(node) {
  const [a, b] = icScore(node.m, node);
  const st = node.bye ? 'Passa direto' : !node.m || node.m.status === 'agendado' ? ('Agendado' + (node.m ? icQuando(node.m) : '')) : node.m.status === 'live' ? 'Ao vivo' : node.m.status === 'paused' ? 'Pausado' : node.m.status === 'intervalo' ? 'Intervalo' : 'Encerrado';
  const w = icVencedor(node);
  const lado = (id, g) => `<div class="row between"><span ${w && w === id ? 'class="neon"' : ''}>${esc(id ? icNome(id) : 'A definir')}</span><b>${node.bye || !node.m ? '' : g}</b></div>`;
  const abrir = node.a && node.b && !node.bye;
  const tn = node.tor && icTorList().length > 1 ? ' · ' + esc(icTorRot(node.tor)) : '';
  return `<div class="card ic-match"><div class="row between"><span class="muted">${st}${tn}</span>${abrir ? `<button class="btn-ghost" data-ica="abrir" data-id="${node.id}">Abrir</button>` : ''}</div>${lado(node.a, a)}${lado(node.b, b)}</div>`;
}
function icViewChave(el) {
  const ch = icNovo ? null : icChave(), j = icJuiz();
  if (!ch) return icPainelTorneio(el);
  let h = icChips() + `<div class="card"><div class="row between"><h3 style="margin:0">${esc(icTorRot(ch.tor))}</h3><span class="muted">${esc(ICFMT[ch.formato])} · ${ch.tor.chave.seeds.length} times</span></div></div>`;
  if (ch.campeao) h += `<div class="card"><h3>Campeão</h3><p class="neon" style="font-size:22px;margin:0"><b>${esc(icNome(ch.campeao))}</b></p></div>`;
  ch.secoes.forEach(sc => { h += `<div class="card"><h3>${esc(sc.nome)}</h3><div class="stack">${sc.nodes.map(icCardJogo).join('')}</div></div>`; });
  if (ch.formato === 'custom' && j) {
    const op = ch.tor.chave.seeds.map(id => `<option value="${id}">${esc(icNome(id))}</option>`).join('');
    h += `<div class="card"><h3>Adicionar jogo</h3><div class="row wrap"><select id="icCA" style="flex:1">${op}</select><b>x</b><select id="icCB" style="flex:1">${op}</select></div><button class="btn-small" data-ica="addJogo" style="margin-top:10px">Adicionar jogo</button></div>`;
  }
  if (j) h += '<div class="bk-slot"></div><button class="btn-danger" data-ica="refazer">Refazer o torneio (apaga os jogos)</button>';
  el.innerHTML = h;
  if (j) { if (bkLista === null) bkCarrega(); else bkDesenha(); }
}
/* ---- Jogo ---- */
/* time sem número na camisa: mostra nome + série (turma) */
const icRot = (p, t) => t && t.usaNum === false ? `${esc(p.nome)}${t.turma ? ' <small>(' + esc(t.turma) + ')</small>' : ''}` : `${p.num ? '#' + esc(p.num) + ' ' : ''}${esc(p.nome)}`;
const icBloq = () => { try { return JSON.parse(localStorage.getItem('jr_ic_bloq') || '{}') || {}; } catch (e) { return {}; } };
/* ---- Conquistas do Interclasse: mesmas conquistas do jogador, calculadas pelos jogos da escola ---- */
const ICACH_IDS = ['estreante', 'gol1', 'gols5', 'gols10', 'gols50', 'gols300', 'hat', 'poker', 'ass1', 'ass5', 'ass10', 'chuva', 'jogos5', 'jogos20', 'craque1', 'craque5', 'fair', 'popular'];
function icAggs(pid) {
  const a = { gols: 0, ass: 0, jogos: 0, maxG: 0, maxA: 0, clean: 0, semCartao: 0, craque: 0, votos: 0, pontos: 0, maxP: 0, vit: 0 };
  const t = db.ic.teams.find(x => x.players.some(p => p.id === pid)), setm = !!t && (t.mod === 'volei' || t.mod === 'pingpong');
  db.ic.matches.forEach(m => {
    const st = icStats(m, pid);
    if (setm) { a.pontos += st.g; a.maxP = Math.max(a.maxP, st.g); } else { a.gols += st.g; a.ass += st.a; a.maxG = Math.max(a.maxG, st.g); a.maxA = Math.max(a.maxA, st.a); }
    if (m.status === 'fim' && t && (m.a === t.id || m.b === t.id)) {
      const sc0 = icScore(m, { a: m.a, b: m.b }); if ((m.a === t.id ? sc0[0] - sc0[1] : sc0[1] - sc0[0]) > 0) a.vit++;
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
  const a = icAggs(p.id), tm = db.ic.teams.find(x => x.players.some(q => q.id === p.id)), setm = !!tm && (tm.mod === 'volei' || tm.mod === 'pingpong');
  return ACH.filter(x => ICACH_IDS.includes(x.id) && !(setm && ICBOLA.includes(x.id)) && !(x.mods && !(tm && x.mods.includes(tm.mod)))).map(x => { const v = x.id === 'popular' ? a.votos : x.val(a, p); return { ...x, v, ok: v >= x.meta }; });
}
function icModalConquistas(t, p) {
  const ach = icConquistas(p), n = ach.filter(x => x.ok).length;
  openModal(`<h3>${esc(p.nome)} <small class="muted">(${esc(t.nome)})</small></h3><h4>Conquistas do interclasse · ${n} de ${ach.length}</h4>
    <h4>Troféus e medalhas</h4>${premHtml(icPremiosJog(p, t))}<h4>Conquistas</h4>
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
  return `<div class="ic-pl${s ? ' susp' : ''}"><div class="row">${icAv(p, true)}<div class="ic-nm"><b>${icRot(p, t)}</b> ${notaBadge(p.pid || p.id)}
    ${s ? `<small>${s.fora ? 'fora do jogo' : '<span data-susp="' + p.id + '">volta em ' + icFmt(s.resta) + '</span>'}</small>` : ''}<div class="ic-bd">${bd}</div></div></div>
    ${j && m && m.status !== 'fim' ? `<div class="ic-btns">${btn('gol', IC.gol)}${btn('car', IC.am, 'data-c="am"')}${btn('car', IC.ve, 'data-c="ve"')}</div>` : ''}</div>`;
}
function icColuna(id, m, j) {
  const t = icTeam(id); if (!t) return '<div></div>';
  const tit = t.players.filter(p => p.tit !== false), ban = t.players.filter(p => p.tit === false);
  return `<div class="ic-col"><h4>${esc(t.nome)}</h4>
    <small class="muted">Titulares</small>${tit.map(p => icCartaoJog(p, t, m, j)).join('') || '<p class="muted">—</p>'}
    <details class="banco" data-banco="${id}" ${icBancoOpen[id] ? 'open' : ''}><summary>Banco (${ban.length})</summary>${ban.map(p => icCartaoJog(p, t, m, j)).join('') || '<p class="muted">—</p>'}</details></div>`;
}
function icViewJogo(el) {
  const ch = icChaveSel(), j = icJuiz();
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
  const tempoTxt = status === 'fim' ? 'Fim' : icSetMod(node) ? 'em sets' : (m && m.half === 2 ? '2º tempo' : '1º tempo');
  /* placar no meio, um time de cada lado */
  let h = `<div class="card"><div class="row between"><button class="btn-ghost" data-ica="voltar">← Jogos</button><span class="pill">${nome}${icQuando(m)}</span></div>
    <div class="ic-placar"><div><small>${esc(icNome(node.a))}</small><b>${ga}</b></div><div><div class="ic-clock" id="icClock">${icFmt(icElapsed(m))}</div><small>${tempoTxt}</small></div><div><small>${esc(icNome(node.b))}</small><b>${gb}</b></div></div>`;
  if (icSetMod(node)) {
    const sr = icSets(m, node);
    h += `<div class="ic-sets"><small class="muted">Sets (${icSetMod(node) === 'volei' ? 'vôlei: 25 pontos, o 3º vai a 15' : 'ping-pong: 11 pontos'}, diferença de 2 · vence quem fizer 2 sets)</small><div class="row wrap" style="gap:8px;margin-top:6px">${sr.hist.map((x, i) => `<span class="pill">Set ${i + 1}: <b>${x[0]} x ${x[1]}</b></span>`).join('')}${sr.done ? '' : `<span class="pill neon-pill">Set ${sr.hist.length + 1} agora: <b>${sr.cur[0]} x ${sr.cur[1]}</b> <small>(vai a ${sr.alvo})</small></span>`}</div></div>`;
  }
  if (j && status !== 'fim') {
    if (status === 'agendado') h += `<div class="row wrap" style="margin-top:10px">${[node.a, node.b].map(id => `<label style="flex:1;min-width:140px">${esc(icNome(id))} usa número na camisa?<select data-usanum="${id}"><option value="1" ${(icTeam(id) || {}).usaNum === false ? '' : 'selected'}>Sim</option><option value="0" ${(icTeam(id) || {}).usaNum === false ? 'selected' : ''}>Não (nome e série)</option></select></label>`).join('')}</div>
      <div class="row wrap" style="margin-top:10px"><label style="flex:1;min-width:120px">Minutos por tempo<input id="icDur" type="number" min="1" max="90" value="${(m && m.dur) || 20}"></label><label style="flex:1;min-width:120px">Data<input id="icData" type="date" value="${esc((m && m.data) || '')}"></label><label style="flex:1;min-width:120px">Horário<input id="icHora" maxlength="8" placeholder="09:00" value="${esc((m && m.hora) || '')}"></label></div>`;
    h += `<div class="row wrap" style="margin-top:10px">${status === 'live' ? '<button class="btn-ghost" data-ica="pause">Pausar</button>'
      : status === 'intervalo' ? '<button class="btn-small" data-ica="play2">Iniciar 2º tempo</button>'
      : `<button class="btn-small" data-ica="play">${status === 'agendado' ? 'Iniciar jogo' : 'Continuar'}</button>`}
      ${m && m.events.length ? '<button class="btn-ghost" data-ica="desfazer">Desfazer último</button>' : ''}
      <button class="btn-danger" data-ica="fim">Encerrar jogo</button></div>
      <p class="muted">${icSetMod(node) ? 'Toque no jogador para marcar o ponto. O site fecha o set e o jogo sozinho.' : 'Toque na bola do jogador para marcar o gol (o site pergunta a assistência).'} Cartão amarelo/vermelho direto no nome. O apito toca sozinho no fim de cada tempo.</p>`;
  } else if (!j && status !== 'fim') h += '<p class="muted">O juiz controla o jogo. Esta tela atualiza sozinha.</p>';
  if (j && status === 'fim') {
    if (ga === gb && !icEhLiga(node) && !(m.pen === node.a || m.pen === node.b)) h += `<p class="muted">Empate. Quem venceu nos pênaltis?</p><div class="row wrap"><button class="btn-small" data-ica="pen" data-team="${node.a}">${esc(icNome(node.a))}</button><button class="btn-small" data-ica="pen" data-team="${node.b}">${esc(icNome(node.b))}</button></div>`;
    h += '<div class="row" style="margin-top:8px"><button class="btn-ghost" data-ica="reabrir">Reabrir jogo (corrigir)</button></div>';
  }
  h += '</div>';
  /* favorito pelas notas */
  const tits = id => ((icTeam(id) || {}).players || []).filter(p => p.tit !== false).map(p => p.pid || p.id);
  if (status !== 'fim') h += favCard(icNome(node.a), tits(node.a), icNome(node.b), tits(node.b)) + icPrevCard(node.a, node.b);
  if (m && status === 'fim') h += icRelatorio(m, node);
  /* elencos: titulares e banco, lado a lado */
  h += `<div class="ic-cols">${icColuna(node.a, m, j)}${icColuna(node.b, m, j)}</div>`;
  /* craques do jogo */
  const craques = icJogadoresDoJogo(m, node).map(p => ({ p, st: icStats(m, p.id) })).filter(x => x.st.g || x.st.a).sort((x, y) => (y.st.g * 2 + y.st.a) - (x.st.g * 2 + x.st.a));
  h += `<div class="card"><h3>Craques do jogo</h3>${craques.map(x => `<div class="row between"><span>${esc(x.p.nome)} <small class="muted">${esc(x.p.time)}</small></span><span class="ic-cr">${x.st.g ? IC.gol + x.st.g + ' ' : ''}${x.st.a ? IC.ass + x.st.a : ''}</span></div>`).join('') || '<p class="muted">Ainda sem gols ou assistências.</p>'}</div>`;
  /* lances (o juiz pode anular um gol) */
  const evs = (m ? m.events : []).slice().reverse();
  h += `<div class="card"><h3>Lances</h3>${evs.length ? evs.map(e => `<div class="ic-ev">${e.type === 'gol' ? IC.gol : e.type === 'am' ? IC.am : IC.ve}<span class="muted">${Math.floor(e.at / 60000)}'</span><span style="flex:1">${icEventoTxt(e, m)}</span>${j && e.type === 'gol' && status !== 'fim' ? `<button class="btn-ghost" data-ica="anular" data-e="${e.id}">${e.anulado ? 'Validar' : 'Anular'}</button>` : ''}</div>`).join('') : '<p class="muted">Nenhum lance ainda.</p>'}</div>`;
  if (m && status === 'fim') h += icBlocoNotas(m, node, j);
  /* votação: só quem está jogando, e nunca os alunos dos times que estão em campo */
  if (m && m.status !== 'agendado') h += icBlocoVoto(m, node);
  el.innerHTML = h;
  if (j && status === 'agendado') {
    $('icDur').onchange = () => { const mm = icGarante(node); mm.dur = Math.max(1, Math.min(90, parseInt($('icDur').value, 10) || 20)); save(); };
    el.querySelectorAll('[data-usanum]').forEach(sel => sel.onchange = () => { const t = icTeam(sel.dataset.usanum); if (t) { t.usaNum = sel.value === '1'; save(); } });
    $('icData').onchange = () => { const mm = icGarante(node); mm.data = $('icData').value; save(); };
    $('icHora').onchange = () => { const mm = icGarante(node); mm.hora = $('icHora').value.trim(); save(); };
  }
  const bn = $('icSalvaNotas');
  if (bn) bn.onclick = () => {
    const mm = icGarante(node); mm.notas = mm.notas || {};
    el.querySelectorAll('[data-nota]').forEach(inp => {
      const v = inp.value === '' ? null : Math.max(0, Math.min(10, Math.round(parseFloat(inp.value.replace(',', '.')) * 2) / 2));
      if (v == null || isNaN(v)) delete mm.notas[inp.dataset.nota]; else mm.notas[inp.dataset.nota] = v;
    });
    Object.keys(icNotaDraft).forEach(k => delete icNotaDraft[k]);
    save(); toast('Notas salvas.', 'ok');
  };
  const fv = $('icFormVoter');
  if (fv) fv.onsubmit = e => {
    e.preventDefault();
    const nomeV = $('icVNome').value.trim(); if (!nomeV) return;
    if (temOfensa(nomeV)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    localStorage.setItem('jr_ic_voter', JSON.stringify({ nome: nomeV, team: $('icVTeam').value }));
    renderInterclasse();
  };
}
function icBlocoNotas(m, node, j) {
  const jog = icJogadoresDoJogo(m, node), notas = m.notas || {};
  if (!j && !jog.some(p => notas[p.pid || p.id] != null && notaVisivel(p.pid || p.id))) return '';
  const lin = p => { const k = p.pid || p.id, v = notas[k];
    return j ? `<div class="row between"><span class="row" style="gap:8px">${icAv(p)}<span>${esc(p.nome)} <small class="muted">${esc(p.time)}</small></span></span><span class="row" style="gap:6px"><button type="button" class="btn-ghost qbtn" data-quest="${esc(k)}" data-qid="${p.id}" data-qnome="${esc(p.nome)}">Questionário</button><input class="nota-in" type="number" min="0" max="10" step="0.5" inputmode="decimal" data-nota="${esc(k)}" value="${icNotaDraft[k] != null ? esc(icNotaDraft[k]) : (v != null ? v : '')}" placeholder="0-10"></span></div>`
      : (v != null && notaVisivel(k) ? `<div class="row between"><span>${esc(p.nome)} <small class="muted">${esc(p.time)}</small></span><b>${nTxt(+v)}</b></div>` : ''); };
  return `<div class="card"><h3>Notas do jogo</h3>${j ? '<p class="muted">De 0 a 10, de 0,5 em 0,5. Fica no perfil do jogador (se ele deixar a nota pública).</p>' : ''}${jog.map(lin).join('')}${j ? '<button class="btn" type="button" id="icSalvaNotas" style="margin-top:10px">Salvar notas</button>' : ''}</div>`;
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
function icAddRegHtml(t) {
  const op = db.players.filter(p => icAceita(t, p) && !t.players.some(x => x.pid === p.id)).map(p => `<option value="${p.id}">${esc(dname(p))} (${esc(turmaTxt(p))})</option>`).join('');
  return op ? `<form class="row wrap icAddReg" data-id="${t.id}" style="margin-top:10px"><select name="pid" style="flex:2;min-width:160px"><option value="">Aluno cadastrado…</option>${op}</select><button class="btn-small" type="submit">Colocar no time</button></form>` : '<p class="muted">Nenhum aluno cadastrado com essa modalidade ainda.</p>';
}
function icViewTimes(el) {
  const j = icJuiz();
  let h = `<form id="icFormTime" class="card"><h3>Cadastrar time</h3><p class="muted">Sem PIN. Só quem cadastra o time (neste aparelho) pode editar depois.</p>
    <label>Nome do time<input id="icTNome" maxlength="30" required></label>
    <label>Turma<input id="icTTurma" maxlength="20" placeholder="ex.: 6º ano A"></label>
    <label>Modalidade<select id="icTMod"><option value="campo">Futebol de campo (11 titulares)</option><option value="quadra">Futsal de quadra (5 titulares)</option><option value="volei">Vôlei</option></select></label>
    <div class="row wrap" style="gap:8px"><label style="flex:1;min-width:140px">Quem joga<select id="icTGen"><option value="misto">Misto</option><option value="masc">Masculino</option><option value="fem">Feminino</option></select></label>
    <label style="flex:1;min-width:140px">Vôlei: em quadra<select id="icTVsz"><option value="6">6 jogadores</option><option value="2">Dupla (2)</option></select></label></div>
    <label>Técnico (professor)<input id="icTTec" maxlength="40" required></label>
    <button class="btn" type="submit">Cadastrar time</button></form>`;
  h += db.ic.teams.map(t => {
    const ed = icPodeEditar(t), jogoAt = icJogoAtivoDoTime(t.id);
    return `<div class="card"><div class="row between"><h3 style="margin:0">${esc(t.nome)}</h3>${ed ? `<button class="btn-danger" data-ica="delTime" data-id="${t.id}">Excluir</button>` : ''}</div>
      <p class="muted">${esc(t.turma || '')} · Técnico: ${esc(t.tecnico)} · ${t.players.length} aluno(s)</p>
      <p class="muted">${icModTxt(t)}${ed && (t.mod === 'campo' || t.mod === 'quadra') ? ` · <select data-icmod="${t.id}" style="width:auto;display:inline-block"><option value="campo" ${t.mod === 'quadra' ? '' : 'selected'}>Campo</option><option value="quadra" ${t.mod === 'quadra' ? 'selected' : ''}>Quadra</option></select>` : ''}</p>
      ${icInscHtml(t, ed)}
      <div class="stack">${t.players.map(p => {
        const s = jogoAt && icSuspensao(jogoAt, p.id);
        return `<div class="row between" style="gap:8px"><span class="row" style="gap:8px;${s ? 'opacity:.5;text-decoration:line-through' : ''}">${ed && !icBase(p).semFoto ? `<button class="photo-btn" data-ica="foto" data-id="${t.id}" data-p="${p.id}" aria-label="Foto">${icAv(p)}</button>` : icAv(p)}<span>${icRot(p, t)}${s ? ' <small>(' + (s.fora ? 'fora do jogo' : 'indisponível · volta em ' + icFmt(s.resta)) + ')</small>' : ''}${ed ? `<br><button type="button" class="link-btn" data-ica="semf" data-id="${t.id}" data-p="${p.id}">${icBase(p).semFoto ? 'Quero colocar foto' : 'Sem foto'}</button>` : ''}</span></span>${ed ? `<span class="row" style="gap:6px"><button class="btn-ghost" data-ica="conq" data-id="${t.id}" data-p="${p.id}" aria-label="Conquistas">${IC.trofeu}${icConquistas(p).filter(x => x.ok).length}</button><button class="btn-ghost" data-ica="tit" data-id="${t.id}" data-p="${p.id}">${p.tit === false ? 'Banco' : 'Titular'}</button><button class="btn-ghost" data-ica="delJog" data-id="${t.id}" data-p="${p.id}">✕</button></span>` : `<small class="muted">${p.tit === false ? 'Banco' : 'Titular'}</small>`}</div>`;
      }).join('') || '<p class="muted">Nenhum aluno ainda.</p>'}</div>
      ${ed && (t.mod === 'volei' || t.gen === 'fem') ? icAddRegHtml(t) : ''}
      ${ed ? `<form class="row wrap icFormJog" data-id="${t.id}" style="margin-top:10px"><input name="nome" maxlength="40" placeholder="Nome do aluno" required style="flex:2;min-width:140px"><input name="num" maxlength="2" inputmode="numeric" placeholder="Nº" style="flex:1;min-width:60px"><button class="btn-small" type="submit">Adicionar</button></form>` : ''}</div>`;
  }).join('') || '<div class="card"><p class="muted">Nenhum time cadastrado ainda.</p></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-icpart]').forEach(sel => sel.onchange = () => { const t = icTeam(sel.dataset.icpart); if (!t || !icPodeEditar(t)) return; t.part = sel.value; save(); });
  el.querySelectorAll('[data-icmod]').forEach(sel => sel.onchange = () => { const t = icTeam(sel.dataset.icmod); if (!t || !icPodeEditar(t)) return; t.mod = sel.value === 'quadra' ? 'quadra' : 'campo'; let n = 0; t.players.forEach(p => { if (p.tit !== false) { if (n >= icMax(t)) p.tit = false; else n++; } }); save(); });
  $('icFormTime').onsubmit = e => {
    e.preventDefault();
    const nome = $('icTNome').value.trim(), tec = $('icTTec').value.trim();
    if (!nome || !tec) return;
    if (temOfensa(nome) || temOfensa(tec)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    if (db.ic.teams.some(t => t.nome.toLowerCase() === nome.toLowerCase())) return toast('Já existe um time com esse nome.', 'bad');
    db.ic.teams.push({ id: novoId('t'), nome, turma: $('icTTurma').value.trim(), mod: ['quadra', 'volei'].includes($('icTMod').value) ? $('icTMod').value : 'campo', gen: $('icTGen').value, vsz: +$('icTVsz').value === 2 ? 2 : 6, tecnico: tec, device: device(), players: [] });
    save(); toast('Time cadastrado!');
    if (icTorList().length) toast('Atenção: já existe torneio; este time só entra num torneio novo.', 'bad');
  };
  el.querySelectorAll('.icAddReg').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const t = icTeam(f.dataset.id); if (!t || !icPodeEditar(t)) return;
    const p = db.players.find(x => x.id === f.pid.value); if (!p) return toast('Escolha um aluno.', 'bad');
    icPoeJogador(t, p); save(); toast(dname(p) + ' entrou no time.', 'ok');
  });
  el.querySelectorAll('.icFormJog').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const t = icTeam(f.dataset.id); if (!t || !icPodeEditar(t)) return;
    const nome = f.nome.value.trim(); if (!nome) return;
    if (temOfensa(nome)) return toast('Nome bloqueado: linguagem inadequada.', 'bad');
    if (t.players.length >= 25) return toast('Máximo de 25 alunos por time.', 'bad');
    if (t.players.length >= icElencoMax(t)) toast(`Atenção: para jogar a Interclasse o time pode ter no máximo ${icElencoMax(t)} jogadores.`, 'bad');
    t.players.push({ id: novoId('a'), nome, num: f.num.value.replace(/\D/g, '').slice(0, 2), tit: t.players.filter(x => x.tit !== false).length < icMax(t) });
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
async function icClick(e) {
  const tb = e.target.closest('[data-ictab]');
  if (tb) { icTab = tb.dataset.ictab; icSemAuto = false; renderInterclasse(); return; }
  const b = e.target.closest('[data-ica]'); if (!b) return;
  const a = b.dataset.ica, j = icJuiz();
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
    const torsT = icTorList().filter(x => x.chave && x.chave.seeds.includes(t.id)), naChave = torsT.length > 0;
    if (naChave && !j) return toast('Este time já está no chaveamento. Peça ao juiz.', 'bad');
    if (!confirm(naChave ? 'Excluir o time vai apagar o chaveamento e os jogos. Continuar?' : 'Excluir o time ' + t.nome + '?')) return;
    db.ic.teams = db.ic.teams.filter(x => x.id !== t.id);
    torsT.forEach(x => icApagaTorneioJogos(x.id));
    torsT.forEach(x => { x.chave = null; });
    save(); return;
  }
  if (a === 'tit') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; const p = t.players.find(x => x.id === b.dataset.p); if (p) { if (p.tit === false && t.players.filter(x => x.tit !== false).length >= icMax(t)) return toast(`${icModTxt(t)}: já tem ${icMax(t)} titulares. Mande um para o banco antes.`, 'bad'); p.tit = p.tit === false; save(); } return; }
  if (a === 'semf') {
    const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return;
    const p = t.players.find(x => x.id === b.dataset.p); if (!p) return;
    if (icBase(p).semFoto) { setSemFoto(icBase(p).id, false); icFotoAlvo = { t: t.id, p: p.id }; $('icFoto').click(); }
    else setSemFoto(icBase(p).id, true);
    return;
  }
  if (a === 'foto') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; icFotoAlvo = { t: t.id, p: b.dataset.p }; $('icFoto').click(); return; }
  if (a === 'trocaPerfil') {
    const pf = icPerfil(), mm = icMatch(icSel);
    if (pf && pf.team && mm && (pf.team === mm.a || pf.team === mm.b)) { const bl = icBloq(); bl[mm.id] = 1; localStorage.setItem('jr_ic_bloq', JSON.stringify(bl)); }
    localStorage.removeItem('jr_ic_voter'); renderInterclasse(); return;
  }
  if (a === 'conq') { const t = icTeam(b.dataset.id), p = t && t.players.find(x => x.id === b.dataset.p); if (p) icModalConquistas(t, p); return; }
  if (a === 'conf') {
    const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return;
    const ins = db.ic.insc; if (!ins || !ins.aberta) return toast('As inscrições não estão abertas.', 'bad');
    if (t.players.length < icMin(t)) return toast(`Arrume mais ${icMin(t) - t.players.length} jogador(es) para participar.`, 'bad');
    if (t.players.length > icElencoMax(t)) return toast(`Tire ${t.players.length - icElencoMax(t)} jogador(es): o limite é ${icElencoMax(t)}.`, 'bad');
    t.conf = ins.ed; save(); toast('Participação confirmada!', 'ok'); return;
  }
  if (a === 'desconf') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; t.conf = null; save(); return; }
  if (a === 'delJog') { const t = icTeam(b.dataset.id); if (!t || !icPodeEditar(t)) return; t.players = t.players.filter(p => p.id !== b.dataset.p); save(); return; }
  /* daqui pra baixo: só o juiz */
  if (!j) return toast('Só o juiz pode fazer isso. Entre como juiz na página do árbitro, com o PIN.', 'bad');
  if (a === 'inscAbre') { db.ic.insc = { ed: novoId('e'), aberta: true }; save(); toast('Inscrições abertas.', 'ok'); return; }
  if (a === 'inscFecha') { if (db.ic.insc) db.ic.insc.aberta = false; save(); return; }
  if (a === 'premDar') {
    if (!icJuiz()) return; const tor = icTor(b.dataset.tor), tp = $('premTipo') && $('premTipo').value, al = $('premAlvo') && $('premAlvo').value; if (!tor || !tp || !al) return toast('Escolha o prêmio e quem recebe.', 'bad');
    const [k, tid, pid] = al.split(':'), id = novoId('pr');
    if (Object.values(tor.premios || {}).some(x => x.tipo === tp && x.tid === tid && (x.pid || null) === (pid || null))) return toast('Essa pessoa já tem esse prêmio.', 'bad');
    tor.premios = { ...(tor.premios || {}), [id]: { id, tipo: tp, tid, pid: pid || null, nota: ($('premNota') ? $('premNota').value.trim().slice(0, 80) : '') } }; save(); toast('Prêmio entregue!', 'ok'); return;
  }
  if (a === 'premDel') { if (!icJuiz()) return; const tor = icTor(b.dataset.tor); if (!tor || !tor.premios) return; const n = { ...tor.premios }; delete n[b.dataset.id]; tor.premios = n; save(); return; }
  if (a === 'torSel') { icNovo = false; icTid = b.dataset.id; icSel = null; renderInterclasse(); return; }
  if (a === 'torNovo') { icNovo = true; renderInterclasse(); return; }
  if (a === 'gerar') {
    const mod = $('icNMod') ? $('icNMod').value : icNovoMod, gen = $('icNGen') ? $('icNGen').value : icNovoGen;
    const fake = { mod, gen };
    const ok = db.ic.teams.filter(t => icTimeEntra(t, fake) && icElegivel(t).ok).map(t => t.id);
    const fmt = $('icFormato') ? $('icFormato').value : 'mata';
    if (ok.length < 2) return toast(`Precisa de pelo menos 2 times prontos (mínimo ${ICMIN} jogadores cada).`, 'bad');
    if (fmt === 'grupos' && ok.length < 4) return toast('Grupos + mata-mata precisa de pelo menos 4 times.', 'bad');
    for (let i = ok.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [ok[i], ok[k]] = [ok[k], ok[i]]; }
    const tid = icTorList().length ? novoId('q') : 't0';
    const nome = ($('icNNome') && $('icNNome').value.trim()) || (MODNOME[mod] + ' ' + GENNOME[gen]);
    db.ic.torneios = { ...(db.ic.torneios || {}), [tid]: { id: tid, nome, mod, gen, chave: { formato: fmt, seeds: ok, terceiro: $('icTerc') ? $('icTerc').checked : true, custom: [] } } };
    if (db.ic.insc) db.ic.insc.aberta = false;
    icTid = tid; icNovo = false; icNovoNome = ''; icSel = null; save(); return;
  }
  if (a === 'refazer') {
    if (!confirm('Refazer o torneio apaga todos os jogos e votos dele. Continuar?')) return;
    const tid = icTidAtual(); icApagaTorneioJogos(tid);
    const t = { ...(db.ic.torneios || {}) }; delete t[tid]; db.ic.torneios = t; icTid = null; icSel = null; save(); return;
  }
  if (a === 'addJogo') {
    const x = $('icCA').value, y = $('icCB').value;
    if (!x || !y || x === y) return toast('Escolha dois times diferentes.', 'bad');
    const tor = icTor(icTidAtual()); tor.chave.custom = (tor.chave.custom || []).concat([{ id: 'c' + Date.now().toString(36), a: x, b: y }]); save(); return;
  }
  const ch = icChaveSel(), node = ch && icSel && ch.byId[icSel]; if (!node) return;
  const m = icGarante(node);
  if (a === 'play') { if (m.status !== 'agendado' && m.status !== 'paused') return; m.status = 'live'; m.t0 = Date.now(); m.half = m.half || 1; save(); return; }
  if (a === 'play2') { if (m.status !== 'intervalo') return; m.half = 2; m.base = icDur(m); m.status = 'live'; m.t0 = Date.now(); save(); return; }
  if (a === 'pause') { if (m.status !== 'live') return; m.base = icElapsed(m); m.status = 'paused'; m.t0 = null; save(); return; }
  if (a === 'fim') { if (!confirm('Encerrar este jogo?')) return; m.base = icElapsed(m); m.status = 'fim'; m.fimAt = Date.now(); m.t0 = null; save(); return; }
  if (a === 'reabrir') { m.status = 'paused'; m.pen = null; save(); return; }
  if (a === 'pen') { m.pen = b.dataset.team; save(); return; }
  if (a === 'desfazer') { m.events = m.events.slice(0, -1); save(); return; }
  if (a === 'anular') { const ev = m.events.find(x => x.id === b.dataset.e); if (ev) { ev.anulado = !ev.anulado; save(); } return; }
  if (a === 'gol') return icModalGol(node, b.dataset.t, b.dataset.p);
  if (a === 'car') return icModalCartao(node, b.dataset.t, b.dataset.p, b.dataset.c);
}
function icPontoSet(node, tid, pid) {          /* vôlei/ping-pong: ponto direto, sem assistência; fecha o jogo quando alguém faz 2 sets */
  const mm = icMatch(node.id) || icGarante(node);
  if (mm.status === 'fim') return;
  mm.events.push({ id: novoId('e'), type: 'gol', team: tid, player: pid, assist: null, at: icElapsed(mm), anulado: false });
  const r = icSets(mm, { a: node.a, b: node.b });
  if (r.done) { mm.base = icElapsed(mm); mm.status = 'fim'; mm.fimAt = mm.fimAt || Date.now(); mm.t0 = null; toast(`Fim de jogo! ${r.sets[0]} x ${r.sets[1]} em sets.`, 'ok'); }
  else if (r.cur[0] === 0 && r.cur[1] === 0 && r.hist.length) toast(`Fim do set ${r.hist.length}: ${r.hist[r.hist.length - 1].join(' x ')}`, 'ok');
  save();
}
function icModalGol(node, tid, pid) {
  if (icSetMod(node)) return icPontoSet(node, tid, pid);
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


/* ===================== v11: inscrição, tabela, agenda, previsão, histórico, relatório e questionário ===================== */
const ICMIN = 5;
const icElencoMax = t => !t ? 18 : t.mod === 'quadra' ? 10 : t.mod === 'volei' ? (+t.vsz === 2 ? 3 : 12) : t.mod === 'pingpong' ? 1 : 18;
const icMin = t => !t ? ICMIN : t.mod === 'volei' ? icMax(t) : t.mod === 'pingpong' ? 1 : ICMIN;
const dataBR = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] : ''; };
const icQuando = m => { const q = [dataBR(m && m.data), m && m.hora].filter(Boolean).join(' '); return q ? ' · ' + esc(q) : ''; };
function icElegivel(t) {
  const n = t.players.length, max = icElencoMax(t), ins = db.ic.insc;
  if (t.part === 'nunca') return { ok: false, motivo: 'marcou "Nunca"' };
  if (n < icMin(t)) return { ok: false, motivo: `faltam ${icMin(t) - n} jogador(es)` };
  if (n > max) return { ok: false, motivo: `${n - max} a mais que o limite (${max})` };
  if (t.part === 'sempre') return { ok: true, motivo: 'entra sempre' };
  if (ins && ins.aberta && t.conf === ins.ed) return { ok: true, motivo: 'confirmado' };
  return { ok: false, motivo: ins && ins.aberta ? 'ainda não confirmou' : 'aguardando as inscrições' };
}
function icApagaTorneioJogos(tid) {
  const meu = id => tid === 't0' ? !String(id).includes('_') : String(id).startsWith(tid + '_');
  db.ic.matches = db.ic.matches.filter(m => !meu(m.id));
  Object.keys(db.ic.votes || {}).forEach(k => { if (meu(k)) delete db.ic.votes[k]; });
}
function icChips() {
  const l = icTorList(), j = icJuiz(), at = icTidAtual();
  return `<div class="chips tor-chips">${l.map(t => `<button class="chip ${!icNovo && t.id === at ? 'on' : ''}" data-ica="torSel" data-id="${t.id}">${esc(icTorRot(t))}</button>`).join('')}${j ? `<button class="chip ${icNovo ? 'on' : ''}" data-ica="torNovo">+ Novo torneio</button>` : ''}</div>`;
}
function icPainelTorneio(el) {
  const j = icJuiz(), ins = db.ic.insc, ab = !!(ins && ins.aberta);
  const fake = { mod: icNovoMod, gen: icNovoGen };
  const times = db.ic.teams.filter(t => icTimeEntra(t, fake));
  const lin = times.map(t => {
    const e = icElegivel(t);
    return `<div class="row between" style="gap:8px;margin:6px 0"><span>${e.ok ? '✅' : '⚠️'} <b>${esc(t.nome)}</b> <small class="muted">${t.players.length} jogador(es)${t.gen === 'fem' ? ' · feminino' : ''}</small></span><small class="${e.ok ? 'neon' : 'muted'}">${esc(e.motivo)}</small></div>`;
  }).join('') || `<p class="muted">Nenhum time de ${esc(MODNOME[icNovoMod].toLowerCase())} ${esc(GENNOME[icNovoGen].toLowerCase())} ainda. Cadastre na aba Times.</p>`;
  const ok = times.filter(t => icElegivel(t).ok).length;
  let h = icChips();
  if (j) h += `<div class="card"><h3>Novo torneio</h3>
    <label>Nome (opcional)<input id="icNNome" maxlength="30" value="${esc(icNovoNome)}" placeholder="${esc(MODNOME[icNovoMod] + ' ' + GENNOME[icNovoGen])}"></label>
    <div class="row wrap" style="gap:8px"><label style="flex:1;min-width:140px">Modalidade<select id="icNMod">${Object.entries(MODNOME).map(([k, v]) => `<option value="${k}" ${icNovoMod === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label style="flex:1;min-width:140px">Quem joga<select id="icNGen">${Object.entries(GENNOME).map(([k, v]) => `<option value="${k}" ${icNovoGen === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div></div>`;
  h += `<div class="card"><h3>Times desse torneio</h3><p class="muted">${ab ? 'Inscrições abertas: capitães que marcaram "Às vezes" já podem confirmar na aba Times.' : `Times que marcaram "Sempre" e estão completos entram sozinhos.`}</p>${lin}<p class="muted">${ok} time(s) pronto(s) para jogar.</p></div>`;
  if (j) h += `<div class="card"><h3>Montar o torneio</h3>
    <label>Formato<select id="icFormato">${Object.entries(ICFMT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label class="row" style="gap:8px"><input type="checkbox" id="icTerc" checked style="width:auto"> Disputa de 3º lugar</label>
    <div class="row wrap" style="margin-top:10px"><button class="btn-ghost" data-ica="${ab ? 'inscFecha' : 'inscAbre'}">${ab ? 'Fechar inscrições' : 'Abrir inscrições'}</button>
    <button class="btn" data-ica="gerar">Começar o torneio (sorteio)</button></div></div>`;
  else h += '<p class="muted">O juiz abre as inscrições e começa o torneio. Quando começar, o site sorteia os times sozinho.</p>';
  if (j) { h += '<div class="bk-slot"></div>'; if (bkLista === null) bkCarrega(); }
  el.innerHTML = h; if (j) bkDesenha();
  if ($('icNMod')) {
    $('icNMod').onchange = () => { icNovoMod = $('icNMod').value; icNovoGen = icNovoMod === 'volei' || icNovoMod === 'pingpong' ? 'misto' : 'masc'; icNovoNome = ''; renderInterclasse(); };
    $('icNGen').onchange = () => { icNovoGen = $('icNGen').value; renderInterclasse(); };
    $('icNNome').oninput = () => { icNovoNome = $('icNNome').value; };
  }
}
function icInscHtml(t, ed) {
  const e = icElegivel(t), ins = db.ic.insc, ab = !!(ins && ins.aberta), part = t.part || 'as vezes', n = t.players.length, max = icElencoMax(t);
  const nomes = { sempre: 'Sempre', 'as vezes': 'Às vezes', nunca: 'Nunca' };
  const falta = n < icMin(t) ? `<p class="aviso-min">Você não consegue jogar a Interclasse ainda: arrume mais ${icMin(t) - n} jogador(es).</p>`
    : n > max ? `<p class="aviso-min">O time tem ${n - max} jogador(es) a mais: o limite é ${max}.</p>` : '';
  const conf = part === 'as vezes' && ab && ed ? (t.conf === ins.ed ? `<button class="btn-ghost" data-ica="desconf" data-id="${t.id}">Cancelar confirmação</button>` : `<button class="btn-small" data-ica="conf" data-id="${t.id}">Confirmar participação</button>`) : '';
  return `<div class="insc"><div class="row between wrap" style="gap:8px"><span class="muted">Jogar a Interclasse:</span>${ed ? `<select data-icpart="${t.id}" style="width:auto">${Object.entries(nomes).map(([k, v]) => `<option value="${k}" ${part === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : `<b>${nomes[part]}</b>`}</div>
    ${falta}<p class="muted">${e.ok ? '✅ Time pronto: ' : '⏳ '}${esc(e.motivo)}</p>${conf}</div>`;
}
function icTabelaHtml(tb) {
  const cab = '<tr><th>#</th><th>Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th></tr>';
  const lin = tb.rows.map((r, i) => `<tr class="${tb.passam && i < tb.passam ? 'cl' : ''}"><td>${i + 1}</td><td class="tn">${esc(icNome(r.id))}</td><td><b>${r.pts}</b></td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp}</td><td>${r.gc}</td><td>${r.sg}</td></tr>`).join('');
  return `<div class="card"><h3>${esc(tb.nome)}</h3><div class="tabx"><table class="tab-camp">${cab}${lin}</table></div><p class="muted">Vitória = 3 pontos, empate = 1, derrota = 0. Desempate: saldo de gols, depois gols feitos.${tb.passam ? ' Os 2 primeiros vão para a semifinal.' : ''}</p></div>`;
}
let simA = '', simB = '';
function icViewTabela(el) {
  const ch = icChave();
  let h = (icTorList().length > 1 ? icChips() : '') + (!ch || !ch.tabelas.length
    ? `<div class="card"><h3>Tabela</h3><p class="muted">${ch ? 'No mata-mata não existe tabela de pontos: veja o Torneio.' : 'A tabela aparece quando o torneio começar, nos formatos pontos corridos, grupos ou personalizado.'}</p></div>`
    : ch.tabelas.map(icTabelaHtml).join(''));
  const op = v => db.ic.teams.map(t => `<option value="${t.id}" ${v === t.id ? 'selected' : ''}>${esc(t.nome)}</option>`).join('');
  h += `<div class="card"><h3>Simulador de partidas</h3><p class="muted">Escolha dois times e veja a previsão.</p>
    <div class="row wrap"><select id="simA" style="flex:1"><option value="">Time 1</option>${op(simA)}</select><b>x</b><select id="simB" style="flex:1"><option value="">Time 2</option>${op(simB)}</select></div></div><div id="simOut"></div>`;
  el.innerHTML = h;
  const up = () => { simA = $('simA').value; simB = $('simB').value; $('simOut').innerHTML = simA && simB && simA !== simB ? icPrevCard(simA, simB) : ''; };
  $('simA').onchange = up; $('simB').onchange = up; up();
}
function icViewAgenda(el) {
  const ch = icTorList().length ? true : null;
  const nodes = icTorList().flatMap(x => { const c = icChave(x.id); return c ? Object.values(c.byId) : []; }).filter(n => n.a && n.b && !n.bye);
  const key = n => ((n.m && n.m.data) || '9999-99-99') + ' ' + ((n.m && n.m.hora) || '99:99');
  const vivos = nodes.filter(n => n.m && icEmJogo(n.m));
  const prox = nodes.filter(n => !n.m || n.m.status === 'agendado').sort((x, y) => key(x).localeCompare(key(y)));
  const fim = nodes.filter(n => n.m && n.m.status === 'fim').sort((x, y) => (y.m.fimAt || 0) - (x.m.fimAt || 0));
  const box = (t, l, vazio) => `<div class="card"><h3>${t}</h3>${l.length ? '<div class="stack">' + l.map(icCardJogo).join('') + '</div>' : `<p class="muted">${vazio}</p>`}</div>`;
  let h = '';
  if (vivos.length) h += box('Ao vivo agora', vivos, '');
  h += box('Próximos jogos da Interclasse', prox, ch ? 'Nenhum jogo marcado agora.' : 'O torneio ainda não começou.');
  const pel = (db.ic.agenda || []).slice().sort((x, y) => (x.quando || '').localeCompare(y.quando || ''));
  h += `<div class="card"><h3>Próximas peladas</h3>${pel.map(x => agItemHtml(x, false)).join('') || '<p class="muted">Nenhuma pelada marcada.</p>'}</div>`;
  h += box('Jogos encerrados (relatórios)', fim, 'Os relatórios aparecem quando um jogo termina.');
  el.innerHTML = h;
}

/* ---- Previsão (simulador): gols feitos/sofridos, jogos recentes e notas dos titulares ---- */
function prevCalc(hA, hB, notaA, notaB) {
  const todos = hA.concat(hB), base = Math.max(0.8, todos.length ? todos.reduce((s, x) => s + x.gf, 0) / todos.length : 1.5), K = 3;
  const forca = h => {
    let wf = K * base, wa = K * base, ws = K;
    h.forEach((x, i) => { const w = i >= h.length - 3 ? 2 : 1; wf += x.gf * w; wa += x.ga * w; ws += w; });
    return { atk: wf / ws, def: wa / ws };
  };
  const fa = forca(hA), fb = forca(hB);
  let la = fa.atk * fb.def / base, lb = fb.atk * fa.def / base;
  if (notaA != null && notaB != null && notaA > 0 && notaB > 0) { const f = Math.sqrt(Math.max(0.8, Math.min(1.25, notaA / notaB))); la *= f; lb /= f; }
  la = Math.max(0.2, la); lb = Math.max(0.2, lb);
  const pois = (l, k) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
  let pA = 0, pE = 0, pB = 0; const pl = [];
  for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) { const p = pois(la, a) * pois(lb, b); if (a > b) pA += p; else if (a === b) pE += p; else pB += p; pl.push([a, b, p]); }
  const t = pA + pE + pB; pl.sort((x, y) => y[2] - x[2]);
  return { pA: pA / t, pE: pE / t, pB: pB / t, placares: pl.slice(0, 3), nA: hA.length, nB: hB.length, poucos: Math.min(hA.length, hB.length) < 3 };
}
function prevHtml(nA, nB, r) {
  const pc = x => Math.round(x * 100);
  const lin = (n, v) => `<div class="fav-lin"><span>${esc(n)}</span><span></span><span>${pc(v)}%</span></div><div class="fav-bar"><i style="width:${pc(v)}%"></i></div>`;
  const fav = Math.abs(r.pA - r.pB) < 0.08 ? 'Jogo equilibrado' : `Favorito: <b>${esc(r.pA > r.pB ? nA : nB)}</b>`;
  return `<div class="card prev"><h3>Previsão do jogo</h3><p>${fav}</p>${lin(nA + ' vence', r.pA)}${lin('Empate', r.pE)}${lin(nB + ' vence', r.pB)}
    <p>Placares mais prováveis: ${r.placares.map(x => `<b>${x[0]} x ${x[1]}</b> (${pc(x[2])}%)`).join(' · ')}</p>
    <p class="muted">Previsão estatística (gols feitos e sofridos, jogos recentes e notas), não é garantia do resultado real.${r.poucos ? ' Poucos jogos até agora, então a previsão ainda é fraca.' : ''}</p></div>`;
}
function icHistTime(id) {
  return db.ic.matches.filter(m => m.status === 'fim' && (m.a === id || m.b === id)).sort((x, y) => (x.fimAt || 0) - (y.fimAt || 0)).map(m => {
    const [a, b] = icScore(m, { a: m.a, b: m.b });
    return m.a === id ? { gf: a, ga: b } : { gf: b, ga: a };
  });
}
function icPrevCard(idA, idB) {
  const tits = id => ((icTeam(id) || {}).players || []).filter(p => p.tit !== false).map(p => p.pid || p.id);
  const med = ks => mediaDe(ks.map(k => notaDe(k).media).filter(v => v != null));
  return prevHtml(icNome(idA), icNome(idB), prevCalc(icHistTime(idA), icHistTime(idB), med(tits(idA)), med(tits(idB))));
}
function pelHist(team) {
  return db.matches.filter(m => m.status === 'finished').map(m => { const sc = scoreOf(m); return team === 'A' ? { gf: sc.A, ga: sc.B } : { gf: sc.B, ga: sc.A }; });
}
function pelPrevCard() {
  const med = team => { const m = cur() || lastMatch(); return mediaDe((startersOf(m, team) || []).map(k => notaDe(k).media).filter(v => v != null)); };
  return prevHtml(teamOf('A'), teamOf('B'), prevCalc(pelHist('A'), pelHist('B'), med('A'), med('B')));
}

/* ---- Histórico de desempenho do jogador ---- */
function histJogador(pid) {
  const out = [];
  db.matches.forEach(m => {
    if (m.status !== 'finished' || !m.roster || !(m.roster.A.includes(pid) || m.roster.B.includes(pid))) return;
    const ms = matchStats(m, pid), sc = scoreOf(m), lado = m.roster.A.includes(pid) ? 'A' : 'B';
    out.push({ t: m.createdAt || 0, tipo: 'Pelada', rot: teamOf(lado) + ' ' + (lado === 'A' ? sc.A + ' x ' + sc.B : sc.B + ' x ' + sc.A), g: ms.gols, a: ms.ass, am: ms.am, ve: ms.ve, nota: tecRate(m, pid) != null ? tecRate(m, pid) / 10 : null });
  });
  db.ic.teams.forEach(t => t.players.forEach(x => {
    if (x.pid !== pid) return;
    db.ic.matches.forEach(m => {
      if (m.status !== 'fim' || (m.a !== t.id && m.b !== t.id)) return;
      const st = icStats(m, x.id), [ga, gb] = icScore(m, { a: m.a, b: m.b }), meu = m.a === t.id;
      out.push({ t: m.fimAt || 0, tipo: 'Interclasse', rot: t.nome + ' ' + (meu ? ga + ' x ' + gb : gb + ' x ' + ga), g: st.g, a: st.a, am: st.am, ve: st.ve, nota: m.notas && m.notas[pid] != null ? +m.notas[pid] : null });
    });
  }));
  return out.sort((x, y) => x.t - y.t);
}
/* ---- gráficos leves (SVG puro, sem biblioteca) ---- */
let gSeq = 0;
function gArea(vals, o) {                         /* linha com área, grade e pontos. o: {min,max,rot,fmt,h} */
  const n = vals.length; if (n < 2) return '';
  const W = 300, H = o.h || 110, pl = 26, pr = 10, pt = 14, pb = 18, id = 'ga' + (++gSeq);
  const mn = o.min != null ? o.min : 0, mx = Math.max(o.max != null ? o.max : 1, ...vals, mn + 1);
  const X = i => pl + i * (W - pl - pr) / (n - 1), Y = v => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn));
  const pts = vals.map((v, i) => [X(i), Y(v)]);
  const linha = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const area = `${pl},${H - pb} ${linha} ${X(n - 1).toFixed(1)},${H - pb}`;
  const grade = [0, .5, 1].map(k => { const v = mn + (mx - mn) * k, y = Y(v).toFixed(1); return `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".12"/><text x="${pl - 5}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="currentColor" fill-opacity=".55">${Number.isInteger(v) ? v : v.toFixed(1)}</text>`; }).join('');
  const fmt = o.fmt || (v => v);
  const ult = pts[n - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img" aria-label="${esc(o.rot || 'Gráfico')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--neon)" stop-opacity=".38"/><stop offset="1" stop-color="var(--neon)" stop-opacity="0"/></linearGradient></defs>${grade}
    <polygon points="${area}" fill="url(#${id})"/><polyline points="${linha}" fill="none" stroke="var(--neon)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === n - 1 ? 4.5 : 3}" fill="${i === n - 1 ? 'var(--neon)' : 'var(--card)'}" stroke="var(--neon)" stroke-width="2"/>`).join('')}
    <text x="${Math.min(ult[0], W - 14).toFixed(1)}" y="${Math.max(ult[1] - 8, 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--neon)">${esc(String(fmt(vals[n - 1])))}</text>
    <text x="${pl}" y="${H - 4}" font-size="9" fill="currentColor" fill-opacity=".55">1º jogo</text><text x="${W - pr}" y="${H - 4}" text-anchor="end" font-size="9" fill="currentColor" fill-opacity=".55">último</text></svg>`;
}
function gRosca(v, e, d) {                        /* vitórias / empates / derrotas */
  const t = v + e + d; if (!t) return '';
  const R = 34, C = 2 * Math.PI * R; let off = 0;
  const seg = (q, cor) => { if (!q) return ''; const len = C * q / t, r = `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${cor}" stroke-width="13" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 50 50)"/>`; off += len; return r; };
  return `<div class="rosca"><svg viewBox="0 0 100 100" role="img" aria-label="${v} vitórias, ${e} empates, ${d} derrotas"><circle cx="50" cy="50" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".1" stroke-width="13"/>${seg(v, 'var(--neon)')}${seg(e, 'var(--amber)')}${seg(d, 'var(--red)')}<text x="50" y="49" text-anchor="middle" font-size="19" font-weight="800" fill="currentColor">${Math.round(100 * v / t)}%</text><text x="50" y="62" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity=".6">vitórias</text></svg>
    <ul class="rosca-leg"><li><i style="background:var(--neon)"></i>${v} vitória${v === 1 ? '' : 's'}</li><li><i style="background:var(--amber)"></i>${e} empate${e === 1 ? '' : 's'}</li><li><i style="background:var(--red)"></i>${d} derrota${d === 1 ? '' : 's'}</li></ul></div>`;
}
function gBarras(vals, rot) {                     /* barras simples por jogo */
  const n = vals.length; if (!n || !vals.some(v => v > 0)) return '';
  const W = 300, H = 70, mx = Math.max(1, ...vals), bw = Math.min(26, (W - 20) / n - 4);
  return `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img" aria-label="${esc(rot)}">${vals.map((v, i) => { const h = Math.round((H - 22) * v / mx), x = 10 + i * ((W - 20) / n) + ((W - 20) / n - bw) / 2; return `<rect x="${x.toFixed(1)}" y="${H - 14 - h}" width="${bw.toFixed(1)}" height="${Math.max(h, 2)}" rx="3" fill="var(--neon)" fill-opacity="${v ? .85 : .25}"/><text x="${(x + bw / 2).toFixed(1)}" y="${H - 16 - h}" text-anchor="middle" font-size="9" fill="currentColor">${v || ''}</text>`; }).join('')}</svg>`;
}
function histHtml(pid, mostraNota, max) {
  const h = histJogador(pid);
  if (!h.length) return '<div class="card"><h3>Histórico</h3><p class="muted">Ainda sem partidas encerradas.</p></div>';
  const tot = h.reduce((s, x) => ({ g: s.g + x.g, a: s.a + x.a }), { g: 0, a: 0 });
  const ns = h.map(x => x.nota).filter(v => v != null);
  let spark = '';
  if (mostraNota && ns.length >= 2) {
    spark = `<h4>Nota nas últimas partidas</h4>${gArea(ns.slice(-12), { min: 0, max: 10, rot: 'Evolução da nota', fmt: v => nTxt(v) })}`;
  }
  const gg = gBarras(h.slice(-12).map(x => x.g + x.a), 'Gols e assistências por partida');
  if (gg) spark += `<h4>Gols + assistências por jogo</h4>${gg}`;
  const lin = h.slice(-(max || 5)).reverse().map(x => `<div class="row between hist-l"><span>${esc(x.tipo)} · ${esc(x.rot)}</span><span class="muted">${x.g}G ${x.a}A${x.am ? ' ' + x.am + '🟨' : ''}${x.ve ? ' ' + x.ve + '🟥' : ''}${mostraNota && x.nota != null ? ' · <b>' + nTxt(x.nota) + '</b>' : ''}</span></div>`).join('');
  return `<div class="card"><h3>Histórico</h3><p class="muted">${h.length} partida(s) · ${tot.g} gol(s) · ${tot.a} assistência(s)</p>${spark}${lin}</div>`;
}

/* ---- Relatório da partida ---- */
function icRelatorio(m, node) {
  const [ga, gb] = icScore(m, node), jog = icJogadoresDoJogo(m, node);
  const nm = id => { const p = jog.find(x => x.id === id); return p ? p.nome : '?'; };
  const gols = m.events.filter(e => e.type === 'gol' && !e.anulado).map(e => `<div class="row between"><span>${Math.floor(e.at / 60000)}' ${esc(nm(e.player))}${e.assist ? ' <small class="muted">(assist. ' + esc(nm(e.assist)) + ')</small>' : ''}</span><small class="muted">${esc(icNome(e.team))}</small></div>`).join('') || '<p class="muted">Sem gols.</p>';
  const cart = m.events.filter(e => e.type === 'am' || e.type === 've').map(e => `<div class="row between"><span>${e.type === 'am' ? '🟨' : '🟥'} ${Math.floor(e.at / 60000)}' ${esc(nm(e.player))}</span></div>`).join('');
  const votos = db.ic.votes[m.id] || {}, cont = {}; Object.values(votos).forEach(pid => { cont[pid] = (cont[pid] || 0) + 1; });
  const sc = jog.map(p => { const st = icStats(m, p.id), k = p.pid || p.id; return { p, v: (cont[p.id] || 0) * 3 + st.g * 2 + st.a + (m.notas && m.notas[k] != null && notaVisivel(k) ? m.notas[k] / 10 : 0) }; }).filter(x => x.v > 0).sort((x, y) => y.v - x.v)[0];
  const venc = icVencedor(node);
  return `<div class="card rel"><h3>Relatório da partida</h3>
    <div class="ic-placar"><div><small>${esc(icNome(node.a))}</small><b>${ga}</b></div><div><small>${venc ? 'Vencedor' : 'Empate'}</small><div class="neon"><b>${venc ? esc(icNome(venc)) : '—'}</b></div></div><div><small>${esc(icNome(node.b))}</small><b>${gb}</b></div></div>
    <h4>${icSetMod(node) ? 'Pontos' : 'Gols e assistências'}</h4>${gols}${cart ? '<h4>Cartões</h4>' + cart : ''}
    <h4>Craque da partida</h4><p>${sc ? `<b class="neon">${esc(sc.p.nome)}</b> <small class="muted">${esc(sc.p.time)}</small>` : '<span class="muted">Sem craque definido.</span>'}</p></div>`;
}
function pelRelatorios() {
  const fim = db.matches.filter(m => m.status === 'finished').reverse();
  if (!fim.length) return '<p class="muted">Os relatórios aparecem quando uma partida termina.</p>';
  return fim.map((m, i) => {
    const sc = scoreOf(m), gols = (m.events || []).filter(e => e.tipo === 'goal');
    const cart = (m.events || []).filter(e => e.tipo === 'yellow' || e.tipo === 'red');
    const pts = {}; gols.forEach(e => { pts[e.jog] = (pts[e.jog] || 0) + 2; if (e.ass) pts[e.ass] = (pts[e.ass] || 0) + 1; });
    const top = Object.entries(pts).sort((x, y) => y[1] - x[1])[0];
    const dt = m.info && m.info.date ? ' · ' + esc(String(m.info.date).replace('T', ' ')) : '';
    return `<details class="banco" ${i === 0 ? 'open' : ''}><summary>${esc(teamOf('A'))} ${sc.A} x ${sc.B} ${esc(teamOf('B'))}${dt}</summary>
      ${gols.map(e => `<div class="row between"><span>${e.min}' ${esc(nameOf(e.jog))}${e.ass ? ' <small class="muted">(assist. ' + esc(nameOf(e.ass)) + ')</small>' : ''}</span><small class="muted">${esc(teamOf(e.team))}</small></div>`).join('') || '<p class="muted">Sem gols.</p>'}
      ${cart.map(e => `<div>${e.tipo === 'yellow' ? '🟨' : '🟥'} ${e.min}' ${esc(nameOf(e.jog))}</div>`).join('')}
      <p><b>Craque:</b> ${top ? '<span class="neon">' + esc(nameOf(top[0])) + '</span>' : '<span class="muted">sem craque definido</span>'}</p></details>`;
  }).join('');
}

/* ---- Agenda das peladas (o árbitro marca; todo mundo vê) ---- */
function agItemHtml(x, ed) {
  const m = cur(), ao = m && m.status === 'live';
  return `<div class="row between" style="gap:8px;margin:6px 0"><span><b>${esc(teamOf('A'))} x ${esc(teamOf('B'))}</b><br><small class="muted">${esc(String(x.quando || '').replace('T', ' às '))}${x.local ? ' · ' + esc(x.local) : ''}</small></span>${ed ? `<button class="btn-danger" data-agdel="${x.id}">Apagar</button>` : (ao ? '<a class="btn-small" href="#/inicio">Ver ao vivo</a>' : '')}</div>`;
}
function renderAgArb() {
  const el = $('agList'); if (!el) return;
  const l = (db.ic.agenda || []).slice().sort((x, y) => (x.quando || '').localeCompare(y.quando || ''));
  el.innerHTML = l.map(x => agItemHtml(x, true)).join('') || '<p class="muted">Nenhuma pelada marcada.</p>';
}
function renderHomeExtras() {
  const ag = $('agendaHome'), rl = $('relHome'); if (!ag || !rl) return;
  if (estadoBanco !== 'ok') { ag.innerHTML = ''; rl.innerHTML = ''; return; }
  const l = (db.ic.agenda || []).slice().sort((x, y) => (x.quando || '').localeCompare(y.quando || '')).slice(0, 4);
  ag.innerHTML = `<h3>Próximas peladas</h3>${l.map(x => agItemHtml(x, false)).join('') || '<p class="muted">Nenhuma pelada marcada. O árbitro marca na aba Árbitro.</p>'}${pelPrevCard().replace('class="card prev"', 'class="prev"')}${avHtml()}`;
  rl.innerHTML = `<h3>Relatórios das partidas</h3>${pelRelatorios()}`;
}
document.addEventListener('click', e => {
  if (e.target && e.target.id === 'btnAgAdd') {
    const q = $('agQuando').value; if (!q) return toast('Escolha a data e o horário.', 'bad');
    db.ic.agenda = (db.ic.agenda || []).concat([{ id: novoId('g'), quando: q, local: $('agLocal').value.trim().slice(0, 40) }]);
    $('agQuando').value = ''; $('agLocal').value = ''; save(); toast('Pelada marcada na agenda.', 'ok');
  }
  const d = e.target.closest && e.target.closest('[data-agdel]');
  if (d) { db.ic.agenda = (db.ic.agenda || []).filter(x => x.id !== d.dataset.agdel); save(); }
});

/* ---- Questionário rápido: o site calcula a nota (todas as perguntas valem o mesmo; a nota sai em percentual) ---- */
const Q_LINHA = ['Correu e se dedicou o jogo todo?', 'Acertou bons passes?', 'Ajudou a marcar e recuperar a bola?', 'Criou chances ou finalizou bem?', 'Tomou boas decisões com a bola?', 'Dominou e conduziu bem a bola?', 'Ficou bem posicionado?', 'Ajudou os colegas do time?', 'Manteve a calma e respeitou todo mundo?', 'Jogou limpo (sem faltas desnecessárias)?', 'Manteve o nível o jogo inteiro?', 'Fez diferença no jogo?'];
const Q_GOL = ['Fez defesas importantes?', 'Saiu bem do gol quando precisou?', 'Foi seguro nas bolas altas?', 'Posicionou-se bem no gol?', 'Comandou e orientou a defesa?', 'Distribuiu bem a bola (mãos ou pés)?', 'Reagiu rápido nos chutes?', 'Foi firme nos lances de 1 contra 1?'];
const Q_COMUM = ['Correu e se dedicou o jogo todo?', 'Manteve a calma e respeitou todo mundo?', 'Jogou limpo (sem faltas desnecessárias)?', 'Ajudou os colegas do time?'];
function questSorteio(gk) {
  const pool = (gk ? Q_GOL.concat(Q_COMUM) : Q_LINHA).slice();
  for (let i = pool.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [pool[i], pool[k]] = [pool[k], pool[i]]; }
  return pool.slice(0, 6);
}
function questNota(resp, st) {
  const base = resp.length ? 10 * resp.reduce((a, b) => a + b, 0) / resp.length : 0;
  const bonus = Math.min(1, st.g * 0.3) + Math.min(0.6, st.a * 0.2) - st.am * 0.3 - st.ve * 1.5;
  return Math.max(0, Math.min(10, Math.round((base + bonus) * 2) / 2));
}
function questModal(nome, gk, st, onUse) {
  const qs = questSorteio(gk);
  const lin = qs.map((q, i) => `<div class="quest-q"><p>${i + 1}. ${esc(q)}</p><div class="row" style="gap:6px">${[['Foi bem', 1], ['Mais ou menos', 0.5], ['Foi mal', 0]].map(([l, v]) => `<label class="quest-op"><input type="radio" name="q${i}" value="${v}"><span>${l}</span></label>`).join('')}</div></div>`).join('');
  openModal(`<div class="quest"><h3>Questionário: ${esc(nome)}</h3><label class="row" style="gap:8px"><input type="checkbox" id="qGk" style="width:auto" ${gk ? 'checked' : ''}> É goleiro</label>${lin}
    <p class="muted">Gols, assistências e cartões do jogo entram no cálculo.</p><div id="qRes"></div>
    <div class="row wrap"><button class="btn" type="button" id="qCalc">Calcular nota</button><button class="btn-ghost" type="button" id="qX">Cancelar</button></div></div>`);
  $('qX').onclick = () => closeModal();
  $('qGk').onchange = () => questModal(nome, $('qGk').checked, st, onUse);
  $('qCalc').onclick = () => {
    const resp = qs.map((q, i) => { const r = document.querySelector(`input[name=q${i}]:checked`); return r ? +r.value : null; });
    if (resp.some(v => v == null)) return toast('Responda todas as perguntas.', 'bad');
    const n = questNota(resp, st);
    $('qRes').innerHTML = `<p>Nota calculada: <b class="neon" style="font-size:22px">${nTxt(n)}</b></p><button class="btn" type="button" id="qUse">Usar esta nota</button>`;
    $('qUse').onclick = () => { closeModal(); onUse(n); };
  };
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-quest]'); if (!b) return;
  const key = b.dataset.quest;
  if (b.dataset.qpel) {                                  /* pelada: nota do técnico (0 a 100) */
    const lf = lastFinished(); if (!lf) return;
    const p = findP(key), st = matchStats(lf, key);
    questModal(p ? dname(p) : 'Jogador', !!(p && p.pos === 'Goleiro'), { g: st.gols, a: st.ass, am: st.am, ve: st.ve }, n => { setTecRate(lf, key, Math.round(n * 10)); save(); drawRatings(b.dataset.qpel); });
    return;
  }
  const m = icMatch(icSel); if (!m) return;
  const st = icStats(m, b.dataset.qid), per = achaPessoa(key);
  questModal(b.dataset.qnome, !!(per && per.pos === 'Goleiro'), st, n => { icNotaDraft[key] = String(n); renderInterclasse(); });
});

/* ===================== v12: capitão (perfil, conquistas, elenco), jogos por modalidade, recompensas ===================== */
ACH.push({ id: 'timeok', nome: 'Time formado', desc: 'Seu time montou o elenco completo (recompensa de todos do time)', ic: 'trofeu', meta: 1, val: (a, p) => db.ic.teams.some(t => t.mod !== 'pingpong' && t.players.some(x => x.pid === p.id) && t.players.length >= icMin(t)) ? 1 : 0 });
ICACH_IDS.push('timeok');
function icStatsTime(t) {
  const r = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, g: 0, a: 0, am: 0, ve: 0, pts: 0, serie: [], res: [] };
  const ms = db.ic.matches.filter(m => m.status === 'fim' && (m.a === t.id || m.b === t.id)).sort((x, y) => (x.fimAt || 0) - (y.fimAt || 0));
  let acc = 0;
  ms.forEach(m => {
    const [a, b] = icScore(m, { a: m.a, b: m.b }), gf = m.a === t.id ? a : b, ga = m.a === t.id ? b : a;
    r.j++; r.gp += gf; r.gc += ga;
    const k = gf > ga ? 'v' : gf < ga ? 'd' : 'e'; r[k]++; r.res.push(k);
    acc += k === 'v' ? 3 : k === 'e' ? 1 : 0; r.serie.push(acc);
    (m.events || []).forEach(e => { if (e.team !== t.id || e.anulado) return; if (e.type === 'gol') { r.g++; if (e.assist) r.a++; } if (e.type === 'am') r.am++; if (e.type === 've') r.ve++; });
  });
  r.pts = acc; return r;
}
function capConquistas(t, st) {
  const l = [
    { nome: 'Capitão de turma', desc: 'Entrar no site como capitão ou professor', ok: true, ic: 'tec' },
    { nome: 'Time formado', desc: `Montar o elenco completo (mínimo ${t ? icMin(t) : 5} jogadores). Todo o time ganha também!`, ok: !!t && t.players.length >= icMin(t), ic: 'trofeu' },
    { nome: 'Elenco com foto', desc: 'Colocar a foto do elenco', ok: !!t && !!(t.photo || t.fotoV), ic: 'star' },
    { nome: 'Estreia do time', desc: 'Jogar a primeira partida', ok: st.j >= 1, ic: 'jog' },
    { nome: 'Primeira vitória', desc: 'Ganhar um jogo', ok: st.v >= 1, ic: 'trofeu' },
    { nome: 'Time vencedor', desc: 'Ganhar 5 jogos', ok: st.v >= 5, ic: 'trofeu' },
    { nome: 'Artilheiros', desc: 'O time marcar 10 gols no total', ok: st.gp >= 10, ic: 'gol' }
  ];
  return l;
}
let capTab = 'perfil';
function capTimes(rec) {
  const key = turmaKey(rec);
  return db.ic.teams.filter(t => t.turmaKey === key || (t.device && t.device === rec.device));
}
function capProgresso(st) {
  if (!st.j) return { txt: 'Sem jogos ainda', cls: 'muted' };
  const ult = st.res.slice(-3).map(k => k === 'v' ? 3 : k === 'e' ? 1 : 0), mu = ult.reduce((x, y) => x + y, 0) / ult.length, mg = st.pts / st.j;
  return mu >= mg + 0.3 ? { txt: 'Em alta 📈', cls: 'neon' } : mu <= mg - 0.3 ? { txt: 'Em baixa 📉', cls: 'muted' } : { txt: 'Estável ➡️', cls: 'muted' };
}
function capElencoHtml(t) {
  const st = icStatsTime(t), pr = capProgresso(st), foto = t.photo;
  let spark = '';
  if (st.serie.length >= 2) spark = `<h4>Pontos somados ao longo dos jogos</h4>${gArea(st.serie, { min: 0, max: 3, rot: 'Pontos ao longo dos jogos' })}`;
  spark += gRosca(st.v, st.e, st.d);
  const fotoBox = foto ? `<img class="elenco-foto" src="${foto}" alt="Foto do elenco ${esc(t.nome)}">` : `<div class="elenco-foto vazio">${t.semFoto ? 'Sem foto do elenco' : 'Ainda sem foto do elenco'}</div>`;
  return `<div class="card"><h3>${esc(t.nome)} <small class="muted">${esc(icModTxt(t))}</small></h3>${fotoBox}
    <div class="row wrap" style="gap:8px;margin:8px 0"><button class="btn-small" type="button" data-capfoto="${t.id}">${foto ? 'Trocar foto do elenco' : 'Colocar foto do elenco'}</button>${foto ? `<button class="btn-ghost" type="button" data-capfotox="${t.id}">Tirar foto</button>` : ''}${!foto && !t.semFoto ? `<button class="btn-ghost" type="button" data-capsem="${t.id}">Prefiro sem foto</button>` : ''}</div>
    <div class="counts cap-counts">
      <div class="count"><b>${st.j}</b><span>Jogos</span></div><div class="count"><b>${st.v}</b><span>Vitórias</span></div><div class="count"><b>${st.e}</b><span>Empates</span></div><div class="count"><b>${st.d}</b><span>Derrotas</span></div>
      <div class="count"><b>${st.g}</b><span>Gols</span></div><div class="count"><b>${st.a}</b><span>Assist.</span></div><div class="count"><b>${st.am}</b><span>Amarelos</span></div><div class="count"><b>${st.ve}</b><span>Vermelhos</span></div></div>
    <h4>Progresso do time: <span class="${pr.cls}">${pr.txt}</span></h4>${spark}
    <div class="res-pills">${st.res.map(k => `<i class="rp ${k}">${k === 'v' ? 'V' : k === 'e' ? 'E' : 'D'}</i>`).join('') || '<p class="muted">Os resultados aparecem aqui depois dos jogos.</p>'}</div>
    <h4>Elenco (${t.players.length})</h4><div>${t.players.map(p => `<span class="chip">${p.cap ? '<b class="neon">C</b> ' : ''}${esc(p.nome)}</span>`).join(' ') || '<p class="muted">Nenhum jogador ainda.</p>'}</div></div>`;
}
function renderCapPanel() {
  const box = $('capPanel'); if (!box) return;
  const r = me();
  if (!r || r.role !== 'tecnico') { box.innerHTML = ''; return; }
  const rec = r.rec, ts = capTimes(rec), papel = papelTec(rec);
  const tabs = [['perfil', 'Perfil'], ['conq', 'Conquistas'], ['elenco', 'Elenco']];
  let corpo = '';
  if (capTab === 'perfil') {
    const tot = ts.reduce((s, t) => s + t.players.length, 0);
    corpo = `<div class="card"><h3>${esc(rec.name)}</h3><p class="muted">${esc(papel)} da ${esc(turmaTxt(rec))}</p>
      <div class="counts cap-counts"><div class="count"><b>${ts.length}</b><span>Times</span></div><div class="count"><b>${tot}</b><span>Jogadores</span></div><div class="count"><b>${ts.reduce((s, t) => s + icStatsTime(t).v, 0)}</b><span>Vitórias</span></div><div class="count"><b>${ts.reduce((s, t) => s + icStatsTime(t).j, 0)}</b><span>Jogos</span></div></div>
      <a class="btn" href="#/interclasse" style="margin-top:10px">Ir para o Interclasse</a></div>`;
  } else if (capTab === 'conq') {
    corpo = (ts.length ? ts : [null]).map(t => { const st = t ? icStatsTime(t) : icStatsTime({ id: '-' }); const l = capConquistas(t, st); const pr = t ? icPremiosTodos().filter(a => a.tid === t.id && !a.pid).map(premLinha) : []; return (t ? `<div class="card"><h3>Troféus e medalhas · ${esc(t.nome)} · ${pr.length}</h3>${premHtml(pr)}</div>` : '') + `<div class="card"><h3>${t ? esc(t.nome) : 'Conquistas'} · ${l.filter(x => x.ok).length} de ${l.length}</h3>
      <div class="ach-grid">${l.map(x => `<div class="ach ${x.ok ? 'on' : 'lock'}"><span class="ach-ic">${x.ok ? icon(x.ic) : icon('lock')}</span><div><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small>${x.ok ? '<small class="neon">Desbloqueada</small>' : ''}</div></div>`).join('')}</div></div>`; }).join('');
  } else {
    corpo = ts.map(capElencoHtml).join('') || '<div class="card"><p class="muted">Você ainda não tem time. Cadastre um na aba Times do Interclasse.</p></div>';
  }
  box.innerHTML = `<div class="ptabs">${tabs.map(([k, l]) => `<button data-captab="${k}" class="${capTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${corpo}`;
}
document.addEventListener('click', async e => {
  const tb = e.target.closest && e.target.closest('[data-captab]');
  if (tb) { capTab = tb.dataset.captab; return renderCapPanel(); }
  const f = e.target.closest && e.target.closest('[data-capfoto]');
  if (f) { capFotoAlvo = f.dataset.capfoto; return $('capFotoIn').click(); }
  const x = e.target.closest && e.target.closest('[data-capfotox]');
  if (x) { tiraFoto(x.dataset.capfotox); toast('Foto do elenco removida.', 'ok'); renderCapPanel(); return; }
  const sm = e.target.closest && e.target.closest('[data-capsem]');
  if (sm) { const t = icTeam(sm.dataset.capsem); if (t) { t.semFoto = true; save(); renderCapPanel(); } }
});
let capFotoAlvo = null;
document.addEventListener('change', async e => {
  if (!e.target || e.target.id !== 'capFotoIn') return;
  const fl = e.target.files[0]; e.target.value = ''; if (!fl || !capFotoAlvo) return;
  const t = icTeam(capFotoAlvo); if (!t) return;
  const r = await photoEditor(fl); if (!r) return;
  delete t.semFoto; defineFoto(t.id, r); toast('Foto do elenco atualizada!', 'ok'); renderCapPanel();
});

/* ---- Jogos do jogador (por modalidade) ---- */
function meusJogosHtml(p) {
  const meus = db.ic.teams.filter(t => t.players.some(x => x.pid === p.id)).map(t => t.id);
  const nodes = icTorList().flatMap(tor => { const c = icChave(tor.id); return c ? Object.values(c.byId) : []; }).filter(n => n.a && n.b && !n.bye && (meus.includes(n.a) || meus.includes(n.b)));
  const key = n => ((n.m && n.m.data) || '9999-99-99') + ' ' + ((n.m && n.m.hora) || '99:99');
  const linha = n => { const [a, b] = icScore(n.m, n), st = !n.m || n.m.status === 'agendado' ? 'Agendado' + icQuando(n.m) : n.m.status === 'fim' ? 'Encerrado' : 'Ao vivo';
    return `<div class="row between" style="gap:8px;margin:6px 0"><span><b>${esc(icNome(n.a))}</b> x <b>${esc(icNome(n.b))}</b><br><small class="muted">${esc(icTorRot(n.tor))} · ${st}</small></span><b>${n.m && n.m.status !== 'agendado' ? a + ' x ' + b : ''}</b></div>`; };
  const vivos = nodes.filter(n => n.m && icEmJogo(n.m)), prox = nodes.filter(n => !n.m || n.m.status === 'agendado').sort((x, y) => key(x).localeCompare(key(y))), fim = nodes.filter(n => n.m && n.m.status === 'fim');
  const modTor = { campo: 'Futebol de campo', quadra: 'Futsal (quadra)', volei: 'Vôlei', pingpong: 'Ping-pong' };
  const tors = icTorList().filter(t => (p.mods || []).includes(modTor[t.mod]) && (t.gen === 'misto' || (t.gen === 'fem' ? p.sexo === 'F' : p.sexo !== 'F')));
  const box = (t, l, v) => `<div class="card"><h3>${t}</h3>${l.length ? l.map(linha).join('') : `<p class="muted">${v}</p>`}</div>`;
  return (vivos.length ? box('Ao vivo agora', vivos, '') : '') + box('Próximos jogos', prox, 'Nenhum jogo marcado para os seus times.') + box('Jogos encerrados', fim, 'Ainda não jogou.') +
    `<div class="card"><h3>Torneios para você</h3>${tors.map(t => `<span class="chip">${esc(icTorRot(t))}</span>`).join(' ') || '<p class="muted">Nenhum torneio das suas modalidades começou ainda.</p>'}<p class="muted" style="margin-top:8px">${p.sexo === 'F' ? 'Você vê os torneios femininos e mistos.' : 'Você vê os torneios masculinos e mistos.'}</p><a class="btn-small" href="#/interclasse">Abrir Interclasse</a></div>`;
}

/* ===================== v13: TROFÉUS, MEDALHAS E PRÊMIOS POR MODALIDADE ===================== */
/* Baseado no catálogo de troféus: colocações, prêmios da equipe, prêmios individuais e prêmios que o juiz entrega.
   O site dá sozinho o que dá para calcular (quando o torneio acaba). O resto o juiz entrega na aba Troféus. */
const medalhaSvg = (c1, c2, n) => SVG(`<path d="M7 2h4l1 6-3 1zM17 2h-4l-1 6 3 1z" fill="#ef4444"/><path d="M11 2h2l-.5 6h-1z" fill="#3b82f6"/><circle cx="12" cy="15" r="6.6" fill="${c1}" stroke="${c2}" stroke-width="1.6"/><circle cx="12" cy="15" r="4.4" fill="none" stroke="${c2}" stroke-width=".8" opacity=".7"/>${n ? `<text x="12" y="18" text-anchor="middle" font-size="7.6" font-weight="800" fill="${c2}">${n}</text>` : '<polygon points="12,11.6 13.1,13.9 15.6,14.2 13.8,15.9 14.3,18.4 12,17.2 9.7,18.4 10.2,15.9 8.4,14.2 10.9,13.9" fill="' + c2 + '"/>'}`);
IC.medOuro = medalhaSvg('#facc15', '#a16207', '1');
IC.medPrata = medalhaSvg('#e5e7eb', '#64748b', '2');
IC.medBronze = medalhaSvg('#fb923c', '#9a3412', '3');
IC.medPart = medalhaSvg('#7dd3fc', '#0369a1', '');
IC.medMerito = medalhaSvg('#a7f3d0', '#047857', '');
IC.placa = SVG('<rect x="3" y="5" width="18" height="14" rx="2" fill="#facc15" stroke="#a16207" stroke-width="1.4"/><rect x="6" y="8" width="12" height="2" fill="#a16207"/><rect x="6" y="12" width="8" height="2" fill="#a16207" opacity=".7"/>');

const PREM_AUTO = {
  campeao: { n: 'Campeão', d: 'Ganhar a final (ou terminar em 1º lugar na tabela de pontos)', ic: 'medOuro', cat: 'lug' },
  vice: { n: 'Vice-campeão', d: 'Ficar em 2º lugar', ic: 'medPrata', cat: 'lug' },
  terceiro: { n: '3º lugar', d: 'Ficar em 3º lugar', ic: 'medBronze', cat: 'lug' },
  finalista: { n: 'Finalista', d: 'Chegar à final do mata-mata', ic: 'star', cat: 'fase' },
  semi: { n: 'Semifinalista', d: 'Chegar às semifinais', ic: 'star', cat: 'fase' },
  quartas: { n: 'Quartas de final', d: 'Chegar às quartas de final', ic: 'star', cat: 'fase' },
  oitavas: { n: 'Oitavas de final', d: 'Chegar às oitavas de final', ic: 'star', cat: 'fase' },
  grupo: { n: 'Campeão de grupo', d: 'Terminar em 1º lugar no seu grupo', ic: 'star', cat: 'fase' },
  classif: { n: 'Classificado para a próxima fase', d: 'Passar da fase de grupos', ic: 'star', cat: 'fase' },
  part: { n: 'Medalha de participação', d: 'Jogar pelo menos 1 jogo do torneio. Participar não é o mesmo que ter colocação.', ic: 'medPart', cat: 'fase' },
  ataque: { n: 'Melhor ataque', d: 'Time que mais fez gols/pontos por jogo', ic: 'trofeu', cat: 'col' },
  defesa: { n: 'Defesa menos vazada', d: 'Time que menos sofreu gols/pontos por jogo', ic: 'tec', cat: 'col' },
  campanha: { n: 'Melhor campanha', d: 'Melhor aproveitamento de pontos do torneio', ic: 'trofeu', cat: 'col' },
  saldo: { n: 'Melhor saldo', d: 'Maior saldo de gols/pontos', ic: 'star', cat: 'col' },
  seq: { n: 'Maior sequência de vitórias', d: 'Pelo menos 3 vitórias seguidas, a maior do torneio', ic: 'star', cat: 'col' },
  invicto: { n: 'Equipe invicta', d: 'Jogar pelo menos 3 jogos sem perder nenhum', ic: 'star', cat: 'col' },
  fair: { n: 'Equipe Fair Play', d: 'Time com menos cartões por jogo (mínimo 3 times no torneio)', ic: 'arb', cat: 'col' },
  art: { n: 'Artilheiro(a)', d: 'Quem fez mais gols no torneio (nos esportes de set: maior pontuador)', ic: 'gol', cat: 'ind' },
  ass: { n: 'Melhor assistência', d: 'Quem deu mais assistências no torneio', ic: 'ass', cat: 'ind' },
  mvp: { n: 'MVP / Craque do torneio', d: 'Quem recebeu mais votos de craque nos jogos (mínimo 2 votos)', ic: 'star', cat: 'ind' },
  gk: { n: 'Melhor goleiro(a)', d: 'Goleiro com mais jogos sem sofrer gol', ic: 'tec', cat: 'ind' }
};
const PREM_MAN = {
  comum: [
    ['craquefinal', 'Craque da final', 'jog'], ['melhorfinal', 'Melhor jogador(a) da final', 'jog'], ['selecao', 'Seleção do campeonato', 'jog'],
    ['destaque', 'Atleta destaque', 'jog'], ['revelacao', 'Revelação', 'jog'], ['jovem', 'Melhor jogador(a) jovem', 'jog'], ['atletaano', 'Atleta do ano', 'jog'],
    ['superacao', 'Prêmio superação', 'jog'], ['dedicacao', 'Prêmio dedicação', 'jog'], ['lideranca', 'Prêmio liderança', 'jog'],
    ['espirito', 'Prêmio espírito esportivo', 'jog'], ['disciplinado', 'Atleta mais disciplinado(a)', 'jog'], ['escolar', 'Prêmio destaque escolar', 'jog'],
    ['merito', 'Medalha de mérito', 'jog'], ['melhoreq', 'Melhor equipe', 'time'], ['eqdestaque', 'Equipe destaque', 'time'], ['torcida', 'Torcida destaque', 'time'],
    ['campgeral', 'Campeão geral', 'time'],
    ['recorde', 'Recorde da competição', 'jog'], ['carreira', 'Homenagem por carreira', 'jog'], ['contribuicao', 'Homenagem por contribuição ao esporte', 'jog'],
    ['certificado', 'Certificado / diploma', 'jog'], ['insignia', 'Insígnia / distintivo', 'jog'], ['melhortreinador', 'Melhor treinador(a) (da equipe)', 'time'],
    ['comissao', 'Melhor comissão técnica', 'time'], ['itinerante', 'Troféu itinerante', 'time'], ['placacom', 'Placa comemorativa', 'time'], ['faixa', 'Faixa / banner de campeão', 'time'],
    ['campturno', 'Campeão de turno / returno', 'time'], ['campetapa', 'Campeão de etapa', 'time'], ['campcirc', 'Campeão de circuito', 'time'], ['acesso', 'Troféu de acesso', 'time'], ['supercopa', 'Supercopa', 'time']
  ],
  campo: [['zagueiro', 'Melhor zagueiro(a)', 'jog'], ['lateral', 'Melhor lateral', 'jog'], ['meia', 'Melhor meio-campista', 'jog'], ['atacante', 'Melhor atacante', 'jog'], ['defensor', 'Melhor defensor(a)', 'jog'], ['golbonito', 'Gol mais bonito', 'jog']],
  quadra: [['fixo', 'Melhor fixo(a)', 'jog'], ['ala', 'Melhor ala', 'jog'], ['pivo', 'Melhor pivô', 'jog'], ['defensor', 'Melhor defensor(a)', 'jog'], ['atacante', 'Melhor atacante', 'jog'], ['golbonito', 'Gol mais bonito', 'jog']],
  volei: [['levantador', 'Melhor levantador(a)', 'jog'], ['oposto', 'Melhor oposto(a)', 'jog'], ['ponteiro', 'Melhor ponteiro(a)', 'jog'], ['central', 'Melhor central', 'jog'], ['libero', 'Melhor líbero', 'jog'],
    ['atacante', 'Melhor atacante', 'jog'], ['sacador', 'Melhor sacador(a)', 'jog'], ['bloqueador', 'Melhor bloqueador(a)', 'jog'], ['defensor', 'Melhor defensor(a)', 'jog'], ['recepcao', 'Melhor recepção', 'jog'],
    ['melhordupla', 'Melhor dupla', 'time'], ['bloqueioeq', 'Melhor bloqueio (equipe)', 'time'], ['saqueeq', 'Melhor saque (equipe)', 'time'], ['defesaeq', 'Melhor defesa (equipe)', 'time'], ['recepcaoeq', 'Melhor recepção (equipe)', 'time']],
  pingpong: [['melhordupla', 'Melhor dupla', 'time'], ['atleta', 'Melhor atleta', 'jog'], ['evolucao', 'Maior evolução técnica', 'jog'], ['categoria', 'Destaque por categoria', 'jog']]
};
const PREM_MODS = ['campo', 'quadra', 'volei', 'pingpong'];
const PREM_ICMAN = id => ['placacom', 'comissao', 'carreira', 'contribuicao', 'melhortreinador'].includes(id) ? 'placa' : ['merito', 'escolar'].includes(id) ? 'medMerito' : ['eqdestaque', 'melhoreq', 'torcida', 'campgeral'].includes(id) ? 'trofeu' : ['golbonito'].includes(id) ? 'gol' : 'star';
function premManLista(mod) { return [...PREM_MAN.comum, ...(PREM_MAN[mod] || [])]; }
function premInfo(tipo, mod) {
  if (PREM_AUTO[tipo]) { const a = PREM_AUTO[tipo]; return { nome: mod && ['volei', 'pingpong'].includes(mod) && tipo === 'art' ? 'Maior pontuador(a)' : a.n, ic: a.ic, cat: a.cat }; }
  const x = premManLista(mod).find(q => q[0] === tipo) || Object.values(PREM_MAN).flat().find(q => q[0] === tipo);
  return x ? { nome: x[1], ic: PREM_ICMAN(tipo), cat: 'man', alvo: x[2] } : { nome: tipo, ic: 'star', cat: 'man', alvo: 'jog' };
}
function icTorDados(tid) {
  const ch = icChave(tid); if (!ch || !ch.tor || !ch.tor.chave) return null;
  const tor = ch.tor, seeds = tor.chave.seeds || [], pref = icPref(tid);
  const nodes = Object.values(ch.byId).filter(n => !n.bye && n.a && n.b && n.m && n.m.status === 'fim').sort((x, y) => (x.m.fimAt || 0) - (y.m.fimAt || 0));
  const T = {}; seeds.forEach(id => { T[id] = { id, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pf: 0, pc: 0, car: 0, seq: 0, maxSeq: 0, pts: 0 }; });
  const J = {}; seeds.forEach(id => ((icTeam(id) || {}).players || []).forEach(p => { J[p.id] = { p, tid: id, g: 0, a: 0, v: 0, clean: 0 }; }));
  nodes.forEach(n => {
    const m = n.m, sc = icScore(m, n), raw = id => (m.events || []).filter(e => e.type === 'gol' && !e.anulado && e.team === id).length;
    const lado = [[n.a, n.b, sc[0], sc[1]], [n.b, n.a, sc[1], sc[0]]];
    lado.forEach(([id, op, gf, ga]) => {
      const x = T[id]; if (!x) return;
      x.j++; x.gp += gf; x.gc += ga; x.pf += raw(id); x.pc += raw(op);
      if (gf > ga) { x.v++; x.pts += 3; x.seq++; x.maxSeq = Math.max(x.maxSeq, x.seq); } else { x.seq = 0; if (gf < ga) x.d++; else { x.e++; x.pts++; } }
      if (raw(op) === 0) ((icTeam(id) || {}).players || []).forEach(p => { const q = findP(p.pid); if (q && q.pos === 'Goleiro' && p.tit !== false && J[p.id]) J[p.id].clean++; });
    });
    (m.events || []).forEach(e => {
      if (e.type === 'gol' && !e.anulado) { if (J[e.player]) J[e.player].g++; if (e.assist && J[e.assist]) J[e.assist].a++; }
      if ((e.type === 'am' || e.type === 've') && T[e.team]) T[e.team].car += e.type === 've' ? 2 : 1;
    });
    Object.values(db.ic.votes[m.id] || {}).forEach(pid => { if (J[pid]) J[pid].v++; });
  });
  /* colocações */
  let lug = [null, null, null], fim = false;
  const fmt = tor.chave.formato || 'mata', fin = ch.rounds ? ch.rounds[ch.rounds.length - 1][0] : ch.byId[pref + 'fin'], ter = ch.byId[pref + 'ter'];
  if (fmt === 'mata' || fmt === 'grupos') {
    if (ch.campeao) { fim = true; lug = [ch.campeao, icPerdedor(fin), ter ? icVencedor(ter) : null]; }
  } else {
    const todos = Object.values(ch.byId).filter(n => !n.bye);
    const rows = ch.tabelas[0] ? ch.tabelas[0].rows : [];
    if (todos.length && todos.every(n => n.m && n.m.status === 'fim') && rows.length) { fim = true; lug = [rows[0].id, rows[1] && rows[1].id, rows[2] && rows[2].id]; }
  }
  return { ch, tor, tid, T, J, nodes, lug, fim, fmt, fin, seeds };
}
function icPremiosAuto(D) {
  const out = [], mod = D.tor.mod, setm = mod === 'volei' || mod === 'pingpong';
  const add = (tipo, tid, pid) => out.push({ k: 'a:' + D.tid + ':' + tipo + ':' + (pid || tid), tipo, tid, pid: pid || null, tor: D.tid, mod, auto: true });
  if (!D.fim) return out;
  const jogou = Object.values(D.T).filter(x => x.j > 0);
  if (D.lug[0]) add('campeao', D.lug[0]); if (D.lug[1]) add('vice', D.lug[1]); if (D.lug[2]) add('terceiro', D.lug[2]);
  jogou.forEach(x => add('part', x.id));
  if (D.ch.rounds) {                                           /* até onde cada time chegou no mata-mata */
    const rounds = D.ch.rounds, fase = { 1: 'finalista', 2: 'semi', 4: 'quartas', 8: 'oitavas' };
    Object.keys(D.T).forEach(id => {
      let ult = -1; rounds.forEach((row, r) => { if (row.some(n => !n.bye && (n.a === id || n.b === id))) ult = r; });
      if (ult < 0) return;
      const tipo = fase[rounds[ult].length];
      if (tipo && !D.lug.slice(0, 3).includes(id)) add(tipo, id);
      else if (tipo === 'finalista' && D.lug[1] === id) add('finalista', id);
    });
  }
  if (D.fmt === 'grupos') {
    D.ch.tabelas.filter(t => /^Grupo/.test(t.nome)).forEach(t => { if (t.rows[0]) add('grupo', t.rows[0].id); t.rows.slice(0, t.passam || 2).forEach(r => add('classif', r.id)); });
  }
  if (jogou.length >= 2) {
    const melhores = (f, maior, cond, max) => {
      const l = jogou.filter(cond || (() => true)); if (!l.length) return [];
      const alvo = (maior ? Math.max : Math.min)(...l.map(f)), w = l.filter(x => Math.abs(f(x) - alvo) < 1e-9);
      return w.length <= (max || 2) ? w : [];
    };
    melhores(x => x.pf / x.j, true, x => x.pf > 0).forEach(x => add('ataque', x.id));
    melhores(x => x.pc / x.j, false, x => x.j >= 2).forEach(x => add('defesa', x.id));
    melhores(x => x.pf - x.pc, true, x => x.pf - x.pc > 0).forEach(x => add('saldo', x.id));
    melhores(x => x.maxSeq, true, x => x.maxSeq >= 3).forEach(x => add('seq', x.id));
    jogou.filter(x => x.j >= 3 && x.d === 0).forEach(x => add('invicto', x.id));
    const camp = jogou.filter(x => x.j >= 2).sort((a, b) => b.pts / b.j - a.pts / a.j || (b.pf - b.pc) - (a.pf - a.pc) || b.pf - a.pf)[0];
    if (camp) add('campanha', camp.id);
    if (jogou.length >= 3) melhores(x => x.car / x.j, false, x => x.j >= 2, Math.ceil(jogou.length / 2)).forEach(x => add('fair', x.id));
  }
  const J = Object.values(D.J), top = (f, min, max) => { const l = J.filter(x => f(x) >= min); if (!l.length) return []; const m = Math.max(...l.map(f)), w = l.filter(x => f(x) === m); return w.length <= (max || 3) ? w : []; };
  top(x => x.g, 1).forEach(x => add('art', x.tid, x.p.id));
  if (!setm) { top(x => x.a, 1).forEach(x => add('ass', x.tid, x.p.id)); top(x => x.clean, 1).forEach(x => add('gk', x.tid, x.p.id)); }
  top(x => x.v, 2, 2).forEach(x => add('mvp', x.tid, x.p.id));
  return out;
}
function icPremiosTor(tid) {
  const tor = icTor(tid); if (!tor) return [];
  const D = icTorDados(tid), auto = D ? icPremiosAuto(D) : [];
  const man = Object.values(tor.premios || {}).map(x => ({ k: 'm:' + x.id, id: x.id, tipo: x.tipo, tid: x.tid, pid: x.pid || null, nota: x.nota || '', tor: tid, mod: tor.mod, auto: false }));
  return [...auto, ...man];
}
function icPremiosTodos() { return icTorList().flatMap(t => icPremiosTor(t.id)); }
/* ===================== DESENHOS DOS TROFÉUS (SVG nítido, sem imagem) ===================== */
const TIERS = {
  ouro: { l: '#fff4b0', m: '#facc15', d: '#b7791f', s: '#7a4f08', n: 'Ouro' },
  prata: { l: '#ffffff', m: '#cbd5e1', d: '#64748b', s: '#334155', n: 'Prata' },
  bronze: { l: '#ffd8b0', m: '#f08a3c', d: '#9a3412', s: '#6b2410', n: 'Bronze' },
  verde: { l: '#d1fae5', m: '#34d399', d: '#047857', s: '#064e3b', n: 'Mérito' },
  azul: { l: '#e0f2fe', m: '#38bdf8', d: '#0369a1', s: '#0c4a6e', n: 'Participação' }
};
function trofSprite() {
  if (document.getElementById('trofDefs')) return;
  const g = Object.entries(TIERS).map(([k, t]) => `<linearGradient id="gv-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.l}"/><stop offset=".45" stop-color="${t.m}"/><stop offset="1" stop-color="${t.d}"/></linearGradient>
    <linearGradient id="gh-${k}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.d}"/><stop offset=".28" stop-color="${t.m}"/><stop offset=".46" stop-color="${t.l}"/><stop offset=".72" stop-color="${t.m}"/><stop offset="1" stop-color="${t.d}"/></linearGradient>`).join('');
  const d = document.createElement('div');
  d.id = 'trofDefs'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<svg width="0" height="0" focusable="false"><defs>${g}<radialGradient id="g-vermelho" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fca5a5"/><stop offset=".6" stop-color="#dc2626"/><stop offset="1" stop-color="#7f1d1d"/></radialGradient></defs></svg>`;
  document.body.appendChild(d);
}
const starPts = (cx, cy, R, r, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return (cx + q * Math.cos(a)).toFixed(1) + ',' + (cy + q * Math.sin(a)).toFixed(1); }).join(' ');
function trofEmb(e, cx, cy, s, T) {                       /* desenho pequeno no centro de insígnias e escudos */
  const k = s / 20;
  if (e === 'check') return `<path d="M${cx - 9 * k} ${cy} l6 ${7 * k} l${12 * k} ${-14 * k}" fill="none" stroke="#fff" stroke-width="${5 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (e === 'crown') return `<path d="M${cx - 11 * k} ${cy + 7 * k} l-2 ${-14 * k} l${7 * k} ${6 * k} l${6 * k} ${-10 * k} l${6 * k} ${10 * k} l${7 * k} ${-6 * k} l-2 ${14 * k}z" fill="#fff" stroke="${T.s}" stroke-width="1.2"/>`;
  if (e === 'bola') return `<circle cx="${cx}" cy="${cy}" r="${11 * k}" fill="#fff" stroke="${T.s}" stroke-width="1.4"/><polygon points="${starPts(cx, cy, 5 * k, 3 * k, 5)}" fill="#111827"/><path d="M${cx - 11 * k} ${cy} l${5 * k} ${-1}M${cx + 11 * k} ${cy} l${-5 * k} ${-1}M${cx} ${cy - 11 * k} v${4 * k}M${cx} ${cy + 11 * k} v${-4 * k}" stroke="#111827" stroke-width="1.4"/>`;
  if (e === 'volei') return `<circle cx="${cx}" cy="${cy}" r="${11 * k}" fill="#fde047" stroke="${T.s}" stroke-width="1.4"/><path d="M${cx - 9 * k} ${cy - 6 * k} q${9 * k} ${3 * k} ${18 * k} ${-1}M${cx - 11 * k} ${cy + 2 * k} q${11 * k} ${-8 * k} ${22 * k} ${2 * k}M${cx - 4 * k} ${cy + 11 * k} q${2 * k} ${-12 * k} ${10 * k} ${-18 * k}" fill="none" stroke="#2563eb" stroke-width="1.6"/>`;
  if (e === 'raq') return `<circle cx="${cx - 2 * k}" cy="${cy - 2 * k}" r="${9 * k}" fill="url(#g-vermelho)" stroke="#450a0a" stroke-width="1.2"/><rect x="${cx + 2 * k}" y="${cy + 5 * k}" width="${4 * k}" height="${9 * k}" rx="1.5" transform="rotate(-40 ${cx + 4 * k} ${cy + 9 * k})" fill="#b45309" stroke="#78350f" stroke-width="1"/><circle cx="${cx + 10 * k}" cy="${cy - 9 * k}" r="${3 * k}" fill="#fff" stroke="#9ca3af" stroke-width=".8"/>`;
  return `<polygon points="${starPts(cx, cy, 12 * k, 5 * k, 5)}" fill="#fff" stroke="${T.s}" stroke-width="1.2" stroke-linejoin="round"/>`;
}
const trofBase = (T, V) => `<path d="M30 130h60v8H30z" fill="#0f172a" stroke="${T.s}" stroke-width="1.5"/><rect x="36" y="118" width="48" height="13" rx="2.5" fill="#1e293b" stroke="${T.s}" stroke-width="1.5"/><rect x="47" y="122" width="26" height="5" rx="1.5" fill="${V}"/>`;
const TROF_ARTE = {
  taca: (T, n, V, H) => `${trofBase(T, V)}<path d="M53 100h14v6l8 10H45l8-10z" fill="${H}" stroke="${T.s}" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="60" cy="97" rx="11" ry="4.5" fill="${H}" stroke="${T.s}" stroke-width="1.5"/>
    <path d="M29 30c-17-1-21 21-5 29 5 3 10 3 13 2M91 30c17-1 21 21 5 29-5 3-10 3-13 2" fill="none" stroke="${T.s}" stroke-width="9" stroke-linecap="round"/><path d="M29 30c-17-1-21 21-5 29 5 3 10 3 13 2M91 30c17-1 21 21 5 29-5 3-10 3-13 2" fill="none" stroke="${V}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M28 20h64c0 34-8 58-32 68-24-10-32-34-32-68z" fill="${H}" stroke="${T.s}" stroke-width="2.2" stroke-linejoin="round"/><ellipse cx="60" cy="20" rx="32" ry="7" fill="${T.l}" stroke="${T.s}" stroke-width="2"/><ellipse cx="60" cy="20.5" rx="27" ry="4.6" fill="${T.d}" opacity=".55"/>
    <path d="M38 32c0 22 5 38 15 50" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4.5" stroke-linecap="round"/><polygon points="${starPts(60, 52, 14, 6)}" fill="${T.l}" stroke="${T.s}" stroke-width="1.8" stroke-linejoin="round"/>`,
  copa: (T, n, V, H) => `${TROF_ARTE.taca(T, n, V, H)}<path d="M40 19c0-12 9-18 20-18s20 6 20 18z" fill="${H}" stroke="${T.s}" stroke-width="2"/><circle cx="60" cy="4" r="4" fill="${T.l}" stroke="${T.s}" stroke-width="1.6"/>`,
  medalha: (T, n, V, H, a) => `<path d="M34 4h22l10 46-18 8z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4"/><path d="M86 4H64L54 50l18 8z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.4"/><path d="M56 4h8l-2 44h-4z" fill="#f8fafc" opacity=".9"/>
    <rect x="50" y="46" width="20" height="10" rx="3" fill="${H}" stroke="${T.s}" stroke-width="1.6"/><circle cx="60" cy="92" r="40" fill="${T.s}"/><circle cx="60" cy="92" r="37" fill="${H}" stroke="${T.l}" stroke-width="1.5"/><circle cx="60" cy="92" r="29" fill="${V}" stroke="${T.s}" stroke-width="1.6"/><circle cx="60" cy="92" r="25" fill="none" stroke="${T.l}" stroke-width="1" stroke-dasharray="2 3"/>
    ${a ? `<text x="60" y="104" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="900" fill="${T.s}">${a}</text>` : `<polygon points="${starPts(60, 92, 17, 7, 5)}" fill="${T.l}" stroke="${T.s}" stroke-width="1.6" stroke-linejoin="round"/>`}<path d="M36 78c6-14 18-22 32-23" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3.5" stroke-linecap="round"/>`,
  chuteira: (T, n, V, H) => `${trofBase(T, V)}<path d="M14 98C12 72 16 48 24 28h24c1 14 8 24 22 28l28 9c11 3 16 12 16 24v9H14z" fill="${H}" stroke="${T.s}" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="36" cy="28" rx="12" ry="4.5" fill="#0f172a" stroke="${T.s}" stroke-width="1.8"/><path d="M12 98h106v9H12z" fill="#0f172a" stroke="${T.s}" stroke-width="1.6"/>
    <g fill="#0f172a" stroke="${T.s}" stroke-width="1">${[20, 42, 66, 90, 108].map(x => `<rect x="${x}" y="106" width="7" height="7" rx="1.5"/>`).join('')}</g><path d="M36 42l12 5M38 54l14 6M42 66l16 6M48 78l18 6" stroke="${T.s}" stroke-width="2.6" stroke-linecap="round"/><path d="M62 60c8 4 18 8 28 10" stroke="${T.s}" stroke-width="2" fill="none"/>
    <path d="M20 84c-1-14 0-30 4-44" stroke="#fff" stroke-opacity=".65" stroke-width="4" fill="none" stroke-linecap="round"/><polygon points="${starPts(98, 84, 8, 3.4, 5)}" fill="${T.l}" stroke="${T.s}" stroke-width="1.1"/>`,
  luva: (T, n, V, H) => `${trofBase(T, V)}<rect x="40" y="92" width="40" height="20" rx="4" fill="#0f172a" stroke="${T.s}" stroke-width="1.8"/><rect x="40" y="98" width="40" height="5" fill="${V}"/>
    <path d="M30 60c-9-6-16-1-12 8l10 20 10 8z" fill="${H}" stroke="${T.s}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M34 92V44a6.5 6.5 0 0 1 13 0v18V28a6.5 6.5 0 0 1 13 0v34V24a6.5 6.5 0 0 1 13 0v38V34a6.5 6.5 0 0 1 13 0v58z" fill="${H}" stroke="${T.s}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M40 46v22M53 32v28M66 28v30M79 40v26" stroke="${T.s}" stroke-width="1.4" stroke-opacity=".55" stroke-linecap="round"/><path d="M38 80c8 4 30 4 42 0" stroke="${T.s}" stroke-width="1.8" fill="none"/><path d="M38 40v22" stroke="#fff" stroke-opacity=".65" stroke-width="3.5" stroke-linecap="round"/>`,
  estrela: (T, n, V, H) => `${trofBase(T, V)}<path d="M54 100h12v6l8 10H46l8-10z" fill="${H}" stroke="${T.s}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="60" cy="52" r="46" fill="${T.m}" opacity=".16"/>
    <polygon points="${starPts(60, 54, 46, 20, 5)}" fill="${H}" stroke="${T.s}" stroke-width="2.4" stroke-linejoin="round"/><polygon points="${starPts(60, 54, 30, 13, 5)}" fill="${V}" stroke="${T.l}" stroke-width="1.2" stroke-linejoin="round" opacity=".9"/><path d="M42 30l8 20M60 12v16" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>`,
  escudo: (T, n, V, H, e) => `<path d="M60 8l42 12v42c0 32-20 52-42 66-22-14-42-34-42-66V20z" fill="${T.s}"/><path d="M60 13l37 10.5V62c0 28-17 46-37 59-20-13-37-31-37-59V23.5z" fill="${H}" stroke="${T.l}" stroke-width="1.6"/><path d="M60 26l25 7.5V62c0 19-11 32-25 42-14-10-25-23-25-42V33.5z" fill="${V}" stroke="${T.s}" stroke-width="1.8"/>${trofEmb(e || 'star', 60, 62, 26, T)}<path d="M30 30v34c0 14 5 25 12 34" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3.5" stroke-linecap="round"/>`,
  raio: (T, n, V, H) => `<circle cx="60" cy="68" r="52" fill="${T.s}"/><circle cx="60" cy="68" r="48" fill="${H}" stroke="${T.l}" stroke-width="1.6"/><circle cx="60" cy="68" r="39" fill="${V}" stroke="${T.s}" stroke-width="1.8"/><path d="M70 26L40 76h18l-8 38 34-54H64z" fill="#fff" stroke="${T.s}" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 56c4-14 14-24 28-28" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3.5" stroke-linecap="round"/>`,
  placa: (T, n, V, H) => `<path d="M40 112l-8 22h56l-8-22z" fill="#0f172a" stroke="${T.s}" stroke-width="1.5"/><rect x="12" y="22" width="96" height="86" rx="8" fill="${H}" stroke="${T.s}" stroke-width="2.4"/><rect x="21" y="31" width="78" height="68" rx="4" fill="#0f172a" stroke="${T.l}" stroke-width="1.4"/><polygon points="${starPts(60, 50, 13, 5.5, 5)}" fill="${V}" stroke="${T.l}" stroke-width="1" stroke-linejoin="round"/><rect x="34" y="70" width="52" height="5" rx="2.5" fill="${V}"/><rect x="42" y="82" width="36" height="4" rx="2" fill="${V}" opacity=".7"/>`,
  faixa: (T, n, V, H) => `<path d="M6 36h108l-12 28 12 28H6l12-28z" fill="${T.s}"/><path d="M10 40h100l-10.5 24L110 88H10l10.5-24z" fill="${H}" stroke="${T.l}" stroke-width="1.4"/><path d="M10 46h100M10 82h100" stroke="${T.s}" stroke-width="1.6" stroke-opacity=".5"/><polygon points="${starPts(60, 64, 17, 7, 5)}" fill="#fff" stroke="${T.s}" stroke-width="1.8" stroke-linejoin="round"/><polygon points="${starPts(30, 64, 7, 3, 5)}" fill="${T.l}" stroke="${T.s}" stroke-width="1"/><polygon points="${starPts(90, 64, 7, 3, 5)}" fill="${T.l}" stroke="${T.s}" stroke-width="1"/>`,
  certificado: (T, n, V, H) => `<rect x="12" y="20" width="96" height="76" rx="5" fill="#fffaf0" stroke="${T.s}" stroke-width="2.2"/><rect x="19" y="27" width="82" height="62" rx="3" fill="none" stroke="${T.m}" stroke-width="1.6"/><polygon points="${starPts(60, 44, 10, 4.5, 5)}" fill="${V}" stroke="${T.s}" stroke-width="1" stroke-linejoin="round"/><rect x="32" y="60" width="56" height="4" rx="2" fill="#94a3b8"/><rect x="40" y="70" width="40" height="3.5" rx="1.7" fill="#cbd5e1"/>
    <path d="M78 96l-6 30 10-6 10 6-6-30z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4"/><circle cx="82" cy="92" r="13" fill="${H}" stroke="${T.s}" stroke-width="1.8"/><polygon points="${starPts(82, 92, 7, 3, 5)}" fill="${T.l}" stroke="${T.s}" stroke-width="1"/>`,
  insignia: (T, n, V, H, e) => `<path d="M42 100l-8 30 14-7 8 12 6-33zM78 100l8 30-14-7-8 12-6-33z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.4" stroke-linejoin="round"/><polygon points="${starPts(60, 58, 54, 46, 18)}" fill="${T.s}"/><polygon points="${starPts(60, 58, 51, 44, 18)}" fill="${H}" stroke="${T.l}" stroke-width="1.2"/><circle cx="60" cy="58" r="36" fill="${V}" stroke="${T.s}" stroke-width="2"/><circle cx="60" cy="58" r="31" fill="none" stroke="${T.l}" stroke-width="1" stroke-dasharray="2.5 3"/>${trofEmb(e || 'star', 60, 58, 30, T)}<path d="M30 46c4-10 12-17 22-19" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3.5" stroke-linecap="round"/>`
};
TROF_ARTE.raquete = (T, n, V, H) => `<rect x="52" y="76" width="16" height="48" rx="5" fill="#b45309" stroke="#78350f" stroke-width="2"/><rect x="52" y="84" width="16" height="9" rx="3" fill="${V}"/><circle cx="60" cy="48" r="38" fill="${T.s}"/><circle cx="60" cy="48" r="35" fill="url(#g-vermelho)" stroke="${T.l}" stroke-width="1.6"/><path d="M36 30c6-9 16-14 28-14" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/><circle cx="98" cy="108" r="9" fill="#fff" stroke="#9ca3af" stroke-width="1.6"/>`;
function trofArt(art, tier, arg, cls) {
  trofSprite();
  const T = TIERS[tier] || TIERS.ouro, n = TIERS[tier] ? tier : 'ouro', f = TROF_ARTE[art] || TROF_ARTE.estrela;
  return `<svg viewBox="0 0 120 140" class="trof-art ${cls || ''}" role="img" aria-label="${esc(T.n)}" focusable="false">${f(T, n, `url(#gv-${n})`, `url(#gh-${n})`, arg)}</svg>`;
}
/* qual desenho cada prêmio usa: [desenho, cor, detalhe] */
const PREM_VIS = {
  campeao: ['taca', 'ouro'], vice: ['medalha', 'prata', '2'], terceiro: ['medalha', 'bronze', '3'], part: ['medalha', 'azul', ''],
  finalista: ['insignia', 'prata', 'star'], semi: ['insignia', 'bronze', 'star'], quartas: ['insignia', 'azul', 'star'], oitavas: ['insignia', 'azul', 'star'], grupo: ['insignia', 'ouro', 'star'], classif: ['insignia', 'verde', 'check'],
  ataque: ['raio', 'ouro'], defesa: ['escudo', 'prata', 'bola'], campanha: ['copa', 'ouro'], saldo: ['insignia', 'prata', 'bola'], seq: ['raio', 'bronze'], invicto: ['escudo', 'ouro', 'crown'], fair: ['escudo', 'verde', 'check'],
  art: ['chuteira', 'ouro'], ass: ['chuteira', 'prata'], mvp: ['estrela', 'ouro'], gk: ['luva', 'ouro'],
  craquefinal: ['estrela', 'ouro'], melhorfinal: ['estrela', 'ouro'], selecao: ['estrela', 'prata'], destaque: ['estrela', 'prata'], atletaano: ['taca', 'ouro'], revelacao: ['insignia', 'ouro', 'star'], jovem: ['insignia', 'prata', 'star'],
  superacao: ['medalha', 'verde', ''], dedicacao: ['medalha', 'verde', ''], lideranca: ['medalha', 'verde', ''], espirito: ['medalha', 'verde', ''], disciplinado: ['medalha', 'verde', ''], escolar: ['medalha', 'verde', ''], merito: ['medalha', 'verde', ''],
  melhoreq: ['taca', 'prata'], eqdestaque: ['taca', 'prata'], torcida: ['faixa', 'prata'], campgeral: ['copa', 'ouro'], golbonito: ['chuteira', 'prata'],
  comissao: ['placa', 'ouro'], itinerante: ['copa', 'prata'], placacom: ['placa', 'prata'], faixa: ['faixa', 'ouro'], certificado: ['certificado', 'azul'], insignia: ['insignia', 'ouro', 'star'], recorde: ['estrela', 'bronze'], carreira: ['placa', 'ouro'], contribuicao: ['placa', 'prata'],
  campturno: ['taca', 'ouro'], campetapa: ['taca', 'prata'], campcirc: ['copa', 'ouro'], acesso: ['taca', 'bronze'], supercopa: ['copa', 'ouro'], melhordupla: ['taca', 'prata'], melhortreinador: ['placa', 'ouro'],
  bloqueioeq: ['escudo', 'prata', 'volei'], saqueeq: ['escudo', 'prata', 'volei'], defesaeq: ['escudo', 'prata', 'volei'], recepcaoeq: ['escudo', 'prata', 'volei']
};
function premVis(tipo, mod) {
  const v = PREM_VIS[tipo], emb = mod === 'volei' ? 'volei' : mod === 'pingpong' ? 'raq' : 'bola';
  if (!v) return { art: 'insignia', tier: 'prata', arg: emb };                  /* posições (zagueiro, levantador...) */
  return { art: v[0], tier: v[1], arg: v[2] === 'bola' ? emb : v[2] };
}
const trofMini = (tipo, mod) => { const v = premVis(tipo, mod); return `<span class="mini-art">${trofArt(v.art, v.tier, v.arg)}</span>`; };
function trofCard(x, grande) {
  const v = premVis(x.tipo, x.mod), T = TIERS[v.tier] || TIERS.ouro;
  const como = x.auto === false ? 'Entregue pelo juiz' + (x.nota ? ': ' + x.nota : '') : (PREM_AUTO[x.tipo] ? PREM_AUTO[x.tipo].d : '');
  return `<div class="trof-card t-${v.tier}${grande ? ' grande' : ''}"><span class="trof-shine" aria-hidden="true"></span>${trofArt(v.art, v.tier, v.arg)}<b class="trof-nome">${esc(x.nome)}</b><span class="trof-tier">${esc(T.n)}</span>
    ${como ? `<small class="trof-como"><i>Como ganhou:</i> ${esc(como)}</small>` : ''}<small class="trof-quem">${x.jogNome ? esc(x.jogNome) + (x.timeNome ? ' · ' + esc(x.timeNome) : '') : esc(x.timeNome || '')}</small>${x.torNome ? `<small class="trof-tor">${esc(x.torNome)}</small>` : ''}</div>`;
}
const trofCatCard = (tipo, mod, nome, como, alvo) => { const v = premVis(tipo, mod); return `<div class="trof-cat">${trofArt(v.art, v.tier, v.arg)}<div><b>${esc(nome)}</b><small>${esc(como)}</small>${alvo ? `<small class="trof-alvo">${esc(alvo)}</small>` : ''}</div></div>`; };
function premLinha(a) {
  const inf = premInfo(a.tipo, a.mod), tor = icTor(a.tor), t = icTeam(a.tid), p = a.pid && t && t.players.find(x => x.id === a.pid);
  return { ...a, nome: inf.nome, ic: inf.ic, cat: inf.cat, torNome: tor ? icTorRot(tor) : '', timeNome: t ? t.nome : '', jogNome: p ? p.nome : '' };
}
/* troféus e medalhas de um jogador do Interclasse (jogador p do time t): os dele e os do time inteiro */
function icPremiosJog(p, t) { return icPremiosTodos().filter(a => (a.pid && a.pid === p.id) || (!a.pid && t && a.tid === t.id)).map(premLinha); }
function icPremiosPorPid(pid) {                                 /* pelo perfil do aluno (vale em todos os times dele) */
  const todos = icPremiosTodos(), out = [];
  db.ic.teams.forEach(t => t.players.filter(x => x.pid === pid).forEach(p => todos.forEach(a => { if ((a.pid && a.pid === p.id) || (!a.pid && a.tid === t.id)) out.push(premLinha(a)); })));
  return out;
}
const premHtml = l => l.length ? `<div class="trof-grid">${l.map(x => trofCard(x)).join('')}</div>` : '<p class="muted">Ainda não há troféus nem medalhas. Eles aparecem quando o torneio termina ou quando o juiz entrega um prêmio.</p>';
/* conquistas novas (vôlei e ping-pong contam PONTOS; todos contam vitórias do time) */
[['pt1', 'Primeiro ponto', 'Marcar seu 1º ponto', 1, 'pontos'], ['pt10', 'Pontuador', 'Marcar 10 pontos no total', 10, 'pontos'], ['pt50', 'Pontuador de ouro', 'Marcar 50 pontos no total', 50, 'pontos'], ['pt100', 'Máquina de pontos', 'Marcar 100 pontos no total', 100, 'pontos'], ['pj15', 'Jogo de gala', 'Marcar 15 pontos num só jogo', 15, 'maxP']]
  .forEach(([id, nome, desc, meta, campo]) => { ACH.push({ id, nome, desc, ic: id === 'pt100' ? 'trofeu' : 'star', meta, val: a => a[campo] || 0, soIc: true, mods: ['volei', 'pingpong'] }); ICACH_IDS.push(id); });
[['vit1', 'Primeira vitória do time', 'Seu time ganhar um jogo do Interclasse', 1], ['vit5', 'Time de vitórias', 'Seu time ganhar 5 jogos', 5], ['vit10', 'Time imbatível', 'Seu time ganhar 10 jogos', 10]]
  .forEach(([id, nome, desc, meta]) => { ACH.push({ id, nome, desc, ic: 'trofeu', meta, val: a => a.vit || 0, soIc: true }); ICACH_IDS.push(id); });
const ICBOLA = ['gol1', 'gols5', 'gols10', 'gols50', 'gols300', 'hat', 'poker', 'ass1', 'ass5', 'ass10', 'chuva'];

/* ---- aba Troféus ---- */
let premTipoSel = '', premAlvoSel = '';
function icViewTrofeus(el) {
  const j = icJuiz(), tid = icTidAtual(), tor = tid && icTor(tid);
  let h = icTorList().length > 1 ? icChips() : '';
  if (!tor) h += '<div class="card"><h3>Troféus</h3><p class="muted">Quando o torneio começar, aqui aparecem o pódio, os troféus e as medalhas.</p></div>';
  else {
    const D = icTorDados(tid), lista = icPremiosTor(tid).map(premLinha);
    const pod = [['campeao', 0], ['vice', 1], ['terceiro', 2]];
    h += `<div class="card"><h3>Pódio · ${esc(icTorRot(tor))}</h3>${D && D.fim ? `<div class="podio">${pod.map(([k, i]) => D.lug[i] ? `<div class="pod p${i + 1}">${trofArt(premVis(k, tor.mod).art, premVis(k, tor.mod).tier, premVis(k, tor.mod).arg, 'pod-art')}<b>${esc(icNome(D.lug[i]))}</b><small>${PREM_AUTO[k].n}</small></div>` : '').join('')}</div>` : '<p class="muted">O pódio aparece quando o torneio terminar (final disputada ou todos os jogos da tabela).</p>'}</div>`;
    const grupos = [['ind', 'Prêmios de atleta (automáticos)'], ['col', 'Prêmios de equipe (automáticos)'], ['lug', 'Colocações'], ['fase', 'Fases e participação'], ['man', 'Entregues pelo juiz']];
    grupos.forEach(([cat, tit]) => {
      const l = lista.filter(x => x.cat === cat); if (!l.length) return;
      if (cat === 'fase') { const part = l.filter(x => x.tipo === 'part').length, resto = l.filter(x => x.tipo !== 'part'); h += `<div class="card"><h3>${tit}</h3><p class="muted">${part} time(s) ganharam a medalha de participação.</p>${resto.map(x => `<div class="row between"><span>${icon(x.ic)} ${esc(x.nome)}</span><b>${esc(x.timeNome)}</b></div>`).join('')}</div>`; return; }
      h += `<div class="card"><h3>${tit}</h3>${l.map(x => `<div class="row between" style="gap:8px;margin:6px 0"><span>${trofMini(x.tipo, x.mod)} ${esc(x.nome)}</span><span style="text-align:right"><b>${esc(x.jogNome || x.timeNome)}</b>${x.jogNome ? ` <small class="muted">${esc(x.timeNome)}</small>` : ''}${j && x.cat === 'man' ? ` <button class="btn-ghost" data-ica="premDel" data-id="${esc(x.id)}" data-tor="${esc(tid)}" aria-label="Tirar prêmio">✕</button>` : ''}</span></div>`).join('')}</div>`;
    });
    if (j) {
      const mods = premManLista(tor.mod), tipo = mods.find(x => x[0] === premTipoSel) || mods[0], times = (tor.chave.seeds || []).map(icTeam).filter(Boolean);
      const opAlvo = tipo[2] === 'time' ? times.map(t => `<option value="t:${t.id}">${esc(t.nome)}</option>`).join('') : times.map(t => `<optgroup label="${esc(t.nome)}">${t.players.map(p => `<option value="p:${t.id}:${p.id}">${esc(p.nome)}</option>`).join('')}</optgroup>`).join('');
      h += `<div class="card"><h3>Dar um prêmio</h3><p class="muted">Prêmios que o site não calcula sozinho. O atleta ou o time ganha o troféu no perfil.</p>
        <label>Prêmio<select id="premTipo">${mods.map(x => `<option value="${x[0]}" ${x[0] === tipo[0] ? 'selected' : ''}>${esc(x[1])}${x[2] === 'time' ? ' (equipe)' : ''}</option>`).join('')}</select></label>
        <label>${tipo[2] === 'time' ? 'Equipe' : 'Atleta'}<select id="premAlvo">${opAlvo}</select></label>
        <label>Por que ganhou? <small class="muted">(opcional, aparece no cartão)</small><input id="premNota" maxlength="80" placeholder="Ex.: 12 defesas na fase final"></label>
        <button class="btn" data-ica="premDar" data-tor="${esc(tid)}">Entregar prêmio</button></div>`;
    }
  }
  /* catálogo completo */
  h += `<div class="card"><h3>Todos os troféus</h3><p class="muted">Veja o que dá para ganhar em cada modalidade e como.</p>${PREM_MODS.map(m => {
    const aut = Object.entries(PREM_AUTO).filter(([k]) => !(['volei', 'pingpong'].includes(m) && ['ass', 'gk'].includes(k)) && !(['volei', 'pingpong'].includes(m) && false));
    return `<details class="banco" ${tor && tor.mod === m ? 'open' : ''}><summary>${esc(MODNOME[m])}</summary>
      <h4>O site entrega sozinho</h4>${aut.map(([k, x]) => `${trofCatCard(k, m, premInfo(k, m).nome, x.d, 'O site entrega sozinho')}`).join('')}
      <h4>O juiz entrega</h4>${premManLista(m).map(x => trofCatCard(x[0], m, x[1], x[2] === 'time' ? 'Prêmio da equipe, entregue pelo juiz' : 'Prêmio de atleta, entregue pelo juiz')).join('')}
      <h4>Conquistas pessoais</h4>${ACH.filter(x => ICACH_IDS.includes(x.id) && !(['volei', 'pingpong'].includes(m) && ICBOLA.includes(x.id)) && !(x.mods && !x.mods.includes(m))).map(x => `<div class="cat-it"><span class="mini-ic">${icon(x.ic)}</span><div><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small></div></div>`).join('')}
    </details>`; }).join('')}</div>`;
  el.innerHTML = h;
  if ($('premTipo')) { $('premTipo').onchange = () => { premTipoSel = $('premTipo').value; renderInterclasse(); }; }
}

route();
