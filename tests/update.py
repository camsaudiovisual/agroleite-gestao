"""Ativa uma segunda versão da PWA em memória, sem tocar no build ou em produção."""
import json
from pathlib import Path
from browser import Handler, local_server, sync_playwright

commit = json.loads(Path('dist/versao.json').read_text())['commit'].encode()
next_commit = b'b' * 40 if commit != b'b' * 40 else b'a' * 40


class Versions(Handler):
    published = False

    def do_GET(self):
        if self.published and self.path.endswith('.js'):
            path = Path(self.translate_path(self.path))
            if path.is_file():
                body = path.read_bytes().replace(commit, next_commit)
                body = body.replace(b'const name = namePrefix + ', b'const name = namePrefix + "v2-" + ')
                self.send_response(200)
                self.send_header('Content-Type', 'text/javascript')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
        super().do_GET()


def check(browser, origin):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 390, 'height': 844})
    ctx.set_default_timeout(8500)
    ctx.add_init_script('sessionStorage.visits=Number(sessionStorage.visits||0)+1')
    p = ctx.new_page()
    p.goto(origin+'/registros')
    p.locator('.guide').wait_for()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.locator('.start').click()
    for name, value in [('by', 'Ana'), ('farm-name', 'Sítio Bonito'), ('city', 'Lavras')]:
        p.locator(f'dialog [name="{name}"]').fill(value)
    p.locator('dialog [name=state]').select_option('MG')
    p.evaluate("navigator.serviceWorker.addEventListener('controllerchange',()=>window.changed=true,{once:true})")
    other = ctx.new_page()
    other.goto(origin+'/privacidade')
    other.locator('h1').wait_for()
    other.wait_for_function('!!navigator.serviceWorker.controller')
    Versions.published = True
    other.evaluate("window.dispatchEvent(new Event('online'))")
    other.wait_for_function("sessionStorage.visits==='2'")
    other.locator('h1').wait_for()
    p.bring_to_front()
    p.wait_for_function('window.changed')
    assert p.evaluate('sessionStorage.visits') == '1'
    assert p.locator('dialog [name=by]').input_value() == 'Ana'
    assert not p.get_by_text('Atualizar agora').count()
    p.get_by_role('button', name='Salvar', exact=True).click()
    p.wait_for_function("sessionStorage.visits==='2'")
    p.locator('main').get_by_text('Sítio Bonito', exact=True).wait_for()
    assert other.evaluate('sessionStorage.visits') == '2'
    assert p.evaluate('sessionStorage.visits') == '2'
    ctx.set_offline(True)
    p.reload()
    p.locator('main').get_by_text('Sítio Bonito', exact=True).wait_for()
    assert p.url.startswith(origin+'/registros')
    ctx.close()
    print('OK atualização automática em duas abas, cadastro preservado e reabertura offline')


if __name__ == '__main__':
    with local_server(Versions) as origin, sync_playwright() as pw:
        with pw.chromium.launch() as browser:
            check(browser, origin)
