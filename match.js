// Prumo – encontra a prancha e a revisão no texto lido do carimbo.
(function (root) {
  // Letras e números que o leitor costuma confundir viram o mesmo símbolo,
  // dos dois lados da comparação (texto lido e código da lista).
  const CANON = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
  function canon(str) {
    return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[OQDILZSBG]/g, (c) => CANON[c]);
  }

  // Menor distância de edição entre o código e qualquer trecho do texto.
  function bestSubstringDistance(pattern, text) {
    const m = pattern.length;
    if (!m) return Infinity;
    let prev = new Array(text.length + 1).fill(0);
    let best = Infinity;
    for (let i = 1; i <= m; i++) {
      const cur = new Array(text.length + 1);
      cur[0] = i;
      for (let j = 1; j <= text.length; j++) {
        const cost = pattern[i - 1] === text[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    for (let j = 0; j <= text.length; j++) best = Math.min(best, prev[j]);
    return best;
  }

  const FORMAT = /-(A[0-9N]|I[0-9])$/;

  function prepare(items) {
    return items.filter((it) => !it.k && canon(it.s).length >= 7).map((it) => {
      const full = canon(it.s);
      const core = FORMAT.test(it.s) ? canon(it.s.replace(FORMAT, '')) : null;
      return { it, full, core };
    });
  }

  // Devolve { matches: [item...], score } — vários itens = leitura ambígua.
  function findCode(text, prepared) {
    const stream = canon(text);
    if (stream.length < 6) return { matches: [], score: 1 };
    const scored = prepared.map((p) => {
      const dFull = bestSubstringDistance(p.full, stream) / p.full.length;
      const dCore = p.core ? bestSubstringDistance(p.core, stream) / p.core.length : Infinity;
      return { it: p.it, score: Math.min(dFull, dCore + 0.01), viaCore: dCore + 0.01 < dFull };
    }).sort((a, b) => a.score - b.score);
    const top = scored[0];
    if (!top || top.score > 0.25) return { matches: [], score: top ? top.score : 1 };
    const close = scored.filter((s) => s.score <= top.score + 0.02).slice(0, 4);
    return { matches: close.map((s) => s.it), score: top.score };
  }

  // Algo com cara de código de prancha (ex.: CIV-2001-EST-GER-AN), para avisar quando não está na lista.
  function looksLikeCode(text) {
    const up = String(text).toUpperCase();
    const m = up.match(/[A-Z]{3}\s?-\s?[0-9OIL]{4}\s?-\s?[A-Z]{3}(?:\s?-\s?[A-Z]{3})?(?:\s?-\s?[A-Z][0-9N])?/);
    return m ? m[0].replace(/\s/g, '') : null;
  }

  // Carimbo da Usicon (capeamento): Nº cliente U-8240-25 + Folha + Revisão sem "R".
  function isUsicon(text) {
    const up = String(text).toUpperCase();
    return /U\s?-?\s?8240/.test(up) || /CAPEAMENT/.test(up) || /USIC0?ON|USICON/.test(up);
  }
  // words: [{text, x, y}] com a imagem de largura w. Na coluna da direita do carimbo,
  // de cima para baixo: Revisão, Folha (números de 2 dígitos).
  function usiconNumbers(words, w) {
    const clean = (t) => String(t).replace(/[^0-9A-Za-zÀ-ú]/g, '');
    const ws = words.map((p) => ({ ...p, t: clean(p.text) }));
    const nums = ws.filter((p) => /^\d{2}$/.test(p.t));
    const near = (lab, skip) => {
      if (!lab) return null;
      const c = nums.filter((n) => n !== skip && n.y > lab.y - 5)
        .map((n) => ({ n, d: Math.hypot(n.x - lab.x, (n.y - lab.y) * 1.5) }))
        .sort((a, b) => a.d - b.d)[0];
      return c ? c.n : null;
    };
    const revL = ws.find((p) => /^REVIS/i.test(p.t));
    const folL = ws.find((p) => /^(FOLHA|PAPER)$/i.test(p.t));
    let r = near(revL), f = near(folL, r);
    if (!r || !f) {
      const right = nums.filter((p) => p.x > w * 0.55).sort((a, b) => a.y - b.y);
      if (right.length >= 2) { r = r || right[0]; f = f || right.find((x) => x !== r); }
    }
    return { rev: r ? Number(r.t) : null, folha: f ? Number(f.t) : null };
  }
  function usiconItem(items, folha) {
    return items.find((it) => it.k === 'usicap' && it.f === folha) || null;
  }

  // Revisão no formato R00, R03... (o leitor às vezes troca 0 por O).
  function findRevision(text) {
    const up = String(text).toUpperCase();
    const re = /(?:^|[^A-Z0-9])R\s?([0-9OQDIL]{2})(?![0-9A-Z])/g;
    const found = [];
    let m;
    while ((m = re.exec(up))) {
      const n = parseInt(m[1].replace(/[OQD]/g, '0').replace(/[IL]/g, '1'), 10);
      if (!isNaN(n) && n < 50) found.push(n);
    }
    if (!found.length) return null;
    const freq = {};
    found.forEach((n) => (freq[n] = (freq[n] || 0) + 1));
    return Number(Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0]);
  }

  // Decide o que mostrar para a prancha lida e a revisão na mão.
  const LIB = ['LIBERADO', 'LIBERADO C/ COMENTÁRIOS'];
  const pad = (n) => 'R' + String(n).padStart(2, '0');

  function verdict(it, hand) {
    const vig = it.r;
    const base = { item: it, hand, vig };
    if (it.st === 'CANCELADO')
      return { ...base, tone: 'red', kicker: 'NÃO UTILIZAR', title: 'Projeto cancelado', note: 'Esta prancha foi cancelada pela projetista. Recolha a folha.' };
    if (hand == null)
      return { ...base, tone: 'ask', kicker: 'FALTA A REVISÃO', title: 'Qual a revisão da folha?', note: 'Não consegui ler a revisão. Toque na que aparece no carimbo.' };
    if (vig == null)
      return { ...base, tone: 'orange', kicker: 'CONFERIR', title: 'Revisão não cadastrada', note: 'A lista não tem a revisão desta prancha. Fale com a coordenação de projetos.' };

    if (it.st === 'VIGENTE') {
      if (hand === vig)
        return { ...base, tone: it.al ? 'orange' : 'green', kicker: it.al ? 'CONFERIR' : 'PODE EXECUTAR', title: 'Revisão vigente', note: 'Projeto de terceiro, controlado fora do Forma.' };
      if (hand < vig)
        return { ...base, tone: 'orange', kicker: 'NÃO EXECUTAR COM ESTA FOLHA', title: 'Revisão desatualizada', note: `A revisão vigente é a ${pad(vig)}.` };
      return { ...base, tone: 'orange', kicker: 'CONFERIR', title: 'Revisão mais nova que a lista', note: `A lista está na ${pad(vig)}. Confira com a coordenação de projetos.` };
    }
    if (hand === vig) {
      switch (it.sit) {
        case 'LIBERADO':
        case 'LIBERADO (APÓS VERBAL)':
          return { ...base, tone: 'green', kicker: 'PODE EXECUTAR', title: 'Liberado para obra' };
        case 'LIBERADO C/ COMENTÁRIOS':
          return { ...base, tone: 'green', kicker: 'PODE EXECUTAR', title: 'Liberado com comentários', note: 'Atenção aos comentários da projetista nesta revisão.' };
        case 'LIBERADO VERBAL':
          return { ...base, tone: it.al ? 'orange' : 'green', kicker: it.al ? 'CONFERIR' : 'PODE EXECUTAR', title: 'Liberado verbalmente', note: 'Liberação verbal registrada pela coordenação, ainda sem liberação no Forma.' };
        case 'LIBERADO VERBAL – FORMA REJEITOU':
          return { ...base, tone: 'orange', kicker: 'CONFERIR ANTES', title: 'Só liberação verbal', note: 'Houve liberação verbal, mas o Forma rejeitou depois. Confirme com a coordenação.' };
        case 'REJEITADO':
          return { ...base, tone: 'red', kicker: 'NÃO EXECUTAR', title: 'Projeto rejeitado', note: (it.dt ? `Rejeitado no Forma em ${it.dt}. ` : '') + 'Recolha esta folha e fale com a coordenação de projetos.' };
        case 'AGUARDANDO (EM REVISÃO)':
          return { ...base, tone: 'orange', kicker: 'AINDA NÃO EXECUTAR', title: 'Em análise', note: 'Esta revisão ainda está em análise no Forma, sem liberação para obra.' };
        default:
          return { ...base, tone: 'orange', kicker: 'AINDA NÃO EXECUTAR', title: 'Sem liberação', note: 'Esta revisão não tem liberação registrada.' };
      }
    }
    if (hand < vig) {
      if (it.ul != null && hand === it.ul && !LIB.includes(it.st))
        return { ...base, tone: it.al ? 'orange' : 'green', kicker: it.al ? 'CONFERIR' : 'PODE EXECUTAR', title: 'Última revisão liberada', note: `A ${pad(vig)} ainda não foi liberada (${it.st.toLowerCase()}). Por enquanto, vale a ${pad(hand)}.` };
      const vigLib = LIB.includes(it.st) || (it.rv != null && it.rv === vig);
      return { ...base, tone: 'orange', kicker: 'NÃO EXECUTAR COM ESTA FOLHA', title: 'Revisão desatualizada',
        note: vigLib ? `A revisão vigente é a ${pad(vig)}.` : `Existe a ${pad(vig)} (${it.st.toLowerCase()}). Confirme com a coordenação qual folha usar.` };
    }
    return { ...base, tone: 'orange', kicker: 'CONFERIR', title: 'Revisão mais nova que a lista', note: `A lista está na ${pad(vig)}. Confira com a coordenação de projetos.` };
  }

  const api = { canon, findCode, findRevision, verdict, prepare, pad, looksLikeCode, isUsicon, usiconNumbers, usiconItem };
  if (typeof module !== 'undefined') module.exports = api; else root.PrumoMatch = api;
})(this);
