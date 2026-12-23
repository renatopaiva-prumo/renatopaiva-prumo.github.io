/* Prumo – módulo Efetivo: fotografa o cartão de ponto e mostra quem veio e quem faltou. */
window.PrumoEfetivo = (() => {
  let P, $, DIA, EQ = null, st = null, vindo = null, lendo = false, banner = null, frente = null;   // frente = {p, ym, t}: lado azul lido, esperando a foto do lado laranja
  const filtro = { s: 'Todos', f: '', b: '' };
  const p2 = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const hoje = () => iso(new Date());
  const data = (d) => new Date(d + 'T12:00');
  const SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const extenso = (d) => { const x = data(d); return `${SEM[x.getDay()]}, ${x.getDate()} de ${MES[x.getMonth()]}`; };
  const curto = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const FERIADOS = ['2026-12-25', '2027-01-01', '2027-03-26', '2027-04-21', '2027-05-01', '2027-09-07', '2027-10-12', '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25'];
  const util = (d) => { const w = data(d).getDay(); return w > 0 && w < 6 && !FERIADOS.includes(d); };
  const bonito = (t) => t.toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (Da|De|Do|Das|Dos|E) /g, (m) => m.toLowerCase());

  // ---------- registros (nesta fase, só neste celular; guarda código da pessoa, nunca o nome) ----------
  let R = { r: {}, c: {} };
  function carregar() { try { const x = JSON.parse(P.ler('prumo-efetivo') || 'null'); if (x && x.r) R = x; } catch (e) {} }
  function salvar() {
    const lim = iso(new Date(Date.now() - 120 * 864e5));
    for (const d in R.r) if (d < lim) delete R.r[d];
    try { localStorage.setItem('prumo-efetivo', JSON.stringify(R)); } catch (e) { P.aviso('Não consegui guardar neste celular'); return false; }
    filaMonta(); enviar(); return true;
  }

  // ---------- envio para o banco online (só código da pessoa e horários; a planilha da rede lê de lá) ----------
  const BANCO = 'https://jxxkkndacpwdjdyrszvp.supabase.co/rest/v1/registros', CHAVE = 'sb_publishable_dZnEp6M-sziDQDLkNWFulw_10cELOGX';
  let enviando = false;
  const lerJ = (k, v) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || v; } catch (e) { return v; } };
  const gravJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  function aparelho() { let a = localStorage.getItem('prumo-ef-aparelho'); if (!a) { a = 'cel-' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('prumo-ef-aparelho', a); } catch (e) {} } return a; }
  const quemNovo = (id) => (id[0] === 'r' && EQ ? EQ.find((p) => p.id === id) : null);
  const linha = (d, id, x) => { const n = quemNovo(id); return { ...linha0(d, id, x), nome: n ? n.nome : null, funcao: n ? n.funcao || null : null }; };   // todas as linhas com as mesmas colunas
  const linha0 = (d, id, x) => x ? { dia: d, pessoa: id, entrada: x.e || null, saida: x.s2 || null, situacao: x.st || (x.n && !x.e ? 'Conferir' : null), duvida: !!x.d, origem: x.o === 'mao' ? 'mao' : 'foto', aparelho: aparelho() }
    : { dia: d, pessoa: id, entrada: null, saida: null, situacao: 'Sem registro', duvida: false, origem: 'foto', aparelho: aparelho() };
  function filaMonta() {   // compara com o que já foi enviado e põe na fila só o que mudou
    const env = lerJ('prumo-ef-enviado', {}), fila = lerJ('prumo-ef-fila', {}), lim = iso(new Date(Date.now() - 40 * 864e5));
    const atual = {};
    for (const d in R.r) if (d >= lim) for (const id in R.r[d]) atual[d + '|' + id] = JSON.stringify(R.r[d][id]);
    for (const k in atual) if (env[k] !== atual[k]) fila[k] = atual[k];
    for (const k in env) if (!(k in atual) && k.slice(0, 10) >= lim) fila[k] = '';   // desfeito ("Não é ele")
    gravJ('prumo-ef-fila', fila);
  }
  const naFila = () => Object.keys(lerJ('prumo-ef-fila', {})).length;
  async function enviar() {
    if (enviando || !navigator.onLine) return; const fila = lerJ('prumo-ef-fila', {}), ks = Object.keys(fila).slice(0, 200); if (!ks.length) return;
    enviando = true;
    try {
      const corpo = ks.map((k) => { const [d, id] = k.split('|'); return linha(d, id, fila[k] ? JSON.parse(fila[k]) : null); });
      const r = await fetch(BANCO, { method: 'POST', headers: { apikey: CHAVE, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(corpo) });
      if (r.ok) {
        const env = lerJ('prumo-ef-enviado', {}), f2 = lerJ('prumo-ef-fila', {});
        for (const k of ks) { if (fila[k]) env[k] = fila[k]; else delete env[k]; if (f2[k] === fila[k]) delete f2[k]; }
        gravJ('prumo-ef-enviado', env); gravJ('prumo-ef-fila', f2);
      }
    } catch (e) {}
    enviando = false; if ($ && $('#efetivo') && $('#efetivo').classList.contains('on')) painel();
    if (naFila() && navigator.onLine) setTimeout(enviar, 60000);
  }
  const cartao = (d, id) => `${d.slice(0, 7)}-${+d.slice(8) < 16 ? 1 : 2}|${id}`;
  function situacao(id, d) {
    const x = (R.r[d] || {})[id];
    if (x && x.st) return { s: x.st, ...x };
    if (x && x.n && !x.e) return { s: 'Conferir', ...x };
    if (x && (x.e || x.s)) return { s: 'Presente', ...x };
    if (!util(d)) return { s: 'Sem expediente' };
    return { s: (R.c[cartao(d, id)] || '') >= d ? 'Falta' : 'Sem foto' };
  }
  const doDia = (d) => EQ.map((p) => ({ p, ...situacao(p.id, d) }));

  // ---------- senha do efetivo ----------
  const b64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  let COFRE = null;
  async function cofre() { if (!COFRE) COFRE = await fetch('efetivo.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }); return COFRE; }
  async function decifrar(k) {
    const buf = b64(COFRE.dados), t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
    EQ = JSON.parse(new TextDecoder().decode(t)).map((p) => ({ ...p, nome: bonito(p.nome), funcao: bonito(p.funcao), k: chaves(p.nome) }));
    for (const n of lerJ('prumo-ef-novos', [])) if (!EQ.some((p) => p.id === n.id)) EQ.push({ ...n, k: chaves(n.nome), novo: 1 });
  }
  const chaves = (nome) => P.norm(nome).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((x) => x.length > 2);

  // ---------- funcionário novo (lido da etiqueta: "000387 - Nome" e "FUNÇÃO/03 - MOD") ----------
  function daEtiqueta(txt) {
    let reg = null, nome = null, funcao = '';
    for (const l0 of txt.split('\n')) {
      const l = l0.replace(/[|]/g, ' ').trim();
      if (/CNPJ|LTDA|EMPREGADOR/i.test(l)) continue;
      const m = /(\d{4,7})\s*[-–—~]\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'. ]{5,70})/.exec(l);
      if (m && !reg) { reg = m[1]; nome = m[2].replace(/\s+/g, ' ').trim(); continue; }
      const f = /([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ. ]{2,40}?)\s*\/\s*\d+\s*-\s*(MOD|MOI)\b/i.exec(l);
      if (f && !funcao) funcao = f[1].trim();
    }
    if (!reg || !nome || chaves(nome).length < 2) return null;
    return { id: 'r' + reg.replace(/^0+/, '').padStart(4, '0'), reg, nome: bonito(nome), funcao: bonito(funcao || '') };
  }
  function oferecerNovo(nv, r) {
    const ja = EQ.find((p) => p.id === nv.id); if (ja) return registrar(ja, r);
    const e = P.esc;
    folha(`<div class="gro" style="font-weight:700;font-size:21px">Funcionário novo?</div><div style="font-size:14px;color:var(--sub);margin-top:4px">Este nome não está na lista. Confira o que o app leu na etiqueta (registro ${e(nv.reg)}):</div>
      <label style="margin-top:12px">Nome<input id="ef-nv-nome" value="${e(nv.nome)}" autocomplete="off"></label>
      <label style="margin-top:10px">Função<input id="ef-nv-fun" value="${e(nv.funcao)}" autocomplete="off"></label>
      <button class="btn terra" id="ef-nv-ok" style="margin-top:16px">Adicionar e registrar</button><button class="ef-txt" id="ef-nv-lista">É alguém da lista</button><button class="ef-txt" data-fechar>Fotografar de novo</button>`);
    $('#ef-nv-lista').onclick = () => { fecharFolha(); escolher(r); };
    $('#ef-nv-ok').onclick = () => {
      const nome = bonito($('#ef-nv-nome').value.trim()), funcao = bonito($('#ef-nv-fun').value.trim());
      if (chaves(nome).length < 2) { P.aviso('Confira o nome completo'); return; }
      const p = { id: nv.id, nome, funcao, k: chaves(nome), novo: 1 };
      const L = lerJ('prumo-ef-novos', []).filter((x) => x.id !== p.id); L.push({ id: p.id, nome, funcao }); gravJ('prumo-ef-novos', L);
      EQ.push(p); fecharFolha(); registrar(p, r);
    };
  }
  async function entrar(senha) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.trim().toLowerCase().replace(/\s+/g, '-')), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(COFRE.salt), iterations: COFRE.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
    await decifrar(k);
    P.guardar('prumo-ef-' + COFRE.salt, btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', k)))));
  }
  async function abrir() {
    if (EQ) return P.ir('efetivo');
    try { await cofre(); } catch (e) { return P.aviso('Sem internet para abrir o Efetivo'); }
    const g = P.ler('prumo-ef-' + COFRE.salt);
    if (g) try { await decifrar(await crypto.subtle.importKey('raw', b64(g), 'AES-GCM', true, ['decrypt'])); return P.ir('efetivo'); } catch (e) {}
    $('#ef-senha-in').value = ''; $('#ef-senha-erro').textContent = ''; P.ir('ef-senha'); setTimeout(() => $('#ef-senha-in').focus(), 100);
  }

  // ---------- telas ----------
  function painel() {
    const L = doDia(hoje()), n = (s) => L.filter((x) => x.s === s).length;
    $('#ef-data').textContent = 'Hoje, ' + extenso(hoje()).toLowerCase();
    $('#ef-nums').innerHTML = [['Presente', 'presentes', 'var(--verde)'], ['Falta', 'faltas', 'var(--verm)'], ['Sem foto', 'sem foto', 'var(--tinta)']].map(([s, t, c]) => `<button data-ef-s="${s}"><b style="color:${c}">${n(s)}</b><span>${t}</span></button>`).join('');
    const dd = new Date().getDate();
    const nf = naFila();
    $('#ef-dica').textContent = (nf ? `⏳ ${nf} registro${nf > 1 ? 's' : ''} esperando internet para ir à planilha. ` : '') + (dd >= 16 ? 'Na 2ª quinzena são duas fotos por cartão: primeiro o lado azul (com o nome), depois o lado laranja.' : dd === 1 ? 'Hoje fotografe também o cartão do mês passado: lado azul e depois o laranja.' : '');
  }
  const COR = { Presente: ['#E3F1E8', '#17633A'], Falta: ['#FBE4E1', '#9F1D13'], Justificado: ['#EFE6DA', '#5A4B41'], 'Sem foto': ['#FFF0D9', '#7A4300'], Conferir: ['#FFF0D9', '#7A4300'], 'Sem expediente': ['#EFE6DA', '#5A4B41'] };
  function lista() {
    const e = P.esc, L = doDia(DIA), b = P.norm(filtro.b.trim());
    $('#ef-dia').textContent = DIA === hoje() ? 'Hoje, ' + curto(DIA) : extenso(DIA).replace(/ de (.{3}).*/, ' de $1'); $('#ef-prox').disabled = DIA >= hoje();
    const funs = [...new Set(EQ.map((p) => p.funcao))].sort((x, y) => x.localeCompare(y, 'pt'));
    if ($('#ef-fun').options.length !== funs.length + 1) $('#ef-fun').innerHTML = '<option value="">Todas as funções</option>' + funs.map((f) => `<option>${e(f)}</option>`).join('');
    $('#ef-fun').value = filtro.f;
    const base = L.filter((x) => (!filtro.f || x.p.funcao === filtro.f) && (!b || P.norm(x.p.nome).includes(b)));
    const q = (s) => base.filter((x) => x.s === s).length;
    const chips = [['Todos', 'Todos', base.length], ['Presente', 'Presentes', q('Presente')], ['Falta', 'Faltas', q('Falta')], ['Sem foto', 'Sem foto', q('Sem foto')], ['Justificado', 'Justificados', q('Justificado')]];
    if (q('Conferir') || filtro.s === 'Conferir') chips.splice(1, 0, ['Conferir', 'Conferir', q('Conferir')]);
    $('#ef-chips').innerHTML = chips.map(([k, t, n]) => `<button data-ef-chip="${k}" aria-pressed="${filtro.s === k}">${t} ${n}</button>`).join('');
    const v = base.filter((x) => filtro.s === 'Todos' || x.s === filtro.s).sort((x, y) => x.p.nome.localeCompare(y.p.nome, 'pt'));
    $('#ef-itens').innerHTML = v.map((x) => {
      const h = x.s === 'Presente' ? (x.e ? (x.s2 ? `${x.e} às ${x.s2}` : `entrou ${x.e}`) : x.s2 ? `saiu ${x.s2}` : 'sem horário') : x.s === 'Conferir' ? 'anotação à mão' : '';
      return `<button class="ef-li" data-ef-p="${x.p.id}"><span><b>${e(x.p.nome)}</b><i>${e(x.p.funcao)}</i></span><span class="d"><em style="background:${COR[x.s][0]};color:${COR[x.s][1]}">${x.s}</em><i>${h}${x.d ? ' · conferir' : ''}</i></span></button>`;
    }).join('') || '<p style="padding:24px 16px;margin:0;text-align:center;font-size:15px;color:var(--sub)">Ninguém com esses filtros.</p>';
  }
  function folha(html) { $('#ef-folha .painel').innerHTML = html; $('#ef-folha').style.display = 'flex'; }
  function fecharFolha() { $('#ef-folha').style.display = 'none'; }
  function pessoa(id) {
    const p = EQ.find((x) => x.id === id), x = situacao(id, DIA), e = P.esc;
    const op = ['Presente', 'Falta', 'Justificado'];
    let sel = op.includes(x.s) ? x.s : '';
    folha(`<div class="gro" style="font-weight:700;font-size:21px;line-height:1.2">${e(p.nome)}</div><div style="font-size:14px;color:var(--sub);margin-top:4px">${e(p.funcao)} · ${extenso(DIA).toLowerCase()}</div>
      <div class="ef-op" role="group" aria-label="Situação">${op.map((o) => `<button data-o="${o}" aria-pressed="${o === sel}">${o}</button>`).join('')}</div>
      <div id="ef-hs" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px"><label>Entrada<input type="time" id="ef-e" value="${x.e || ''}"></label><label>Saída<input type="time" id="ef-s" value="${x.s2 || ''}"></label></div>
      <button class="btn terra" id="ef-gravar" style="margin-top:16px">Salvar</button><button class="ef-txt" data-fechar>Cancelar</button>`);
    const pinta = () => { $('#ef-folha').querySelectorAll('[data-o]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.o === sel)); $('#ef-hs').style.display = sel === 'Presente' ? 'grid' : 'none'; $('#ef-gravar').disabled = !sel; };
    $('#ef-folha').querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { sel = b.dataset.o; pinta(); }; }); pinta();
    $('#ef-gravar').onclick = () => {
      const pr = sel === 'Presente';
      (R.r[DIA] = R.r[DIA] || {})[id] = { st: sel, e: pr ? $('#ef-e').value || null : null, s2: pr ? $('#ef-s').value || null : null, o: 'mao' };
      if (salvar()) { fecharFolha(); lista(); P.aviso('Salvo'); }
    };
  }

  // ---------- câmera ----------
  async function ligar() {
    if (st) return;
    P.leitorTexto().catch(() => {});
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
      if (!$('#ef-foto').classList.contains('on')) { s.getTracks().forEach((t) => t.stop()); return; }
      st = s; $('#ef-video').srcObject = s;
      const c = s.getVideoTracks()[0].getCapabilities ? s.getVideoTracks()[0].getCapabilities() : {};
      $('#ef-luz').style.visibility = c.torch ? 'visible' : 'hidden';
    } catch (e) { $('#ef-cam-dica').textContent = 'Não consegui abrir a câmera. Toque no botão para tirar a foto.'; }
  }
  function desligar() { if (st) { st.getTracks().forEach((t) => t.stop()); st = null; } }
  function contagem() { const L = doDia(hoje()); $('#ef-cont').textContent = `${L.filter((x) => x.s !== 'Sem foto').length} de ${L.length}`; }
  function disparar() {
    if (lendo) return;
    if (!st) return $('#ef-arq').click();
    const v = $('#ef-video'); if (!v.videoWidth) return;
    const a = v.getBoundingClientRect(), f = $('#ef-mold').getBoundingClientRect(), k = Math.max(a.width / v.videoWidth, a.height / v.videoHeight);
    const ox = (v.videoWidth * k - a.width) / 2, oy = (v.videoHeight * k - a.height) / 2, m = f.width * .14;
    const x = Math.max(0, (f.left - a.left + ox - m) / k), y = Math.max(0, (f.top - a.top + oy - m) / k), w = Math.min(v.videoWidth - x, (f.width + 2 * m) / k), h = Math.min(v.videoHeight - y, (f.height + 2 * m) / k);
    ler(desenho(v, x, y, w, h));
  }
  function desenho(src, x, y, w, h) {
    const s = Math.min(1, 1700 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
  }

  // ---------- leitura ----------
  let leuTexto = false;
  const prazo = (pr, ms) => Promise.race([pr, new Promise((_, erro) => setTimeout(() => erro(new Error('demorou')), ms))]);
  const pausa = () => new Promise((r) => setTimeout(r, 40));
  function dist(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; let q = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let d = q[0]; q[0] = i; for (let j = 1; j <= b.length; j++) { const t = q[j]; q[j] = Math.min(q[j] + 1, q[j - 1] + 1, d + (a[i - 1] !== b[j - 1])); d = t; } } return q[b.length]; }
  function quem(txt) {
    const nota = (p) => { let m = 0; const tot = p.k.reduce((a, t) => a + t.length, 0);
      for (const l of txt.split('\n')) { const W = P.norm(l).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((x) => x.length > 2); let s = 0; for (const t of p.k) if (W.some((w) => dist(w, t) <= (t.length > 6 ? 2 : t.length > 3 ? 1 : 0))) s += t.length; m = Math.max(m, s / tot); }
      return m; };
    const N = EQ.map((p) => ({ p, n: nota(p) })).sort((a, b) => b.n - a.n || b.p.k.length - a.p.k.length);
    return N[0] && N[0].n >= .72 && (N[0].n - (N[1] ? N[1].n : 0) >= .12) ? N[0].p : null;
  }
  const mesDe = (txt) => { const m = /\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\s*[-/.]\s*(\d{2})\b/.exec(P.norm(txt)); return m ? `20${m[2]}-${p2(['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'].indexOf(m[1]) + 1)}` : null; };
  function interpretar(T, lado, ym) {
    const h = hoje(), atual = h.slice(0, 7), ant = iso(new Date(+h.slice(0, 4), +h.slice(5, 7) - 2, 15)).slice(0, 7);
    // o cartão é do mês atual ou do anterior; sem mês legível, decide pelos dias já batidos
    if (ym !== atual && ym !== ant) { const ult = Math.max(0, ...T.filter((l) => l.cel.some((c) => c.hora)).map((l) => l.dia)); ym = ult > +h.slice(8) || (lado === 2 && +h.slice(8) < 16) ? ant : atual; }
    const dias = {}; let ultimo = '';
    for (const l of T) {
      const d = `${ym}-${p2(l.dia)}`; if (isNaN(data(d)) || data(d).getDate() !== l.dia || d > h) continue;
      const E = l.cel.filter((c) => c.hora && c.c % 2 === 0), S = l.cel.filter((c) => c.hora && c.c % 2 === 1), e = E[0], s = S[S.length - 1];
      if (!util(d) && (l.mao || ![...E, ...S].some((c) => c.certa))) continue;
      const o = {};
      if (e) { o.e = e.hora; if (!e.certa || e.hora < '04:00' || e.hora > '14:00') o.d = 1; }
      if (s) { o.s2 = s.hora; if (!s.certa || (e && s.hora <= e.hora)) o.d = 1; }
      if (!e && s) o.d = 1;
      if (!e && !s && l.mao) o.n = 1;
      if (!e && !s && !l.mao && l.cel.length) { o.n = 1; }
      if (o.e || o.s2 || o.n) { dias[d] = o; ultimo = d; }
    }
    return { ym, lado, dias, ultimo };
  }
  async function ler(cv) {
    lendo = true; $('#ef-banner').style.display = 'none'; $('#ef-lendo').classList.add('on'); $('#ef-lendo-t').textContent = 'Procurando o cartão…'; await pausa();
    try {
      let g, im, W, H;
      for (const giro of [0, 180]) {
        const c = giro ? virar(cv) : cv; W = c.width; H = c.height; im = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
        g = PrumoPonto.acha(im, W, H); if (g && g.q.ql >= .7) break; g = null;
      }
      if (!g) throw { m: 'Não achei a tabela do cartão. Enquadre o cartão inteiro, sem reflexo.' };
      $('#ef-lendo-t').textContent = 'Lendo as batidas…'; await pausa();
      const T = PrumoPonto.tabela(im, W, H, g);
      if (!T.some((l) => l.cel.some((c) => c.hora))) throw { m: `Achei o lado ${g.lado === 2 ? 'laranja' : 'azul'}, mas não consegui ler as batidas. Chegue mais perto, sem reflexo, e tente de novo.` };
      if (g.lado === 2) {   // o lado laranja não tem nome: vale o lado azul fotografado logo antes
        const f = frente && Date.now() - frente.t < 10 * 60e3 ? frente : null; frente = null;
        const r2 = interpretar(T, 2, f ? f.ym : null);
        if (f) registrar(f.p, r2); else escolher(r2, 'Este é o lado laranja, que não tem nome. Fotografe primeiro o lado azul ou escolha a pessoa:');
      } else {
      $('#ef-lendo-t').textContent = 'Lendo o nome…'; await pausa();
      let txt = '';
      try {
        const w = await prazo(P.leitorTexto(), leuTexto ? 15000 : 25000), et = PrumoPonto.etiqueta(im, W, H, g), c = document.createElement('canvas'); c.width = et.w; c.height = et.h; c.getContext('2d').putImageData(new ImageData(et.px, et.w, et.h), 0, 0);
        txt = await prazo(P.lerTexto(w, c), 20000); leuTexto = true;
      } catch (e) {}
      const r = interpretar(T, g.lado, mesDe(txt)), p = quem(txt);
      const nv = p ? null : daEtiqueta(txt);
      if (p) registrar(p, r); else if (nv) oferecerNovo(nv, r); else escolher(r);
      }
    } catch (e) { P.aviso(e && e.m ? 'Não achei o cartão. Tente de novo.' : 'Não consegui ler esta foto'); if (e && e.m) $('#ef-cam-dica').textContent = e.m; else console.error(e); }
    lendo = false; $('#ef-lendo').classList.remove('on'); moldura();
  }
  function moldura() {   // borda azul = fotografar o lado azul (com o nome); laranja = agora o verso
    if (frente && Date.now() - frente.t > 10 * 60e3) frente = null;
    const m = $('#ef-mold'); if (!m) return;
    m.style.borderColor = frente ? '#F07C2A' : '#2E86DE'; m.style.borderWidth = '5px';
  }
  function virar(c) { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; const g = n.getContext('2d', { willReadFrequently: true }); g.translate(c.width, c.height); g.rotate(Math.PI); g.drawImage(c, 0, 0); return n; }
  function registrar(p, r) {
    const antes = JSON.stringify(R), h = hoje(), ck = `${r.ym}-${r.lado}|${p.id}`;
    for (const d in r.dias) {
      const n = r.dias[d], D = R.r[d] = R.r[d] || {}, v = D[p.id];
      if (v && v.o === 'mao') continue;                       // o que foi corrigido à mão não muda
      if (v && !v.d && n.d) { if (!v.s2 && n.s2) D[p.id] = { ...v, s2: n.s2, d: 1 }; continue; }   // leitura boa não é trocada por duvidosa
      D[p.id] = { ...(v || {}), ...n, d: n.d || 0, o: 'foto' };
    }
    R.c[ck] = h; if (!salvar()) return;
    const pedeVerso = r.lado === 1 && (r.ym < h.slice(0, 7) || +h.slice(8) >= 16);
    frente = pedeVerso ? { p, ym: r.ym, t: Date.now() } : null;
    const x = situacao(p.id, h), cobre = cartao(h, p.id) === ck;
    const falta = Object.keys(r.dias).sort().slice(-2).filter((d) => ((R.r[d] || {})[p.id] || {}).d).map(curto);   // só os dois últimos dias; o resto fica marcado na lista
    banner = { antes, r };
    const b = $('#ef-banner'); b.className = falta.length || (cobre && x.s === 'Falta') ? 'amb' : ''; b.style.display = 'flex';
    b.innerHTML = `<span style="flex:1;min-width:0"><b>${P.esc(p.nome)}</b><i>${frente ? 'Lado azul lido. Agora fotografe o lado laranja' : !cobre ? `Lado ${r.lado === 1 ? 'azul' : 'laranja'} de ${MES[+r.ym.slice(5) - 1]} registrado` : x.e ? `Entrou hoje às ${x.e}` : x.s === 'Falta' ? 'Sem batida hoje' : x.s}${falta.length ? `. Conferir dia ${falta.join(', ')}` : ''}</i></span><button id="ef-troca">Não é ele</button>`;
    $('#ef-troca').onclick = () => { frente = null; moldura(); R = JSON.parse(banner.antes); salvar(); b.style.display = 'none'; escolher(banner.r); };
    if (navigator.vibrate) navigator.vibrate(60);
    $('#ef-cam-dica').textContent = frente ? `Agora vire o cartão de ${p.nome.split(' ')[0]} e fotografe o lado laranja` : 'Próximo cartão: lado azul, inteiro na moldura'; contagem(); moldura();
    if (cobre && x.s === 'Falta') confirmaHoje(p, r);
  }
  function confirmaHoje(p, r) {   // não leu a batida de hoje: pergunta antes de contar como falta
    const h = hoje(), e = P.esc;
    folha(`<div class="gro" style="font-weight:700;font-size:21px;line-height:1.2">${e(p.nome)}</div><div style="font-size:15px;color:var(--sub);margin-top:6px">Não consegui ler a batida de <b>hoje (${curto(h)})</b> neste cartão. No cartão tem batida hoje?</div>
      <button class="btn terra" id="ef-tem" style="margin-top:16px">Tem batida: vou fotografar de novo</button><button class="ef-txt" id="ef-nao">Não tem: é falta</button>`);
    $('#ef-tem').onclick = () => {
      const D = R.r[h] = R.r[h] || {}; if (!D[p.id] || D[p.id].o !== 'mao') D[p.id] = { n: 1, d: 1, o: 'foto' };   // fica "Conferir", não falta
      salvar(); if (r.lado === 2) frente = { p, ym: r.ym, t: Date.now() };
      fecharFolha(); moldura(); contagem();
      $('#ef-cam-dica').textContent = r.lado === 2 ? `Fotografe de novo o lado laranja de ${p.nome.split(' ')[0]}, mais perto e sem reflexo` : 'Fotografe de novo, mais perto e sem reflexo';
      const b = $('#ef-banner'); b.className = 'amb'; b.querySelector('i').textContent = 'Hoje ficou como Conferir até a nova foto';
    };
    $('#ef-nao').onclick = () => fecharFolha();
  }
  function escolher(r, msg) {
    const itens = (q) => EQ.filter((p) => !q || P.norm(p.nome).includes(P.norm(q))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((p) => `<button class="ef-li" data-q="${p.id}"><span><b>${P.esc(p.nome)}</b><i>${P.esc(p.funcao)}</i></span></button>`).join('');
    folha(`<div class="gro" style="font-weight:700;font-size:21px">De quem é este cartão?</div><div style="font-size:14px;color:var(--sub);margin-top:4px">${msg || 'Não consegui ler o nome na etiqueta.'}</div><input type="search" id="ef-qq" placeholder="Buscar nome" aria-label="Buscar nome" style="margin-top:12px"><div id="ef-ql" style="margin-top:10px;max-height:42vh;overflow-y:auto;background:#fff;border:1px solid var(--borda);border-radius:14px">${itens('')}</div><button class="ef-txt" data-fechar>Fotografar de novo</button>`);
    $('#ef-qq').oninput = (e) => { $('#ef-ql').innerHTML = itens(e.target.value.trim()); };
    $('#ef-ql').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { fecharFolha(); registrar(EQ.find((p) => p.id === b.dataset.q), r); } };
  }

  // ---------- ligação com o Prumo ----------
  function aoIr(id) {
    if (id === 'ef-foto') { $('#ef-banner').style.display = 'none'; moldura(); $('#ef-cam-dica').textContent = frente ? `Agora fotografe o lado laranja de ${frente.p.nome.split(' ')[0]}` : 'Lado azul (com o nome), inteiro na moldura'; contagem(); ligar(); } else desligar();
    if (id !== 'ef-foto' && id !== 'ef-lista') fecharFolha();
    if (id === 'efetivo') painel();
    if (id === 'ef-lista') lista();
  }
  function iniciar(p) {
    P = p; $ = p.$; carregar(); DIA = hoje();
    filaMonta(); enviar(); window.addEventListener('online', enviar); setInterval(() => { if (naFila()) enviar(); }, 120000);
    $('#b-efetivo').onclick = abrir;
    const tenta = async () => { const b = $('#ef-senha-ok'); b.disabled = true; b.textContent = 'Conferindo…'; try { await entrar($('#ef-senha-in').value); P.ir('efetivo'); } catch (e) { $('#ef-senha-erro').textContent = 'Senha incorreta.'; } b.disabled = false; b.textContent = 'Entrar'; };
    $('#ef-senha-ok').onclick = tenta; $('#ef-senha-in').onkeydown = (e) => { if (e.key === 'Enter') tenta(); };
    const abreLista = (s) => { filtro.s = s; filtro.f = ''; filtro.b = ''; $('#ef-busca').value = ''; DIA = hoje(); P.ir('ef-lista'); };
    $('#ef-b-foto').onclick = () => P.ir('ef-foto'); $('#ef-b-lista').onclick = () => abreLista('Todos'); $('#ef-ver').onclick = () => abreLista('Todos');
    $('#ef-nums').onclick = (e) => { const b = e.target.closest('[data-ef-s]'); if (b) abreLista(b.dataset.efS); };
    const anda = (n) => { const d = data(DIA); d.setDate(d.getDate() + n); if (iso(d) <= hoje()) { DIA = iso(d); lista(); $('#ef-lista').scrollTop = 0; } };
    $('#ef-ant').onclick = () => anda(-1); $('#ef-prox').onclick = () => anda(1);
    $('#ef-busca').oninput = (e) => { filtro.b = e.target.value; lista(); }; $('#ef-fun').onchange = (e) => { filtro.f = e.target.value; lista(); };
    $('#ef-chips').onclick = (e) => { const b = e.target.closest('[data-ef-chip]'); if (b) { filtro.s = b.dataset.efChip; lista(); } };
    $('#ef-itens').onclick = (e) => { const b = e.target.closest('[data-ef-p]'); if (b) pessoa(b.dataset.efP); };
    $('#ef-folha').onclick = (e) => { if (e.target.id === 'ef-folha' || e.target.closest('[data-fechar]')) fecharFolha(); };
    $('#ef-disparo').onclick = disparar; let luz = false; $('#ef-luz').onclick = () => { if (st) { luz = !luz; st.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: luz }] }).catch(() => {}); } };
    $('#ef-arq').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { ler(desenho(i, 0, 0, i.naturalWidth, i.naturalHeight)); URL.revokeObjectURL(u); }; i.onerror = () => P.aviso('Não consegui abrir essa foto'); i.src = u; };
    document.addEventListener('visibilitychange', () => { const f = $('#ef-foto').classList.contains('on'); if (document.hidden) desligar(); else if (EQ) { if (f) ligar(); if ($('#efetivo').classList.contains('on')) painel(); } });
  }
  return { iniciar, aoIr };
})();
