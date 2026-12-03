#!/usr/bin/env python3
"""
Gera as imagens da galeria de fotos e o manifesto dados/fotos.js.

- Lê as duas pastas públicas do Google Drive (Dia 1 e Dia 2).
- Baixa uma vez a versão de 1600 px de cada foto (nunca o original de câmera).
- Grava duas versões WebP: 800 px para a grade e 1600 px para a ampliação.
- Mantém a ordem dos arquivos e não sobrescreve o manifesto se a listagem
  vier vazia, incompleta ou com falha de download.

Uso:
  python scripts/atualizar-fotos.py
  python scripts/atualizar-fotos.py --forcar        # regera todas as imagens
  python scripts/atualizar-fotos.py --min 300       # exige ao menos 300 fotos

Requer Pillow. O site não executa este script; ele é uma ferramenta de manutenção.
"""

import argparse
import io
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "materiais" / "2026" / "fotos"
MANIFESTO = RAIZ / "dados" / "fotos.js"

PASTAS = {
    1: "1CrjJwgTTQPotJcCk6P2u8FouFo9Elnge",
    2: "126rshq6oKSugLndxtgItbWAuKJOY1Srq",
}
PASTA_MAE = "1ZAiJJRArRSyx5bTCcPSVm_ZRzbPegogU"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
TIMEOUT = 60
TENTATIVAS = 4
OPERARIOS = 4


