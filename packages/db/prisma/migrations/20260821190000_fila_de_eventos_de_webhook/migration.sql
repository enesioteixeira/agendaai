-- Fila de eventos de webhook.
--
-- A Meta entrega por HTTP, e o endereço público é o painel — que roda no
-- workerd, com teto de 10 ms de CPU. Processar o inbound ali é o mesmo erro que
-- fez o turno de IA virar job: são várias consultas, e a Meta reentrega o que
-- demora a responder 200.
--
-- O painel faz o mínimo (confere a assinatura, resolve o canal pelo registro,
-- grava, responde 200) e o worker drena. Mesma forma do outbox de saída,
-- invertida.
CREATE TABLE "EventoCanal" (
  "id"           TEXT NOT NULL,
  "empresaId"    TEXT NOT NULL,
  "canalId"      TEXT NOT NULL,
  "tipo"         TEXT NOT NULL,
  "payload"      JSONB NOT NULL,
  "idExterno"    TEXT NOT NULL,
  "criadoEm"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processadoEm" TIMESTAMP(3),
  "tentativas"   INTEGER NOT NULL DEFAULT 0,
  "ultimoErro"   TEXT,
  CONSTRAINT "EventoCanal_pkey" PRIMARY KEY ("id")
);

-- `tipo` no unique porque um recibo carrega o id da MENSAGEM a que se refere:
-- sem ele, o recibo de entrega colidiria com a própria mensagem.
CREATE UNIQUE INDEX "EventoCanal_empresaId_canalId_idExterno_tipo_key"
  ON "EventoCanal"("empresaId", "canalId", "idExterno", "tipo");

-- A varredura do worker: o que falta processar, na ordem de chegada. PARCIAL
-- porque processado é a maioria esmagadora das linhas, e um índice cheio aqui
-- cresceria para sempre servindo a uma consulta que só olha o começo.
CREATE INDEX "EventoCanal_pendentes_idx"
  ON "EventoCanal"("criadoEm") WHERE "processadoEm" IS NULL;

ALTER TABLE "EventoCanal" ADD CONSTRAINT "EventoCanal_empresaId_fkey"
  FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventoCanal" ADD CONSTRAINT "EventoCanal_canalId_fkey"
  FOREIGN KEY ("canalId") REFERENCES "Canal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
