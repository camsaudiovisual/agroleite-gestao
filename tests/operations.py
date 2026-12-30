"""Validação E2E no navegador (Chromium e WebKit) dos 5 recursos operacionais novos."""
from browser import local_server, sync_playwright
import base64
import tempfile
import os

TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


def run(browser, origin, engine):
    ctx = browser.new_context(
        locale="pt-BR",
        timezone_id="America/Fortaleza",
        viewport={"width": 390, "height": 844},
        is_mobile=True,
        has_touch=True,
        accept_downloads=True,
    )
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    p.set_default_timeout(6000)

    def route(name):
        p.evaluate("(h)=>{location.hash=h}", name)
        p.wait_for_timeout(120)

    # 1. Abre o modo exemplo (já inclui piquetes, silagem, dieta e eventos reprodutivos)
    p.goto(origin + "/painel?demo=1#reproducao")
    p.get_by_text("Indicadores reprodutivos").wait_for()
    p.get_by_text("Diagnósticos pendentes").wait_for()
    p.get_by_text("Secagens previstas").wait_for()
    p.get_by_text("Previsões de parto").wait_for()

    # Preview automático no form de evento reprodutivo
    p.get_by_role("button", name="Registrar evento").click()
    p.locator('dialog [name="kind"]').select_option("Inseminação")
    p.locator("dialog .repro-preview").get_by_text("Parto previsto (283d)").wait_for()
    p.get_by_role("button", name="Cancelar").click()

    # 2. Alerta de reprodução abre direto na aba Reprodução + barra de notificações sem line-through
    p.locator('header button[title="Alertas"]').click()
    p.locator("dialog .notify-bar summary").click()
    # Garante que checkbox marcado NÃO tem line-through
    deco = p.locator("dialog .notify-option strong").first.evaluate(
        "el => getComputedStyle(el).textDecorationLine"
    )
    assert "line-through" not in deco, f"Notificação ativa não pode ficar riscada: {deco}"
    with p.expect_download() as dl_ics:
        p.locator("dialog").get_by_role("button", name="Calendário (.ics)").click()
    assert dl_ics.value.suggested_filename.endswith(".ics")
    p.locator("dialog .line").filter(has_text="Diagnóstico de gestação").first.click()
    p.locator('dialog .tabs button[aria-pressed="true"]').filter(has_text="Reprodução").wait_for()
    p.get_by_role("button", name="Fechar").click()

    # 3. Controle de silos/volumosos e exportação rápida de dieta
    route("nutricao")
    p.get_by_text("Controle de silos e volumosos").wait_for()
    p.get_by_text("Silo Trincheira Norte").first.wait_for()
    p.get_by_role("button", name="Editar silo").first.click()
    p.locator('dialog [name="quality"]').select_option("Ótima")
    p.get_by_role("button", name="Salvar").click()
    p.locator("dialog").wait_for(state="hidden")
    p.get_by_text("Qualidade Ótima").first.wait_for()
    p.locator("details summary").filter(has_text="Lactação Alta").click()
    p.locator(".diet-exports").get_by_role("button", name="PDF").wait_for()
    p.locator(".diet-exports").get_by_role("button", name="Excel").wait_for()
    p.locator(".diet-exports").get_by_role("button", name="CSV").wait_for()
    p.locator(".diet-exports").get_by_role("button", name="Copiar").wait_for()

    # 4. Rotação de pastagens
    route("fazendas")
    p.get_by_text("Rotação de pastagens").wait_for()
    p.get_by_text("Piquete 1 · Baixada").wait_for()
    p.get_by_role("button", name="Registrar saída").click()
    assert p.locator('dialog [name="kind"]').input_value() == "Saída"
    p.get_by_role("button", name="Salvar").click()
    p.locator("dialog").wait_for(state="hidden")
    p.get_by_text("Em descanso").first.wait_for()

    # 5. Leitor QR (entrada manual + cadastro rápido) e Etiqueta QR
    route("rebanho")
    p.get_by_role("button", name="Ler QR Code ou código de barras").click()
    p.locator("dialog .scanner-manual input").fill("agroleite:tag:0421")
    p.locator("dialog .scanner-manual").get_by_role("button", name="Buscar").click()
    p.locator("dialog h2").filter(has_text="Jasmim").wait_for()
    p.get_by_role("button", name="Etiqueta QR").click()
    p.locator("#qr-print-area img").wait_for()
    p.locator("#qr-print-area").get_by_text("Brinco 0421").wait_for()
    p.get_by_role("button", name="Fechar").click()

    # Código inexistente oferece cadastro com brinco pré-preenchido
    p.get_by_role("button", name="Ler QR Code ou código de barras").click()
    p.locator("dialog .scanner-manual input").fill("9999")
    p.locator("dialog .scanner-manual").get_by_role("button", name="Buscar").click()
    p.get_by_role("button", name="Cadastrar animal com brinco 9999").click()
    assert p.locator('dialog [name="tag"]').input_value() == "9999"
    p.get_by_role("button", name="Cancelar").click()

    # 6. Comprovante em lançamento financeiro (upload e visualização)
    route("financeiro")
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tf.write(TINY_PNG)
        png_path = tf.name
    try:
        p.locator("details summary").filter(has_text="Energia elétrica").click()
        p.get_by_role("button", name="Anexar comprovante").first.click()
        p.locator('dialog input[name="receiptFile"]').set_input_files(png_path)
        p.get_by_role("button", name="Salvar").click()
        p.locator("dialog").wait_for(state="hidden")
        p.get_by_role("button", name="Ver comprovante").first.click()
        p.locator("dialog img.receipt-media").wait_for()
        p.get_by_role("button", name="Fechar").click()
    finally:
        os.unlink(png_path)

    # 7. Páginas legais atualizadas (LGPD e Termos) + zero overflow horizontal
    for path in ["/privacidade", "/termos"]:
        p.goto(origin + path)
        p.locator("main.legal h1").wait_for()
        overflow = p.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert overflow <= 1, f"{engine} {path} overflow={overflow}"

    assert not errors, f"{engine} page errors: {errors}"
    ctx.close()
    print(f"OK {engine} reprodução, notificações/.ics, silos, pastagens, QR/etiqueta, comprovante e LGPD")


if __name__ == "__main__":
    with local_server() as origin, sync_playwright() as pw:
        for name in ("chromium", "webkit"):
            browser = getattr(pw, name).launch()
            try:
                run(browser, origin, name)
            finally:
                browser.close()
