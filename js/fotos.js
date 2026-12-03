(function () {
  "use strict";

  var fotos = Array.isArray(window.GR_FOTOS) ? window.GR_FOTOS.slice() : [];
  var porDia = { 1: [], 2: [] };

  fotos.forEach(function (foto) {
    if (foto && (foto.dia === 1 || foto.dia === 2) && foto.arquivo && foto.id) {
      porDia[foto.dia].push(foto);
    }
  });

  function caminho(foto, tamanho) {
    return "materiais/2026/fotos/d" + foto.dia + "/" + foto.arquivo + "-" + tamanho + ".webp";
  }

  function driveOriginal(foto) {
    return "https://drive.google.com/file/d/" + foto.id + "/view";
  }

  function preencherContas() {
    var total = porDia[1].length + porDia[2].length;
    document.querySelectorAll("[data-conta-total]").forEach(function (el) {
      el.textContent = String(total);
    });
    [1, 2].forEach(function (dia) {
      document.querySelectorAll('[data-conta-dia="' + dia + '"]').forEach(function (el) {
        el.textContent = String(porDia[dia].length);
      });
    });
  }

  function avisoSemDados() {
    var main = document.querySelector(".fotos-main");
    if (!main) return;
    var aviso = document.createElement("div");
    aviso.className = "fotos-aviso";
    aviso.innerHTML =
      "<p>Não foi possível carregar a lista de fotos nesta página. O álbum completo está no Google Drive:</p>" +
      '<p><a href="https://drive.google.com/drive/folders/1CrjJwgTTQPotJcCk6P2u8FouFo9Elnge" target="_blank" rel="noopener noreferrer">Dia 1 ↗</a> · ' +
      '<a href="https://drive.google.com/drive/folders/126rshq6oKSugLndxtgItbWAuKJOY1Srq" target="_blank" rel="noopener noreferrer">Dia 2 ↗</a></p>';
    main.insertBefore(aviso, main.querySelector(".fotos-dia"));
  }

  function montarGrade(dia) {
    var grade = document.querySelector('.fotos-grade[data-dia="' + dia + '"]');
    if (!grade) return;
    var lista = porDia[dia];
    if (!lista.length) return;

    var frag = document.createDocumentFragment();
    lista.forEach(function (foto, indice) {
      var botao = document.createElement("button");
      botao.type = "button";
      botao.className = "foto";
      botao.dataset.dia = String(dia);
      botao.dataset.indice = String(indice);
      botao.setAttribute("aria-haspopup", "dialog");
      botao.setAttribute("aria-label", "Ampliar foto " + (indice + 1) + " de " + lista.length + " do Dia " + dia);

      var imagem = document.createElement("img");
      imagem.src = caminho(foto, "800");
      imagem.alt = "Dia " + dia + ", foto " + (indice + 1) + " de " + lista.length;
      imagem.width = 800;
      imagem.height = 533;
      imagem.loading = indice < 8 ? "eager" : "lazy";
      imagem.decoding = "async";
      if (dia === 1 && indice === 0) imagem.setAttribute("fetchpriority", "high");

      imagem.addEventListener("error", function () {
        botao.classList.add("falhou");
      });

      botao.appendChild(imagem);
      botao.addEventListener("click", function () {
        abrirFoto(dia, indice);
      });
      frag.appendChild(botao);
    });
    grade.appendChild(frag);
  }

  function colunasAtuais() {
    if (window.innerWidth <= 700) return 2;
    if (window.innerWidth <= 1080) return 3;
    return 4;
  }

  function atualizarFim(dia) {
    var grade = document.querySelector('.fotos-grade[data-dia="' + dia + '"]');
    if (!grade) return;
    var total = porDia[dia].length;
    var colunas = colunasAtuais();
    var resto = total % colunas;
    var fim = grade.querySelector(".fotos-fim");
    if (!resto) {
      if (fim) fim.remove();
      return;
    }
    if (!fim) {
      fim = document.createElement("a");
      fim.className = "fotos-fim";
      grade.appendChild(fim);
    }
    fim.href = dia === 1 ? "#dia-2" : "#inicio";
    fim.setAttribute("aria-label", dia === 1 ? "Ir para o Dia 2" : "Voltar ao topo");
    fim.innerHTML =
      '<span class="label">Fim do Dia ' + dia + "</span>" +
      "<strong>" + (dia === 1 ? "Ver o Dia 2 →" : "Voltar ao topo ↑") + "</strong>";
    fim.classList.toggle("com-borda-topo", total > colunas);
  }

  function atualizarFins() {
    atualizarFim(1);
    atualizarFim(2);
  }

  var modal = document.getElementById("fotoModal");
  var palco = document.getElementById("fotoPalco");
  var imagemGrande = document.getElementById("fotoGrande");
  var contador = document.getElementById("fotoContador");
  var arquivo = document.getElementById("fotoArquivo");
  var linkDrive = document.getElementById("fotoDrive");
  var linkErro = document.getElementById("fotoErroLink");
  var carregando = document.getElementById("fotoCarregando");
  var erro = document.getElementById("fotoErro");
  var botaoAnterior = document.getElementById("fotoAnterior");
  var botaoProxima = document.getElementById("fotoProxima");
  var botaoFechar = document.getElementById("fotoFechar");
  var diaAtual = 1;
  var indiceAtual = 0;
  var ultimoFoco = null;
  var tokenCarregamento = 0;
  var tentouPequena = false;

  function fotoAtual() {
    return porDia[diaAtual] && porDia[diaAtual][indiceAtual];
  }

  function atualizarModal() {
    var foto = fotoAtual();
    if (!foto) return;
    var lista = porDia[diaAtual];
    var n = lista.length;

    contador.textContent = "Dia " + diaAtual + " · " + (indiceAtual + 1) + " de " + n;
    arquivo.textContent = foto.arquivo;
    linkDrive.href = driveOriginal(foto);
    linkErro.href = driveOriginal(foto);
    imagemGrande.alt = "Dia " + diaAtual + ", foto " + (indiceAtual + 1) + " de " + n;
    imagemGrande.width = 1600;
    imagemGrande.height = foto.retrato ? 2400 : 1067;
    imagemGrande.classList.remove("carregada");
    carregando.hidden = false;
    erro.hidden = true;

    botaoAnterior.disabled = indiceAtual === 0;
    botaoProxima.disabled = indiceAtual === n - 1;

    var token = ++tokenCarregamento;
    tentouPequena = false;
    imagemGrande.onload = function () {
      if (token !== tokenCarregamento) return;
      carregando.hidden = true;
      erro.hidden = true;
      imagemGrande.classList.add("carregada");
    };
    imagemGrande.onerror = function () {
      if (token !== tokenCarregamento) return;
      if (!tentouPequena) {
        tentouPequena = true;
        imagemGrande.removeAttribute("srcset");
        imagemGrande.removeAttribute("sizes");
        imagemGrande.width = 800;
        imagemGrande.height = foto.retrato ? 1200 : 533;
        imagemGrande.src = caminho(foto, "800");
        return;
      }
      carregando.hidden = true;
      erro.hidden = false;
    };
    imagemGrande.srcset =
      caminho(foto, "800") + " 800w, " + caminho(foto, "1600") + " 1600w";
    imagemGrande.sizes = "(max-width: 700px) 100vw, 90vw";
    imagemGrande.src = caminho(foto, "1600");

    setTimeout(function () {
      if (token !== tokenCarregamento) return;
      if (imagemGrande.complete && imagemGrande.naturalWidth > 0) {
        carregando.hidden = true;
        erro.hidden = true;
        imagemGrande.classList.add("carregada");
      }
    }, 80);
  }

  function atualizarHash() {
    try {
      history.replaceState(null, "", "#d" + diaAtual + "-" + (indiceAtual + 1));
    } catch (e) {
      /* file:// ou navegador antigo */
    }
  }

  function abrirFoto(dia, indice) {
    if (!porDia[dia] || indice < 0 || indice >= porDia[dia].length) return;
    diaAtual = dia;
    indiceAtual = indice;
    if (!modal.open) {
      ultimoFoco = document.activeElement;
      if (typeof modal.showModal === "function") modal.showModal();
      else modal.setAttribute("open", "");
      document.body.classList.add("foto-aberta");
    }
    atualizarModal();
    atualizarHash();
    botaoFechar.focus({ preventScroll: true });
  }

  function mover(passo) {
    var n = porDia[diaAtual].length;
    var novo = indiceAtual + passo;
    if (novo < 0 || novo >= n) return;
    indiceAtual = novo;
    atualizarModal();
    atualizarHash();
  }

  function irPara(indice) {
    var n = porDia[diaAtual].length;
    if (indice < 0 || indice >= n) return;
    indiceAtual = indice;
    atualizarModal();
    atualizarHash();
  }

  if (modal) {
    botaoFechar.addEventListener("click", function () {
      modal.close();
    });
    botaoAnterior.addEventListener("click", function () {
      mover(-1);
    });
    botaoProxima.addEventListener("click", function () {
      mover(1);
    });
    modal.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        mover(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        mover(1);
      } else if (e.key === "Home") {
        e.preventDefault();
        irPara(0);
      } else if (e.key === "End") {
        e.preventDefault();
        irPara(porDia[diaAtual].length - 1);
      }
    });
    modal.addEventListener("close", function () {
      document.body.classList.remove("foto-aberta");
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch (e) {
        /* file:// */
      }
      if (ultimoFoco && document.contains(ultimoFoco)) {
        ultimoFoco.focus({ preventScroll: true });
      }
    });

    var toqueX = null;
    var toqueY = null;
    palco.addEventListener(
      "touchstart",
      function (e) {
        if (e.touches.length === 1) {
          toqueX = e.touches[0].clientX;
          toqueY = e.touches[0].clientY;
        } else {
          toqueX = null;
        }
      },
      { passive: true }
    );
    palco.addEventListener(
      "touchend",
      function (e) {
        if (toqueX === null) return;
        var dx = e.changedTouches[0].clientX - toqueX;
        var dy = e.changedTouches[0].clientY - toqueY;
        toqueX = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
          mover(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  }

  function abrirDoHash() {
    var m = location.hash.match(/^#d([12])-(\d+)$/);
    if (!m) return;
    var dia = Number(m[1]);
    var indice = Number(m[2]) - 1;
    if (porDia[dia] && indice >= 0 && indice < porDia[dia].length) {
      abrirFoto(dia, indice);
    }
  }

  preencherContas();
  if (!porDia[1].length && !porDia[2].length) {
    avisoSemDados();
    return;
  }
  montarGrade(1);
  montarGrade(2);
  atualizarFins();
  abrirDoHash();

  window.addEventListener("hashchange", function () {
    if (!modal.open) abrirDoHash();
  });

  var timerResize;
  window.addEventListener("resize", function () {
    clearTimeout(timerResize);
    timerResize = setTimeout(atualizarFins, 120);
  });
})();
