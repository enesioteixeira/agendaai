import Link from "next/link";

import { MolduraDeEntrada } from "@/componentes/MolduraDeEntrada";
import { cadastroAberto } from "@/lib/flags";
import { CadastroForm } from "@/modules/identidade/CadastroForm";

export default function CadastroPage() {
  const rodape = (
    <>
      Já tem conta?{" "}
      <Link href="/login" className="font-medium text-acento underline-offset-4 hover:underline">
        Entrar
      </Link>
    </>
  );

  // Fechado, a página não some: ela explica. Um 404 aqui deixaria quem clicou
  // no link de uma proposta ou de um e-mail achando que o produto quebrou —
  // e o link existe, circula, e não some quando a gente muda de ideia.
  if (!cadastroAberto()) {
    return (
      <MolduraDeEntrada
        titulo="As contas são criadas por convite"
        descricao="O Mensvra Channel está sendo implantado com um grupo pequeno de distribuidores, um a um, para que cada operação suba do jeito certo."
        rodape={rodape}
      >
        <div className="flex flex-col gap-3 rounded-2 border border-borda bg-superficie p-4 text-[13px] leading-relaxed text-texto-suave">
          <p>
            <strong className="font-semibold text-texto">Sua empresa já usa o produto?</strong>{" "}
            Peça a quem administra o painel um convite — ele chega como um link, e a conta nasce
            já vinculada à empresa.
          </p>
          <p>
            <strong className="font-semibold text-texto">Ainda não?</strong> Fale com a gente e a
            gente te manda o acesso.
          </p>
        </div>
      </MolduraDeEntrada>
    );
  }

  return (
    <MolduraDeEntrada
      titulo="Criar sua empresa"
      descricao="Você sai daqui com a caixa de entrada pronta para conectar o WhatsApp."
      largura="larga"
      rodape={rodape}
    >
      <CadastroForm />
    </MolduraDeEntrada>
  );
}
