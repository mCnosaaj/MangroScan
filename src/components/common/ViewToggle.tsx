import { LayoutGrid, List } from "lucide-react";
import { useEffect, useState } from "react";

export type CollectionView = "list" | "grid";

export function useCollectionView(storageKey: string, initialView: CollectionView = "list") {
  const [view, setView] = useState<CollectionView>(() => {
    if (typeof window === "undefined") return initialView;
    try {
      const stored = window.localStorage.getItem(`mangroscan:view:${storageKey}`);
      return stored === "grid" || stored === "list" ? stored : initialView;
    } catch {
      return initialView;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(`mangroscan:view:${storageKey}`, view);
    } catch {
      // The selected view still works when browser storage is unavailable.
    }
  }, [storageKey, view]);

  return [view, setView] as const;
}

export function ViewToggle({ value, onChange, label = "Collection layout" }: {
  value: CollectionView;
  onChange: (value: CollectionView) => void;
  label?: string;
}) {
  return <div aria-label={label} className="view-toggle" role="group">
    <button aria-label="List view" aria-pressed={value === "list"} onClick={() => onChange("list")} type="button">
      <List aria-hidden="true" size={16} />
      <span>List</span>
    </button>
    <button aria-label="Grid view" aria-pressed={value === "grid"} onClick={() => onChange("grid")} type="button">
      <LayoutGrid aria-hidden="true" size={16} />
      <span>Grid</span>
    </button>
  </div>;
}
