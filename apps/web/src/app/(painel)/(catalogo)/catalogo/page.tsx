import { CATALOGO_DE_EXEMPLO, Catalogo } from "@/modules/catalogo/Catalogo";

export const dynamic = "force-dynamic";

/**
 * `ItemCatalogo` é da Fase F. A tela e o vocabulário já são os definitivos —
 * inclusive a distinção entre item próprio e item vindo do ERP, que é a decisão
 * de produto que esta tela precisa carregar desde o primeiro dia.
 */
export default function CatalogoPage() {
  return <Catalogo itens={CATALOGO_DE_EXEMPLO} erpConectado />;
}
