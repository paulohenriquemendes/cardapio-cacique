import initialAllergens from "@/database/allergens.json";
import type { Product } from "@/types";
import { photosConfigured } from "./photos";

export const allergenNames = [
  "Glúten",
  "Leite",
  "Ovos",
  "Peixe",
  "Soja",
  "Castanhas",
  "Amendoim",
  "Crustáceos",
  "Moluscos",
  "Gergelim",
  "Outros",
];
export type AllergenRecord = {
  source: string[];
  review: string[];
  reviewed?: boolean;
  reviewed_at?: string | null;
};
export type MenuPayload = {
  price: number;
  active: boolean;
  featured: boolean;
  source: string[];
  review: string[];
  option_prices: Record<string, number>;
};
export type PublishedMenu = {
  product_id: string;
  payload: MenuPayload;
  reviewed: boolean;
  reviewed_at: string | null;
};
export type ManagedMenu = {
  product_id: string;
  draft: MenuPayload;
  version: number;
  updated_at: string;
  reviewed_by: string | null;
};
export const initialRecords: Record<string, AllergenRecord> = initialAllergens;
const suggestions: Record<string, string[]> = {
  REFEICOES: ["055", "058", "261"],
  CAFE_DA_MANHA: ["626", "1008", "015"],
};
export function initialPayload(p: Product): MenuPayload {
  const a = initialRecords[p.id] || { source: [], review: [] };
  return {
    price: p.price,
    active: p.active,
    featured: suggestions[p.menu].includes(p.code || ""),
    source: a.source,
    review: a.review,
    option_prices: Object.fromEntries(
      p.options.flatMap((g) => g.values.map((v) => [v.id, v.price])),
    ),
  };
}
export function applyPayload(p: Product, data: MenuPayload): Product {
  return {
    ...p,
    price: data.price,
    active: data.active,
    featured: data.featured,
    options: p.options.map((g) => ({
      ...g,
      values: g.values.map((v) => ({
        ...v,
        price: data.option_prices[v.id] ?? v.price,
      })),
    })),
  };
}
export async function loadMenu(signal?: AbortSignal): Promise<PublishedMenu[]> {
  if (!photosConfigured) return [];
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/menu_public?select=product_id,payload,reviewed,reviewed_at`,
    {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      cache: "no-store",
      signal,
    },
  );
  if (!res.ok) throw new Error("Não foi possível atualizar o cardápio.");
  return res.json();
}
