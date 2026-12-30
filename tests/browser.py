"""Teste local de navegação. Requer o build do Vite e Playwright para Python."""
import functools, os, threading, contextlib, sys
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        if self.path.split('?')[0] in ('/painel','/painel/','/registros','/entrar','/criar-conta','/privacidade','/termos'):
            self.path = '/index.html'
        return super().do_GET()

@contextlib.contextmanager
def local_server(handler=Handler):
    with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(handler,directory='dist')) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            yield 'http://127.0.0.1:'+str(server.server_port)
        finally:
            server.shutdown()
            thread.join()

def snapshot(page,which):
    page.evaluate('document.fonts.ready')
    page.evaluate('Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode()}))')
    page.screenshot(path='.qa/'+which+'.png',animations='disabled')
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),which

def visual(browser,url):
    errors=[]
    page=browser.new_page(locale='pt-BR',timezone_id='America/Fortaleza',color_scheme='light')
    page.set_default_timeout(4500)
    page.on('pageerror',lambda err:errors.append(str(err)))
    for label,suffix in [('inicio','/registros'),('exemplo','/painel?demo=1')]:
        page.goto(url+suffix)
        page.locator('main section').first.wait_for()
        for width,height in [(1440,900),(390,844),(768,1024),(1280,800),(320,660)]:
            page.set_viewport_size({'width':width,'height':height})
            snapshot(page,label+'-'+str(width))
            if width in (1440,390):
                page.locator('.tools button').first.click()
                snapshot(page,label+'-'+str(width)+'-escuro')
                page.locator('.tools button').first.click()
    page.close()
    assert not errors,errors
    print('OK painel, exemplo e temas de 320 a 1440 px')
if __name__=='__main__':
    with local_server() as url, sync_playwright() as pw:
        with pw.chromium.launch() as browser:
            visual(browser,url)
