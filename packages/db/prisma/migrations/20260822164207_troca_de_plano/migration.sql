-- CreateEnum
CREATE TYPE "StatusTrocaDePlano" AS ENUM ('pendente', 'aplicada', 'cancelada');

-- CreateTable
CREATE TABLE "TrocaDePlano" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "assinaturaId" TEXT NOT NULL,
    "planoDeId" TEXT NOT NULL,
    "planoParaId" TEXT NOT NULL,
    "sentido" TEXT NOT NULL,
    "status" "StatusTrocaDePlano" NOT NULL DEFAULT 'pendente',
    "efetivaEm" TIMESTAMP(3) NOT NULL,
    "solicitadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "solicitadaPorUsuarioId" TEXT NOT NULL,
    "aplicadaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),

    CONSTRAINT "TrocaDePlano_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrocaDePlano_empresaId_status_idx" ON "TrocaDePlano"("empresaId", "status");

-- CreateIndex
CREATE INDEX "TrocaDePlano_status_efetivaEm_idx" ON "TrocaDePlano"("status", "efetivaEm");

-- AddForeignKey
ALTER TABLE "TrocaDePlano" ADD CONSTRAINT "TrocaDePlano_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrocaDePlano" ADD CONSTRAINT "TrocaDePlano_assinaturaId_fkey" FOREIGN KEY ("assinaturaId") REFERENCES "AssinaturaPlataforma"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrocaDePlano" ADD CONSTRAINT "TrocaDePlano_planoDeId_fkey" FOREIGN KEY ("planoDeId") REFERENCES "PlanoLicenca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrocaDePlano" ADD CONSTRAINT "TrocaDePlano_planoParaId_fkey" FOREIGN KEY ("planoParaId") REFERENCES "PlanoLicenca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
