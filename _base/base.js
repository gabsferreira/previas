/*
 * Kit dos protótipos de Novos Negócios da Rebase.
 * Monta sozinho a faixa "Protótipo" e a folha "o que é real e o que é simulado".
 *
 * No HTML do protótipo, antes deste script, declare:
 *   <script>
 *     window.PROTOTIPO = {
 *       nome: "Núcleo Web",
 *       real: ["...", "..."],        // o que funciona de verdade nesta prévia
 *       simulado: ["...", "..."],    // o que é encenado
 *       hipoteses: ["...", "..."],   // preço, datas, vagas, números: tudo que ainda não foi confirmado
 *     };
 *   </script>
 * e deixe <div class="app"> como raiz. A faixa entra como primeiro filho de .app.
 */
(function () {
  var P = window.PROTOTIPO || { nome: "Protótipo", real: [], simulado: [], hipoteses: [] };

  function el(tag, attrs, filhos) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) {
      n.appendChild(f);
    });
    return n;
  }

  function lista(titulo, itens, classe) {
    if (!itens || !itens.length) return null;
    var ul = el("ul", { class: "lista marcada" + (classe ? " " + classe : "") });
    itens.forEach(function (t) {
      ul.appendChild(el("li", { text: t }));
    });
    return el("div", { class: "pilha-s" }, [el("p", { class: "eyebrow", text: titulo }), ul]);
  }

  function abrirFolha() {
    var fundo = el("div", { class: "folha-fundo", role: "dialog", "aria-modal": "true", "aria-label": "O que é real e o que é simulado" });
    var folha = el("div", { class: "folha" });
    folha.appendChild(el("p", { class: "eyebrow", text: "Protótipo · " + P.nome }));
    folha.appendChild(el("h2", { text: "O que é real e o que é simulado" }));
    [lista("Funciona de verdade aqui", P.real), lista("Simulado", P.simulado, "fora"), lista("Hipóteses a confirmar", P.hipoteses, "fora")].forEach(function (b) {
      if (b) folha.appendChild(b);
    });
    folha.appendChild(el("p", { class: "pequeno mudo", text: "Dados de exemplo são fictícios. Prévia em link não listado: nada aqui está à venda nem foi enviado." }));
    var fechar = el("button", { class: "btn fantasma bloco", type: "button", text: "Fechar" });
    fechar.addEventListener("click", function () {
      fundo.remove();
    });
    fundo.addEventListener("click", function (e) {
      if (e.target === fundo) fundo.remove();
    });
    folha.appendChild(fechar);
    fundo.appendChild(folha);
    document.body.appendChild(fundo);
    fechar.focus({ preventScroll: true });
    folha.scrollTop = 0;
  }

  function montar() {
    var app = document.querySelector(".app");
    if (!app || app.querySelector(".proto-barra")) return;
    var barra = el("div", { class: "proto-barra" });
    barra.appendChild(el("span", { text: "Protótipo · dados de exemplo" }));
    var b = el("button", { type: "button", text: "Real ou simulado?" });
    b.addEventListener("click", abrirFolha);
    barra.appendChild(b);
    app.insertBefore(barra, app.firstChild);
  }

  /* Aviso curto: window.aviso("Texto") */
  window.aviso = function (texto, ms) {
    var antigo = document.querySelector(".aviso");
    if (antigo) antigo.remove();
    var a = el("div", { class: "aviso", role: "status", text: texto });
    document.body.appendChild(a);
    setTimeout(function () {
      a.remove();
    }, ms || 2600);
  };
  window.abrirRealOuSimulado = abrirFolha;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar);
  else montar();
})();
