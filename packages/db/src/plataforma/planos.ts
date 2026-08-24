// PLANO CONTRATADO, CONSUMO DO MÊS E TROCA DE PLANO.
//
// A regra de quando a troca vale mora no núcleo (`decidirTroca`, sem banco e
// sem tela); aqui fica só o que precisa de Postgres. A divisão importa: a
// assimetria entre subir e descer é a parte que um teste de unidade prova em
// milissegundos, e não deve depender de container para ser exercitada.
//
// SOBRE O CATÁLOGO SER LIDO COM O CLIENTE CRU. `PlanoLicenca` é global — não
// tem `empresaId`, porque o catálogo é da plataforma e não do tenant. Havia
// duas saídas, e a escolhida é a estreita:
//
//   (a) pôr `PlanoLicenca` em `MODELS_GLOBAIS` na extension. Resolveria a
//       leitura e abriria a ESCRITA: qualquer server action do painel passaria
//       a poder `prisma.planoLicenca.update(...)` e mudar o preço de todos os
//       tenants. Preço não é assunto de tenant.
//
//   (b) uma única função de leitura aqui dentro, com `prismaSemTenant` — que a
//       regra inviolável 1 permite DENTRO de `packages/db`. É o mesmo desenho
//       do resolvedor `slug → empresaId` da booking.
//
// Escolhida a (b). O que o tenant enxerga do plano DELE continua chegando por
// relação, em `limitesVigentes` — este módulo não muda isso.

import {
  decidirTeto,
  decidirTroca,
  excedenteDoMesCentavos,
  fimDoCicloVigente,
  type ContagensDoTenant,
  type DecisaoDeTeto,
  type DecisaoDeTroca,
  type ExcessoDePlano,
  type PlanoComparavel,
} from "@mensvra/core";

import { prisma } from "../client";
import { contextoTenantAtual } from "../tenancy";
import { prismaSemTenant } from "../unsafe";
import { limitesVigentes, usoDoMes, type UsoDoMesApurado } from "./uso";

/** Um plano do catálogo, como a tela de preços precisa dele. */
export interface PlanoDoCatalogo {
  readonly id: string;
  readonly chave: string;
  readonly nome: string;
  readonly precoMensalCentavos: number;
  readonly limiteUsuarios: number;
  readonly limiteCanais: number;
  readonly limiteConversasIaMes: number;
  readonly excedenteIaCentavos: number;
  readonly permiteApi: boolean;
  readonly apiRateLimitRpm: number;
  readonly ordem: number;
}

/** Uma descida já pedida, esperando a virada do ciclo. */
export interface TrocaPendenteResumida {
  readonly id: string;
  readonly planoAlvoId: string;
  readonly planoAlvoNome: string;
  readonly efetivaEm: Date;
  readonly solicitadaEm: Date;
}

/** Um plano do catálogo junto com o que aconteceria ao trocar para ele. */
export interface OpcaoDeTroca {
  readonly plano: PlanoDoCatalogo;
  readonly decisao: DecisaoDeTroca;
}

/**
 * Tudo o que a tela de plano mostra, numa consulta só.
 *
 * A decisão de cada opção vem calculada daqui, e não da tela: quem desenha o
 * botão "trocar" precisa saber, ANTES do clique, se ele leva a um pedido para a
 * virada, a uma troca imediata, ou a uma recusa com lista do que reduzir. Tela
 * que descobre isso só depois do clique é tela que promete o que não cumpre.
 */
export interface ResumoDoPlano {
  readonly assinaturaId: string;
  readonly statusAssinatura: string;
  readonly plano: PlanoDoCatalogo;
  readonly uso: UsoDoMesApurado;
  readonly contagens: ContagensDoTenant;
  readonly teto: DecisaoDeTeto;
  /** O que o excedente de IA do mês já custaria, em centavos. */
  readonly excedenteCentavos: number;
  readonly fimDoCiclo: Date;
  readonly trocaPendente: TrocaPendenteResumida | null;
  readonly opcoes: readonly OpcaoDeTroca[];
}

