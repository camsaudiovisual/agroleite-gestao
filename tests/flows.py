"""Fluxo no navegador, sem gravar na conta ou no perfil do usuário."""
from browser import local_server, sync_playwright, snapshot
from datetime import datetime, timedelta

def run(browser,origin,engine):
    context=browser.new_context(locale="pt-BR",timezone_id="America/Fortaleza",viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    ctx=context
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda exc:errors.append(str(exc)))
    p.set_default_timeout(5000)
    p.goto(origin+'/registros')
    p.locator('.guide').wait_for()
    def click(label,within=None):
        (within or p).get_by_role("button",name=label,exact=True).first.click()
    def field(name):
        return p.locator('dialog [name="'+name+'"]')
    def fill(**fields):
        for name,v in fields.items():
            field(name).fill(str(v))
    def save():
        click('Salvar')
        try:
            p.locator('dialog').wait_for(state='hidden',timeout=2000)
        except Exception:
            print('Erro ao salvar', p.locator('dialog').inner_text()[-340:])
            print(p.locator('dialog :invalid').evaluate_all('els=>els.map(e=>[e.name,e.validationMessage])'))
            raise
    def route(url):
        p.evaluate('(name)=>{location.hash=name}',url)
        p.wait_for_function("name=>[...document.querySelectorAll('nav a[aria-current]')].some(a=>a.hash==='#'+name)",arg=url)
    def farm(name):
        fill(by='Carla',city='Lavras')
        field('farm-name').fill(name)
        field("state").select_option("MG")
        save()
    p.locator('.start').click()
    farm('Estância Teste')
    p.locator('.start').click()
    fill(tag='401',name='Flor',breed='Girolando',weight='462')
    save()
    p.locator('.start').click()
    fill(liters='23',discard='2',reason='Limpeza',internal='1')
    save()
    p.locator('.summary').get_by_text('20 L comercializáveis hoje').wait_for()
    click('Lançar despesa')
    fill(value='46',description='Energia do galpão',category='Energia')
    save()
    assert '2,00' in p.locator('.cost b').inner_text()
    route('sanidade')
    click('Registrar manejo')
    field('animal').select_option(index=1)
    fill(medicine='Lançamento de teste',days=48,meat=72)
    start=datetime.fromisoformat(field('start').input_value())-timedelta(hours=2)
    field('start').fill(start.isoformat(timespec='minutes'))
    save()
    route('inicio')
    p.get_by_text('0 L comercializáveis hoje',exact=True).wait_for()
    route('vendas')
    click('Registrar venda')
    fill(party='Cooperativa',liters='1',price='2')
    click('Salvar')
    assert 'saldo' in p.get_by_role('alert').inner_text()
    click('Cancelar')
    route('nutricao')
    click('Cadastrar item')
    fill(name='Milho',qty=30,price=1)
    save()
    click('Movimentar estoque')
    field('kind').select_option('Consumo')
    fill(qty=31)
    click('Salvar')
    assert 'insuficiente' in p.get_by_role('alert').inner_text()
    fill(qty=15)
    save()
    p.get_by_text('15 kg',exact=True).wait_for()
    route('fazendas')
    click('Cadastrar fazenda')
    farm('Outro sítio')
    route('rebanho')
    assert 'Flor' not in p.locator('main').inner_text()
    route('fazendas')
    p.locator('main button.line').filter(has_text='Estância Teste').click()
    p.locator('main button.line').filter(has_text='Estância Teste').filter(has_text='Selecionada').wait_for()
    route('rebanho')
    p.locator('main .line').filter(has_text='Flor').click()
    click('Pesagens')
    p.get_by_text('462 kg',exact=True).wait_for()
    click('Fechar')
    p.locator('.tools button').first.click()
    p.wait_for_function("document.documentElement.dataset.theme==='dark'")
    p.reload()
    p.locator('main .line').filter(has_text='Flor').wait_for()
    assert p.locator('html').get_attribute('data-theme')=='dark'
    if engine=='chromium':
        p.wait_for_function('!!navigator.serviceWorker.controller')
        ctx.set_offline(True)
        p.reload(wait_until='domcontentloaded')
        p.locator('main .line').filter(has_text='Flor').wait_for()
        route('agenda')
        click('Nova tarefa')
        fill(title="Conferir silo offline")
        save()
        p.reload(wait_until='domcontentloaded')
        p.get_by_text('Conferir silo offline').wait_for()
        ctx.set_offline(False)
    p.goto(origin+'/registros?demo=1')
    p.locator('.ribbon').first.wait_for()
    click('Sair do exemplo',p.locator('.ribbon').first)
    p.locator('main').get_by_text('Estância Teste',exact=True).wait_for()
    assert not errors,errors
    print('OK',engine,'cadastro, estoque, carência, financeiro, troca de fazenda, tema e exemplo')
    ctx.close()
if __name__=='__main__':
    with local_server() as origin,sync_playwright() as pw:
        for engine in ['chromium','webkit']:
            with getattr(pw,engine).launch() as browser:
                run(browser,origin,engine)
