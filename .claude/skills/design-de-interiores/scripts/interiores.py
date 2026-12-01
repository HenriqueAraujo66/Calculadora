#!/usr/bin/env python3
"""Ferramentas visuais da skill design-de-interiores.

Somente biblioteca padrão (Python 3.9+). Subcomandos:

  imagem     gera/edita uma imagem a partir de um prompt (e opcionalmente uma foto)
  variacoes  gera N propostas de redecoração de um cômodo, em paralelo
  produtos   busca onde comprar itens (Google Shopping via SerpApi)
  estilos    lista os estilos disponíveis

Chaves (variáveis de ambiente ou arquivo .env no diretório atual / ~/.config/interiores/.env):
  GEMINI_API_KEY       geração direta pela API do Google Gemini
  OPENROUTER_API_KEY   geração via OpenRouter (alternativa)
  SERPAPI_API_KEY      busca de produtos
"""
from __future__ import annotations

import argparse
import base64
import concurrent.futures as cf
import datetime as dt
import json
import mimetypes
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ESTILOS_JSON = AQUI / "estilos.json"

MODELOS = {
    "gemini": {
        "rapido": os.environ.get("INTERIORES_MODELO_RAPIDO", "gemini-2.5-flash-image"),
        "pro": os.environ.get("INTERIORES_MODELO_PRO", "gemini-3-pro-image-preview"),
    },
    "openrouter": {
        "rapido": os.environ.get("INTERIORES_MODELO_RAPIDO_OR", "google/gemini-2.5-flash-image"),
        "pro": os.environ.get("INTERIORES_MODELO_PRO_OR", "google/gemini-3-pro-image-preview"),
    },
}

NIVEIS = {
    "leve": (
        "LIGHT refresh only: change wall paint colors, decorative objects, cushions, throws, art, "
        "plants and lamps. Keep ALL existing furniture, flooring, ceiling, curtains and fixed finishes exactly as they are."
    ),
    "medio": (
        "MEDIUM makeover: you may also change curtains, rugs, wall coverings (wallpaper, panels, slatted wood), "
        "light fixtures and upholstery colors. Keep the existing furniture pieces in the same positions and shapes."
    ),
    "completo": (
        "FULL redecoration: you may replace and add furniture, rugs, curtains, lighting and all decor, "
        "with a functional layout and realistic circulation. Do not change architecture."
    ),
    "reforma": (
        "RENOVATION: you may also change flooring, ceiling (plaster lining, coves), built-in joinery and finishes. "
        "Walls, doors and windows must still stay in the same place."
    ),
}

REGRAS_FIXAS = (
    "Photorealistic interior photograph. Keep EXACTLY the same camera position, angle, focal length and framing as the input photo. "
    "Keep the room architecture identical: same walls, windows, doors, columns, ceiling height and room proportions. "
    "Respect real-world scale and ergonomics. Natural, believable lighting consistent with the windows. "
    "No people, no text, no watermark."
)


# ---------------------------------------------------------------- utilidades

def carregar_env() -> None:
    for caminho in (Path.cwd() / ".env", Path.home() / ".config" / "interiores" / ".env"):
        if not caminho.is_file():
            continue
        for linha in caminho.read_text(encoding="utf-8").splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            chave, valor = linha.split("=", 1)
            os.environ.setdefault(chave.strip(), valor.strip().strip('"').strip("'"))


