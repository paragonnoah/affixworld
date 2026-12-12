import { useState, useEffect } from "react";
import { toast } from "sonner";

const KEY = "affix_apparel_favorites";
const EVT = "affix:favorites:change";

function read(): number[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function useFavorites() {
  const [ids, setIds] = useState<number[]>(read);

  useEffect(() => {
    const handler = (e: Event) => setIds((e as CustomEvent<number[]>).detail);
    window.addEventListener(EVT, handler);
    return () => window.removeEventListener(EVT, handler);
  }, []);

  const toggle = (id: number, silent?: boolean) => {
    setIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      localStorage.setItem(KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(EVT, { detail: next }));
      if (!silent) toast.success(prev.includes(id) ? "Removed from favourites" : "Saved to favourites");
      return next;
    });
  };

  return {
    favorites: ids,
    isFavorited: (id: number) => ids.includes(id),
    toggle,
  };
}
