"""Sincronização real da API em SQLite local com uma identidade de teste, sem OAuth externo."""
import contextlib, subprocess
from browser import sync_playwright, snapshot
from pathlib import Path

@contextlib.contextmanager
def api_server(*args):
    with subprocess.Popen(["node","tests/local-api.mjs",*args],stdout=subprocess.PIPE,stdin=subprocess.PIPE,text=True) as server:
        try:
            url=server.stdout.readline().strip()
            assert url.startswith("http://127.0.0.1:")
            yield url
        finally:
            server.stdin.close()
            try:
                server.wait(timeout=6)
            except subprocess.TimeoutExpired:
                server.terminate()
                server.wait(timeout=5)

def run(engine,name):
    with api_server() as origin,engine.launch() as browser:
        ctx=browser.new_context(viewport={"width":390,"height":844},locale="pt-BR",timezone_id="America/Fortaleza",is_mobile=True,has_touch=True)
        page=ctx.new_page()
        page.set_default_timeout(8500)
        errors=[]
        page.on("pageerror",lambda exc:errors.append(str(exc)))
        page.on("response",lambda r:errors.append((r.url,r.status)) if "/api/" in r.url and r.status>=400 else None)
        def save():
            page.get_by_role("button",name="Salvar",exact=True).click()
            page.locator("dialog").wait_for(state="hidden")
        def field(name):
            return page.locator('dialog [name="'+name+'"]')
        def synced(p):
            p.get_by_role("button",name="Sincronização, Tudo sincronizado").wait_for(timeout=10000)
        page.goto(origin+"/painel")
        page.locator(".guide").wait_for()
        synced(page)
        page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        ctx.set_offline(True)
        page.locator(".start").click()
        field("farm-name").fill("Fazenda Offline")
        field("city").fill("Pouso Alegre")
        field("state").select_option("MG")
        save()
        page.locator(".start").click()
        field("tag").fill("101")
        field("name").fill("Maravilha")
        save()
        page.locator(".start").click()
        field("liters").fill("24")
        save()
        page.get_by_text("24 L comercializáveis hoje",exact=True).wait_for()
        page.reload()
        page.get_by_text("24 L comercializáveis hoje",exact=True).wait_for()
        snapshot(page,"offline-celular-"+name)
        page.get_by_role("button",name="Sincronização, 3 envios pendentes").click()
        page.locator("dialog").get_by_role("status").filter(has_text="Sem internet.").first.wait_for(timeout=1500)
        assert page.locator("dialog").get_by_role("button",name="Sincronizar agora").count()==0
        snapshot(page,"sync-pendente-"+name)
        page.locator("dialog button[aria-label^=Fechar]").first.click()
        ctx.set_offline(False)
        synced(page)
        assert await_count(page)==1
        ctx2=browser.new_context(locale="pt-BR",timezone_id="America/Fortaleza",color_scheme="dark",viewport={"width":1366,"height":820})
        other=ctx2.new_page()
        other.set_default_timeout(8000)
        other.goto(origin+"/painel")
        synced(other)
        other.get_by_text("24 L comercializáveis hoje",exact=True).wait_for()
        other.locator('.summary').get_by_text("24 L",exact=True).first.wait_for()
        snapshot(other,"sync-desktop-"+name)
        ctx2.set_offline(True)
        other.get_by_role("button",name="Sincronização, Sem internet").wait_for()
        snapshot(other,"offline-desktop-"+name)
        ctx2.set_offline(False)
        synced(other)
        other.get_by_role("button",name="Lançar despesa").click()
        for k,v in [("value","48"),("description","Energia"),("category","Energia")]:
            other.locator('dialog [name="'+k+'"]').fill(v)
        with other.expect_response(lambda r:r.url.endswith("/api/sincronizar")) as sent:
            other.get_by_role("button",name="Salvar",exact=True).click()
        assert sent.value.status==201
        synced(other)
        page.bring_to_front()
        page.reload()
        synced(page)
        page.wait_for_function('document.querySelector(".cost b")?.textContent.includes("2,00")')
        assert await_count(page)==1
        page.evaluate("location.hash='perfil'")
        page.get_by_role("button",name="Sair",exact=True).wait_for()
        ctx.set_offline(True)
        page.get_by_role("button",name="Sair",exact=True).click()
        page.wait_for_url("**/entrar",timeout=2400)
        assert not page.evaluate("sessionStorage.getItem('agroleite-offline')||localStorage.getItem('agroleite-offline')")
        assert page.evaluate("!!localStorage.getItem('agroleite-encerrar')")
        ctx.set_offline(False)
        page.wait_for_function("!localStorage.getItem('agroleite-encerrar')")
        page.get_by_role("heading",name="Entrar com e-mail",exact=True).wait_for()
        assert page.evaluate('fetch("/api/auth/session").then(r=>r.json()).then(r=>r.user===null)')
        assert not errors,errors
        ctx2.close()
        ctx.close()
        print(name,"OK conta de teste, cadastro e ordenha offline, recarga, sincronização nos dois sentidos, custo por litro")

def await_count(page):
    return page.evaluate("""async()=>{
      const user=(await (await fetch("/api/auth/session")).json()).user;
      const headers={"X-AgroLeite-Conta":user.id};
      const a=await (await fetch("/api/fazendas",{headers})).json();
      const snapshot=await (await fetch("/api/fazendas/"+a.farms[0].id,{headers})).json();
      return snapshot.farm.milk.length;
    }""")

if __name__=="__main__":
    Path(".qa").mkdir(exist_ok=True)
    with sync_playwright() as pw:
        run(pw.chromium,"chromium")
        run(pw.webkit,"webkit")
