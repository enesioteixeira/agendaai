-- CreateIndex
CREATE INDEX "Conversa_empresaId_atendenteUsuarioId_estado_idx" ON "Conversa"("empresaId", "atendenteUsuarioId", "estado");

-- ─────────────────────────────────────────────────────────────
-- MIGRATION DE DADOS: o escopo `atendimento:supervisionar`.
--
-- `Escopo` é catálogo GLOBAL (sem empresaId) e só é populado por
-- `garantirEscopos()`, que roda dentro de `cadastroInicial`. Sem esta linha, o
-- escopo existiria no código e não no banco, e `PapelEscopo` não poderia
-- referenciá-lo (há FK) — os tenants já criados nunca o receberiam.
-- ─────────────────────────────────────────────────────────────
INSERT INTO "Escopo" ("chave", "modulo", "descricao")
VALUES ('atendimento:supervisionar', 'atendimento', 'Ver a carga do time e redistribuir conversas')
ON CONFLICT ("chave") DO NOTHING;

-- BACKFILL — quem já podia configurar a operação passa a poder supervisioná-la.
--
-- O critério é ter `atendimento:configurar`, e NÃO o nome do papel. Papéis são
-- por tenant, editáveis e renomeáveis (o próprio onboarding adapta o nome por
-- vertical: "Gerente de Unidade" vira "Gerente Comercial" no distribuidor), e
-- casar por nome erraria em toda empresa que renomeou. Na matriz do doc 02 §13,
-- `atendimento:configurar` é de administrador e gerente_unidade — exatamente os
-- dois que recebem supervisão — e o critério continua valendo para o papel que
-- o cliente montou à mão: quem define as regras da fila já manda na operação.
--
-- `gen_random_uuid()::text` porque `PapelEscopo.id` é cuid gerado na APLICAÇÃO,
-- sem DEFAULT no banco. O valor não é lido por ninguém; a chave de negócio é o
-- unique (empresaId, papelId, escopoChave).
INSERT INTO "PapelEscopo" ("id", "empresaId", "papelId", "escopoChave")
SELECT gen_random_uuid()::text, pe."empresaId", pe."papelId", 'atendimento:supervisionar'
FROM "PapelEscopo" pe
WHERE pe."escopoChave" = 'atendimento:configurar'
ON CONFLICT ("empresaId", "papelId", "escopoChave") DO NOTHING;
