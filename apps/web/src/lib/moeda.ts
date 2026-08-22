/**
 * CENTAVOS (inteiro) → o texto que `formatarMoeda` aceita.
 *
 * A regra 16 do `CLAUDE.md` manda guardar dinheiro em centavos inteiros, e o
 * `formatarMoeda` do chassi recebe `Dinheiro` ou string decimal — nunca number.
 * Falta essa ponte, e cada tela que precisou dela até agora escreveu
 * `valor / 100` no meio do JSX. Isso é ponto flutuante: `4376 / 100` dá
 * 43.760000000000005, e o arredondamento do formatador esconde o erro até o dia
 * em que ele aparece somado num relatório.
 *
 * Aqui a conversão é ARITMÉTICA INTEIRA — divisão e resto, sem float em momento
 * nenhum — e o resultado é uma string decimal exata.
 */
export function centavosParaTexto(centavos: number): string {
  const inteiro = Math.trunc(centavos);
  const sinal = inteiro < 0 ? "-" : "";
  const absoluto = Math.abs(inteiro);
  const reais = Math.floor(absoluto / 100);
  const resto = absoluto % 100;
  return `${sinal}${reais}.${String(resto).padStart(2, "0")}`;
}