def slug(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", texto.lower()).strip("-") or "item"


def ler_imagem(caminho: Path) -> tuple[str, str]:
    mime = mimetypes.guess_type(caminho.name)[0] or "image/jpeg"
    return mime, base64.b64encode(caminho.read_bytes()).decode()


def post_json(url: str, corpo: dict, headers: dict, timeout: int = 300) -> dict:
    req = urllib.request.Request(
        url, data=json.dumps(corpo).encode(), method="POST",
        headers={"Content-Type": "application/json", **headers},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        detalhe = e.read().decode(errors="replace")[:800]
        raise RuntimeError(f"HTTP {e.code} em {urllib.parse.urlsplit(url).netloc}: {detalhe}") from None


def escolher_provedor(pedido: str | None) -> str:
    if pedido:
        return pedido
    if os.environ.get("GEMINI_API_KEY"):
        return "gemini"
    if os.environ.get("OPENROUTER_API_KEY"):
        return "openrouter"
    sys.exit("Erro: defina GEMINI_API_KEY ou OPENROUTER_API_KEY (ambiente ou .env).")


# ---------------------------------------------------------- geração de imagem

def gerar_gemini(prompt: str, entrada: Path | None, modelo: str, resolucao: str, proporcao: str | None) -> bytes:
    chave = os.environ.get("GEMINI_API_KEY") or sys.exit("Erro: GEMINI_API_KEY não definida.")
    partes: list[dict] = []
    if entrada:
        mime, dados = ler_imagem(entrada)
        partes.append({"inline_data": {"mime_type": mime, "data": dados}})
    partes.append({"text": prompt})
    config: dict = {"responseModalities": ["TEXT", "IMAGE"]}
    img_cfg: dict = {}
    if resolucao != "1K":  # modelos "flash" só aceitam o padrão; 2K/4K é para o modelo pro
        img_cfg["imageSize"] = resolucao
    if proporcao:
        img_cfg["aspectRatio"] = proporcao
    if img_cfg:
        config["imageConfig"] = img_cfg
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"
    resp = post_json(url, {"contents": [{"parts": partes}], "generationConfig": config}, {"x-goog-api-key": chave})
    for cand in resp.get("candidates", []):
        for parte in cand.get("content", {}).get("parts", []):
            dados = parte.get("inlineData") or parte.get("inline_data")
            if dados and dados.get("data"):
                return base64.b64decode(dados["data"])
    raise RuntimeError("A resposta não trouxe imagem: " + json.dumps(resp)[:600])


def gerar_openrouter(prompt: str, entrada: Path | None, modelo: str, resolucao: str, proporcao: str | None) -> bytes:
    chave = os.environ.get("OPENROUTER_API_KEY") or sys.exit("Erro: OPENROUTER_API_KEY não definida.")
    conteudo: list[dict] = [{"type": "text", "text": prompt}]
    if entrada:
        mime, dados = ler_imagem(entrada)
        conteudo.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{dados}"}})
    corpo: dict = {"model": modelo, "modalities": ["image", "text"],
                   "messages": [{"role": "user", "content": conteudo}]}
    img_cfg = {"image_size": resolucao} if resolucao != "1K" else {}
    if proporcao:
        img_cfg["aspect_ratio"] = proporcao
    if img_cfg:
        corpo["image_config"] = img_cfg
    resp = post_json("https://openrouter.ai/api/v1/chat/completions", corpo, {"Authorization": f"Bearer {chave}"})
    for escolha in resp.get("choices", []):
        for img in escolha.get("message", {}).get("images", []) or []:
            url = img.get("image_url", {}).get("url", "")
            if url.startswith("data:"):
                return base64.b64decode(url.split(",", 1)[1])
    raise RuntimeError("A resposta não trouxe imagem: " + json.dumps(resp)[:600])


def gerar(prompt: str, entrada: Path | None, saida: Path, provedor: str, qualidade: str,
          resolucao: str, proporcao: str | None) -> Path:
    modelo = MODELOS[provedor][qualidade]
    fn = gerar_gemini if provedor == "gemini" else gerar_openrouter
    dados = fn(prompt, entrada, modelo, resolucao, proporcao)
    saida.parent.mkdir(parents=True, exist_ok=True)
    if dados[:4] == b"\x89PNG":
        saida = saida.with_suffix(".png")
    elif dados[:3] == b"\xff\xd8\xff":
        saida = saida.with_suffix(".jpg")
    saida.write_bytes(dados)
    return saida


# ------------------------------------------------------------- subcomandos

def carregar_estilos() -> list[dict]:
    return json.loads(ESTILOS_JSON.read_text(encoding="utf-8"))


def montar_prompt(estilo: dict, nivel: str, ambiente: str, briefing: str) -> str:
    partes = [
        f"Redecorate this {ambiente or 'room'} in the following style: {estilo['prompt']}.",
        NIVEIS[nivel],
    ]
    if briefing:
        partes.append(f"Client brief (must be respected): {briefing}.")
    partes.append(REGRAS_FIXAS)
    return " ".join(partes)


def cmd_estilos(_args) -> None:
    for e in carregar_estilos():
        print(f"{e['id']:<24} {e['nome']:<24} ({e['tonalidade']})")


def cmd_imagem(args) -> None:
    provedor = escolher_provedor(args.provedor)
    entrada = Path(args.entrada) if args.entrada else None
    saida = Path(args.saida or f"{dt.datetime.now():%Y-%m-%d-%H%M%S}-{slug(args.prompt[:40])}.png")
    caminho = gerar(args.prompt, entrada, saida, provedor, args.qualidade, args.resolucao, args.proporcao)
    print(caminho)


def cmd_variacoes(args) -> None:
    foto = Path(args.foto)
    if not foto.is_file():
        sys.exit(f"Erro: foto não encontrada: {foto}")
    estilos = {e["id"]: e for e in carregar_estilos()}
    if args.estilos:
        ids = [s.strip() for s in args.estilos.split(",") if s.strip()]
        faltando = [i for i in ids if i not in estilos]
        if faltando:
            sys.exit(f"Erro: estilos desconhecidos: {', '.join(faltando)}. Use o subcomando 'estilos'.")
    else:
        ids = list(estilos)[: args.n]
    niveis = [n.strip() for n in args.nivel.split(",")]
    for n in niveis:
        if n not in NIVEIS:
            sys.exit(f"Erro: nível inválido '{n}'. Opções: {', '.join(NIVEIS)}")

    pasta = Path(args.pasta)
    (pasta / "propostas").mkdir(parents=True, exist_ok=True)
    trabalhos = []
    for i, estilo_id in enumerate(ids):
        nivel = niveis[i % len(niveis)]
        nome = f"{i + 1:02d}-{estilo_id}-{nivel}"
        trabalhos.append({
            "arquivo": str(pasta / "propostas" / f"{nome}.png"),
            "estilo": estilo_id, "nivel": nivel,
            "prompt": montar_prompt(estilos[estilo_id], nivel, args.ambiente, args.briefing),
        })

    if args.simular:
        print(json.dumps(trabalhos, ensure_ascii=False, indent=2))
        return

    provedor = escolher_provedor(args.provedor)

    def rodar(t: dict) -> dict:
        try:
            t["arquivo"] = str(gerar(t["prompt"], foto, Path(t["arquivo"]), provedor,
                                     args.qualidade, args.resolucao, None))
            t["ok"] = True
        except Exception as e:  # noqa: BLE001 - registrar e seguir com as demais
            t["ok"], t["erro"] = False, str(e)
        print(("OK   " if t["ok"] else "ERRO ") + t["arquivo"] + ("" if t["ok"] else f"  -> {t['erro']}"),
              flush=True)
        return t

    with cf.ThreadPoolExecutor(max_workers=args.paralelo) as ex:
        resultados = list(ex.map(rodar, trabalhos))

    manifesto = {"foto": str(foto), "ambiente": args.ambiente, "briefing": args.briefing,
                 "provedor": provedor, "qualidade": args.qualidade, "gerado_em": dt.datetime.now().isoformat(),
                 "propostas": resultados}
    (pasta / "manifest.json").write_text(json.dumps(manifesto, ensure_ascii=False, indent=2), encoding="utf-8")
    ok = sum(r["ok"] for r in resultados)
    print(f"\n{ok}/{len(resultados)} propostas geradas em {pasta / 'propostas'}")
    if ok == 0:
        sys.exit(1)


def cmd_produtos(args) -> None:
    chave = os.environ.get("SERPAPI_API_KEY") or sys.exit("Erro: SERPAPI_API_KEY não definida.")
    itens = json.loads(Path(args.itens).read_text(encoding="utf-8")) if Path(args.itens).is_file() \
        else json.loads(args.itens)

    def buscar(item: dict) -> dict:
        params = {"engine": "google_shopping", "q": item["busca"], "gl": "br", "hl": "pt-br",
                  "location": "Brazil", "api_key": chave}
        url = "https://serpapi.com/search.json?" + urllib.parse.urlencode(params)
        try:
            with urllib.request.urlopen(url, timeout=60) as resp:
                dados = json.loads(resp.read().decode())
        except Exception as e:  # noqa: BLE001
            return {**item, "erro": str(e), "resultados": []}
        res = []
        for r in dados.get("shopping_results", [])[: args.max]:
            res.append({"titulo": r.get("title"), "loja": r.get("source"), "preco": r.get("price"),
                        "preco_num": r.get("extracted_price"), "link": r.get("product_link") or r.get("link"),
                        "nota": r.get("rating"), "avaliacoes": r.get("reviews")})
        return {**item, "resultados": res}

    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        saida = list(ex.map(buscar, itens))

    pasta = Path(args.pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "produtos.json").write_text(json.dumps(saida, ensure_ascii=False, indent=2), encoding="utf-8")
    linhas = ["# Onde comprar", "", "_Resultados de busca: produtos semelhantes, confira medidas e cor antes de comprar._", ""]
    for it in saida:
        linhas += [f"## {it.get('nome', it['busca'])}", f"Busca: `{it['busca']}`", ""]
        if it.get("erro"):
            linhas += [f"Erro na busca: {it['erro']}", ""]
            continue
        if not it["resultados"]:
            linhas += ["Nenhum resultado.", ""]
            continue
        linhas += ["| Produto | Loja | Preço | Link |", "|---|---|---|---|"]
        for r in it["resultados"]:
            titulo = (r["titulo"] or "").replace("|", "/")
            linhas.append(f"| {titulo} | {r['loja'] or ''} | {r['preco'] or ''} | [ver]({r['link'] or ''}) |")
        linhas.append("")
    (pasta / "produtos.md").write_text("\n".join(linhas), encoding="utf-8")
    print(pasta / "produtos.md")


# ------------------------------------------------------------------- main

def main() -> None:
    carregar_env()
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    def opcoes_geracao(sp):
        sp.add_argument("--provedor", choices=["gemini", "openrouter"], help="padrão: o que tiver chave")
        sp.add_argument("--qualidade", choices=["rapido", "pro"], default="rapido")
        sp.add_argument("--resolucao", choices=["1K", "2K", "4K"], default="1K")

    sp = sub.add_parser("estilos", help="lista estilos")
    sp.set_defaults(fn=cmd_estilos)

    sp = sub.add_parser("imagem", help="gera ou edita uma imagem")
    sp.add_argument("--prompt", required=True)
    sp.add_argument("--entrada", help="foto de entrada (para editar)")
    sp.add_argument("--saida", help="arquivo de saída")
    sp.add_argument("--proporcao", help="ex.: 16:9, 4:3, 1:1")
    opcoes_geracao(sp)
    sp.set_defaults(fn=cmd_imagem)

    sp = sub.add_parser("variacoes", help="gera várias propostas de redecoração")
    sp.add_argument("--foto", required=True)
    sp.add_argument("--pasta", required=True, help="pasta do projeto")
    sp.add_argument("--ambiente", default="", help="ex.: living room, bedroom, kitchen")
    sp.add_argument("--briefing", default="", help="restrições do cliente, em inglês de preferência")
    sp.add_argument("--estilos", help="ids separados por vírgula (padrão: os primeiros N)")
    sp.add_argument("--n", type=int, default=6)
    sp.add_argument("--nivel", default="medio", help="leve, medio, completo, reforma (ou lista alternada)")
    sp.add_argument("--paralelo", type=int, default=4)
    sp.add_argument("--simular", action="store_true", help="só mostra os prompts, sem chamar a API")
    opcoes_geracao(sp)
    sp.set_defaults(fn=cmd_variacoes)

    sp = sub.add_parser("produtos", help="busca onde comprar itens")
    sp.add_argument("--itens", required=True, help='JSON ou arquivo: [{"nome": "...", "busca": "..."}]')
    sp.add_argument("--pasta", required=True)
    sp.add_argument("--max", type=int, default=8)
    sp.set_defaults(fn=cmd_produtos)

    args = p.parse_args()
    try:
        args.fn(args)
    except RuntimeError as e:
        sys.exit(f"Erro: {e}")


if __name__ == "__main__":
    main()
