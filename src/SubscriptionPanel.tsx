import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { endpoint, errorText } from "./api.ts";
import { brl, dateBR } from "./domain.ts";
import { Btn, Line, Panel } from "./ui.tsx";
import {
  calendar,
  dueDay,
  subscriptionStatuses,
  statusReadOnly,
  type Payment,
  type MembershipPlan,
  type Plan,
  type Subscription,
} from "./subscriptions.ts";

export function NextPage({
  page,
  more,
  change,
}: {
  page: number;
  more: boolean;
  change: (index: number) => void;
}) {
  if (page === 1 && !more) return null;
  return (
    <div className="actions">
      {page > 1 && (
        <Btn onClick={() => change(page - 1)}>
          <ChevronLeft size={16} />
          Anterior
        </Btn>
      )}
      <span className="hint">Página {page}</span>
      {more && (
        <Btn onClick={() => change(page + 1)}>
          Próxima
          <ChevronRight size={16} />
        </Btn>
      )}
    </div>
  );
}
export function PaymentList({ items }: { items: Payment[] }) {
  return items.length ? (
    <>
      {items.map((item) => (
        <Line
          key={item.reference}
          title={dateBR(calendar(item.paid_at))}
          detail={item.reference}
          end={brl(item.cents / 100)}
        />
      ))}
    </>
  ) : (
    <p className="hint">Nenhum pagamento registrado.</p>
  );
}
export function Usage({
  subscription: s,
  plan,
}: {
  subscription: Subscription;
  plan: Plan;
}) {
  const rows = [
    ["Fazendas", s.farms, plan.farms],
    ["Animais ativos", s.animals, plan.animals],
    ["Pessoas com acesso", s.users, plan.users],
  ] as const;
  return (
    <>
      <Line
        title={plan.name + " · " + s.cycle}
        detail={
          s.due_at
            ? "Vencimento em " + dateBR(dueDay(s.due_at))
            : "Sem data de vencimento"
        }
        end={subscriptionStatuses[s.status]}
      />
      {rows.map(([title, used, total]) => (
        <Line
          key={title}
          title={title}
          end={
            used.toLocaleString("pt-BR") +
            " de " +
            total.toLocaleString("pt-BR")
          }
        />
      ))}
      {rows.some(([, used, limit]) => used >= limit) && (
        <p className="warning">
          Limite atingido. Os dados atuais ficam disponíveis. Novos cadastros
          acima do limite exigem ajuste de plano.
        </p>
      )}
      {statusReadOnly(s.status) && (
        <p className="warning">
          Consulta e exportação disponíveis. Para voltar a registrar, abra um
          pedido sobre a assinatura.
        </p>
      )}
    </>
  );
}
export function SubscriptionPanel() {
  const [result, set] = useState<MembershipPlan>();
  const [page, showPage] = useState(1),
    [error, fail] = useState("");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    fail("");
    endpoint<MembershipPlan>("assinatura?pagina=" + page)
      .then((v) => {
        if (active) set(v);
      })
      .catch((e) => {
        if (active) {
          set(undefined);
          fail(errorText(e));
        }
      });
    return () => {
      active = false;
    };
  }, [page, retry]);
  if (result && !result.subscription) return null;
  return (
    <Panel title="Meu plano">
      {error ? (
        <>
          <p className="hint">{error}</p>
          <Btn onClick={() => refresh((v) => v + 1)}>Consultar novamente</Btn>
        </>
      ) : result?.subscription && result.plan ? (
        <>
          <Usage subscription={result.subscription} plan={result.plan} />
          {result.subscription.status === "piloto" && (
            <p className="hint">O piloto não tem cobrança automática.</p>
          )}
          <details>
            <summary>Histórico de pagamentos</summary>
            <PaymentList items={result.payments} />
            <NextPage page={page} more={result.hasMore} change={showPage} />
          </details>
        </>
      ) : (
        <p className="hint" role="status">
          Consultando assinatura…
        </p>
      )}
    </Panel>
  );
}
