/**
 * Detecta versão nova do app publicado (pedido do usuário: os apps instalados no computador e no celular não
 * atualizavam). Compara os arquivos /assets/… (com hash no nome) da página atual com os da página publicada agora.
 */
export function arquivosAssets(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)) out.add(m[1]!);
  return [...out].sort();
}

/** Versão nova = a página publicada tem arquivos e nenhum deles é igual aos da página aberta. */
export function versaoNova(atuais: string[], publicados: string[]): boolean {
  if (!atuais.length || !publicados.length) return false;
  const a = new Set(atuais);
  return !publicados.some((p) => a.has(p));
}
