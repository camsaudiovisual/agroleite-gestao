"""Telas e navegação com resposta de disponibilidade isolada, sem credenciais reais."""
from browser import local_server, sync_playwright, snapshot
import json
def check(browser,origin):
    p=browser.new_page(locale="pt-BR",color_scheme="light")
    p.set_default_timeout(4500)
    p.route('**/api/auth/session',lambda route:route.fulfill(json=dict(user=None,google=True,email=True,privacyVersion='2026-12-30')))
    errors=[]
    p.on("pageerror",lambda exc:errors.append(str(exc)))
    for suffix,name in [('/','home'),('/painel','login'),('/criar-conta','criar'),('/entrar','entrar'),('/privacidade','privacidade')]:
        p.goto(origin+suffix)
        p.get_by_role('heading',level=1).first.wait_for()
        for width,height in [(1440,900),(390,844),(320,660)]:
            p.set_viewport_size(dict(width=width,height=height))
            if name!='privacidade':
                p.evaluate('document.querySelectorAll("img").forEach(i=>i.loading="eager")')
                snapshot(p,'conta-'+name+'-'+str(width))
            assert p.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
        if name=='criar':
            box=p.get_by_role('checkbox')
            assert not box.is_checked()
            for path in ['/termos','/privacidade']:
                assert p.locator(f'a[href="{path}"][target="_blank"]').count()==1
            p.get_by_role("button",name="Continuar com o Google").click()
            assert p.get_by_role("alert").is_visible() and box.evaluate("e => e === document.activeElement")
            box.check()
            p.get_by_role("button",name="Entrar com e-mail",exact=True).click()
            assert box.count()==0
        if name=='login':
            p.get_by_role('button',name="Usar tema escuro").click()
            snapshot(p,'conta-login-escuro')
            p.get_by_role('button',name='Criar conta',exact=True).click()
            p.locator('input[type=email]').fill('teste@example.org')
            p.get_by_role('button',name='Entrar com e-mail',exact=True).click()
            assert p.locator('input[type=email]').input_value()=='teste@example.org'
            p.get_by_role('button',name='Esqueci minha senha').click()
            p.get_by_role('button',name="Enviar link de recuperação").wait_for()
            p.get_by_role('button',name="Usar tema claro").click()
    assert not errors,errors
    p.close()
    print('OK home, login, conta, privacidade e recuperação em 320, 390 e 1440 px')
if __name__=='__main__':
    with local_server() as origin,sync_playwright() as pw:
        with pw.chromium.launch() as b:check(b,origin)