function paraCatalogo(p: {
  id: string;
  chave: string;
  nome: string;
  precoMensalCentavos: number;
  limiteUsuarios: number;
  limiteCanais: number;
  limiteConversasIaMes: number;
  excedenteIaCentavos: number;
  permiteApi: boolean;
  apiRateLimitRpm: number;
  ordem: number;
}): PlanoDoCatalogo {
  return {
    id: p.id,
    chave: p.chave,
    nome: p.nome,
    precoMensalCentavos: p.precoMensalCentavos,
    limiteUsuarios: p.limiteUsuarios,
    limiteCanais: p.limiteCanais,
    limiteConversasIaMes: p.limiteConversasIaMes,
    excedenteIaCentavos: p.excedenteIaCentavos,
    permiteApi: p.permiteApi,
    apiRateLimitRpm: p.apiRateLimitRpm,
    ordem: p.ordem,
  };
}

function paraComparavel(p: PlanoDoCatalogo): PlanoComparavel {
  return {
    chave: p.chave,
    nome: p.nome,
    precoMensalCentavos: p.precoMensalCentavos,
    limiteUsuarios: p.limiteUsuarios,
    limiteCanais: p.limiteCanais,
    limiteConversasIaMes: p.limiteConversasIaMes,
  };
}

/**
 * A VITRINE de planos, na ordem em que a tela os mostra.
 *
 * `publico: false` fica de fora — é o plano negociado (o programa Fundadores
 * tem preço congelado e limites do Crescimento). Esconder da vitrine não
 * esconde do contrato: quem JÁ está num plano assim continua enxergando o dele,
 * e é `resumoDoPlano` que garante isso ao juntar o plano contratado às opções.
 */
export async function catalogoDePlanos(): Promise<readonly PlanoDoCatalogo[]> {
  const planos = await prismaSemTenant.planoLicenca.findMany({
    where: { ativo: true, publico: true },
    orderBy: [{ ordem: "asc" }, { precoMensalCentavos: "asc" }],
  });
  return planos.map(paraCatalogo);
}

/** Quantos usuários e canais o tenant tem hoje — o que os limites de plano contam. */
async function contarRecursos(conversasIaNoMes: number): Promise<ContagensDoTenant> {
  const [usuarios, canais] = await Promise.all([
    // Vínculo inativo não ocupa assento: quem foi desligado não pode segurar o
    // limite do plano de quem ficou.
    prisma.vinculoUsuarioEmpresa.count({ where: { ativo: true } }),
    prisma.canal.count({ where: { ativo: true } }),
  ]);
  return { usuarios, canais, conversasIaNoMes };
}

async function lerTrocaPendente(): Promise<TrocaPendenteResumida | null> {
  const t = await prisma.trocaDePlano.findFirst({
    where: { status: "pendente" },
    orderBy: { solicitadaEm: "desc" },
    include: { planoPara: { select: { nome: true } } },
  });
  if (!t) return null;
  return {
    id: t.id,
    planoAlvoId: t.planoParaId,
    planoAlvoNome: t.planoPara.nome,
    efetivaEm: t.efetivaEm,
    solicitadaEm: t.solicitadaEm,
  };
}

/**
 * O retrato completo do plano para a tela.
 *
 * `null` quando a empresa não tem assinatura — mesmo contrato de
 * `limitesVigentes`, e mesma razão: empresa criada antes de contratar existe, e
 * a tela trata isso como convite a contratar, não como erro.
 */
