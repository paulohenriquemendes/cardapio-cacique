"use client";
import { useEffect, useState } from "react";
import type { Product, Menu } from "@/types";
import { loadPhotos, photoUrl, type PhotoRecord } from "@/lib/photos";
import { Storefront } from "./storefront";
import {
  loadMenu,
  applyPayload,
  initialPayload,
  initialRecords,
  type PublishedMenu,
} from "@/lib/menu-data";
import { AllergenContext } from "./allergens";

export function LiveMenu(props: {
  products: Product[];
  tables: string[];
  table?: string;
  menu?: Menu;
  demoMode: boolean;
}) {
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [updates, setUpdates] = useState<PublishedMenu[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      void loadMenu(controller.signal)
        .then(setUpdates)
        .catch(() => {});
      void loadPhotos(controller.signal)
        .then(setPhotos)
        .catch(() => {
          /* Keep the static catalog available if the photo service is offline. */
        });
    };
    refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const paths = new Map(photos.map((p) => [p.product_id, p.storage_path]));
  const edits = new Map(updates.map((p) => [p.product_id, p]));
  const records = { ...initialRecords };
  updates.forEach((p) => {
    records[p.product_id] = {
      source: p.payload.source,
      review: p.payload.review,
      reviewed: p.reviewed,
      reviewed_at: p.reviewed_at,
    };
  });
  return (
    <AllergenContext.Provider value={records}>
      <Storefront
        {...props}
        products={props.products.map((p) => {
          const next = applyPayload(
            p,
            edits.get(p.id)?.payload || initialPayload(p),
          );
          return paths.has(p.id)
            ? { ...next, image: photoUrl(paths.get(p.id)!) }
            : next;
        })}
      />
    </AllergenContext.Provider>
  );
}
