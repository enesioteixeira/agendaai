-- CreateEnum
CREATE TYPE "StatusVersaoFluxo" AS ENUM ('rascunho', 'publicada', 'arquivada');

-- CreateEnum
CREATE TYPE "TipoNoFluxo" AS ENUM ('inicio', 'mensagem', 'pergunta', 'condicao', 'acao', 'agente', 'humano', 'cobrar', 'fim');

-- CreateTable
CREATE TABLE "FluxoArvore" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "versaoAtivaId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FluxoArvore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VersaoFluxo" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "fluxoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "status" "StatusVersaoFluxo" NOT NULL DEFAULT 'rascunho',
    "notas" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publicadaEm" TIMESTAMP(3),

    CONSTRAINT "VersaoFluxo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoFluxo" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "versaoId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" "TipoNoFluxo" NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "x" INTEGER NOT NULL DEFAULT 0,
    "y" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NoFluxo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArestaFluxo" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "versaoId" TEXT NOT NULL,
    "deNoId" TEXT NOT NULL,
    "paraNoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ehPadrao" BOOLEAN NOT NULL DEFAULT false,
    "logica" TEXT NOT NULL DEFAULT 'e',
    "condicoes" JSONB NOT NULL DEFAULT '[]',
    "rotulo" TEXT,
    "saida" TEXT,

    CONSTRAINT "ArestaFluxo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FluxoArvore_empresaId_ativo_idx" ON "FluxoArvore"("empresaId", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "FluxoArvore_empresaId_nome_key" ON "FluxoArvore"("empresaId", "nome");

-- CreateIndex
CREATE INDEX "VersaoFluxo_empresaId_fluxoId_status_idx" ON "VersaoFluxo"("empresaId", "fluxoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VersaoFluxo_empresaId_fluxoId_numero_key" ON "VersaoFluxo"("empresaId", "fluxoId", "numero");

-- CreateIndex
CREATE INDEX "NoFluxo_empresaId_versaoId_idx" ON "NoFluxo"("empresaId", "versaoId");

-- CreateIndex
CREATE UNIQUE INDEX "NoFluxo_empresaId_versaoId_chave_key" ON "NoFluxo"("empresaId", "versaoId", "chave");

-- CreateIndex
CREATE INDEX "ArestaFluxo_empresaId_versaoId_idx" ON "ArestaFluxo"("empresaId", "versaoId");

-- CreateIndex
CREATE INDEX "ArestaFluxo_empresaId_deNoId_idx" ON "ArestaFluxo"("empresaId", "deNoId");

-- CreateIndex
CREATE INDEX "EventoCanal_criadoEm_idx" ON "EventoCanal"("criadoEm");

-- AddForeignKey
ALTER TABLE "FluxoArvore" ADD CONSTRAINT "FluxoArvore_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VersaoFluxo" ADD CONSTRAINT "VersaoFluxo_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VersaoFluxo" ADD CONSTRAINT "VersaoFluxo_fluxoId_fkey" FOREIGN KEY ("fluxoId") REFERENCES "FluxoArvore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoFluxo" ADD CONSTRAINT "NoFluxo_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoFluxo" ADD CONSTRAINT "NoFluxo_versaoId_fkey" FOREIGN KEY ("versaoId") REFERENCES "VersaoFluxo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArestaFluxo" ADD CONSTRAINT "ArestaFluxo_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArestaFluxo" ADD CONSTRAINT "ArestaFluxo_versaoId_fkey" FOREIGN KEY ("versaoId") REFERENCES "VersaoFluxo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArestaFluxo" ADD CONSTRAINT "ArestaFluxo_deNoId_fkey" FOREIGN KEY ("deNoId") REFERENCES "NoFluxo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArestaFluxo" ADD CONSTRAINT "ArestaFluxo_paraNoId_fkey" FOREIGN KEY ("paraNoId") REFERENCES "NoFluxo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
