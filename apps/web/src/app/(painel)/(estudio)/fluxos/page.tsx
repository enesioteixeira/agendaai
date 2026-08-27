import Link from "next/link";
import { redirect } from "next/navigation";

import { temEscopo } from "@mensvra/core";
import { listarFluxos, runWithTenant } from "@mensvra/db";
import { Badge, EstadoVazio, Icone, formatarDataHora } from "@mensvra/ui";

import { CabecalhoDaTela } from "@/componentes/CabecalhoDaTela";
import { GatilhoRevelavel, PainelRevelavel, Revelavel } from "@/componentes/Revelavel";
import { FormNovoFluxo } from "@/modules/fluxos/FormNovoFluxo";
import { lerSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/**
 * A LISTA DE FLUXOS.
 *
 * Cada item leva à VERSÃO que se deve editar — o rascunho, ou a publicada
 * quando não há rascunho. Essa escolha é do `listarFluxos`, e não desta tela:
 * é a mesma regra que o editor precisa quando alguém chega por link, e regra
 * repetida em dois lugares é regra que diverge.
 */
export default async function FluxosPage() {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  if (!temEscopo(sessao, "config:canais")) {
    return (
      <div className="p-6">
        <EstadoVazio
          icone="escudo"
          titulo="Sem acesso"
          descricao="Seu papel não configura fluxos. Peça a um administrador o escopo config:canais."
        />
      </div>
    );
  }

  const fluxos = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    () => listarFluxos(),
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <Revelavel abertoInicialmente={fluxos.length === 0}>
        <CabecalhoDaTela
          titulo="Fluxos"
          descricao={
            <>
              O roteiro que decide o que acontece quando uma mensagem chega: o que perguntar, quando
              chamar a IA e quando passar para uma pessoa.{" "}
              <strong className="font-semibold text-texto">Publicar congela a versão</strong> — quem
              já está conversando termina no roteiro em que começou.
            </>
          }
          acoes={<GatilhoRevelavel icone="fluxo">Novo fluxo</GatilhoRevelavel>}
        />
        <PainelRevelavel
          titulo="Novo fluxo"
          descricao="Só o nome. O nó de início e a versão 1 em rascunho nascem junto — o resto você desenha no canvas."
        >
          <FormNovoFluxo />
        </PainelRevelavel>
      </Revelavel>

      {fluxos.length === 0 ? (
        <EstadoVazio
          icone="fluxo"
          titulo="Nenhum fluxo ainda"
          descricao="Crie o primeiro em “Novo fluxo”, acima. Ele nasce com o nó de início pronto, e nada atende ninguém até você publicar."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {fluxos.map((f) => (
            <li key={f.id}>
              <Link
                href={f.versaoParaEditarId ? `/fluxos/${f.versaoParaEditarId}` : "/fluxos"}
                className="flex flex-wrap items-center gap-3 rounded-2 border border-borda bg-superficie px-4 py-3 transition-colors hover:border-borda-forte"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2 bg-acento-fraco text-acento">
                  <Icone nome="fluxo" aria-hidden />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-texto">
                    {f.nome}
                  </span>
                  <span className="block text-[11px] text-texto-fraco">
                    {f.publicadoEm
                      ? `v${f.numeroPublicado} no ar desde ${formatarDataHora(f.publicadoEm)}`
                      : "nunca publicado"}
                    {f.numeroDoRascunho ? ` · rascunho v${f.numeroDoRascunho}` : ""}
                  </span>
                </span>

                {f.numeroPublicado ? (
                  <Badge tom="sucesso">v{f.numeroPublicado} no ar</Badge>
                ) : (
                  <Badge tom="neutro">rascunho</Badge>
                )}
                {f.ativo ? null : <Badge tom="atencao">desligado</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