export async function resumoDoPlano(agora: Date = new Date()): Promise<ResumoDoPlano | null> {
  const limites = await limitesVigentes();
  if (!limites) return null;

  const [uso, catalogo, pendente, assinatura] = await Promise.all([
    usoDoMes(agora),
    catalogoDePlanos(),
    lerTrocaPendente(),
    prisma.assinaturaPlataforma.findFirst({
      where: { id: limites.assinaturaId },
      select: { iniciadaEm: true },
    }),
  ]);

  const contagens = await contarRecursos(uso.conversasIa);

  // O plano contratado sai do catálogo quando está lá. Quando NÃO está — plano
  // negociado (`publico: false`) ou desativado depois da contratação — ele some
  // da vitrine e continua sendo o que o cliente paga, então é montado a partir
  // dos limites vigentes. A tela mostra sempre o contrato, não a vitrine.
  const atual: PlanoDoCatalogo = catalogo.find((p) => p.id === limites.planoId) ?? {
    id: limites.planoId,
    chave: limites.planoChave,
    nome: limites.planoNome,
    precoMensalCentavos: limites.precoMensalCentavos,
    limiteUsuarios: limites.limiteUsuarios,
    limiteCanais: limites.limiteCanais,
    limiteConversasIaMes: limites.limiteConversasIaMes,
    excedenteIaCentavos: limites.excedenteIaCentavos,
    permiteApi: limites.permiteApi,
    apiRateLimitRpm: limites.apiRateLimitRpm,
    ordem: 0,
  };

  const iniciadaEm = assinatura?.iniciadaEm ?? agora;
  const comparavelAtual = paraComparavel(atual);

  // O plano contratado entra na grade mesmo fora da vitrine — senão a tela de
  // quem está no Fundador mostraria três cartões e nenhum marcado "Plano
  // atual". `decidirTroca` recusa a troca para o próprio plano, então o cartão
  // nasce com a decisão certa sem caso especial.
  const naGrade = catalogo.some((p) => p.id === atual.id) ? catalogo : [atual, ...catalogo];

  return {
    assinaturaId: limites.assinaturaId,
    statusAssinatura: limites.status,
    plano: atual,
    uso,
    contagens,
    teto: decidirTeto(uso, limites),
    excedenteCentavos: excedenteDoMesCentavos(uso, limites),
    fimDoCiclo: fimDoCicloVigente(iniciadaEm, agora),
    trocaPendente: pendente,
    opcoes: naGrade.map((plano) => ({
      plano,
      decisao: decidirTroca({
        atual: comparavelAtual,
        alvo: paraComparavel(plano),
        contagens,
        iniciadaEm,
        agora,
      }),
    })),
  };
}

/** O que `solicitarTrocaDePlano` devolve — decisão do núcleo, mais o que foi gravado. */
export type ResultadoDaTroca =
  | {
      readonly permitida: true;
      readonly sentido: "upgrade" | "downgrade";
      readonly efeito: "imediato" | "fim_do_ciclo";
      readonly efetivaEm: Date;
      readonly avisos: readonly string[];
      readonly trocaId: string;
    }
  | {
      readonly permitida: false;
      readonly motivo: string;
      readonly excessos: readonly ExcessoDePlano[];
    };

/**
 * Pede a troca de plano.
 *
 * Recusa NÃO lança: ela é resposta de produto, com a lista do que reduzir, e a
 * tela precisa dela inteira. Lançar obrigaria o painel a ler mensagem de
 * exceção para descobrir quantos canais desligar.
 *
 * Só existe UMA troca pendente por vez. Pedir outra cancela a anterior, em vez
 * de empilhar: duas descidas marcadas para a mesma virada não têm significado, e
 * "a última vence" é o que a pessoa quis dizer ao clicar de novo.
 */
