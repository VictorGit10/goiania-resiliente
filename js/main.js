/* =====================================================================
   Goiânia Resiliente · comportamento da página
   ---------------------------------------------------------------------
   Os textos e links que mudam ficam em dados/:
     dados/convidados.js → perfis dos participantes
     dados/sessoes.js    → descrição e resumo de cada sessão
     dados/acervo.js     → vídeos, slides, transcrições, fotos, relatórios
   A programação (horários, títulos e nomes) fica no próprio index.html.
   Este arquivo junta as três coisas. Sem ele, a página continua legível:
   só não aparecem os perfis, os materiais e os resumos.
   ===================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------
     Menu e abas (como no site original)
     ------------------------------------------------------------------ */
  var toggle = document.getElementById("menuToggle");
  var menu = document.getElementById("menu");
  var atalhoAcervo = document.querySelector(".topbar-acervo");

  function fecharMenu(devolverFoco) {
    menu.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    if (devolverFoco) toggle.focus();
  }

  toggle.addEventListener("click", function () {
    var aberto = menu.classList.toggle("open");
    toggle.setAttribute("aria-expanded", aberto ? "true" : "false");
  });
  menu.addEventListener("click", function (e) {
    if (e.target.tagName === "A") fecharMenu(false);
  });
  if (atalhoAcervo) {
    atalhoAcervo.addEventListener("click", function () { fecharMenu(false); });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && menu.classList.contains("open")) fecharMenu(true);
  });

  var tabs = document.querySelectorAll(".tab");
  var paineis = { "tab-dia1": "painel-dia1", "tab-dia2": "painel-dia2" };
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      tabs.forEach(function (t) { t.setAttribute("aria-selected", "false"); });
      tab.setAttribute("aria-selected", "true");
      Object.keys(paineis).forEach(function (id) {
        var p = document.getElementById(paineis[id]);
        p.classList.toggle("ativo", id === tab.id);
      });
    });
  });

  /* ------------------------------------------------------------------
     Utilidades
     ------------------------------------------------------------------ */
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }
  /* Compara nomes sem diferenciar acentos, maiúsculas ou tipo de apóstrofo */
  function normaliza(t) {
    return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  }
  /* Só aceita links http(s) ou caminhos dentro do próprio site */
  function linkSeguro(url) {
    url = String(url || "").trim();
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.indexOf("//") === 0) return "";
    return url;
  }
  function semTitulo(nome) { return nome.replace(/^(dr|dra|prof|profa|dep)\.?\s+/i, ""); }
  function iniciais(nome) {
    var partes = semTitulo(nome).split(/\s+/);
    return (partes[0].charAt(0) + (partes.length > 1 ? partes[partes.length - 1].charAt(0) : "")).toUpperCase();
  }
  function ehPdf(url) { return /\.pdf($|[?#])/i.test(url); }
  function ehExterno(url) { return /^https?:/i.test(url); }

  /* Texto com parágrafos, "## subtítulo", "- lista" e **negrito** */
  function negrito(destino, linha) {
    linha.split(/(\*\*[^*]+\*\*)/).forEach(function (parte) {
      if (/^\*\*[^*]+\*\*$/.test(parte)) destino.appendChild(el("strong", null, parte.slice(2, -2)));
      else if (parte) destino.appendChild(document.createTextNode(parte));
    });
  }
  function textoRico(texto) {
    var box = el("div", "texto-rico");
    String(texto || "").replace(/\r/g, "").trim().split(/\n\s*\n/).forEach(function (bloco) {
      var linhas = bloco.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      if (!linhas.length) return;
      if (/^##\s+/.test(linhas[0])) {
        box.appendChild(el("h4", null, linhas.shift().replace(/^##\s+/, "")));
        if (!linhas.length) return;
      }
      if (linhas.every(function (l) { return /^[-•]\s+/.test(l); })) {
        var ul = el("ul");
        linhas.forEach(function (l) { var li = el("li"); negrito(li, l.replace(/^[-•]\s+/, "")); ul.appendChild(li); });
        box.appendChild(ul);
      } else {
        var p = el("p");
        negrito(p, linhas.join(" "));
        box.appendChild(p);
      }
    });
    return box;
  }
  function primeiroParagrafo(texto) {
    var blocos = String(texto || "").replace(/\r/g, "").trim().split(/\n\s*\n/);
    for (var i = 0; i < blocos.length; i++) {
      var b = blocos[i].trim();
      if (b && !/^##\s+/.test(b)) return b.replace(/\*\*/g, "");
    }
    return "";
  }
  function teaserResumo(texto) {
    var p = primeiroParagrafo(texto);
    if (p.length <= 220) return p;
    var corte = p.slice(0, 220);
    var fim = corte.lastIndexOf(". ");
    if (fim < 120) fim = Math.max(corte.lastIndexOf("; "), corte.lastIndexOf(", "));
    if (fim > 120) corte = corte.slice(0, fim + 1);
    var limpo = corte.trim();
    if (/[.!?]$/.test(limpo)) return limpo;
    return limpo + "…";
  }

  /* ------------------------------------------------------------------
     Sessões: o índice de todas as atividades com código (id="sessao-…")
     ------------------------------------------------------------------ */
  var textosSessao = window.GR_SESSOES || {};
  var sessoes = {};
  var ordemSessoes = [];
  document.querySelectorAll(".sessao[id^='sessao-']").forEach(function (box) {
    var id = box.id.replace(/^sessao-/, "");
    var details = box.querySelector("details");
    var painel = box.closest(".painel");
    var tab = painel && document.querySelector('[aria-controls="' + painel.id + '"]');
    var dia = tab ? tab.textContent.trim() : "";
    if (!dia) {
      var ant = box.previousElementSibling;
      while (ant && !ant.classList.contains("ed24-dia")) ant = ant.previousElementSibling;
      dia = ant ? ant.textContent.trim() : "";
    }
    var titulo = details ? details.querySelector("summary").firstChild.textContent.trim()
                         : box.querySelector(".conteudo").textContent.trim();
    var s = {
      id: id, box: box, details: details, tab: tab,
      edicao: /^2024-/.test(id) ? "2024" : "2026",
      dia: dia, hora: box.querySelector(".hora").textContent.trim(),
      titulo: titulo.replace(/^Painel · /, ""),
      textos: textosSessao[id] || {}
    };
    sessoes[id] = s;
    ordemSessoes.push(s);
  });
  function rotuloSessao(s) { return [s.dia, s.hora].filter(Boolean).join(" · ") + " — " + s.titulo; }

  var modal = document.getElementById("perfilModal");
  function abrirSessao(s, suave) {
    if (!s) return;
    if (modal && modal.open) modal.close();
    if (s.tab && s.tab.getAttribute("aria-selected") !== "true") s.tab.click();
    if (s.details) s.details.open = true;
    s.box.scrollIntoView({ behavior: suave === false ? "auto" : "smooth", block: "start" });
  }

  /* ------------------------------------------------------------------
     Participantes: liga os nomes da programação 2026 aos perfis
     ------------------------------------------------------------------ */
  var convidados = (Array.isArray(window.GR_CONVIDADOS) ? window.GR_CONVIDADOS : [])
    .filter(function (c) { return c && c.id && c.nome; });
  var perfis = {};
  var porNome = {};
  var agenda = {};
  var pessoas = {};      /* todos os nomes da programação 2026 */
  convidados.forEach(function (c) {
    perfis[c.id] = c;
    agenda[c.id] = [];
    (c.naProgramacao || []).concat([c.nome]).forEach(function (n) { porNome[normaliza(n)] = c; });
  });
  var participantesDaSessao = {};

  document.querySelectorAll("#programacao .papel").forEach(function (papel) {
    var alvo = papel.lastElementChild;
    if (!alvo || alvo.classList.contains("label")) return;
    var box = papel.closest(".sessao");
    var s = box && sessoes[box.id.replace(/^sessao-/, "")];
    var funcao = papel.querySelector(".label").textContent.trim();
    var frag = document.createDocumentFragment();
    var achou = false;
    alvo.textContent.split(" · ").forEach(function (parte, i) {
      if (i > 0) frag.appendChild(document.createTextNode(" · "));
      var m = parte.match(/^\s*([^(]+?)\s*(?:\((.*)\))?\s*$/);
      var nome = m ? m[1] : parte.trim();
      var inst = m && m[2] ? m[2] : "";
      var c = porNome[normaliza(nome)];
      /* Lista geral: só pessoas (ignora siglas soltas como "SECTI-GO") */
      if (/[a-zà-ú]/.test(nome)) {
        var chave = c ? "perfil:" + c.id : normaliza(semTitulo(nome));
        var p = pessoas[chave] || (pessoas[chave] = { nome: c ? c.nome : nome, inst: "", perfil: c, sessoes: [] });
        if (!p.inst && inst) p.inst = inst;
        if (s && !p.sessoes.some(function (x) { return x.s === s; })) p.sessoes.push({ s: s, funcao: funcao });
      }
      if (!c) { frag.appendChild(document.createTextNode(parte)); return; }
      achou = true;
      var a = el("a", "conv-link", nome);
      a.href = "#convidado-" + c.id;
      a.setAttribute("data-convidado", c.id);
      frag.appendChild(a);
      if (inst) frag.appendChild(document.createTextNode(" (" + inst + ")"));
      if (s) {
        if (!agenda[c.id].some(function (x) { return x.s === s && x.funcao === funcao; })) agenda[c.id].push({ s: s, funcao: funcao });
        var lista = participantesDaSessao[s.id] || (participantesDaSessao[s.id] = []);
        if (lista.indexOf(c) < 0) lista.push(c);
      }
    });
    if (achou) { alvo.textContent = ""; alvo.appendChild(frag); }
  });

  /* Foto: se o arquivo não existir, fica o quadro com as iniciais */
  function fotoDe(c, classe) {
    var box = el("div", classe);
    box.appendChild(el("span", classe === "conv-foto" ? "conv-iniciais" : "mini-iniciais", iniciais(c.nome)));
    if (classe === "conv-foto") box.appendChild(el("span", "conv-embreve", "Foto em breve"));
    var img = el("img");
    img.alt = classe === "conv-foto" ? "Foto de " + c.nome : "";
    img.loading = "lazy";
    img.addEventListener("error", function () { img.remove(); box.classList.add("sem-foto"); });
    img.src = "assets/img/convidados/" + c.id + ".jpg";
    box.appendChild(img);
    return box;
  }

  function linkSessao(s, texto) {
    var a = el("a", null, texto || s.titulo);
    a.href = "#sessao-" + s.id;
    return a;
  }

  function cartaoConvidado(c) {
    var art = el("article", "convidado");
    art.id = "convidado-" + c.id;
    art.appendChild(fotoDe(c, "conv-foto"));
    var txt = el("div", "conv-texto");
    txt.appendChild(el("strong", "conv-nome", c.nome));
    if (c.cargo) txt.appendChild(el("span", "cargo", c.cargo));
    if (c.resumo) txt.appendChild(el("p", "conv-resumo", c.resumo));
    if (c.minibio && c.minibio !== c.resumo) {
      var d = el("details", "ler-mais");
      d.appendChild(el("summary", null, "Ler biografia completa"));
      d.appendChild(el("p", null, c.minibio));
      txt.appendChild(d);
    }
    var lista = agenda[c.id] || [];
    if (lista.length) {
      var ag = el("div", "conv-agenda");
      ag.appendChild(el("span", "label", "Na programação"));
      var ul = el("ul");
      lista.forEach(function (x) {
        var li = el("li");
        li.appendChild(el("span", "conv-quando", [x.s.dia, x.s.hora, x.funcao].filter(Boolean).join(" · ")));
        li.appendChild(linkSessao(x.s));
        ul.appendChild(li);
      });
      ag.appendChild(ul);
      txt.appendChild(ag);
    }
    art.appendChild(txt);
    return art;
  }

  var gridConv = document.getElementById("convidadosGrid");
  if (gridConv) {
    var visiveis = convidados.filter(function (c) { return !c.ocultoNoGrid; });
    visiveis.forEach(function (c) { gridConv.appendChild(cartaoConvidado(c)); });
    /* Preenche as células vazias no fim da grade com o fundo da seção,
       sem criar cartões. As colunas mudam com a largura, então cada
       preenchimento vale só para um dos layouts (veja o CSS). */
    var faltam3 = (3 - visiveis.length % 3) % 3;
    var faltam2 = (2 - visiveis.length % 2) % 2;
    for (var f3 = 0; f3 < faltam3; f3++) gridConv.appendChild(el("div", "conv-filler conv-filler-3"));
    for (var f2 = 0; f2 < faltam2; f2++) gridConv.appendChild(el("div", "conv-filler conv-filler-2"));
  }

  /* Lista com todos os participantes da 2ª edição, em ordem alfabética */
  var listaTodos = document.getElementById("todosLista");
  if (listaTodos) {
    Object.keys(pessoas).map(function (k) { return pessoas[k]; })
      .sort(function (a, b) { return normaliza(semTitulo(a.nome)).localeCompare(normaliza(semTitulo(b.nome)), "pt-BR"); })
      .forEach(function (p) {
        var li = el("li");
        var quem = el("div", "todos-quem");
        if (p.perfil) {
          var a = el("a", "conv-link", p.nome);
          a.href = "#convidado-" + p.perfil.id;
          a.setAttribute("data-convidado", p.perfil.id);
          quem.appendChild(a);
        } else {
          quem.appendChild(el("strong", null, p.nome));
        }
        var inst = p.perfil && p.perfil.cargo ? p.perfil.cargo : p.inst;
        if (inst) quem.appendChild(el("span", "cargo", inst));
        li.appendChild(quem);
        var ativ = el("div", "todos-sessoes");
        p.sessoes.forEach(function (x) {
          var linha = el("span");
          linha.appendChild(el("span", "conv-quando", [x.s.dia.replace(/ · .*/, ""), x.s.hora, x.funcao].join(" · ")));
          linha.appendChild(linkSessao(x.s));
          ativ.appendChild(linha);
        });
        li.appendChild(ativ);
        listaTodos.appendChild(li);
      });
    var conta = document.getElementById("todosConta");
    if (conta) conta.textContent = listaTodos.children.length + " nomes";
  }

  /* A lista geral começa fechada. Os atalhos ("Ver todos os participantes")
     abrem o bloco antes de rolar até ele. */
  var blocoTodos = document.getElementById("todos-participantes");
  if (blocoTodos && blocoTodos.tagName === "DETAILS") {
    var abrirTodos = function () { blocoTodos.open = true; };
    var cabecaTodos = blocoTodos.querySelector(".todos-cabeca");
    if (cabecaTodos && listaTodos) {
      cabecaTodos.setAttribute("aria-label", "Todos os participantes: " + listaTodos.children.length + " nomes. Abrir ou fechar a lista.");
    }
    document.addEventListener("click", function (e) {
      var atalho = e.target.closest && e.target.closest('a[href="#todos-participantes"]');
      if (atalho) abrirTodos();
    });
    if (window.location.hash === "#todos-participantes") abrirTodos();
    window.addEventListener("hashchange", function () {
      if (window.location.hash === "#todos-participantes") abrirTodos();
    });
  }

  /* Janela do perfil: abre sem sair do lugar. Sem <dialog>, o link leva ao cartão. */
  var abrirPerfil = null;
  if (modal && typeof modal.showModal === "function") {
    var corpo = document.getElementById("perfilCorpo");
    document.getElementById("perfilFechar").addEventListener("click", function () { modal.close(); });
    modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });
    abrirPerfil = function (c) {
      if (!c) return;
      corpo.textContent = "";
      var art = cartaoConvidado(c);
      art.removeAttribute("id");
      corpo.appendChild(art);
      var ver = el("a", "modal-todos", "Ver todos os participantes →");
      ver.href = "#todos-participantes";
      ver.addEventListener("click", function () { modal.close(); });
      corpo.appendChild(ver);
      if (!modal.open) modal.showModal();
      corpo.scrollTop = 0;
    };
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a.conv-link");
      if (!a) return;
      var c = perfis[a.getAttribute("data-convidado")];
      if (!c) return;
      e.preventDefault();
      abrirPerfil(c);
    });
  }

  /* ------------------------------------------------------------------
     Acervo: materiais de dados/acervo.js + resumos de dados/sessoes.js
     ------------------------------------------------------------------ */
  var TIPOS = {
    resumos: "Resumos", videos: "Vídeos", apresentacoes: "Apresentações",
    transcricoes: "Transcrições", fotos: "Fotos", relatorios: "Relatórios", artigos: "Artigos"
  };
  var TIPO_CURTO = {
    resumos: "Resumo", videos: "Vídeo", apresentacoes: "Slides",
    transcricoes: "Transcrição", fotos: "Fotos", relatorios: "Relatório", artigos: "Documento"
  };
  function idYoutube(url) {
    var m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }
  function rotuloLink(item, url) {
    if (item.tipo === "resumos") return "Ler resumo →";
    if (idYoutube(url)) return "Assistir no YouTube ↗";
    if (ehPdf(url)) return "Abrir PDF ↗";
    if (item.tipo === "transcricoes") {
      if (/\.md($|[?#])/i.test(url)) return "Baixar transcrição (.md) ↓";
      return "Ler transcrição →";
    }
    if (item.tipo === "fotos") return ehExterno(url) ? "Ver fotos ↗" : "Ver fotos →";
    return "Abrir ↗";
  }
  function abrirEmNovaAba(a, url) {
    if (ehExterno(url) || ehPdf(url)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
  }

  var acervo = (Array.isArray(window.GR_ACERVO) ? window.GR_ACERVO : []).filter(function (i) {
    if (!i || !i.tipo || !i.titulo) return false;
    if (i.link && !linkSeguro(i.link)) { if (window.console) console.warn("Acervo: link ignorado", i.link); return false; }
    if (String(i.edicao) === "2026" && !linkSeguro(i.link)) return false;
    if (i.sessao && !sessoes[i.sessao] && window.console) console.warn("Acervo: sessão desconhecida", i.sessao);
    return true;
  });
  /* Cada resumo publicado em dados/sessoes.js vira um cartão "Resumo" */
  ordemSessoes.forEach(function (s) {
    if (String(s.textos.resumo || "").trim()) {
      var linkResumo = /^d[12]-/.test(s.id) ? "sessao.html?sessao=" + s.id + "#resumo" : "#sessao-" + s.id;
      acervo.push({ tipo: "resumos", edicao: Number(s.edicao), sessao: s.id,
                    titulo: "Resumo da sessão", link: linkResumo });
    }
  });

  /* Materiais com link, por sessão */
  var materiaisDaSessao = {};
  acervo.forEach(function (i) {
    if (i.sessao && linkSeguro(i.link) && i.tipo !== "resumos") {
      (materiaisDaSessao[i.sessao] || (materiaisDaSessao[i.sessao] = [])).push(i);
    }
  });

  /* Avisos sem link somem quando já existe material com link do mesmo tipo e edição */
  var publicados = {};
  acervo.forEach(function (i) { if (linkSeguro(i.link)) publicados[i.tipo + "|" + i.edicao] = true; });
  var itensAcervo = acervo
    .map(function (i, n) { return { i: i, n: n }; })
    .filter(function (o) { return linkSeguro(o.i.link) || !publicados[o.i.tipo + "|" + o.i.edicao]; })
    .sort(function (a, b) {
      var sa = a.i.sessao && sessoes[a.i.sessao], sb = b.i.sessao && sessoes[b.i.sessao];
      return (Number(b.i.edicao) || 0) - (Number(a.i.edicao) || 0) ||
             (linkSeguro(b.i.link) ? 1 : 0) - (linkSeguro(a.i.link) ? 1 : 0) ||
             (sa ? ordemSessoes.indexOf(sa) : 999) - (sb ? ordemSessoes.indexOf(sb) : 999) ||
             a.n - b.n;
    })
    .map(function (o) { return o.i; });

  var CURTOS = {
    "d1-abertura": "Abertura",
    "d1-cidades-cerrado": "Cidades",
    "d1-goiania-onde-estamos": "Goiânia",
    "d1-governanca": "Governança",
    "d1-monitoramento": "Monitoramento",
    "d1-matchmaking": "Matchmaking",
    "d1-gestao-municipal": "Gestão",
    "d2-saude-emergencias": "Saúde",
    "d2-transicao-energetica": "Energia",
    "d2-juarez-paragominas": "Juárez e Curitiba",
    "d2-paragominas": "Paragominas",
    "d2-encerramento": "Encerramento",
    "2024-abertura": "Abertura 2024",
    "2024-cerrado": "Cerrado 2024",
    "2024-niteroi": "Niterói 2024",
    "2024-estrategias": "Estratégias 2024",
    "2024-debate": "Debate 2024"
  };
  function rotuloCurtoSessao(s) {
    if (CURTOS[s.id]) return CURTOS[s.id];
    return s.titulo.split(":")[0].split(" — ")[0].slice(0, 26);
  }

  var gridAcervo = document.getElementById("acervoGrid");
  if (gridAcervo) {
    var grupoAtual = null;
    var diaAtual = null;
    var linhaAtual = null;
    itensAcervo.forEach(function (item) {
      var url = linkSeguro(item.link);
      var s = item.sessao && sessoes[item.sessao];
      var grupo = s ? s.id : "edicao-" + item.edicao;
      if (grupo !== grupoAtual) {
        var tituloGrupo = s ? rotuloCurtoSessao(s) : "Materiais gerais";
        var rotuloDia = s
          ? (s.edicao === "2024" ? "Edição 2024" :
             (String(s.dia).indexOf("Dia 1") === 0 ? "Dia 1 · 25 de novembro" : "Dia 2 · 26 de novembro"))
          : "Edição " + item.edicao;
        if (rotuloDia !== diaAtual) {
          gridAcervo.appendChild(el("div", "acervo-dia-divisor", rotuloDia));
          diaAtual = rotuloDia;
        }
        var blocoGrupo = el("details", "acervo-bloco");
        blocoGrupo.setAttribute("data-grupo", grupo);
        var resumoGrupo = el("summary", "acervo-grupo");
        if (s) resumoGrupo.setAttribute("title", s.titulo);
        resumoGrupo.appendChild(el("span", "acervo-grupo-nome", tituloGrupo));
        var metaGrupo = el("span", "acervo-grupo-meta");
        metaGrupo.appendChild(el("b", null, "0"));
        metaGrupo.appendChild(el("span", "acervo-grupo-unidade", " materiais"));
        resumoGrupo.appendChild(metaGrupo);
        var setaGrupo = el("span", "acervo-seta");
        setaGrupo.setAttribute("aria-hidden", "true");
        resumoGrupo.appendChild(setaGrupo);
        blocoGrupo.appendChild(resumoGrupo);
        blocoGrupo.addEventListener("toggle", atualizarRotuloExpandir);
        if (s) {
          var tituloSessao = el("p", "acervo-sessao-titulo");
          tituloSessao.appendChild(document.createTextNode(s.titulo + " · "));
          var linkTituloSessao = linkSessao(s, "Ver a sessão →");
          linkTituloSessao.setAttribute("aria-label", "Ver a sessão " + s.titulo);
          tituloSessao.appendChild(linkTituloSessao);
          blocoGrupo.appendChild(tituloSessao);
        }
        linhaAtual = el("div", "acervo-linha");
        linhaAtual.setAttribute("data-grupo", grupo);
        blocoGrupo.appendChild(linhaAtual);
        gridAcervo.appendChild(blocoGrupo);
        grupoAtual = grupo;
      }
      var art = el("article", "item" + (url ? " publicado" : ""));
      art.setAttribute("data-tipo", item.tipo);
      art.setAttribute("data-edicao", String(item.edicao || ""));
      art.setAttribute("data-sessao", s ? s.id : "");
      art.setAttribute("data-grupo", grupo);
      art.setAttribute("data-busca", normaliza([
        item.titulo,
        item.texto || "",
        TIPOS[item.tipo] || item.tipo,
        s ? s.titulo : "",
        s ? s.dia : "",
        item.status || ""
      ].join(" ")));
      var yt = url && idYoutube(url);
      if (yt) {
        var th = el("a", "item-thumb");
        th.href = url; th.target = "_blank"; th.rel = "noopener noreferrer";
        th.setAttribute("aria-label", "Assistir: " + item.titulo);
        var im = el("img");
        im.src = "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg";
        im.alt = ""; im.loading = "lazy";
        th.appendChild(im);
        th.appendChild(el("span", "item-play", "▶"));
        art.appendChild(th);
      }
      art.appendChild(el("span", "tipo", "Edição " + item.edicao + " · " + (TIPOS[item.tipo] || item.tipo)));
      if (!s && item.painel) {
        art.appendChild(el("span", "item-painel", item.painel));
      }
      art.appendChild(el("strong", null, item.titulo));
      if (item.texto) art.appendChild(el("p", "item-texto", item.texto));
      if (url) {
        var a = el("a", "item-link", rotuloLink(item, url));
        a.href = url;
        if (/\.md($|[?#])/i.test(url)) a.download = "";
        abrirEmNovaAba(a, url);
        art.appendChild(a);
      } else {
        art.appendChild(el("span", "status", item.status || (String(item.edicao) === "2026" ? "Ainda não publicado" : "Em breve")));
      }
      linhaAtual.appendChild(art);
    });
  }

  /* ------------------------------------------------------------------
     Detalhe de cada sessão: descrição, perfis, materiais e resumo
     ------------------------------------------------------------------ */
  function bloco(rotulo) {
    var b = el("div", "papel sessao-bloco");
    b.appendChild(el("span", "label", rotulo));
    var conteudo = el("div", "sessao-bloco-conteudo");
    b.appendChild(conteudo);
    return { box: b, conteudo: conteudo };
  }

  ordemSessoes.forEach(function (s) {
    if (!s.details) return;
    var detalhe = s.details.querySelector(".detalhe");
    if (detalhe && /^d[12]-/.test(s.id)) {
      var abrirSessao = el("a", "sessao-abrir", "Abrir a sessão →");
      abrirSessao.href = "sessao.html?sessao=" + s.id;
      detalhe.insertBefore(abrirSessao, detalhe.firstChild);
    }
    var textos = s.textos;
    var mats = materiaisDaSessao[s.id] || [];
    var temResumo = !!String(textos.resumo || "").trim();

    /* Descrição da mesa, antes dos nomes */
    if (String(textos.descricao || "").trim()) {
      detalhe.insertBefore(el("p", "sessao-descricao", textos.descricao.trim()), detalhe.firstChild);
    }

    /* Resumo: teaser curto + link para a página completa */
    if (temResumo) {
      var br = bloco("Resumo");
      var teaser = teaserResumo(textos.resumo);
      if (teaser) br.conteudo.appendChild(el("p", "sessao-teaser", teaser));
      if (/^d[12]-/.test(s.id)) {
        var verResumo = el("a", "sessao-ver-resumo", "Ler o resumo completo →");
        verResumo.href = "sessao.html?sessao=" + s.id + "#resumo";
        br.conteudo.appendChild(verResumo);
      } else {
        var d = el("details", "ler-mais sessao-resumo");
        d.appendChild(el("summary", null, "Ler o resumo da sessão"));
        d.appendChild(textoRico(textos.resumo));
        br.conteudo.appendChild(d);
      }
      detalhe.appendChild(br.box);
    }

    /* Perfis de quem está na sessão */
    var gente = participantesDaSessao[s.id] || [];
    if (gente.length) {
      var bp = bloco("Perfis");
      var lista = el("div", "perfis-mini");
      gente.forEach(function (c) {
        var a = el("a", "conv-link perfil-mini");
        a.href = "#convidado-" + c.id;
        a.setAttribute("data-convidado", c.id);
        a.appendChild(fotoDe(c, "mini-foto"));
        var t = el("span", "perfil-mini-texto");
        t.appendChild(el("strong", null, c.nome));
        if (c.cargo) t.appendChild(el("span", null, c.cargo));
        a.appendChild(t);
        lista.appendChild(a);
      });
      bp.conteudo.appendChild(lista);
      detalhe.appendChild(bp.box);
    }

    /* Materiais (slides, vídeo, transcrição…) */
    if (mats.length || s.edicao === "2026") {
      var bm = bloco("Materiais");
      if (mats.length) {
        var ml = el("div", "sessao-materiais");
        mats.forEach(function (i) {
          var url = linkSeguro(i.link);
          var a = el("a", "sessao-material");
          a.href = url;
          abrirEmNovaAba(a, url);
          a.appendChild(el("span", "sessao-material-tipo", TIPO_CURTO[i.tipo] || i.tipo));
          a.appendChild(el("span", null, i.titulo + (ehExterno(url) || ehPdf(url) ? " ↗" : "")));
          ml.appendChild(a);
        });
        bm.conteudo.appendChild(ml);
      } else {
        bm.conteudo.appendChild(el("span", "sessao-embreve", "Os materiais desta sessão (slides, vídeo e transcrição) serão publicados aqui após o evento."));
      }
      detalhe.appendChild(bm.box);
    }

    /* Selos na linha da sessão: o que já está publicado */
    var tipos = [];
    mats.forEach(function (i) { var t = TIPO_CURTO[i.tipo]; if (t && tipos.indexOf(t) < 0) tipos.push(t); });
    if (temResumo) tipos.push("Resumo");
    if (tipos.length) {
      var selo = el("span", "sessao-selo", tipos.join(" · "));
      var summary = s.details.querySelector("summary");
      summary.insertBefore(selo, summary.querySelector(".seta"));
    }
  });

  /* ------------------------------------------------------------------
     Filtros do acervo: edição, sessão e tipo
     ------------------------------------------------------------------ */
  var vazio = document.getElementById("acervoVazio");
  var filtro = { tipo: "todos", edicao: "2026", sessao: "", busca: "" };
  var chipsTipo = document.querySelectorAll(".chip[data-filtro]");
  var chipsEdicao = document.querySelectorAll(".chip[data-edicao]");
  var boxSessao = document.getElementById("filtrosSessao");
  var filtrosToggle = document.getElementById("acervoFiltrosToggle");
  var filtrosBox = document.getElementById("acervoFiltros");
  var filtrosResumo = document.getElementById("acervoFiltrosResumo");
  var filtrosAtivo = document.getElementById("acervoFiltrosAtivo");

  function fecharFiltrosMobile() {
    if (!filtrosBox || !filtrosToggle || window.innerWidth > 900) return;
    var focoDentro = filtrosBox.contains(document.activeElement);
    filtrosBox.classList.remove("aberto");
    filtrosToggle.setAttribute("aria-expanded", "false");
    if (focoDentro) filtrosToggle.focus();
  }

  if (filtrosToggle && filtrosBox) {
    filtrosToggle.addEventListener("click", function () {
      var aberto = filtrosBox.classList.toggle("aberto");
      filtrosToggle.setAttribute("aria-expanded", aberto ? "true" : "false");
    });
  }

  function marcar(grupo, chip) {
    grupo.forEach(function (c) { c.setAttribute("aria-pressed", c === chip ? "true" : "false"); });
  }

  function atualizarChipsTipo() {
    var cont = {};
    var total = 0;
    itensAcervo.forEach(function (item) {
      if (!linkSeguro(item.link)) return;
      if (filtro.edicao === "todas" || String(item.edicao) === filtro.edicao) {
        cont[item.tipo] = (cont[item.tipo] || 0) + 1;
        total++;
      }
    });
    chipsTipo.forEach(function (chip) {
      var t = chip.getAttribute("data-filtro");
      var alvo = chip.querySelector("[data-conta-tipo]");
      if (t === "todos") {
        if (alvo) alvo.textContent = String(total);
        return;
      }
      if (alvo) alvo.textContent = String(cont[t] || 0);
      chip.style.display = (cont[t] || 0) > 0 ? "" : "none";
    });
    if (filtro.tipo !== "todos" && !(cont[filtro.tipo] > 0)) {
      filtro.tipo = "todos";
      marcar(chipsTipo, chipsTipo[0]);
    }
  }

  function construirChipsSessao() {
    if (!boxSessao) return;
    boxSessao.querySelectorAll(".chip-sessao").forEach(function (c) { c.remove(); });
    var cont = {};
    itensAcervo.forEach(function (item) {
      if ((filtro.tipo === "todos" || item.tipo === filtro.tipo) &&
          (filtro.edicao === "todas" || String(item.edicao) === filtro.edicao) &&
          item.sessao) {
        cont[item.sessao] = (cont[item.sessao] || 0) + 1;
      }
    });
    var todas = el("button", "chip chip-sessao", "Todas");
    todas.type = "button";
    todas.setAttribute("data-sessao", "");
    todas.setAttribute("aria-pressed", filtro.sessao ? "false" : "true");
    todas.addEventListener("click", function () {
      filtro.sessao = "";
      aplicarFiltros();
    });
    boxSessao.appendChild(todas);

    var selectSessao = document.getElementById("filtroSessaoSelect");
    if (selectSessao) {
      selectSessao.textContent = "";
      var optTodas = document.createElement("option");
      optTodas.value = "";
      optTodas.textContent = "Todas as sessões";
      selectSessao.appendChild(optTodas);
    }

    ordemSessoes.forEach(function (s) {
      if (filtro.edicao !== "todas" && s.edicao !== filtro.edicao) return;
      var n = cont[s.id] || 0;
      if (!n) return;
      var rotulo = (filtro.edicao === "todas" && s.edicao === "2024" ? "2024 · " : "") + rotuloCurtoSessao(s);
      var chip = el("button", "chip chip-sessao", rotulo + " (" + n + ")");
      chip.type = "button";
      chip.setAttribute("data-sessao", s.id);
      chip.setAttribute("title", s.titulo);
      chip.setAttribute("aria-label", s.titulo + " — " + n + " materiais");
      chip.setAttribute("aria-pressed", filtro.sessao === s.id ? "true" : "false");
      chip.addEventListener("click", function () {
        filtro.sessao = filtro.sessao === s.id ? "" : s.id;
        aplicarFiltros();
      });
      boxSessao.appendChild(chip);
      if (selectSessao) {
        var opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = rotulo + " (" + n + ")";
        selectSessao.appendChild(opt);
      }
    });
    if (filtro.sessao && !cont[filtro.sessao]) filtro.sessao = "";
    if (selectSessao) selectSessao.value = filtro.sessao;
  }

  var contagemAcervo = document.getElementById("acervoContagem");
  var limparAcervo = document.getElementById("acervoLimpar");
  var expandirAcervo = document.getElementById("acervoExpandir");

  function blocosVisiveis() {
    return Array.prototype.slice.call(document.querySelectorAll("#acervoGrid .acervo-bloco")).filter(function (b) {
      return !b.hidden;
    });
  }

  function atualizarRotuloExpandir() {
    if (!expandirAcervo) return;
    var blocos = blocosVisiveis();
    var todosAbertos = blocos.length > 0 && blocos.every(function (b) { return b.open; });
    expandirAcervo.textContent = todosAbertos ? "Recolher tudo" : "Expandir tudo";
  }

  if (expandirAcervo) {
    expandirAcervo.addEventListener("click", function () {
      var blocos = blocosVisiveis();
      var todosAbertos = blocos.length > 0 && blocos.every(function (b) { return b.open; });
      blocos.forEach(function (b) { b.open = !todosAbertos; });
      atualizarRotuloExpandir();
    });
  }

  function atualizarContagem(n) {
    if (contagemAcervo) {
      var ativo = !!(filtro.busca || filtro.sessao || filtro.tipo !== "todos" || filtro.edicao !== "2026");
      contagemAcervo.textContent = n + (n === 1 ? " material" : " materiais") +
        (ativo ? " encontrados" : " publicados · edição " + (filtro.edicao === "todas" ? "todas" : filtro.edicao));
    }
    if (limparAcervo) {
      limparAcervo.hidden = !(filtro.busca || filtro.tipo !== "todos" ||
        filtro.edicao !== "2026" || filtro.sessao);
    }
  }

  function aplicarFiltros() {
    var ativo = !!(filtro.busca || filtro.sessao || filtro.tipo !== "todos" || filtro.edicao !== "2026");
    var termo = normaliza(filtro.busca);
    var visiveis = 0;
    var publicados = 0;
    var ultimoVisivel = null;
    document.querySelectorAll("#acervoGrid .item").forEach(function (item) {
      var ok = (filtro.tipo === "todos" || item.getAttribute("data-tipo") === filtro.tipo) &&
               (filtro.edicao === "todas" || item.getAttribute("data-edicao") === filtro.edicao) &&
               (!filtro.sessao || item.getAttribute("data-sessao") === filtro.sessao) &&
               (!termo || (item.getAttribute("data-busca") || "").indexOf(termo) !== -1);
      item.style.display = ok ? "" : "none";
      if (ok) {
        visiveis++;
        if (item.classList.contains("publicado")) publicados++;
      }
    });
    document.querySelectorAll("#acervoGrid .acervo-bloco").forEach(function (bloco) {
      var linha = bloco.querySelector(".acervo-linha");
      var visiveisNoBloco = [];
      if (linha) {
        linha.querySelectorAll(".item").forEach(function (item) {
          item.classList.remove("sem-borda-dir", "com-borda-topo", "ultimo-visivel");
          if (item.style.display !== "none") visiveisNoBloco.push(item);
        });
      }
      var conta = bloco.querySelector(".acervo-grupo-meta b");
      var unidade = bloco.querySelector(".acervo-grupo-unidade");
      if (conta) conta.textContent = String(visiveisNoBloco.length);
      if (unidade) unidade.textContent = visiveisNoBloco.length === 1 ? " material" : " materiais";
      bloco.hidden = visiveisNoBloco.length === 0;
      bloco.open = !bloco.hidden && ativo;
      if (!bloco.hidden) ultimoVisivel = bloco;
      if (linha) {
        var colunas = visiveisNoBloco.length === 1 ? 1 :
          (visiveisNoBloco.length === 2 || visiveisNoBloco.length === 4) ? 2 : 3;
        linha.setAttribute("data-colunas", String(colunas));
        visiveisNoBloco.forEach(function (item, i) {
          if ((i + 1) % colunas === 0) item.classList.add("sem-borda-dir");
          if (i >= colunas) item.classList.add("com-borda-topo");
        });
        if (visiveisNoBloco.length) {
          visiveisNoBloco[visiveisNoBloco.length - 1].classList.add("ultimo-visivel");
        }
      }
    });
    document.querySelectorAll("#acervoGrid .acervo-bloco").forEach(function (b) {
      b.classList.remove("ultimo-bloco");
    });
    if (ultimoVisivel) ultimoVisivel.classList.add("ultimo-bloco");
    document.querySelectorAll("#acervoGrid .acervo-dia-divisor").forEach(function (divisor) {
      var proximo = divisor.nextElementSibling;
      var temVisivel = false;
      while (proximo && !proximo.classList.contains("acervo-dia-divisor")) {
        if (proximo.classList.contains("acervo-bloco") && !proximo.hidden) {
          temVisivel = true;
          break;
        }
        proximo = proximo.nextElementSibling;
      }
      divisor.hidden = !temVisivel;
    });
    if (vazio) vazio.hidden = visiveis > 0;
    document.querySelectorAll(".chip-sessao").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-sessao") === (filtro.sessao || "") ? "true" : "false");
    });
    var selectSessaoAtual = document.getElementById("filtroSessaoSelect");
    if (selectSessaoAtual) selectSessaoAtual.value = filtro.sessao;
    atualizarContagem(publicados);
    if (filtrosAtivo) {
      var nomeAtivo = "";
      if (filtro.tipo !== "todos") nomeAtivo = TIPOS[filtro.tipo] || filtro.tipo;
      else if (filtro.sessao && sessoes[filtro.sessao]) nomeAtivo = rotuloCurtoSessao(sessoes[filtro.sessao]);
      filtrosAtivo.textContent = nomeAtivo ? " · " + nomeAtivo : "";
    }
    if (expandirAcervo) expandirAcervo.hidden = visiveis === 0;
    atualizarRotuloExpandir();
    fecharFiltrosMobile();
  }

  function escolherEdicao(valor) {
    chipsEdicao.forEach(function (c) { if (c.getAttribute("data-edicao") === valor) marcar(chipsEdicao, c); });
    filtro.edicao = valor;
    filtro.sessao = "";
    if (filtrosResumo) filtrosResumo.textContent = valor === "todas" ? "todas" : valor;
    atualizarChipsTipo();
    construirChipsSessao();
    aplicarFiltros();
  }

  chipsTipo.forEach(function (chip) {
    chip.addEventListener("click", function () {
      marcar(chipsTipo, chip);
      filtro.tipo = chip.getAttribute("data-filtro");
      construirChipsSessao();
      aplicarFiltros();
    });
  });
  chipsEdicao.forEach(function (chip) {
    chip.addEventListener("click", function () { escolherEdicao(chip.getAttribute("data-edicao")); });
  });
  document.querySelectorAll("[data-ir-edicao]").forEach(function (a) {
    a.addEventListener("click", function () { escolherEdicao(a.getAttribute("data-ir-edicao")); });
  });

  function limparFiltros() {
    filtro.busca = "";
    filtro.tipo = "todos";
    filtro.sessao = "";
    var campo = document.getElementById("acervoBusca");
    if (campo) campo.value = "";
    if (chipsTipo.length) marcar(chipsTipo, chipsTipo[0]);
    escolherEdicao("2026");
  }

  var campoBusca = document.getElementById("acervoBusca");
  var timerAcervo = null;
  if (campoBusca) {
    campoBusca.addEventListener("input", function () {
      clearTimeout(timerAcervo);
      timerAcervo = setTimeout(function () {
        filtro.busca = campoBusca.value;
        aplicarFiltros();
      }, 120);
    });
  }
  if (limparAcervo) limparAcervo.addEventListener("click", limparFiltros);

  var selectSessaoCampo = document.getElementById("filtroSessaoSelect");
  if (selectSessaoCampo) {
    selectSessaoCampo.addEventListener("change", function () {
      filtro.sessao = selectSessaoCampo.value;
      aplicarFiltros();
    });
  }

  atualizarChipsTipo();
  construirChipsSessao();
  aplicarFiltros();

  /* ------------------------------------------------------------------
     Endereços diretos: #sessao-… abre a sessão; #convidado-… mostra o perfil
     ------------------------------------------------------------------ */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#sessao-"]');
    if (!a || a.classList.contains("sessao-copiar")) return;
    var s = sessoes[a.getAttribute("href").slice(8)];
    if (!s) return;
    e.preventDefault();
    if (history.pushState) history.pushState(null, "", "#sessao-" + s.id);
    abrirSessao(s);
  });
  function seguirEndereco(suave) {
    var h = decodeURIComponent(location.hash || "");
    if (/^#sessao-/.test(h)) abrirSessao(sessoes[h.slice(8)], suave);
    else if (/^#convidado-/.test(h)) {
      var alvo = document.getElementById(h.slice(1));
      if (alvo) alvo.scrollIntoView();
      else if (abrirPerfil) abrirPerfil(perfis[h.slice(11)]);
    }
    else if (h === "#todos-participantes") {
      var lista = document.getElementById("todos-participantes");
      if (lista) {
        if (lista.tagName === "DETAILS") lista.open = true;
        lista.scrollIntoView();
      }
    }
  }
  window.addEventListener("hashchange", function () { seguirEndereco(true); });
  seguirEndereco(false);

  /* Fontes e imagens terminam de carregar depois do primeiro salto e podem
     deslocar a página. Reancora o endereço direto, a menos que a pessoa já
     tenha começado a rolar. */
  var usuarioMexeu = false;
  ["wheel", "touchstart", "keydown", "click"].forEach(function (ev) {
    window.addEventListener(ev, function () { usuarioMexeu = true; }, { passive: true, once: true });
  });
  function alvoDoHash() {
    var h = decodeURIComponent(location.hash || "");
    if (/^#sessao-/.test(h)) return sessoes[h.slice(8)] && sessoes[h.slice(8)].box;
    if (/^#convidado-/.test(h)) return document.getElementById(h.slice(1));
    if (h === "#todos-participantes") return document.getElementById("todos-participantes");
    return null;
  }
  var jaReancorou = false;
  function reancorar() {
    if (usuarioMexeu) return;
    var alvo = alvoDoHash();
    if (!alvo) return;
    /* O primeiro ajuste sempre acontece. Nos seguintes, se a pessoa já
       rolou para longe do alvo, não puxa a página de volta. */
    if (jaReancorou) {
      var r = alvo.getBoundingClientRect();
      if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
    }
    seguirEndereco(false);
    jaReancorou = true;
  }
  window.addEventListener("load", reancorar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reancorar);

  /* Ano no rodapé */
  document.getElementById("ano").textContent = new Date().getFullYear();
})();
