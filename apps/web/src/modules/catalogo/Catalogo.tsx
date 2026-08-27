"use client";

import { Badge, EstadoVazio, Icone, formatarMoeda, formatarNumero } from "@mensvra/ui";

import { centavosParaTexto } from "@/lib/moeda";

/**
 * CATÁLOGO — o que o agente consulta antes de falar preço.
 *
 * ESTA TELA TEM DOIS DONOS POSSÍVEIS, e a diferença precisa estar visível em
 * cada linha: item cadastrado aqui é editável; item que veio do ERP é
 * SOMENTE LEITURA, porque o ERP é a fonte de verdade e uma edição local criaria
 * duas respostas para "quanto custa" — a que o painel mostra e a que o
 * faturamento cobra.
 *
 * O SELO DE ORIGEM NÃO É DECORAÇÃO: é o que impede alguém de "corrigir" um preço
 * aqui e passar uma semana sem entender por que o cliente recebeu outro.
 *
 * ESTOQUE ZERADO APARECE, NÃO SOME. Esconder o esgotado faria o agente responder
 * "não temos esse produto" quando o certo é "acabou, chega quinta" — e a segunda
 * frase salva a venda.
 */

export interface ItemDoCatalogo {
  readonly id: string;
  readonly nome: string;
  readonly sku: string;
  readonly precoCentavos: number;
  readonly unidade: string;
  readonly estoque: number | null;
  /** De onde ele veio. `erp` implica somente leitura. */
  readonly origem: "proprio" | "erp";
  readonly ativo: boolean;
}

export function Catalogo({
  itens,
  erpConectado,
}: {
  readonly itens: readonly ItemDoCatalogo[];
  readonly erpConectado: boolean;
}) {
  const doErp = itens.filter((i) => i.origem === "erp").length;
  const semEstoque = itens.filter((i) => i.estoque !== null && i.estoque <= 0).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 md:p-6">
      <header>
        <h1 className="font-display text-[20px] font-bold tracking-[-0.03em] text-texto">
          Catálogo
        </h1>
        <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-texto-suave">
          O que o agente consulta na conversa. Preço e disponibilidade saem daqui —{" "}
          <strong className="font-semibold text-texto">nunca de um documento indexado</strong>.
        </p>
      </header>

      {erpConectado ? (
        <div className="flex items-start gap-2.5 rounded-2 border border-borda bg-superficie-2 p-3">
          <Icone nome="plugue" className="mt-px shrink-0 text-[15px] text-texto-fraco" aria-hidden />
          <p className="text-[11.5px] leading-snug text-texto-suave">
            {formatarNumero(doErp)} {doErp === 1 ? "item vem" : "itens vêm"} do seu ERP e{" "}
            <strong className="text-texto">não são editáveis aqui</strong>. Mudança de preço se faz
            lá e chega na próxima sincronização.
          </p>
        </div>
      ) : null}

      {itens.length === 0 ? (
        <EstadoVazio
          icone="etiqueta"
          titulo="Catálogo vazio"
          descricao="Sem itens, o agente não fala preço — ele passa para um atendente. Cadastre os campeões de venda primeiro; o resto pode vir do ERP."
        />
      ) : (
        <>
          {semEstoque > 0 ? (
            <p className="text-[11.5px] text-texto-fraco">
              {formatarNumero(semEstoque)}{" "}
              {semEstoque === 1 ? "item está" : "itens estão"} sem estoque. O agente continua
              oferecendo e avisa a previsão, em vez de dizer que não existe.
            </p>
          ) : null}

          <ul className="flex flex-col divide-y divide-borda rounded-2 border border-borda bg-superficie">
            {itens.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2 bg-superficie-3 text-texto-fraco">
                  <Icone nome="caixa" aria-hidden />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-texto">
                    {item.nome}
                  </span>
                  <span className="block font-dado text-[10.5px] text-texto-fraco">
                    {item.sku} · por {item.unidade}
                  </span>
                </span>

                <span className="text-right">
                  <span className="block font-display text-[15px] font-bold tabular-nums text-texto">
                    {formatarMoeda(centavosParaTexto(item.precoCentavos))}
                  </span>
                  <span
                    className={
                      item.estoque !== null && item.estoque <= 0
                        ? "block font-dado text-[10px] text-atencao"
                        : "block font-dado text-[10px] text-texto-fraco"
                    }
                  >
                    {item.estoque === null
                      ? "estoque não controlado"
                      : item.estoque <= 0
                        ? "sem estoque"
                        : `${formatarNumero(item.estoque)} em estoque`}
                  </span>
                </span>

                {item.origem === "erp" ? (
                  <Badge tom="info" title="Sincronizado do ERP — edite lá">
                    do ERP
                  </Badge>
                ) : null}
                {item.ativo ? null : <Badge tom="neutro">inativo</Badge>}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="rounded-2 border border-borda bg-superficie-2 p-3 text-[11.5px] leading-relaxed text-texto-suave">
        O cadastro completo — imagem, faixa de preço por quantidade, categoria — e o pedido dentro
        da conversa entram na{" "}
        <span className="font-dado text-[10.5px] uppercase tracking-wide text-texto-fraco">
          Fase F
        </span>
        . Enquanto isso, ligue um ERP em{" "}
        <a href="/integracoes" className="text-acento underline underline-offset-2">
          Integrações
        </a>{" "}
        para o agente já consultar preço de verdade.
      </p>
    </div>
  );
}

export const CATALOGO_DE_EXEMPLO: readonly ItemDoCatalogo[] = [
  { id: "1", nome: "Óleo de soja 900ml", sku: "OLE-900", precoCentavos: 649, unidade: "unidade", estoque: 1840, origem: "erp", ativo: true },
  { id: "2", nome: "Óleo de soja — caixa com 20", sku: "OLE-900-CX20", precoCentavos: 12_480, unidade: "caixa", estoque: 92, origem: "erp", ativo: true },
  { id: "3", nome: "Arroz tipo 1 — 5kg", sku: "ARR-5000", precoCentavos: 2_390, unidade: "pacote", estoque: 0, origem: "erp", ativo: true },
  { id: "4", nome: "Feijão carioca 1kg", sku: "FEI-1000", precoCentavos: 890, unidade: "pacote", estoque: 640, origem: "erp", ativo: true },
  { id: "5", nome: "Combo entrada — cesta básica", sku: "COMBO-CB", precoCentavos: 8_900, unidade: "combo", estoque: null, origem: "proprio", ativo: true },
];
