// ============================================================================
// DOCUMENTAÇÃO: UTILITÁRIO DE NORMALIZAÇÃO DE TEXTO PARA BUSCAS
// ============================================================================
// Remove acentos (diacríticos), converte para minúsculas e limpa espaços extras
// para permitir buscas tolerantes a acentuação e caixa alta/baixa.
// ============================================================================

/**
 * Normaliza uma string removendo acentos, convertendo para minúsculas e removendo espaços extras.
 * Ex: "Quadríceps / Terça-feira" -> "quadriceps / terca-feira"
 */
export function normalizeText(value?: string | null): string {
  if (!value) return "";

  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Verifica se o texto alvo contém o termo buscado ignorando acentos e maiúsculas/minúsculas.
 */
export function matchesNormalizedText(
  target?: string | null,
  query?: string | null
): boolean {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;

  return normalizeText(target).includes(normalizedQuery);
}