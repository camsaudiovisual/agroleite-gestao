"""Apuração econômica, simulações e consultas offline com dados de teste."""
from browser import local_server, sync_playwright, snapshot
from tempfile import TemporaryDirectory
from pathlib import Path
import pymupdf as fitz

def run(browser,origin,name):
    ctx=browser.new_context(locale='pt-BR',timezone_id="America/Fortaleza",color_scheme="light",viewport={'width':390,'height':844})
    p=ctx.new_page()
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def click(label):
        p.get_by_role("button",name=label,exact=True).first.click()
    def dialog(name):
        return p.locator('dialog [name="'+name+'"]')
    def snap(kind):
        for w,h in [(375,810),(768,1024),(1280,840),(1920,1080),(320,660)]:
            p.set_viewport_size(dict(width=w,height=h))
            for style in ['light','dark']:
                p.evaluate("t=>document.documentElement.dataset.theme=t",style)
                snapshot(p,kind+"-"+str(w)+"-"+style+"-"+name)
    p.goto(origin+"/registros")
    p.locator(".guide").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.locator(".start").click()
    dialog("farm-name").fill("Fazenda Estrela")
    dialog("city").fill("Pedralva")
    dialog("by").fill("Ana")
    dialog("state").select_option("MG")
    click("Salvar")
    p.locator("dialog").wait_for(state="hidden")
    ctx.set_offline(True)
    p.goto(origin+"/registros#financeiro")
    click("Cadastrar bem")
    dialog("kind").select_option("Equipamento")
    dialog("name").fill("Ordenhadeira")
    dialog("months").fill("12")
    dialog("value").fill("3650")
    dialog("residual").fill("0")
    dialog("rate").fill("10")
    click("Salvar")
    p.locator("dialog").wait_for(state="hidden")
    p.reload()
    p.locator('summary').filter(has_text="Ordenhadeira").click()
    p.get_by_text("Depreciação no período",exact=True).wait_for()
    p.get_by_text("Simular preço e alimentação",exact=True).click()
    p.get_by_label("Preço do leite (R$/L)",exact=True).fill("3")
    p.get_by_label("Volume de venda (L)",exact=True).fill("50")
    p.get_by_text("Resultado estimado",exact=True).wait_for()
    p.get_by_text("Simular preço e alimentação",exact=True).scroll_into_view_if_needed()
    snap("custos")
    p.goto(origin+"/registros#relatorios")
    p.get_by_role("combobox",name="Relatório",exact=True).select_option("custos")
    with TemporaryDirectory() as folder:
        with p.expect_download() as download:
            click("Baixar PDF")
        path=Path(folder)/"custos.pdf"
        download.value.save_as(path)
        with fitz.open(path) as pdf:
            text=" ".join(page.get_text() for page in pdf)
            assert all(t in text for t in ["Ordenhadeira","Depreciação","Custo total","Remuneração","Resultado econômico"]),text
    p.goto(origin+"/painel?demo=1#assistente")
    p.reload()
    p.get_by_role("button",name="Qual o estoque de silagem?").click()
    p.get_by_text("270 kg",exact=True).wait_for()
    snap("assistente")
    p.get_by_role("searchbox").fill("Custo por litro")
    click("Consultar")
    p.get_by_text("Custo total por litro",exact=True).wait_for()
    p.locator(".range input").first.fill("2025-02-01")
    click("Consultar")
    p.get_by_text("Ver custos e simular").click()
    p.get_by_text("Custos e rentabilidade",exact=True).wait_for()
    assert p.locator(".range input").first.input_value()=="2025-02-01"
    p.goto(origin+"/painel?demo=1#assistente")
    p.get_by_role("searchbox").fill("Qual remédio aplicar?")
    click("Consultar")
    p.get_by_text("consulte o médico-veterinário",exact=False).wait_for()
    assert not errors,errors
    ctx.close()
    print("OK",name,"bem, recarga offline, simulação, PDF e consultas locais")

if __name__=="__main__":
    with local_server() as origin, sync_playwright() as pw:
        for name in ["chromium","webkit"]:
            with getattr(pw,name).launch() as browser:
                run(browser,origin,name)
