import { redirect } from "next/navigation";

import { ehIlimitado, temEscopo } from "@mensvra/core";
import { resumoDoPlano, runWithTenant } from "@mensvra/db";
import { EstadoVazio, formatarMoeda, pluralizar } from "@mensvra/ui";

import { centavosParaTexto } from "@/lib/moeda";
import { lerSessao } from "@/lib/sessao";
import {
  TelaDoPlano,
  type DadosDaTelaDePlano,
  type OpcaoVista,
} from "@/modules/plano/TelaDoPlano";

export const dynamic = "force-dynamic";

/**
 * PLANO E CONSUMO.
 *
 * Toda a formatação acontece AQUI, no servidor, e a tela recebe texto pronto.
 * Não é preciosismo: `toLocaleDateString` no cliente usa o fuso do navegador e
 * o do servidor usa o dele, e uma data de virada de ciclo que aparece como 10
 * de setembro no servidor e 9 de setembro no cliente é hidratação divergente em
 * cima de um número que o cliente vai conferir na fatura.
 */
function dinheiro(centavos: number): string {
  return formatarMoeda(centavosParaTexto(centavos));
}

/**
 * "3 canais", "1 canal", "canais sem limite".
 *
 * O plural vem de `pluralizar` e não de `${n} ${rotulo}s`: o plano Entrada tem
 * exatamente 1 canal, e "1 canais" na vitrine de preços é o tipo de descuido
 * que faz o comprador desconfiar do resto da tela.
 */
function textoDeLimite(singular: string, plural: string, limite: number, sufixo = ""): string {
  return ehIlimitado(limite)
    ? `${plural} sem limite`
    : `${pluralizar(limite, singular, plural)}${sufixo}`;
}

function dataLonga(d: Date): string {
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

const ROTULO_DO_RECURSO: Record<string, string> = {
  usuarios: "usuário",
  canais: "canal",
};

export default async function PlanoPage() {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  const resumo = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    () => resumoDoPlano(),
  );

  // Sem assinatura não é erro — é empresa criada antes de contratar. A tela
  // convida, em vez de acusar.
  if (!resumo) {
    return (
      <div className="p-6">
        <EstadoVazio
          icone="dinheiro"
          titulo="Nenhum plano contratado"
          descricao="Esta empresa ainda não tem assinatura. Fale com o comercial para escolher um plano."
        />
      </div>
    );
  }

  const podeTrocar = temEscopo(sessao, "config:empresa");

  const opcoes: OpcaoVista[] = resumo.opcoes.map((o) => {
    const linhas = [
      textoDeLimite("usuário", "usuários", o.plano.limiteUsuarios),
      textoDeLimite("canal", "canais", o.plano.limiteCanais),
      textoDeLimite("conversa com IA", "conversas com IA", o.plano.limiteConversasIaMes, " por mês"),
      o.plano.permiteApi ? `API aberta · ${o.plano.apiRateLimitRpm} req/min` : "sem API aberta",
      `excedente de IA a ${dinheiro(o.plano.excedenteIaCentavos)} por conversa`,
    ];

    const base = {
      id: o.plano.id,
      nome: o.plano.nome,
      precoTexto: dinheiro(o.plano.precoMensalCentavos),
      linhas,
      atual: o.plano.id === resumo.plano.id,
      avisos: o.decisao.permitida ? o.decisao.avisos : [],
    };

    if (o.plano.id === resumo.plano.id) return { ...base, acao: { tipo: "atual" } };

    if (!o.decisao.permitida) {
      return {
        ...base,
        acao: {
          tipo: "bloqueada",
          motivo: o.decisao.motivo,
          reduzir: o.decisao.excessos.map(
            (e) =>
              `${e.precisaReduzir} ${ROTULO_DO_RECURSO[e.recurso] ?? e.recurso}${
                e.precisaReduzir > 1 ? "s" : ""
              } a menos`,
          ),
        },
      };
    }

    if (o.decisao.efeito === "imediato") {
      return { ...base, acao: { tipo: "imediata", rotulo: "Mudar agora" } };
    }

    const quando = dataLonga(o.decisao.efetivaEm);
    return { ...base, acao: { tipo: "agendada", rotulo: `Agendar para ${quando}`, quando } };
  });

  const dados: DadosDaTelaDePlano = {
    planoNome: resumo.plano.nome,
    precoTexto: dinheiro(resumo.plano.precoMensalCentavos),
    status: resumo.statusAssinatura,
    fimDoCicloTexto: dataLonga(resumo.fimDoCiclo),
    mesTexto: new Date(`${resumo.uso.mesReferencia}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
      month: "long",
      timeZone: "UTC",
    }),
    medidas: [
      {
        rotulo: "Conversas com IA",
        usado: resumo.uso.conversasIa,
        limite: ehIlimitado(resumo.plano.limiteConversasIaMes)
          ? null
          : resumo.plano.limiteConversasIaMes,
        icone: "ia",
      },
      {
        rotulo: "Usuários",
        usado: resumo.contagens.usuarios,
        limite: ehIlimitado(resumo.plano.limiteUsuarios) ? null : resumo.plano.limiteUsuarios,
        icone: "usuarios",
      },
      {
        rotulo: "Canais conectados",
        usado: resumo.contagens.canais,
        limite: ehIlimitado(resumo.plano.limiteCanais) ? null : resumo.plano.limiteCanais,
        icone: "canal",
      },
    ],
    // Zero de excedente não vira linha: mostrar "R$ 0,00" em destaque ensina a
    // ignorar o campo justamente no mês em que ele deixa de ser zero.
    excedenteTexto: resumo.excedenteCentavos > 0 ? dinheiro(resumo.excedenteCentavos) : null,
    tetoMotivo: resumo.teto.permite ? null : resumo.teto.motivo,
    tetoAvisar: resumo.teto.permite && resumo.teto.avisar,
    pendente: resumo.trocaPendente
      ? {
          planoAlvoNome: resumo.trocaPendente.planoAlvoNome,
          quando: dataLonga(resumo.trocaPendente.efetivaEm),
        }
      : null,
    opcoes,
    podeTrocar,
  };

  return <TelaDoPlano dados={dados} />;
}
