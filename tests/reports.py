"""Testa os arquivos da interface sem enviar dados a terceiros. Requer PyMuPDF."""
from browser import local_server, sync_playwright, snapshot
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as XML
from tempfile import TemporaryDirectory
import pymupdf as fitz


def check_xlsx(path):
    with ZipFile(path) as zipfile:
        assert zipfile.testzip() is None
        book = XML.fromstring(zipfile.read('xl/workbook.xml'))
        names = [sheet.attrib['name'] for sheet in book.findall('.//{*}sheet')]
        assert names == ['Relatório', 'Produção por animal', 'Ordenhas'], names
        strings = []
        if 'xl/sharedStrings.xml' in zipfile.namelist():
            tree = XML.fromstring(zipfile.read('xl/sharedStrings.xml'))
            strings = [''.join(si.itertext()) for si in tree]
        def cells(number):
            sheet = XML.fromstring(zipfile.read(f'xl/worksheets/sheet{number}.xml'))
            assert not sheet.findall('.//{*}f')
            if number == 3:
                assert sheet.find('{*}autoFilter').attrib['ref']=='A1:I8'
            for cell in sheet.findall('.//{*}c'):
                value = ''.join(cell.itertext())
                if cell.attrib.get('t') == 's':
                    value = strings[int(value)]
                yield cell.attrib['r'], value
        assert 'Fazenda Boa Esperança' in dict(cells(1)).values()
        milking = dict(cells(3))
        assert milking['B2'] == 'Jasmim · 0421'
        assert not any('Canela' in value for value in milking.values())
        assert float(dict(cells(2))['C2']) == round(sum(float(v) for k,v in milking.items() if k.startswith('D') and k!='D1'), 3)


def check(browser, url, engine):
    with TemporaryDirectory() as directory:
        ctx = browser.new_context(locale='pt-BR', color_scheme='light')
        p = ctx.new_page()
        p.set_default_timeout(8000)
        errors=[]
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(url+'/painel?demo=1#relatorios')
        p.locator('.report-export').wait_for()
        p.wait_for_function('!!navigator.serviceWorker.controller')
        for w,h in [(375,810),(768,1024),(1280,820),(1920,1080),(320,660)]:
            p.set_viewport_size(dict(width=w,height=h))
            for style in ['light','dark']:
                p.evaluate('x=>document.documentElement.dataset.theme=x',style)
                snapshot(p,f'relatorios-{engine}-{w}-{style}')
        p.add_style_tag(content='html:root {font-size:200%!important}')
        snapshot(p,f'relatorios-ampliado-{engine}')
        ctx.set_offline(True)
        p.reload()
        p.locator('.report-export').wait_for()
        p.locator('.range input').first.fill('2020-01-01')
        p.get_by_role('combobox',name='Animal', exact=True).select_option(label='Jasmim · 0421')
        def download(label, ext):
            with p.expect_download() as d:
                p.get_by_role('button',name=label,exact=True).click()
            output=Path(directory)/d.value.suggested_filename
            d.value.save_as(output)
            assert output.suffix=='.'+ext
            return output
        pdf=download('Baixar PDF','pdf')
        with fitz.open(pdf) as doc:
            content=' '.join(page.get_text() for page in doc)
            assert all(x in content for x in ['AgroLeite','Produção','Fazenda Boa Esperança','Jasmim','Ordenhas','0421']),content[:480]
            assert 'Canela' not in content
            doc[0].get_pixmap().save('.qa/relatorio-pdf-'+engine+'.png')
        check_xlsx(download('Baixar Excel','xlsx'))
        p.get_by_role('combobox',name='Relatório',exact=True).select_option('ficha')
        assert p.get_by_text('Baixar PDF',exact=True).is_disabled()
        p.get_by_role('combobox',name='Animal',exact=True).select_option(label='Morena · 0298')
        with fitz.open(download('Baixar PDF','pdf')) as doc:
            assert 'Carências' in ' '.join(page.get_text() for page in doc)
        p.get_by_role('combobox',name='Relatório',exact=True).select_option('financeiro')
        with fitz.open(download('Baixar PDF','pdf')) as doc:
            assert 'Energia elétrica' in ' '.join(page.get_text() for page in doc)
        assert not errors,errors
        ctx.close()
        print('OK',engine,'PDF e Excel offline com animal, cálculo, acentos, sanidade e finanças')


if __name__=='__main__':
    with local_server() as url, sync_playwright() as pw:
        for engine in ['chromium','webkit']:
            with getattr(pw,engine).launch() as browser:
                check(browser,url,engine)
