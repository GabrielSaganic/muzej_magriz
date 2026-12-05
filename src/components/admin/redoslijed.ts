"use client";

import { sb } from "@/lib/admin";

/**
 * Pomakni stavku gore/dolje i spremi novi redoslijed.
 * Ažurira samo retke kojima se broj stvarno promijenio.
 */
export async function premjesti<T extends { id: string; redoslijed: number }>(
  tablica: string,
  popis: T[],
  i: number,
  smjer: -1 | 1,
): Promise<T[]> {
  const j = i + smjer;
  if (j < 0 || j >= popis.length) return popis;
  const novi = [...popis];
  [novi[i], novi[j]] = [novi[j], novi[i]];
  const promijenjeni = novi
    .map((s, k) => ({ s, k }))
    .filter(({ s, k }) => s.redoslijed !== k)
    .map(({ s, k }) => ({ ...s, redoslijed: k }));
  await Promise.all(promijenjeni.map((s) => sb().from(tablica).update({ redoslijed: s.redoslijed }).eq("id", s.id)));
  return novi.map((s, k) => ({ ...s, redoslijed: k }));
}
