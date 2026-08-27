import type { ReactNode } from "react";
import { notFound } from "next/navigation";

import { PreviaNav } from "./PreviaNav";

/**
 * PRÉVIA VISUAL — as telas novas sem banco e sem sessão.
 *
 * POR QUE ELA EXISTE. O painel inteiro vive atrás de `(painel)/layout.tsx`, que
 * confere a sessão e, com ela, consulta a empresa no banco. É assim que tem de
 * ser (regra 3: o tenant vem sempre da sessão). Mas isso significa que sem
 * Postgres não se vê tela nenhuma — e o Postgres local depende de um Docker que
 * não sobe nesta máquina sem reinício.
 *
 * A ALTERNATIVA QUE NÃO FOI FEITA: afrouxar a checagem de sessão em
 * desenvolvimento. Seria uma linha, e seria um caminho de bypass de autenticação
 * vivendo dentro do código de produção — exatamente a classe de atalho que passa
 * despercebida numa revisão e vai junto no deploy. Nenhuma economia de tempo
 * paga isso.
 *
 * O QUE ESTA ROTA FAZ EM VEZ DISSO: renderiza os MESMOS componentes das telas
 * reais, com os mesmos dados de exemplo que elas já usam, fora da árvore
 * autenticada. Nenhum componente foi modificado para caber aqui — se algo
 * quebrar na prévia, quebra igual no painel.
 *
 * ELA NÃO EXISTE EM PRODUÇÃO. O `notFound()` abaixo não é cinto de segurança
 * decorativo: é o que garante que uma rota de desenvolvimento não vire superfície
 * pública por esquecimento. Em produção ela responde 404 como qualquer caminho
 * inexistente — sem página de erro que anuncie que havia algo ali.
 */
export default function PreviaLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fundo md:flex-row">
      <PreviaNav />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden max-md:pb-14">
        {children}
      </main>
    </div>
  );
}