export async function solicitarTrocaDePlano(entrada: {
  readonly planoAlvoId: string;
  readonly agora?: Date;
}): Promise<ResultadoDaTroca> {
  const agora = entrada.agora ?? new Date();
  const { empresaId, usuarioId } = contextoTenantAtual();

  const limites = await limitesVigentes();
  if (!limites) {
    return { permitida: false, motivo: "Esta empresa não tem assinatura ativa.", excessos: [] };
  }

  const alvoBruto = await prismaSemTenant.planoLicenca.findFirst({
    where: { id: entrada.planoAlvoId, ativo: true },
  });
  if (!alvoBruto) {
    return { permitida: false, motivo: "Plano indisponível.", excessos: [] };
  }
  const alvo = paraCatalogo(alvoBruto);

  const uso = await usoDoMes(agora);
  const contagens = await contarRecursos(uso.conversasIa);

  const assinatura = await prisma.assinaturaPlataforma.findFirst({
    where: { id: limites.assinaturaId },
    select: { iniciadaEm: true },
  });
  const iniciadaEm = assinatura?.iniciadaEm ?? agora;

  const decisao = decidirTroca({
    atual: {
      chave: limites.planoChave,
      nome: limites.planoNome,
      precoMensalCentavos: limites.precoMensalCentavos,
      limiteUsuarios: limites.limiteUsuarios,
      limiteCanais: limites.limiteCanais,
      limiteConversasIaMes: limites.limiteConversasIaMes,
    },
    alvo: paraComparavel(alvo),
    contagens,
    iniciadaEm,
    agora,
  });

  if (!decisao.permitida) return decisao;

  const imediata = decisao.efeito === "imediato";
  const efetivaEm = imediata ? agora : decisao.efetivaEm;

  const troca = await prisma.$transaction(async (tx) => {
    // Uma pendente por vez — a anterior vira desistência, com carimbo.
    await tx.trocaDePlano.updateMany({
      where: { status: "pendente" },
      data: { status: "cancelada", canceladaEm: agora },
    });

    const criada = await tx.trocaDePlano.create({
      data: {
        empresaId,
        assinaturaId: limites.assinaturaId,
        planoDeId: limites.planoId,
        planoParaId: alvo.id,
        sentido: decisao.sentido,
        status: imediata ? "aplicada" : "pendente",
        efetivaEm,
        // Sem sessão (job, script), a trilha guarda "sistema" em vez de vazio:
        // linha de dinheiro sem autor é linha que ninguém consegue explicar.
        solicitadaPorUsuarioId: usuarioId ?? "sistema",
        aplicadaEm: imediata ? agora : null,
      },
      select: { id: true },
    });

    if (imediata) {
      await tx.assinaturaPlataforma.update({
        where: { id: limites.assinaturaId },
        data: { planoId: alvo.id },
      });
    }

    return criada;
  });

  return {
    permitida: true,
    sentido: decisao.sentido,
    efeito: decisao.efeito,
    efetivaEm,
    avisos: decisao.avisos,
    trocaId: troca.id,
  };
}

/** Desiste da troca pendente. Devolve quantas foram canceladas (0 ou 1). */
export async function cancelarTrocaPendente(agora: Date = new Date()): Promise<number> {
  const r = await prisma.trocaDePlano.updateMany({
    where: { status: "pendente" },
    data: { status: "cancelada", canceladaEm: agora },
  });
  return r.count;
}

/**
 * VARREDOR DE PLATAFORMA: aplica as descidas cujo ciclo já virou.
 *
 * Atravessa TODOS os tenants e por isso usa `prismaSemTenant` — é job de
 * plataforma, na allowlist da regra inviolável 1 (doc 09 §3.2). Cada linha
 * carrega o `empresaId` e a assinatura que ela mesma vai mexer, então não há
 * consulta cruzada: o job não descobre nada sobre um tenant a partir de outro.
 *
 * É idempotente por construção: só olha `pendente`, e a primeira coisa que faz
 * com uma linha é tirá-la desse estado. Rodar de hora em hora não reaplica.
 *
 * Sem isto, a tela mentiria: o cliente lê "vale a partir de 10/09", a data
 * passa, e ele continua pagando o plano caro sem nada indicar o problema.
 */
export async function aplicarTrocasVencidas(agora: Date = new Date()): Promise<number> {
  const vencidas = await prismaSemTenant.trocaDePlano.findMany({
    where: { status: "pendente", efetivaEm: { lte: agora } },
    select: { id: true, assinaturaId: true, planoParaId: true },
  });

  let aplicadas = 0;
  for (const t of vencidas) {
    // Uma transação POR TROCA, e não uma para todas: a virada de um tenant não
    // pode ser desfeita porque a de outro falhou. Um erro isolado é uma linha
    // que fica pendente para a próxima passada — que é o comportamento certo.
    try {
      await prismaSemTenant.$transaction(async (tx) => {
        // A condição de status entra no `updateMany` (e não numa leitura antes)
        // para que duas passadas simultâneas do cron não apliquem a mesma
        // troca duas vezes: só uma delas encontra a linha ainda pendente.
        const marcada = await tx.trocaDePlano.updateMany({
          where: { id: t.id, status: "pendente" },
          data: { status: "aplicada", aplicadaEm: agora },
        });
        if (marcada.count === 0) return;

        await tx.assinaturaPlataforma.update({
          where: { id: t.assinaturaId },
          data: { planoId: t.planoParaId },
        });
        aplicadas++;
      });
    } catch {
      // Continua com as outras — ver o comentário acima.
    }
  }
  return aplicadas;
}
