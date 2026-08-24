"use client";

// O CONTATO ONDE NÃO CABE UMA TERCEIRA COLUNA.
//
// A inbox mostra lista + conversa + contato só a partir de `xl` (1280px). Abaixo
// disso o painel do contato era `hidden` e ponto: telefone, e-mail, identidades
// por canal e "cliente desde" simplesmente não existiam na tela. Isso atinge
// mais gente do que parece — um notebook de 1366px com a lateral do painel
// aberta já fica abaixo do limite, e o vendedor em campo, que atende pelo
// celular, nunca teve acesso a nada disso.
//
// Esconder foi a decisão certa para o LAYOUT e a errada para o CONTEÚDO. Aqui o
// conteúdo volta por um botão, sem tocar nas três colunas de quem tem largura:
// acima de `xl` este componente inteiro some (`xl:hidden`), porque ali o painel
// já está permanentemente à vista e um botão que abre o que já está aberto é
// ruído.
//
// Usa o `Modal` do chassi em vez de uma gaveta própria: Esc fecha, o foco entra
// e VOLTA para o botão, e o clique no fundo só descarta quando começou nele.
// Reescrever isso à mão daria uma gaveta bonita que prende quem usa teclado.

import { useState } from "react";

import { Botao, Icone, Modal } from "@mensvra/ui";

import { PainelDoContato, type ContatoDaConversa } from "./PainelDoContato";

export function ContatoEmGaveta({
  contato,
  conversaIniciadaEm,
}: {
  readonly contato: ContatoDaConversa;
  readonly conversaIniciadaEm: Date;
}) {
  const [aberto, definirAberto] = useState(false);

  return (
    <span className="xl:hidden">
      <Botao
        onClick={() => definirAberto(true)}
        title="Ver telefone, e-mail e os canais por onde este cliente já falou"
      >
        <Icone nome="pessoa" aria-hidden />
        Contato
      </Botao>

      <Modal
        aberto={aberto}
        titulo={contato.nome}
        subtitulo="Cadastro, canais e histórico"
        aoFechar={() => definirAberto(false)}
      >
        <PainelDoContato
          contato={contato}
          conversaIniciadaEm={conversaIniciadaEm}
          variante="gaveta"
        />
      </Modal>
    </span>
  );
}
