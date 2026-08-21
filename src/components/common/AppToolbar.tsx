import { Search, type LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

export interface AppToolbarProps extends HTMLAttributes<HTMLDivElement> {
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  filters?: ReactNode;
  onSearchChange?: (value: string) => void;
  searchAriaLabel?: string;
  searchIcon?: LucideIcon;
  searchPlaceholder?: string;
  searchValue?: string;
}

export function AppToolbar({
  actions,
  children,
  className = "",
  filters,
  onSearchChange,
  searchAriaLabel = "Filter records",
  searchIcon: SearchIcon = Search,
  searchPlaceholder = "Search records…",
  searchValue,
  ...props
}: AppToolbarProps) {
  const showSearch = onSearchChange !== undefined;

  return (
    <div className={`app-toolbar ${className}`} role="toolbar" {...props}>
      <div className="app-toolbar__start">
        {showSearch ? (
          <div className="app-toolbar__search">
            <SearchIcon aria-hidden="true" className="app-toolbar__search-icon" size={16} />
            <input
              aria-label={searchAriaLabel}
              className="app-toolbar__search-input"
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              type="search"
              value={searchValue ?? ""}
            />
          </div>
        ) : null}
        {filters ? <div className="app-toolbar__filters">{filters}</div> : null}
        {children}
      </div>
      {actions ? <div className="app-toolbar__actions">{actions}</div> : null}
    </div>
  );
}
