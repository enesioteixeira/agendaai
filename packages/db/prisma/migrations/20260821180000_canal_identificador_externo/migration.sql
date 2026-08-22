-- Como o webhook da Meta descobre de quem é a mensagem.
--
-- WhatsApp Cloud, Instagram e Messenger chegam pelo MESMO endpoint e diferem no
-- campo `object` do envelope. O que identifica o destinatário é o
-- `phone_number_id` / `ig_user_id` / `page_id` — e o `empresaId` não pode sair
-- do payload (regra inviolável 3), então precisa haver uma coluna consultável.
--
-- ÚNICO GLOBAL, exceção deliberada à regra 2, pelo mesmo motivo do
-- `Empresa.slug`: um número da Meta pertence a uma conta só no mundo. Unicidade
-- composta com o tenant deixaria dois tenants declararem o mesmo identificador,
-- e a resolução ambígua entregaria a conversa de um cliente ao painel de outro.
ALTER TABLE "Canal" ADD COLUMN "identificadorExterno" TEXT;

CREATE UNIQUE INDEX "Canal_identificadorExterno_key"
  ON "Canal"("identificadorExterno");
