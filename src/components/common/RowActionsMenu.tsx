import { Ellipsis, type LucideIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

export type RowActionItem = {
  disabled?: boolean;
  href?: string;
  icon?: LucideIcon;
  label: string;
  onSelect?: () => void | Promise<void>;
  title?: string;
  tone?: "default" | "danger" | "success";
};

const MENU_WIDTH = 208;
const VIEWPORT_GAP = 8;

export function RowActionsMenu({ actions, label = "Row actions" }: {
  actions: RowActionItem[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const positionMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(actions.length * 42 + 12, 320);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= estimatedHeight + VIEWPORT_GAP
      ? rect.bottom + 6
      : Math.max(VIEWPORT_GAP, rect.top - estimatedHeight - 6);
    const left = Math.min(
      window.innerWidth - MENU_WIDTH - VIEWPORT_GAP,
      Math.max(VIEWPORT_GAP, rect.right - MENU_WIDTH),
    );
    setStyle({ left, top, width: MENU_WIDTH });
  }, [actions.length]);

  useLayoutEffect(() => {
    if (!open) return;
    positionMenu();
    menuRef.current?.querySelector<HTMLElement>("[role='menuitem']:not([aria-disabled='true'])")?.focus();
  }, [open, positionMenu]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress, true);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress, true);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open, positionMenu]);

  const select = (action: RowActionItem) => {
    if (action.disabled) return;
    setOpen(false);
    void action.onSelect?.();
  };

  return <div className="row-actions-menu">
    <button
      aria-controls={open ? menuId : undefined}
      aria-expanded={open}
      aria-haspopup="menu"
      aria-label={label}
      className="row-actions-menu__trigger"
      onClick={() => setOpen((current) => !current)}
      ref={triggerRef}
      type="button"
    >
      <Ellipsis aria-hidden="true" size={19}/>
    </button>
    {open ? createPortal(
      <div
        aria-label={label}
        className="row-actions-menu__popover"
        id={menuId}
        ref={menuRef}
        role="menu"
        style={style}
      >
        {actions.map((action, index) => {
          const Icon = action.icon;
          const className = `row-actions-menu__item row-actions-menu__item--${action.tone ?? "default"}`;
          if (action.href && !action.disabled) return <a
            className={className}
            href={action.href}
            key={`${action.label}-${index}`}
            onClick={() => setOpen(false)}
            role="menuitem"
            title={action.title}
          >{Icon ? <Icon aria-hidden="true" size={16}/> : null}<span>{action.label}</span></a>;
          return <button
            aria-disabled={action.disabled || undefined}
            className={className}
            disabled={action.disabled}
            key={`${action.label}-${index}`}
            onClick={() => select(action)}
            role="menuitem"
            title={action.title}
            type="button"
          >{Icon ? <Icon aria-hidden="true" size={16}/> : null}<span>{action.label}</span></button>;
        })}
      </div>,
      document.body,
    ) : null}
  </div>;
}
