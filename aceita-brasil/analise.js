/*
 * Aceita Brasil? · leitura do texto de uma vaga com regras fixas.
 * Sem IA, sem rede, sem dependência. A mesma vaga dá sempre o mesmo veredito.
 *
 * Uso: AceitaBrasil.analisar(texto) devolve
 *   { veredito: "aceita" | "nao" | "incerto", confianca: "claro" | "provavel" | "fraco" | null,
 *     conflito, motivo, prova, contraprova, sinais, frases, contrato, fuso, pergunta, mostrarPergunta }
 * Toda prova é uma frase que existe no texto, palavra por palavra.
 */
(function (global) {
  "use strict";

  var BRASILIA = -3;

  /* ---------- 1. Frases (guardando a posição no texto) ---------- */

  var ABREV = /(?:\b(?:U\.S|U\.K|U\.S\.A|E\.U|e\.g|i\.e|etc|vs|Inc|Ltd|Corp|approx|Mr|Ms|Mrs|Dr|Sr|Jr|a\.m|p\.m))$/;

  function dividirFrases(texto) {
    var out = [];
    function empurrar(linha, base, a, b) {
      var bruto = linha.slice(a, b);
      var esq = bruto.match(/^[\s\u2022*\u00b7>]*(?:[-\u2013]\s+)?/)[0].length;
      var dir = bruto.match(/\s*$/)[0].length;
      if (b - dir - (a + esq) < 2) return;
      out.push({ i: base + a + esq, f: base + b - dir, t: linha.slice(a + esq, b - dir) });
    }
    var reLinha = /[^\n]+/g;
    var ml;
    while ((ml = reLinha.exec(texto))) {
      var linha = ml[0];
      var base = ml.index;
      var ini = 0;
      var re = /[.!?]+["')\]]?(?=\s+\S)/g;
      var m;
      while ((m = re.exec(linha))) {
        var fim = m.index + m[0].length;
        var antes = linha.slice(ini, m.index);
        var prox = linha.slice(fim).replace(/^\s+/, "").charAt(0);
        if (m[0].charAt(0) === "." && ABREV.test(antes)) continue;
        if (/[a-z]/.test(prox)) continue;
        empurrar(linha, base, ini, fim);
        ini = fim;
      }
      empurrar(linha, base, ini, linha.length);
    }
    return out;
  }

  /* ---------- 2. Países e regiões ---------- */

  var NOMES = String.raw`U\.S\.A\.?|U\.S\.?|USA|US|United\s+States(?:\s+of\s+America)?|EUA|Estados\s+Unidos|U\.K\.?|UK|United\s+Kingdom|Great\s+Britain|Reino\s+Unido|EU|European\s+Union|Uni[aã]o\s+Europeia|Europe|Europa|EMEA|EEA|Canada|Canad[aá]|North\s+America|APAC|Asia|Australia|New\s+Zealand|Germany|Alemanha|France|Spain|Espanha|Portugal|Ireland|Irlanda|Netherlands|Poland|India|Mexico|Israel|Japan|Singapore`;
  var PAIS = String.raw`(?:the\s+)?(` + NOMES + String.raw`)(?![A-Za-z])`;
  var PAIS_NC = String.raw`(?:the\s+)?(?:` + NOMES + String.raw`)(?![A-Za-z])`;

  function R(src, flags) {
    return new RegExp(src.replace(/@PNC/g, PAIS_NC).replace(/@P/g, PAIS), flags === undefined ? "gi" : flags);
  }

  /* Sigla em minúscula ("us", "eu") é pronome, não país. */
  function siglaOk(s) {
    return !/^(usa?|uk|eu|eua|emea|eea|apac)$/i.test(s) || s === s.toUpperCase();
  }

  var BRLA = /\b(?:brazil(?:ian)?s?|brasil|brasileir[oa]s?|latam|latin\s+american?|am[eé]rica\s+latina|south\s+american?|am[eé]rica\s+do\s+sul)\b/i;

  /* Depois do país: se vier "time zones", "hours" ou "company", a frase não fala de onde a pessoa mora. */
  var DEPOIS_RUIM = /^[\s-]*(?:time\s?zones?|timezones?|(?:business\s+|working\s+|core\s+)?hours|based\s+(?:company|startup|start-up|team|firm|business|clients?|customers?|employer|organi[sz]ation|fintech|scale-?up|saas)|(?:company|startup|start-up|firm|clients?|customers?|markets?|healthcare|dollars?|holidays?)\b)/i;

  function okPais(g, opt) {
    opt = opt || {};
    return function (m, t) {
      var p = m[g];
      if (!p || !siglaOk(p)) return false;
      if (BRLA.test(t)) return false;
      if (opt.fim && DEPOIS_RUIM.test(t.slice(m.index + m[0].length))) return false;
      return true;
    };
  }

  function nomePais(s) {
    var k = String(s).replace(/\./g, "").replace(/\s+/g, " ").toLowerCase();
    var mapa = [
      [/^(us|usa|united states( of america)?|eua|estados unidos)$/, "Estados Unidos"],
      [/^(uk|united kingdom|great britain|reino unido)$/, "Reino Unido"],
      [/^(eu|european union|uni[aã]o europeia)$/, "União Europeia"],
      [/^(europe|europa)$/, "Europa"],
      [/^emea$/, "EMEA: Europa, Oriente Médio e África"],
      [/^eea$/, "Espaço Econômico Europeu"],
      [/^canad[aá]$/, "Canadá"],
      [/^north america$/, "América do Norte"],
      [/^apac$/, "APAC: Ásia e Pacífico"],
      [/^asia$/, "Ásia"],
      [/^australia$/, "Austrália"],
      [/^new zealand$/, "Nova Zelândia"],
      [/^(germany|alemanha)$/, "Alemanha"],
      [/^france$/, "França"],
      [/^(spain|espanha)$/, "Espanha"],
      [/^(ireland|irlanda)$/, "Irlanda"],
      [/^netherlands$/, "Holanda"],
      [/^poland$/, "Polônia"],
      [/^india$/, "Índia"],
      [/^mexico$/, "México"],
      [/^japan$/, "Japão"],
      [/^singapore$/, "Singapura"],
    ];
    for (var i = 0; i < mapa.length; i++) if (mapa[i][0].test(k)) return mapa[i][1];
    return s;
  }

  /* ---------- 3. Regras ---------- */

  /* A frase fala de onde a pessoa mora ou de onde a empresa contrata? */
  var CTX = /\b(?:remote(?:ly)?|hir(?:e|es|ing)|based|located|locations?|candidates?|applicants?|eligible|open\s+to|anywhere|countr(?:y|ies)|residents?|resid(?:e|ing)|liv(?:e|ing)|work(?:ing)?\s+from|apply|applications?|time\s?zones?|contractors?|team\s?mates?|team\s+members?|talent|engineers?\s+in|developers?\s+in|people\s+in|remot[oa]s?|mora|morar|vaga|contrata\w*|candidat\w+)\b/i;
  /* A frase fala de mercado, cliente ou escritório? */
  var MERCADO = /\b(?:customers?|clients?|markets?|launch(?:ing|ed)?|expand(?:ing|ed)?|expansion|users?|merchants?|operations|offices?|presence|revenue|sales|clientes?|mercados?)\b/i;
  var MERCADO_ANTES = /\b(?:customers?|clients?|users?|offices?|brands?|merchants?|companies|businesses|organi[sz]ations|presence|audience|partners?|shipping|shipped|reach|leader|leading|payments?|sales|markets?|teams)\W+(?:\w+\W+){0,2}$/i;
  var MERCADO_DEPOIS = /^\W+(?:\w+\W+){0,1}(?:customers?|clients?|users?|offices?|brands?|merchants?|companies|businesses|organi[sz]ations|presence|audience|partners?|shipping|reach|leader|payments?|sales|markets?)\b/i;

  var EXCLUI = [
    {
      re: /\b(?:not|cannot|can\s?not|can['\u2019]t|unable|no\s+longer|don['\u2019]t|aren['\u2019]t|isn['\u2019]t|won['\u2019]t)\s+(?:\w+\s+){0,2}?(?:hire|hiring|employ|employing|accept|accepting|consider|considering|support|open|available|eligible|engage)\b[^.;]{0,50}?\b(?:brazil|brasil|latam|latin\s+america|south\s+america)\b/gi,
      ok: function (m, t) {
        return !/\boutside\b/i.test(t);
      },
    },
    { re: /\b(?:excluding|excludes?|except(?:\s+for)?|other\s+than|with\s+the\s+exception\s+of)\s+(?:[a-z]+(?:,\s*|\s+and\s+|\s+or\s+)){0,4}(?:brazil|brasil|latam|latin\s+america|south\s+america)\b/gi },
    { re: /\bn[aã]o\s+(?:\w+\s+){0,2}?(?:contrata\w*|aceita\w*)\b[^.;]{0,40}\b(?:brasil|am[eé]rica\s+latina)\b/gi },
  ];

  var L_RESTRITA = function (m) {
    return "Vaga restrita a um país ou região (" + nomePais(m[1]) + "). Quem mora no Brasil fica de fora.";
  };

  var CONTRA = [
    { id: "so_pais", nivel: "duro", re: R(String.raw`\b@P(?:\s*(?:,|\/|&|and|or|e|ou)\s*@PNC){0,5}[\s-]+only\b`), ok: okPais(1), leitura: L_RESTRITA },
    { id: "so_aberta", nivel: "duro", re: R(String.raw`\bonly\s+(?:open|available|hiring|hire|considering|consider|accepting|accept|for|to)\b[^.;:]{0,60}?\b(?:in|from|to|of|within)\s+@P`), ok: okPais(1, { fim: true }), leitura: L_RESTRITA },
    {
      id: "qualquer_lugar_no_pais",
      nivel: "duro",
      re: R(String.raw`\banywhere\s+(?:with)?in\s+@P`),
      ok: okPais(1, { fim: true }),
      leitura: function (m) {
        return "O 'anywhere' vale só dentro de um país ou região (" + nomePais(m[1]) + ").";
      },
    },
    {
      id: "autorizacao",
      nivel: "duro",
      re: R(String.raw`\b(?:authori[sz]ed|authori[sz]ation|eligible|eligibility|right|permission|permitted|entitled|able)\s+to\s+(?:legally\s+)?work\s+(?:with)?in\s+@P`),
      ok: okPais(1, { fim: true }),
      leitura: function (m) {
        return "Exige autorização legal para trabalhar em outro país (" + nomePais(m[1]) + "). Não é pedido de fuso: é condição de quem contrata lá.";
      },
    },
    {
      id: "autorizacao",
      nivel: "duro",
      re: R(String.raw`\bwork\s+authori[sz]ation\s+(?:in|for)\s+@P|\b@P\s+work\s+(?:authori[sz]ation|permit|eligibility)\b`),
      ok: function (m, t) {
        var p = m[1] || m[2];
        return !!p && siglaOk(p) && !BRLA.test(t);
      },
      leitura: function (m) {
        return "Exige autorização legal para trabalhar em outro país (" + nomePais(m[1] || m[2]) + "). Não é pedido de fuso: é condição de quem contrata lá.";
      },
    },
    {
      id: "cidadania",
      nivel: "duro",
      re: R(String.raw`\b@P\s+(?:citizens?|citizenship|persons?|nationals?|residents?|residency|passport)\b|\bcitizens?\s+(?:or\s+(?:lawful\s+)?permanent\s+residents?\s+)?of\s+@P`),
      ok: function (m, t) {
        var p = m[1] || m[2];
        return !!p && siglaOk(p) && !BRLA.test(t);
      },
      leitura: function (m) {
        return "Exige cidadania ou residência de outro país (" + nomePais(m[1] || m[2]) + ").";
      },
    },
    { id: "cidadania", nivel: "duro", re: /\b(?:green\s+card|(?:lawful\s+)?permanent\s+residen(?:ts?|ce|cy))\b/gi, leitura: "Exige residência permanente em outro país." },
    {
      id: "clearance",
      nivel: "duro",
      re: /\b(?:security|secret|government|DoD)\s+clearance\b|\bTS\/SCI\b|\bclearance\s+(?:is\s+)?required\b/gi,
      ok: function (m, t) {
        return !/\b(?:no|not|without|n['\u2019]t)\b[^.]{0,25}$/i.test(t.slice(0, m.index));
      },
      leitura: "Pede credencial de segurança do governo, restrita a quem é cidadão do país.",
    },
    {
      id: "fora_de",
      nivel: "duro",
      re: R(String.raw`\b(?:unable|not\s+able|cannot|can\s?not|can['\u2019]t|do\s+not|don['\u2019]t|won['\u2019]t|will\s+not|not)\b[^.;]{0,25}\b(?:hire|hiring|employ|employing|consider|accept|support|engage)\b[^.;]{0,30}\boutside\s+(?:of\s+)?@P`),
      ok: okPais(1),
      leitura: function (m) {
        return "A empresa diz que não contrata fora de uma lista de lugares (" + nomePais(m[1]) + ") e o Brasil não está nela.";
      },
    },
    {
      id: "so_contrata_em",
      nivel: "duro",
      re: R(String.raw`\b(?:can\s+only|only|currently)\s+(?:able\s+to\s+)?(?:hire|hiring|employ|employing)\b[^.;]{0,30}\b(?:in|within|from)\s+(?:the\s+following\s+(?:countries|locations)[:\s]*)?@P`),
      ok: okPais(1, { fim: true }),
      leitura: function (m) {
        return "A empresa lista onde contrata (" + nomePais(m[1]) + ") e o Brasil não aparece.";
      },
    },
    {
      id: "residir",
      re: R(String.raw`\b(?:must|needs?\s+to|required\s+to|have\s+to|has\s+to|should|candidates?|applicants?|you(?:['\u2019]ll)?|be)\b[^.;]{0,40}?\b(?:reside|residents?|residing|live|living|located|based|domiciled)\s+(?:with)?in\s+(?:one\s+of\s+)?(?:the\s+following\s+(?:countries|locations)[:\s]*)?@P`),
      ok: okPais(1, { fim: true }),
      nivelDe: function (m, t) {
        return /\b(?:must|required|needs?\s+to|have\s+to|has\s+to|only)\b/i.test(t) ? "duro" : "rotulo";
      },
      leitura: function (m) {
        return "Exige morar em outro país ou região (" + nomePais(m[1]) + ").";
      },
    },
    {
      id: "residir",
      nivel: "duro",
      re: /\b(?:somente|apenas|s[oó]|exclusiv[oa](?:mente)?)\b[^.;]{0,40}\b(EUA|Estados\s+Unidos|Europa|Portugal|Reino\s+Unido|Canad[aá]|Uni[aã]o\s+Europeia)(?![A-Za-z])|\b(?:residir|residentes?|morar|resid[eê]ncia|autoriza[cç][aã]o\s+(?:de|para)\s+trabalh\w+)\b[^.;]{0,30}\b(?:n?os|em|n?a|n?o)\s+(EUA|Estados\s+Unidos|Portugal|Europa|Canad[aá]|Reino\s+Unido|Uni[aã]o\s+Europeia)(?![A-Za-z])/gi,
      ok: function (m, t) {
        return !BRLA.test(t);
      },
      leitura: function (m) {
        return "Vaga restrita a quem mora em outro país ou região (" + nomePais(m[1] || m[2]) + ").";
      },
    },
    {
      id: "baseado",
      re: R(String.raw`\b@P[\s-]*based\b`),
      ok: function (m, t) {
        if (!siglaOk(m[1]) || BRLA.test(t)) return false;
        if (/^\s+(?:company|startup|start-up|team|firm|business|clients?|customers?|employer|organi[sz]ation|fintech|scale-?up|saas)\b/i.test(t.slice(m.index + m[0].length))) return false;
        return t.length < 70 || /\b(?:candidates?|applicants?|must|only|you|engineers?|developers?|should|required|open\s+to|looking|role|position|location)\b/i.test(t);
      },
      nivelDe: function (m, t) {
        return /\b(?:must|required|only)\b/i.test(t) ? "duro" : "rotulo";
      },
      leitura: function (m) {
        return "Pede candidato baseado em outro país ou região (" + nomePais(m[1]) + ").";
      },
    },
    {
      id: "remoto_pais",
      nivel: "rotulo",
      re: R(String.raw`\bremote(?:ly)?\s*(?:[(\[\-\u2013\u2014,:\/|]|\bin\b|\bwithin\b|\bfrom\b|\bacross\b)?\s*@P|\bremot[oa]\s*[(\[\-\u2013,:\/|]\s*@P`),
      ok: function (m, t) {
        var p = m[1] || m[2];
        return !!p && siglaOk(p) && !BRLA.test(t) && !DEPOIS_RUIM.test(t.slice(m.index + m[0].length));
      },
      leitura: function (m) {
        return "O remoto vem preso a um país ou região (" + nomePais(m[1] || m[2]) + "). Costuma ser o limite de onde a empresa contrata.";
      },
    },
    {
      id: "remoto_pais",
      nivel: "rotulo",
      re: R(String.raw`\b@P(?:[\s-]+|\s*[(\[]\s*)remote\b`),
      ok: okPais(1),
      leitura: function (m) {
        return "O remoto vem preso a um país ou região (" + nomePais(m[1]) + "). Costuma ser o limite de onde a empresa contrata.";
      },
    },
    {
      id: "local_pais",
      nivel: "rotulo",
      re: R(String.raw`^\s*(?:location|localiza[cç][aã]o|local)\s*[:\-]\s*(?:[^,;()]{0,30},\s*)?@P`),
      ok: okPais(1, { fim: true }),
      leitura: function (m) {
        return "O campo de local aponta para outro país ou região (" + nomePais(m[1]) + ").";
      },
    },
    {
      id: "residir_lugar",
      nivel: "rotulo",
      re: /\b[Mm]ust\s+(?:be\s+)?(?:currently\s+)?(?:reside|live|located|based|residing|living)\s+(?:with)?in\s+(?:the\s+)?([A-Z][a-zA-Z]+)/g,
      ok: function (m, t) {
        return !BRLA.test(t) && !/^(?:Any|One|Our|Latin|South|Americas|A|An|Your)$/.test(m[1]);
      },
      leitura: function (m) {
        return "Exige morar em um lugar específico (" + m[1] + "), sem citar o Brasil.";
      },
    },
  ];

  function ehEtiquetaDeIdioma(m, t) {
    return /brazilian\s+(?:portuguese|jiu|real|reais)|portuguese\s*\(\s*brazil|portugu[eê]s\s*\(\s*brasil|pt-br/i.test(t.slice(Math.max(0, m.index - 14), m.index + m[0].length + 14));
  }

  var FAVOR = [
    {
      id: "brasil",
      re: /\b(?:brazil(?:ian)?s?|brasil|brasileir[oa]s?)\b/gi,
      classificar: function (m, t) {
        if (ehEtiquetaDeIdioma(m, t)) return null;
        var ctx = CTX.test(t);
        if (!ctx && MERCADO.test(t)) return { tipo: "ambiguo", id: "mercado", leitura: "Cita o Brasil como mercado ou operação, não como lugar de onde contrata." };
        if (!ctx) return { tipo: "favor", nivel: "brasil", semContexto: true, leitura: "Cita o Brasil, mas a frase não fala com clareza de contratação." };
        return { tipo: "favor", nivel: "brasil", leitura: "Cita o Brasil pelo nome ao falar de onde contrata." };
      },
    },
    {
      id: "latam",
      re: /\b(?:latam|latin\s+american?|am[eé]rica\s+latina|south\s+american?|am[eé]rica\s+do\s+sul)\b/gi,
      classificar: function (m, t) {
        var ctx = CTX.test(t);
        if (!ctx && MERCADO.test(t)) return { tipo: "ambiguo", id: "mercado", leitura: "Cita a América Latina como mercado, não como lugar de onde contrata." };
        return { tipo: "favor", nivel: "latam", leitura: "Cita a América Latina ao falar de onde contrata. O Brasil não aparece pelo nome." };
      },
    },
    {
      id: "americas",
      re: /\b(?:the\s+)?americas\b|\bwestern\s+hemisphere\b/gi,
      classificar: function (m, t) {
        var antes = t.slice(0, m.index);
        var depois = t.slice(m.index + m[0].length);
        if (MERCADO_ANTES.test(antes) || MERCADO_DEPOIS.test(depois)) return { tipo: "ambiguo", id: "mercado", leitura: "Cita as Américas como mercado, não como lugar de onde contrata." };
        return { tipo: "favor", nivel: "generico", leitura: "Cita as Américas, região que inclui o Brasil." };
      },
    },
    {
      id: "anywhere",
      re: /\banywhere\b(?!\s+(?:else|near|close))|\bqualquer\s+(?:lugar|pa[ií]s)\b|\b(?:do|no|em)\s+mundo\s+(?:todo|inteiro)\b/gi,
      classificar: function (m, t) {
        if (!CTX.test(t)) return { tipo: "ambiguo", id: "mercado", leitura: "Diz 'qualquer lugar', mas a frase não fala de onde você pode morar." };
        return { tipo: "favor", nivel: "generico", leitura: "Diz que você pode trabalhar de qualquer lugar. É frase genérica: vale enquanto não houver restrição." };
      },
    },
    {
      id: "worldwide",
      re: /\bworld-?wide\b|\bglobal(?:ly)?[\s-]+remote\b|\bremote[\s,:(\-\u2013]+global(?:ly)?\b|\b(?:fully|truly)\s+global\b|\bany\s+country\b|\ball\s+countries\b|\b(?:hire|hires|hiring|work|working)\s+(?:\w+\s+){0,2}globally\b|\baround\s+the\s+(?:world|globe)\b|\binternational(?:ly)?\s+remote\b|\bregardless\s+of\s+(?:your\s+)?location\b|\bno\s+location\s+(?:restrictions?|requirements?)\b|\blocation[\s-]agnostic\b|\btodo\s+o\s+mundo\b|\bremoto\s+global\b/gi,
      classificar: function (m, t) {
        var antes = t.slice(0, m.index);
        var depois = t.slice(m.index + m[0].length);
        if (MERCADO_ANTES.test(antes) || MERCADO_DEPOIS.test(depois) || !CTX.test(t)) return { tipo: "ambiguo", id: "mercado", leitura: "Fala do mundo como mercado ou alcance, não como lugar de onde contrata." };
        return { tipo: "favor", nivel: "generico", leitura: "Diz que contrata no mundo todo. É frase genérica: vale enquanto não houver restrição." };
      },
    },
  ];

  var AMBIGUOS = [
    { id: "remote_first", re: /\bremote[\s-]first\b/i, leitura: "Diz como a empresa trabalha, não de onde contrata." },
    { id: "distribuido", re: /\b(?:fully\s+)?distributed(?:\s+(?:team|company|workforce))?\b/i, leitura: "Time distribuído não diz em quais países." },
    { id: "flexivel", re: /\bflexible\s+location\b|\blocation[\s-]flexible\b|\blocation\s+is\s+flexible\b/i, leitura: "Local flexível não diz quais países entram." },
    { id: "remoto", re: /\b(?:remote(?:ly)?|remot[oa]s?|work\s+from\s+home|WFH)\b/i, leitura: "Remoto sem lugar. Não diz de onde você pode trabalhar." },
  ];

  function casar(regra, t) {
    regra.re.lastIndex = 0;
    var m;
    while ((m = regra.re.exec(t))) {
      if (m[0] === "") {
        regra.re.lastIndex++;
        continue;
      }
      if (!regra.ok || regra.ok(m, t)) return m;
    }
    return null;
  }

  /* ---------- 4. Fuso ---------- */

  var ZONAS = { PST: -8, PDT: -7, PT: -8, MST: -7, MDT: -6, MT: -7, CST: -6, CDT: -5, CT: -6, EST: -5, EDT: -4, ET: -5, UTC: 0, GMT: 0, WET: 0, BST: 1, CET: 1, CEST: 2, EET: 2, BRT: -3 };
  var ZONAS_NOME = [
    [/\bcentral\s+european(?:\s+standard|\s+summer)?\s+time\b/i, "CET"],
    [/\b(?:US\s+|U\.S\.\s+)?pacific(?:\s+standard|\s+daylight)?\s+(?:time\s?zone|time|hours)\b|\b(?:US|U\.S\.)\s+Pacific\b|\bwest\s+coast\b/i, "PT"],
    [/\b(?:US\s+|U\.S\.\s+)?eastern(?:\s+standard|\s+daylight)?\s+(?:time\s?zone|time|hours)\b|\b(?:US|U\.S\.)\s+Eastern\b|\beast\s+coast\b/i, "ET"],
    [/\b(?:US\s+|U\.S\.\s+)?central(?:\s+standard|\s+daylight)?\s+(?:time\s?zone|time)\b|\b(?:US|U\.S\.)\s+Central\b/i, "CT"],
    [/\b(?:US\s+|U\.S\.\s+)?mountain(?:\s+standard|\s+daylight)?\s+(?:time\s?zone|time)\b/i, "MT"],
    [/\bbras[ií]lia(?:\s+time)?\b|\bhor[aá]rio\s+de\s+bras[ií]lia\b/i, "BRT"],
  ];

  function lerOffset(s) {
    var p = String(s).replace(/[\u2212\u2013]/g, "-").replace(/\s+/g, "").split(":");
    var h = parseInt(p[0], 10);
    var min = p[1] ? parseInt(p[1], 10) / 60 : 0;
    return h < 0 || /^-/.test(p[0]) ? h - min : h + min;
  }
  function fmtNum(n) {
    return String(Math.round(n * 10) / 10).replace(".", ",");
  }
  function fmtUTC(o) {
    if (o === 0) return "UTC";
    return "UTC" + (o > 0 ? "+" : "-") + fmtNum(Math.abs(o));
  }
  function horas(n) {
    n = Math.abs(n);
    return n === 1 ? "1 hora" : fmtNum(n) + " horas";
  }
  function rotuloZona(z) {
    return z.explicita || z.n === "UTC" ? z.n : z.n + " (" + fmtUTC(z.o) + ")";
  }

  function acharZona(t) {
    var c = [];
    var m = /\b(UTC|GMT)\s*([+\-\u2212\u2013]\s*\d{1,2}(?::\d{2})?)(?!\d)/.exec(t);
    if (m) {
      var o = lerOffset(m[2]);
      c.push({ i: m.index, len: m[0].length, n: fmtUTC(o), o: o, explicita: true });
    }
    m = /\b(PST|PDT|MST|MDT|CST|CDT|EST|EDT|CET|CEST|BST|WET|EET|BRT|UTC|GMT)\b/.exec(t);
    if (m) c.push({ i: m.index, len: m[0].length, n: m[1], o: ZONAS[m[1]] });
    m = /(?:\d\s*(?:[ap]\.?m\.?)?\s*|\(\s*)(PT|MT|CT|ET)\b|\b(PT|MT|CT|ET)\s+(?:time|hours|time\s?zone|business)/.exec(t);
    if (m) {
      var s = m[1] || m[2];
      c.push({ i: m.index + m[0].indexOf(s), len: s.length, n: s, o: ZONAS[s] });
    }
    ZONAS_NOME.forEach(function (z) {
      var mm = z[0].exec(t);
      if (mm) c.push({ i: mm.index, len: mm[0].length, n: z[1], o: ZONAS[z[1]] });
    });
    c.sort(function (a, b) {
      return a.i - b.i;
    });
    return c[0] || null;
  }

  function difTexto(z) {
    var d = BRASILIA - z.o;
    if (d === 0) return "Brasília está no mesmo horário de " + rotuloZona(z) + ".";
    return "Brasília (UTC-3) fica " + horas(d) + (d > 0 ? " à frente de " : " atrás de ") + rotuloZona(z) + ".";
  }

  function faixaTexto(lo, hi, nome) {
    if (lo <= BRASILIA && BRASILIA <= hi) {
      var partes = [];
      if (BRASILIA - lo > 0) partes.push(horas(BRASILIA - lo) + " à frente de " + fmtUTC(lo));
      if (hi - BRASILIA > 0) partes.push(horas(hi - BRASILIA) + " atrás de " + fmtUTC(hi));
      return "A faixa vai de " + fmtUTC(lo) + " a " + fmtUTC(hi) + " e inclui Brasília (UTC-3)" + (partes.length ? ": " + partes.join(" e ") + "." : ".");
    }
    var alvo = nome || "a faixa de " + fmtUTC(lo) + " a " + fmtUTC(hi);
    if (BRASILIA > hi) {
      return "Brasília (UTC-3) fica fora: " + (lo === hi ? horas(BRASILIA - hi) : "de " + fmtNum(BRASILIA - hi) + " a " + horas(BRASILIA - lo)) + " à frente de " + alvo + ".";
    }
    return "Brasília (UTC-3) fica fora: " + (lo === hi ? horas(lo - BRASILIA) : "de " + fmtNum(lo - BRASILIA) + " a " + horas(hi - BRASILIA)) + " atrás de " + alvo + ".";
  }

  var NUMEROS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

  function para24(h, min, ap) {
    h = Number(h);
    if (ap) {
      var pm = /^p/i.test(ap);
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    return h + (min ? Number(min) / 60 : 0);
  }
  function fmtHora(x) {
    x = ((x % 24) + 24) % 24;
    var h = Math.floor(x);
    var min = Math.round((x - h) * 60);
    return h + "h" + (min ? (min < 10 ? "0" : "") + min : "");
  }

  function lerRelogio(t) {
    var re = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:to|until|till|[\u2013\u2014-])\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/gi;
    var m;
    while ((m = re.exec(t))) {
      var temAp = !!m[6];
      var temMin = m[2] != null && m[5] != null;
      if (!temAp && !temMin) continue;
      if (Number(m[1]) > 23 || Number(m[4]) > 23) continue;
      var resto = t.slice(m.index + m[0].length);
      var z = acharZona(resto);
      if (!z || z.i > 4) continue;
      var ap1 = m[3];
      if (!ap1 && temAp) ap1 = /^p/i.test(m[6]) && Number(m[1]) < Number(m[4]) && Number(m[4]) !== 12 ? "pm" : "am";
      var d = BRASILIA - z.o;
      var a = para24(m[1], m[2], ap1) + d;
      var b = para24(m[4], m[5], m[6]) + d;
      return { zona: z, original: m[0].trim() + " " + z.n, brasilia: fmtHora(a) + " às " + fmtHora(b) };
    }
    return null;
  }

  var SEP = String.raw`(?:\s+(?:to|and|through|thru|until|till|a|at[eé]|e)\s+|\s*[\u2013\u2014\-\/]\s*)`;
  var OFF = String.raw`[+\-\u2212\u2013]\s*\d{1,2}(?::\d{2})?`;
  var RE_FAIXA = new RegExp(String.raw`\b(?:UTC|GMT)\s*(` + OFF + String.raw`)?` + SEP + String.raw`(?:(?:UTC|GMT)\s*(` + OFF + String.raw`)?|(` + OFF + String.raw`))`);
  var RE_MAISMENOS = /\b(?:UTC|GMT)\s*(?:\u00b1|\+\/[-\u2212]|\+-)\s*(\d{1,2})\b/;
  var RE_DENTRO = /(?:\bwithin\s+(?:\+\/-\s*|\u00b1\s*|plus\s+or\s+minus\s+)?|\+\/-\s*|\u00b1\s*)(\d{1,2}|one|two|three|four|five|six|seven|eight)\s*-?\s*(?:hours?|hrs?)\s+(?:of|from)\b/i;
  var RE_REGIAO = /\b(US|U\.S\.|North\s+American?|American|European?|EU|EMEA)\s+(?:time\s?zones?|timezones?|business\s+hours|working\s+hours|hours)\b/;

  function lerFuso(t) {
    var m = RE_FAIXA.exec(t);
    if (m && (m[1] || m[2] || m[3])) {
      var lo = m[1] ? lerOffset(m[1]) : 0;
      var hi = m[2] ? lerOffset(m[2]) : m[3] ? lerOffset(m[3]) : 0;
      if (lo > hi) {
        var x = lo;
        lo = hi;
        hi = x;
      }
      return { tipo: "faixa", ref: fmtUTC(lo) + " a " + fmtUTC(hi), inclui: lo <= BRASILIA && BRASILIA <= hi, linha: faixaTexto(lo, hi), fixo: true };
    }
    m = RE_MAISMENOS.exec(t);
    if (m) {
      var n = Number(m[1]);
      return { tipo: "faixa", ref: fmtUTC(-n) + " a " + fmtUTC(n), inclui: -n <= BRASILIA && BRASILIA <= n, linha: faixaTexto(-n, n), fixo: true };
    }
    m = RE_DENTRO.exec(t);
    if (m) {
      var z = acharZona(t.slice(m.index + m[0].length));
      if (z && z.i <= 30) {
        var lim = NUMEROS[m[1].toLowerCase()] || Number(m[1]);
        var dentro = Math.abs(BRASILIA - z.o) <= lim;
        return { tipo: "dentro", ref: rotuloZona(z), inclui: dentro, linha: difTexto(z) + (dentro ? " Está dentro das " + horas(lim) + " pedidas." : " Fica fora das " + horas(lim) + " pedidas."), fixo: !!z.explicita || z.n === "UTC" };
      }
    }
    m = RE_REGIAO.exec(t);
    if (m) {
      var eua = /^(?:US|U\.S\.|North|American)/.test(m[1]);
      var nome = eua ? "os fusos continentais dos Estados Unidos (UTC-8 a UTC-5)" : "os fusos da Europa (UTC a UTC+2)";
      return { tipo: "regiao", ref: eua ? "fusos dos Estados Unidos" : "fusos da Europa", inclui: false, linha: faixaTexto(eua ? -8 : 0, eua ? -5 : 2, nome), fixo: false };
    }
    var rel = lerRelogio(t);
    var zona = rel ? rel.zona : acharZona(t);
    if (!zona) return null;
    var d = Math.abs(BRASILIA - zona.o);
    var linha = difTexto(zona);
    if (rel) linha += " " + rel.original + " corresponde a " + rel.brasilia + " em Brasília.";
    return { tipo: "zona", ref: rotuloZona(zona), zona: zona.n, dif: BRASILIA - zona.o, inclui: /\boverlap|sobrepos/i.test(t) && d <= 3, linha: linha, fixo: !!zona.explicita || zona.n === "UTC" };
  }

  /* ---------- 5. Contrato ---------- */

  var CONTRATOS = [
    {
      tipo: "eor",
      rotulo: "Contratação por intermediária (EOR)",
      leitura: "Uma empresa intermediária contrataria você no Brasil em nome da empresa de fora. Costuma significar contrato local, com a folha cuidada por ela.",
      res: [/\bEOR\b/, /\bemployer[\s-]of[\s-]record\b/i, /\b(?:via|through)\s+(?:our|a|an)\s+(?:local\s+|global\s+|third[\s-]party\s+)?(?:employment\s+|hiring\s+|payroll\s+)?partners?\b/i],
    },
    {
      tipo: "pj",
      rotulo: "Contractor / PJ",
      leitura: "Você prestaria serviço como pessoa jurídica e cobraria por invoice. É o formato mais comum para quem mora no Brasil.",
      res: [/\b(?:independent\s+)?contractors?\b/i, /\bcontract\s+(?:role|position|basis|engagement)\b/i, /\bB2B\b/, /\binvoic(?:e|es|ing)\b/i, /\b1099\b/, /\bfreelanc(?:e|er|ing)\b/i, /\bPJ\b/, /\bpessoa\s+jur[ií]dica\b/i],
    },
    { tipo: "clt", rotulo: "Empregado no Brasil (CLT)", leitura: "A vaga cita CLT, o que indica contratação direta no Brasil.", res: [/\bCLT\b/] },
    {
      tipo: "empregado",
      rotulo: "Empregado local",
      leitura: "Vaga de empregado na folha do país da empresa. Isso costuma indicar restrição de país, mesmo quando a vaga diz remoto.",
      res: [/\bfull[\s-]time\s+employees?\b/i, /\bW-?2\b/, /\b401\s?\(?k\)?/i, /\b(?:medical|health),?\s+dental\b/i],
    },
  ];

  function lerContrato(frases) {
    var achados = [];
    CONTRATOS.forEach(function (c) {
      for (var i = 0; i < frases.length; i++) {
        for (var j = 0; j < c.res.length; j++) {
          var m = c.res[j].exec(frases[i].t);
          if (m) {
            achados.push({ tipo: c.tipo, rotulo: c.rotulo, leitura: c.leitura, frase: frases[i], trecho: m[0] });
            return;
          }
        }
      }
    });
    if (!achados.length) return { tipo: "nao_diz", rotulo: "A vaga não diz", leitura: "Nenhuma frase fala do modelo de contrato. Vale perguntar junto com o país.", achados: [] };
    return { tipo: achados[0].tipo, rotulo: achados[0].rotulo, leitura: achados[0].leitura, achados: achados };
  }

  /* ---------- 6. Decisão ---------- */

  var DESCE = { claro: "provavel", provavel: "fraco", fraco: "fraco" };

  function analisar(textoBruto) {
    var texto = String(textoBruto || "").replace(/\r\n?/g, "\n");
    var frases = dividirFrases(texto);
    var sinais = [];
    var fusos = [];
    var remotosSoltos = 0;

    frases.forEach(function (fr) {
      var t = fr.t;
      var aqui = [];
      function add(s, m) {
        s.frase = fr;
        s.trecho = m ? m[0] : "";
        s.ini = m ? m.index : 0;
        s.fim = m ? m.index + m[0].length : 0;
        aqui.push(s);
      }

      var excluiu = false;
      for (var e = 0; e < EXCLUI.length && !excluiu; e++) {
        var me = casar(EXCLUI[e], t);
        if (me) {
          add({ tipo: "contra", nivel: "exclui", id: "exclui", leitura: "A frase exclui o Brasil ou a América Latina pelo nome." }, me);
          excluiu = true;
        }
      }

      if (!excluiu) {
        var contra = null;
        for (var c = 0; c < CONTRA.length && !contra; c++) {
          var mc = casar(CONTRA[c], t);
          if (mc) {
            var rc = CONTRA[c];
            contra = { tipo: "contra", id: rc.id, nivel: rc.nivelDe ? rc.nivelDe(mc, t) : rc.nivel, leitura: typeof rc.leitura === "function" ? rc.leitura(mc, t) : rc.leitura };
            add(contra, mc);
          }
        }
        var jaExplicito = false;
        FAVOR.forEach(function (rf) {
          if (rf.id === "latam" && jaExplicito) return;
          rf.re.lastIndex = 0;
          var mf;
          while ((mf = rf.re.exec(t))) {
            if (mf[0] === "") {
              rf.re.lastIndex++;
              continue;
            }
            var cl = rf.classificar(mf, t);
            if (!cl) continue;
            /* Favor genérico dentro do próprio trecho contra ("anywhere in the US") não conta. */
            if (contra && cl.tipo === "favor" && cl.nivel === "generico" && mf.index < contra.fim && mf.index + mf[0].length > contra.ini) continue;
            if (cl.tipo === "ambiguo" && aqui.length) break;
            cl.id = cl.id || rf.id;
            add(cl, mf);
            if (cl.tipo === "favor" && cl.nivel === "brasil") jaExplicito = true;
            break;
          }
        });
      }

      var fz = lerFuso(t);
      if (fz) {
        fz.frase = fr;
        fusos.push(fz);
        if (fz.inclui) add({ tipo: "favor", nivel: "fuso", id: "fuso", leitura: "O horário pedido é compatível com Brasília. Sinal fraco: fuso não é país." }, null);
        else if (!aqui.length) add({ tipo: "ambiguo", id: "fuso", leitura: "Fala de horário, não de país." }, null);
      }

      if (!aqui.length) {
        for (var a = 0; a < AMBIGUOS.length; a++) {
          var ma = AMBIGUOS[a].re.exec(t);
          if (ma) {
            if (AMBIGUOS[a].id === "remoto" && ++remotosSoltos > 2) break;
            add({ tipo: "ambiguo", id: AMBIGUOS[a].id, leitura: AMBIGUOS[a].leitura }, ma);
            break;
          }
        }
      }

      /* Um favor fraco não deve esconder um favor ou contra mais forte na mesma frase. */
      var temForte = aqui.some(function (s) {
        return s.tipo !== "ambiguo";
      });
      aqui.forEach(function (s) {
        if (s.tipo === "ambiguo" && temForte) return;
        sinais.push(s);
      });
    });

    function pegar(tipo, niveis) {
      for (var n = 0; n < niveis.length; n++) {
        for (var i = 0; i < sinais.length; i++) {
          var s = sinais[i];
          if (s.tipo !== tipo) continue;
          if (niveis[n] === "brasil_ctx" ? s.nivel === "brasil" && !s.semContexto : s.nivel === niveis[n]) return s;
        }
      }
      return null;
    }

    var exclui = pegar("contra", ["exclui"]);
    var favE = pegar("favor", ["brasil_ctx", "brasil", "latam"]);
    var contra = pegar("contra", ["duro", "rotulo"]);
    var favG = pegar("favor", ["generico"]);
    var favF = pegar("favor", ["fuso"]);
    var ambiguos = sinais.filter(function (s) {
      return s.tipo === "ambiguo";
    });

    var r = { veredito: "incerto", confianca: null, conflito: false, motivo: "", prova: null, contraprova: null, explicacaoConflito: "" };

    if (exclui) {
      r.veredito = "nao";
      r.confianca = "claro";
      r.prova = exclui;
      r.motivo = "A vaga exclui o Brasil ou a América Latina pelo nome.";
    } else if (favE) {
      r.veredito = "aceita";
      r.prova = favE;
      if (favE.nivel === "brasil" && !favE.semContexto) {
        r.confianca = "claro";
        r.motivo = "A vaga cita o Brasil pelo nome ao falar de onde contrata.";
      } else if (favE.nivel === "brasil") {
        r.confianca = "provavel";
        r.motivo = "A vaga cita o Brasil, mas a frase não fala com clareza de contratação.";
      } else {
        r.confianca = "provavel";
        r.motivo = "A vaga cita a América Latina, não o Brasil pelo nome. Algumas empresas contratam só em parte da região.";
      }
      if (contra) {
        r.conflito = true;
        r.contraprova = contra;
        r.confianca = DESCE[r.confianca];
        r.explicacaoConflito = "A vaga cita o Brasil ou a América Latina e também traz uma restrição. A menção pelo nome vence, mas a restrição pode valer para parte das contratações. Confirme antes de investir tempo.";
      }
    } else if (contra) {
      r.veredito = "nao";
      r.prova = contra;
      r.confianca = contra.nivel === "duro" ? "claro" : "provavel";
      r.motivo = contra.nivel === "duro" ? "A vaga traz uma restrição de país que deixa o Brasil de fora." : "O local da vaga aponta para outro país ou região, sem citar o Brasil.";
      if (favG) {
        r.conflito = true;
        r.contraprova = favG;
        r.confianca = DESCE[r.confianca];
        r.explicacaoConflito = "A vaga tem uma frase genérica a favor e uma restrição explícita contra. A restrição vence: frase genérica costuma ser texto padrão da empresa, e a exigência específica é a que vale para esta vaga.";
      }
    } else if (favG) {
      r.veredito = "aceita";
      r.confianca = "provavel";
      r.prova = favG;
      r.motivo = "A vaga diz que contrata em qualquer lugar e não traz restrição de país. O Brasil não aparece pelo nome.";
    } else if (favF) {
      r.veredito = "aceita";
      r.confianca = "fraco";
      r.prova = favF;
      r.motivo = "A vaga só fala de horário, e o horário é compatível com Brasília. Fuso não é país: confirme antes de investir tempo.";
    } else {
      r.motivo = ambiguos.length ? "A vaga fala de trabalho remoto, mas nenhuma frase diz de onde você pode trabalhar." : "Não achamos nenhuma frase sobre país, região ou fuso.";
    }

    /* Validador: a prova tem de existir no texto, palavra por palavra. Sem frase, sem veredito. */
    if (r.prova && texto.indexOf(r.prova.frase.t) === -1) {
      r.veredito = "incerto";
      r.confianca = null;
      r.prova = null;
      r.conflito = false;
      r.contraprova = null;
    }

    /* Categoria de cada frase para o destaque no texto. */
    var porFrase = {};
    sinais.forEach(function (s) {
      var k = s.frase.i;
      var peso = s.tipo === "contra" && s.nivel === "exclui" ? 5 : s.tipo === "favor" && (s.nivel === "brasil" || s.nivel === "latam") ? 4 : s.tipo === "contra" ? 3 : s.tipo === "favor" ? 2 : 1;
      if (!porFrase[k] || peso > porFrase[k].peso) porFrase[k] = { peso: peso, tipo: s.tipo, leitura: s.leitura };
    });
    frases.forEach(function (fr) {
      var p = porFrase[fr.i];
      fr.tipo = p ? p.tipo : null;
      fr.leitura = p ? p.leitura : "";
      fr.prova = !!(r.prova && r.prova.frase === fr);
    });

    r.texto = texto;
    r.frases = frases;
    r.sinais = sinais;
    r.ambiguos = ambiguos;
    r.contrato = lerContrato(frases);
    r.fuso = fusos;
    r.mostrarPergunta = r.veredito === "incerto" || r.confianca === "fraco" || r.conflito;
    r.pergunta = montarPergunta(r);
    return r;
  }

  /* ---------- 7. Pergunta para o recrutador (em inglês) ---------- */

  function montarPergunta(r) {
    var p = ["Hi, thanks for posting this role."];
    if (r.conflito) p.push("The posting has two location notes that seem to point in different directions, so I'd like to confirm before applying: is this position open to candidates based in Brazil?");
    else if (r.veredito === "aceita" && r.confianca === "fraco") p.push("The posting mentions working hours but not location, so I'd like to confirm before applying: is this position open to candidates based in Brazil?");
    else p.push("Before I apply, one quick question: is this position open to candidates based in Brazil?");
    var zona = null;
    for (var i = 0; i < r.fuso.length; i++) {
      if (r.fuso[i].tipo === "zona" && Math.abs(r.fuso[i].dif) <= 3 && r.fuso[i].dif !== 0) {
        zona = r.fuso[i].zona;
        break;
      }
    }
    p.push("I work remotely from Brazil (UTC-3)" + (zona ? " and can overlap with " + zona + " working hours." : "."));
    if (r.contrato.tipo === "nao_diz") p.push("Could you also share the engagement model (contractor, employer of record or local employee)?");
    p.push("Thank you!");
    return p.join(" ");
  }

  global.AceitaBrasil = { analisar: analisar, dividirFrases: dividirFrases, lerFuso: lerFuso, BRASILIA: BRASILIA };
})(typeof window !== "undefined" ? window : globalThis);
