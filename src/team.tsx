import { useEffect, useState, useContext, type FormEvent } from "react";
import { Users, UserPlus } from "lucide-react";
import { useFarm } from "./context.ts";
import { roleNames, canManage, type Role } from "./commands.ts";
import { endpoint, errorText } from "./api.ts";
import { SessionContext } from "./access.tsx";
import { Panel, Btn, Line } from "./ui.tsx";
type Member = { id: string; email: string; name: string; role: Role };
type Team = {
  members: Member[];
  pending: { id: string; email: string; role: Role; expires: number }[];
};
const display = (time: number) =>
  new Date(time * 1000).toLocaleDateString("pt-BR");
const roles: Role[] = ["employee", "consultant", "manager", "admin"];
const descriptions: Partial<Record<Role, string>> = {
  employee:
    "Registra ordenha, manejo, reprodução, pesagens, tarefas, consumo e perdas. Não vê valores financeiros.",
  manager:
    "Gerencia animais, vendas, estoque e finanças. Não convida colaboradores.",
  admin:
    "Gerencia a operação e a equipe, exceto o titular e outros administradores.",
  consultant:
    "Consulta o manejo e a produção, sem alterar registros ou acessar valores financeiros.",
};
export function TeamPanel() {
  const { data, f, sync } = useFarm(),
    user = useContext(SessionContext);
  const cloud = data.cloud,
    access = cloud?.access[f.id];
  const [expanded, toggle] = useState(false),
    [team, update] = useState<Team>(),
    [problem, fail] = useState(""),
    [success, note] = useState(""),
    [busy, working] = useState(false),
    [role, choose] = useState<Role>("employee");
  const [remove, confirm] = useState("");
  const admin = !!access && canManage(access.role) && access.version > 0;
  const allowed = roles.filter(
    (r) => access?.role === "owner" || r !== "admin",
  );
  const refresh = async () => update(await endpoint<Team>("equipe/" + f.id));
  useEffect(() => {
    if (admin && expanded) void refresh().catch((e) => fail(errorText(e)));
  }, [admin, expanded, f.id]);
  if (!cloud || !user) return null;
  async function change(
    op: string,
    fields: Record<string, string>,
    message: string,
  ) {
    working(true);
    fail("");
    note("");
    try {
      await endpoint("equipe/" + op, { ...fields, farmId: f.id });
      confirm("");
      if (admin && expanded) await refresh();
      await sync();
      note(message);
      return true;
    } catch (err) {
      fail(errorText(err));
    } finally {
      working(false);
    }
  }
  function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get("email"));
    void change(
      "convidar",
      { email, role },
      "Convite criado. A pessoa verá o convite em Fazendas ao entrar com esse e-mail. Nenhum e-mail foi enviado.",
    ).then((saved) => {
      if (saved) form.reset();
    });
  }
  return (
    <>
      {!!cloud.invitations.length && (
        <Panel title="Convites recebidos">
          {cloud.invitations.map((i) => (
            <div className="entry" key={i.id}>
              <Line
                title={i.name}
                detail={roleNames[i.role] + " · até " + display(i.expires)}
              />
              <div className="actions">
                <Btn
                  disabled={busy}
                  className="primary"
                  onClick={() =>
                    change(
                      "aceitar",
                      { id: i.id },
                      "Acesso aceito. Selecione a fazenda para trabalhar.",
                    )
                  }
                >
                  Aceitar convite
                </Btn>
                <Btn
                  disabled={busy}
                  onClick={() =>
                    change("recusar", { id: i.id }, "Convite recusado.")
                  }
                >
                  Recusar
                </Btn>
              </div>
            </div>
          ))}
        </Panel>
      )}
      {access && (
        <Panel
          title="Equipe da fazenda"
          actions={
            admin ? (
              <Btn aria-expanded={expanded} onClick={() => toggle(!expanded)}>
                <Users size={18} />
                {expanded ? "Fechar equipe" : "Gerenciar equipe"}
              </Btn>
            ) : null
          }
        >
          <Line
            title={f.name}
            detail={"Seu acesso · " + roleNames[access.role]}
          />
          {descriptions[access.role] && (
            <p className="hint">{descriptions[access.role]}</p>
          )}
          {admin && expanded && (
            <>
              {team?.members.map((m) => (
                <div className="entry" key={m.id}>
                  <Line
                    title={m.name || m.email}
                    detail={m.email}
                    end={roleNames[m.role]}
                  />
                  {m.id !== user.id &&
                    m.role !== "owner" &&
                    allowed.includes(m.role) && (
                      <div className="actions">
                        <select
                          disabled={busy || access.readonly}
                          aria-label={"Perfil de " + m.email}
                          value={m.role}
                          onChange={(e) =>
                            void change(
                              "perfil",
                              { id: m.id, role: e.target.value },
                              "Perfil atualizado.",
                            )
                          }
                        >
                          {allowed.map((r) => (
                            <option value={r} key={r}>
                              {roleNames[r]}
                            </option>
                          ))}
                        </select>
                        {remove === m.id ? (
                          <>
                            <Btn
                              disabled={busy}
                              onClick={() =>
                                change(
                                  "remover",
                                  { id: m.id },
                                  "Acesso removido.",
                                )
                              }
                            >
                              Confirmar remoção
                            </Btn>
                            <Btn onClick={() => confirm("")}>Cancelar</Btn>
                          </>
                        ) : (
                          <Btn onClick={() => confirm(m.id)}>
                            Remover acesso
                          </Btn>
                        )}
                      </div>
                    )}
                </div>
              ))}
              {team?.pending.map((i) => (
                <Line
                  key={i.id}
                  title={i.email}
                  detail={
                    "Convite de " +
                    roleNames[i.role].toLowerCase() +
                    " até " +
                    display(i.expires)
                  }
                  end={
                    allowed.includes(i.role) ? (
                      <Btn
                        disabled={busy}
                        onClick={() =>
                          change("cancelar", { id: i.id }, "Convite cancelado.")
                        }
                      >
                        Cancelar convite
                      </Btn>
                    ) : undefined
                  }
                />
              ))}
              {!access.readonly && (
                <form className="form team-form" onSubmit={invite}>
                  <label className="field">
                    <span>E-mail do colaborador</span>
                    <input name="email" type="email" maxLength={254} required />
                  </label>
                  <label className="field">
                    <span>Perfil de acesso</span>
                    <select
                      value={role}
                      onChange={(e) => choose(e.target.value as Role)}
                    >
                      {allowed.map((r) => (
                        <option value={r} key={r}>
                          {roleNames[r]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="hint full">{descriptions[role]}</p>
                  <p className="hint full">
                    O convite aparece na conta desse e-mail durante sete dias.
                  </p>
                  <Btn type="submit" disabled={busy} className="primary">
                    <UserPlus size={18} />
                    Convidar
                  </Btn>
                </form>
              )}
            </>
          )}
        </Panel>
      )}
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      {success && (
        <p className="success" role="status">
          {success}
        </p>
      )}
    </>
  );
}
