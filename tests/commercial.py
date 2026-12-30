"""Conta titular e operador fictícios em perfis separados. Servidor e banco exclusivamente locais."""
from browser import sync_playwright, snapshot
from sync import api_server

def test(engine, name):
    with api_server("--comercial") as origin, engine.launch() as browser:
        accounts = []
        issues = []
        def account(operator=False):
            ctx=browser.new_context(locale="pt-BR",timezone_id="America/Fortaleza",color_scheme="light",
                extra_http_headers={"X-Teste-Local":"operador"} if operator else {},
                viewport=dict(width=375,height=810))
            accounts.append(ctx)
            page=ctx.new_page()
            page.set_default_timeout(7000)
            page.on("pageerror", lambda e: issues.append(str(e)))
            return page
        def click(page,label):
            page.get_by_role("button",name=label,exact=True).click()
        def synced(page):
            page.get_by_role("button",name="Sincronização, Tudo sincronizado").wait_for()
        def snapshot_at(page,kind):
            for w,h in [(375,812),(768,1024),(1280,840),(1920,1080),(320,660)]:
                page.set_viewport_size(dict(width=w,height=h))
                for style in ["light","dark"]:
                    page.evaluate("x=>document.documentElement.dataset.theme=x",style)
                    snapshot(page,f"{kind}-{name}-{w}-{style}")
                    assert page.evaluate("Array.from(document.querySelectorAll('dialog[open]')).every(d=>d.scrollWidth<=d.clientWidth+1)")
            if kind=="comercial":
                zoom=page.add_style_tag(content="html:root{font-size:200%!important}")
                snapshot(page,"ampliado-"+kind+"-"+name)
                zoom.evaluate("e=>e.remove()")
        owner=account()
        owner.goto(origin+"/administracao")
        owner.get_by_text("Área restrita",exact=True).wait_for()
        owner.goto(origin+"/painel")
        synced(owner)
        owner.locator(".start").click()
        owner.locator('[name="farm-name"]').fill("Fazenda confidencial")
        owner.locator('[name="city"]').fill("Araxá")
        owner.locator('[name="state"]').select_option("MG")
        click(owner,"Salvar")
        owner.locator("dialog").wait_for(state="hidden")
        synced(owner)
        owner.goto(origin+"/painel#perfil")
        owner.get_by_text("Meu plano",exact=True).wait_for()
        owner.get_by_text("Piloto",exact=True).wait_for()
        owner.get_by_text("Suporte, privacidade e exclusão de conta").click()
        owner.locator('[name="message"]').fill("Como alterar meu plano?")
        click(owner,"Enviar pedido")
        owner.get_by_text("Aguardando resposta",exact=True).wait_for()
        panel=account(True)
        panel.goto(origin+"/administracao")
        panel.locator(".client-row").wait_for()
        assert "Fazenda confidencial" not in panel.locator("main").inner_text()
        assert "produtora@example.org" in panel.locator("main").inner_text()
        snapshot_at(panel,"comercial")
        panel.get_by_role("searchbox").fill("inexistente")
        click(panel,"Buscar assinante")
        panel.get_by_text("Nenhum assinante encontrado.").wait_for()
        panel.get_by_role("searchbox").fill("produtora")
        click(panel,"Buscar assinante")
        panel.locator(".client-row").click()
        dialog=panel.locator("dialog")
        dialog.get_by_role("combobox",name="Situação",exact=True).select_option("vencida")
        dialog.locator('[name="reason"]').fill("Encerramento do período")
        click(dialog,"Salvar assinatura")
        panel.get_by_text("Assinatura atualizada.",exact=True).wait_for()
        panel.locator(".client-row").get_by_text("Vencida",exact=False).wait_for()
        owner.reload()
        owner.get_by_text("Assinatura em modo de consulta.",exact=False).wait_for()
        owner.goto(origin+"/painel#relatorios")
        owner.locator(".report-export").wait_for()
        owner.goto(origin+"/painel#perfil")
        with owner.expect_download() as event:
            click(owner,"Exportar meus dados")
        assert event.value.suggested_filename.endswith(".json")
        click(panel,"Planos")
        panel.locator(".client-row").filter(has_text="Inicial").click()
        dialog.locator('[name="monthly_cents"]').fill("32,90")
        dialog.locator('[name="animals"]').fill("77")
        dialog.locator('[name="reason"]').fill("Oferta para produtores locais")
        click(dialog,"Salvar plano")
        panel.get_by_text("Plano atualizado.",exact=True).wait_for()
        panel.get_by_text("77 animais",exact=False).first.wait_for()
        click(panel,"Assinantes")
        panel.locator(".client-row").click()
        click(dialog,"Pagamento")
        dialog.locator('[name="value"]').fill("32,90")
        dialog.locator('[name="reference"]').fill("pix-012")
        dialog.locator('[name="reason"]').fill("Conferência do recebimento")
        assert dialog.locator('[name="paid"] + span').inner_text().strip()=="/".join(reversed(dialog.locator('[name="paid"]').input_value().split("-")))
        snapshot_at(panel,"registro-pagamento")
        click(dialog,"Registrar pagamento")
        panel.get_by_text("Pagamento registrado e assinatura ativada.",exact=True).wait_for()
        panel.locator(".client-row").click()
        click(dialog,"Histórico")
        dialog.get_by_text("PIX-012",exact=True).wait_for()
        click(dialog,"Fechar")
        click(panel,"Suporte")
        panel.locator(".client-row").click()
        dialog.get_by_text("Como alterar meu plano?",exact=True).wait_for()
        dialog.locator("textarea").fill("Conferimos sua assinatura.")
        click(dialog,"Enviar resposta")
        panel.get_by_text("Resposta disponível no perfil do titular.").wait_for()
        owner.reload()
        owner.get_by_text("Conferimos sua assinatura.",exact=True).wait_for()
        owner.get_by_text("Histórico de pagamentos").click()
        owner.get_by_text("PIX-012",exact=True).wait_for()
        assert "32,90" in owner.locator("main").inner_text()
        assert "0 de 77" in owner.locator("main").inner_text()
        synced(owner)
        owner.get_by_text("Assinatura em modo de consulta.",exact=False).wait_for(state="hidden")
        assert not owner.get_by_text("Assinatura em modo de consulta.",exact=False).count()
        accounts[-1].set_offline(True)
        panel.get_by_text("Reconecte-se ao painel comercial").wait_for()
        assert "produtora@example.org" not in panel.locator("body").inner_text()
        for ctx in accounts:
            ctx.close()
        assert not issues,issues
        print("OK",name,"isolamento, vencimento, exportação, plano, pagamento, suporte e modo offline restrito")

if __name__=="__main__":
    with sync_playwright() as p:
        for name in ["chromium","webkit"]:
            test(getattr(p,name),name)
