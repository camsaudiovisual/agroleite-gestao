"""Verifica a página inicial sem acionar login ou sistemas externos."""
from browser import Handler, local_server, sync_playwright, snapshot


class Visitor(Handler):
    # A própria PWA também consulta a sessão após recarregar com o service worker.
    def do_GET(self):
        if self.path == '/api/auth/session':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"user":null,"google":true,"email":true}')
            return
        super().do_GET()


def check(browser, origin, engine):
    p = browser.new_page(reduced_motion='reduce', locale='pt-BR', color_scheme='light')
    p.set_default_timeout(5500)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(origin)
    p.locator('.promessa').wait_for()
    p.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')")
    for width, height in [(1440, 900), (1024, 768), (768, 1024), (320, 660), (390, 844)]:
        p.set_viewport_size(dict(width=width, height=height))
        snapshot(p, f'capa-{engine}-{width}')
        assert p.locator('h1').evaluate('el=>el.offsetHeight < 2.5*parseFloat(getComputedStyle(el).lineHeight)'), width
        assert p.locator('.menu-site' if width < 956 else '#links-site').is_visible()
        assert p.locator('.utilidades-site').evaluate('el=>el.getBoundingClientRect().right<=innerWidth+6'), width
    p.locator('.menu-site').click()
    p.locator('#links-site a').first.focus()
    p.keyboard.press('Escape')
    assert not p.locator('#links-site').is_visible()
    p.locator('.ver-telas').click()
    p.wait_for_url('**/#vitrine')
    snapshot(p, 'vitrine-'+engine)
    for name in ['Ordenha', 'Financeiro', 'Rebanho']:
        p.get_by_role('button', name='Ver '+name).click()
        assert p.get_by_role('button', name=name, exact=True).get_attribute('aria-pressed') == 'true'
        assert name.lower() in p.locator('.celular img').get_attribute('src')
    p.locator('.ampliar-tela').click()
    p.keyboard.press('Escape')
    assert p.locator('.ampliar-tela').get_attribute('aria-expanded') == 'false'
    p.locator('.pular-simulador').click()
    p.wait_for_url('**/#simulador')
    assert '2,00' in p.locator('output').inner_text()
    p.get_by_label('Litros produzidos').fill('0')
    assert 'Confira' in p.locator('output').inner_text()
    p.get_by_label('Litros produzidos').fill('3.000')
    assert '4,00' in p.locator('output').inner_text() and 'Déficit' in p.locator('output').inner_text()
    p.reload()
    p.locator('output strong').wait_for()
    assert '4,00' in p.locator('output').inner_text()
    p.locator('.abrir-app').click()
    p.wait_for_url('**/#acesso')
    snapshot(p, 'acesso-'+engine)
    assert p.get_by_role('button', name='Continuar com o Google').is_visible()
    for dest in ['/entrar', '/criar-conta', '/registros', '/painel?demo=1', '/termos', '/privacidade']:
        assert p.locator(f'a[href="{dest}"]').first.is_visible()
    p.locator('.menu-site').click()
    p.locator('#links-site a[href="#duvidas"]').click()
    p.locator('summary').first.click()
    assert p.locator('details[open] p').first.is_visible()
    p.get_by_role('button', name='Usar tema escuro').click()
    snapshot(p, 'duvidas-escuro-'+engine)
    p.locator('.voltar-inicio').click()
    p.wait_for_function('scrollY<2')
    snapshot(p, 'capa-escuro-'+engine)
    p.add_style_tag(content='html {font-size:200%}')
    snapshot(p, 'capa-grande-'+engine)
    p.close()
    assert not errors, errors
    print('OK',engine,'capa, menu, demonstração, simulação, acesso, dúvidas e temas de 320 a 1440 px')


def scroll(browser, origin):
    p = browser.new_page(viewport=dict(width=1440, height=900), locale='pt-BR')
    p.set_default_timeout(5000)
    p.goto(origin)
    p.locator('.promessa').wait_for()
    p.wait_for_function('document.getAnimations().every(a=>a.playState==="finished")')
    snapshot(p, 'capa-animada')
    for progress, step in [(0.06, 'Rebanho'), (0.5, 'Ordenha'), (0.9, 'Financeiro')]:
        p.evaluate("""v=>{const el=document.querySelector('#vitrine');
            scrollTo({top:el.getBoundingClientRect().top+scrollY+(el.offsetHeight-innerHeight)*v,behavior:'instant'})}""", progress)
        p.locator(f'button[aria-pressed=true][aria-label="{step}"]').wait_for()
    p.locator('.assistir').click()
    p.get_by_role('button', name='Pausar').click()
    snapshot(p, 'vitrine-animada')
    p.close()
    print('OK demonstração por rolagem e reprodução com pausa')


if __name__ == '__main__':
    with local_server(Visitor) as origin, sync_playwright() as pw:
        for engine in ['chromium', 'webkit']:
            with getattr(pw, engine).launch() as browser:
                check(browser, origin, engine)
                if engine == 'chromium':
                    scroll(browser, origin)