def buscar(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resposta:
        if resposta.status != 200:
            raise RuntimeError(f"HTTP {resposta.status}")
        return resposta.read()


def listar(dia: int) -> list[dict]:
    url = f"https://drive.google.com/embeddedfolderview?id={PASTAS[dia]}#list"
    html = buscar(url).decode("utf-8", "replace")
    itens = re.findall(
        r'flip-entry" id="entry-([A-Za-z0-9_-]+)"[\s\S]*?flip-entry-title">([^<]+)</div>',
        html,
    )
    fotos = []
    for id_, nome in itens:
        nome = re.sub(r"^Cópia de ", "", nome)
        nome = re.sub(r"\.jpe?g$", "", nome, flags=re.I)
        numero = re.search(r"(\d+)$", nome)
        if not numero:
            continue
        fotos.append({"dia": dia, "id": id_, "arquivo": nome, "numero": int(numero.group(1))})
    fotos.sort(key=lambda f: f["numero"])
    return fotos


def baixar(foto: dict) -> bytes:
    url = f"https://lh3.googleusercontent.com/d/{foto['id']}=w1600"
    ultimo = None
    for tentativa in range(TENTATIVAS):
        try:
            dados = buscar(url)
            if not dados.startswith(b"\xff\xd8"):
                raise RuntimeError("resposta não é JPEG")
            return dados
        except Exception as erro:  # noqa: BLE001
            ultimo = erro
            time.sleep(1.5 * (tentativa + 1))
    raise RuntimeError(f"{foto['arquivo']}: {ultimo}")


def gravar_webp(imagem: Image.Image, caminho: Path, qualidade: int) -> None:
    temporario = caminho.with_suffix(".tmp")
    imagem.save(temporario, "WEBP", quality=qualidade, method=6)
    os.replace(temporario, caminho)


def processar(foto: dict, forcar: bool) -> dict:
    pasta = DESTINO / f"d{foto['dia']}"
    pequena = pasta / f"{foto['arquivo']}-800.webp"
    grande = pasta / f"{foto['arquivo']}-1600.webp"
    pasta.mkdir(parents=True, exist_ok=True)

    if pequena.exists() and grande.exists() and not forcar:
        with Image.open(grande) as imagem:
            largura, altura = imagem.size
        return {**foto, "retrato": altura > largura, "reaproveitada": True}

    dados = baixar(foto)
    with Image.open(io.BytesIO(dados)) as imagem:
        imagem = imagem.convert("RGB")
        largura, altura = imagem.size
        if largura > 1600:
            imagem = imagem.resize((1600, round(altura * 1600 / largura)), Image.LANCZOS)
        elif largura < 800:
            raise RuntimeError(f"{foto['arquivo']}: imagem pequena ({largura}px)")
        gravar_webp(imagem, grande, 80)
        largura800 = 800
        imagem800 = imagem.resize(
            (largura800, round(imagem.height * largura800 / imagem.width)), Image.LANCZOS
        )
        gravar_webp(imagem800, pequena, 78)
        retrato = imagem.height > imagem.width
    return {**foto, "retrato": retrato, "reaproveitada": False}


def escrever_manifesto(fotos: list[dict]) -> None:
    linhas = [
        "/* =====================================================================",
        "   FOTOS DO SIMPÓSIO — gerado por scripts/atualizar-fotos.py",
        "   Não edite à mão. Rode o script para atualizar a lista e as imagens.",
        f"   {len(fotos)} fotos · Dia 1: {sum(f['dia'] == 1 for f in fotos)} · "
        f"Dia 2: {sum(f['dia'] == 2 for f in fotos)}",
        "   ===================================================================== */",
        "window.GR_FOTOS = [",
    ]
    dia_atual = None
    for foto in fotos:
        if foto["dia"] != dia_atual:
            if dia_atual is not None:
                linhas.append("")
            linhas.append(f"  /* Dia {foto['dia']} */")
            dia_atual = foto["dia"]
        linhas.append(
            f'  {{ dia: {foto["dia"]}, id: "{foto["id"]}", '
            f'arquivo: "{foto["arquivo"]}", retrato: {str(foto["retrato"]).lower()} }},'
        )
    linhas.append("];")
    linhas.append("")
    MANIFESTO.write_text("\n".join(linhas), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--forcar", action="store_true", help="regera mesmo se os arquivos existirem")
    parser.add_argument("--min", type=int, default=300, help="mínimo de fotos para aceitar a listagem")
    args = parser.parse_args()

    todas = []
    for dia in (1, 2):
        fotos = listar(dia)
        print(f"Dia {dia}: {len(fotos)} fotos na pasta")
        if len(fotos) < args.min / 2:
            print(f"ERRO: listagem do Dia {dia} veio incompleta; nada foi alterado.", file=sys.stderr)
            return 1
        todas.extend(fotos)

    if len(todas) < args.min:
        print(f"ERRO: só {len(todas)} fotos listadas; nada foi alterado.", file=sys.stderr)
        return 1

    print(f"Total: {len(todas)} fotos. Baixando/gerando as versões de tela…")
    resultados = []
    falhas = []
    with ThreadPoolExecutor(max_workers=OPERARIOS) as pool:
        futuros = {pool.submit(processar, foto, args.forcar): foto for foto in todas}
        for indice, futuro in enumerate(as_completed(futuros), 1):
            foto = futuros[futuro]
            try:
                resultados.append(futuro.result())
            except Exception as erro:  # noqa: BLE001
                falhas.append(str(erro))
                print(f"  falhou: {erro}", file=sys.stderr)
            if indice % 25 == 0 or indice == len(futuros):
                print(f"  {indice}/{len(futuros)}")

    if falhas:
        print(f"ERRO: {len(falhas)} foto(s) falharam; manifesto não foi alterado.", file=sys.stderr)
        for falha in falhas[:10]:
            print(f"  - {falha}", file=sys.stderr)
        return 1

    resultados.sort(key=lambda f: (f["dia"], f["numero"]))
    escrever_manifesto(resultados)

    tamanho = sum(
        p.stat().st_size for p in DESTINO.rglob("*.webp")
    )
    novas = sum(1 for f in resultados if not f["reaproveitada"])
    print(f"Pronto: {len(resultados)} fotos · {novas} novas · {tamanho / 1024 / 1024:.1f} MB em WebP")
    print(f"Manifesto: {MANIFESTO.relative_to(RAIZ)}")
    print(f"Pastas do Drive: https://drive.google.com/drive/folders/{PASTA_MAE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
