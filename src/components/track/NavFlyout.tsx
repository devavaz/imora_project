"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CaretRight } from "@phosphor-icons/react";
import {
  groupBadge,
  isGroupActive,
  isNavGroup,
  RAIL_ICON,
  NAV_PANEL,
  NAV_PANEL_BRIDGE,
  type NavGroup,
  type NavItem,
} from "@/lib/tracks";

/**
 * A rail row that opens its children in a panel beside the sidebar.
 *
 * Why a panel and not an accordion: an accordion pushes every row below it
 * down, so opening Drills moves Leaderboard under the reader's cursor and can
 * shove the last row past the fold — the exact failure the group exists to
 * end. The panel overlays instead, so the rail never moves.
 *
 * **The panel is portalled to `document.body`, and it has to be.** Two things
 * in the rail would otherwise eat it: the `<aside>` carries `backdrop-blur-xl`,
 * and a backdrop-filter makes an element a containing block for `fixed`
 * descendants — so the panel's `left` would resolve against the rail rather
 * than the viewport — and the `<nav>` inside it is `overflow-y-auto`, which
 * would then clip the panel to the rail's own width. Both failures are silent
 * in the sense that the panel still renders; it just renders in the wrong
 * place or as a sliver.
 *
 * **Hover opens it, but hover is not the only way in.** The trigger is a real
 * button with `aria-expanded`, so click, Enter, Space and ArrowRight work.
 * Hover open is immediate; hover *close* runs on a short timer, because the
 * path from the rail row to the panel crosses a small gap and a panel that
 * vanishes mid-travel is unusable. The portal puts the panel outside this
 * component's DOM subtree, so it carries its own enter/leave handlers rather
 * than relying on the root's, and the outside-click check tests both nodes.
 *
 * Portalling also breaks tab order — the panel sits at the end of `body`, not
 * after its trigger — so a keyboard open moves focus into the panel and Escape
 * puts it back on the trigger. A pointer open never steals focus.
 *
 * Only one panel may be open, which the rail enforces from outside via
 * `openId`/`onOpenChange` rather than each flyout policing its siblings.
 */
export default function NavFlyout({
  group,
  skill,
  openId,
  onOpenChange,
  collapsed = false,
}: {
  group: NavGroup;
  skill: string | null;
  /** Icon-only rail: the row's label is hidden, so the panel names itself. */
  collapsed?: boolean;
  /** Label of the currently open group, or null. Owned by the rail. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}) {
  const pathname = usePathname() ?? "";
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* Set when the panel was opened from the keyboard, so only that open pulls
     focus. A hover that moved focus would yank it off whatever the reader was
     typing into. */
  const focusOnOpen = useRef(false);
  const [top, setTop] = useState<number | null>(null);

  const open = openId === group.label;
  const active = isGroupActive(group, pathname, skill);
  const badge = groupBadge(group);
  const Icon = group.icon;
  /* A lone section's header would repeat the rail row it opened off — the same
     word twice, 12px apart. Headers earn their place only once there are two
     sections to tell apart. */
  const showHeaders = group.panel.length > 1;

  const cancelClose = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(() => onOpenChange(null), 160);
  }, [cancelClose, onOpenChange]);

  const close = useCallback(
    (restoreFocus: boolean) => {
      cancelClose();
      onOpenChange(null);
      if (restoreFocus) triggerRef.current?.focus();
    },
    [cancelClose, onOpenChange],
  );

  // Placement runs in a layout effect, before paint: the panel is measured
  // after it mounts, so a plain effect would paint it once at the wrong y and
  // then jump it. `top === null` keeps it invisible until it has a real one.
  useLayoutEffect(() => {
    if (!open) {
      setTop(null);
      return;
    }
    const place = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      const height = panelRef.current?.offsetHeight ?? 0;
      if (!rect || !height) return;
      // Align the panel's first row with the row that opened it, then clamp so
      // a group near the foot of the rail cannot hang off the viewport with no
      // way to scroll to it.
      const wanted = rect.top - (showHeaders ? 8 : 6);
      setTop(Math.max(8, Math.min(wanted, window.innerHeight - height - 8)));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, showHeaders]);

  useEffect(() => {
    if (!open) return;
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      panelRef.current?.querySelector<HTMLAnchorElement>("a[href]")?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) {
        close(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  // Close on navigation. Without this the panel survives the route change its
  // own link caused and sits over the page the reader just asked for.
  useEffect(() => {
    onOpenChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => cancelClose, [cancelClose]);

  const renderItem = (item: NavItem) => {
    const itemActive = item.match
      ? item.match(pathname, skill)
      : pathname === item.href;
    const ItemIcon = item.icon;
    return (
      <li key={item.label}>
        <Link
          href={item.href}
          aria-current={itemActive ? "page" : undefined}
          onClick={() => close(false)}
          className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-[14px] font-semibold transition-colors ${
            itemActive
              ? "bg-[var(--rail-active-bg)] text-[var(--rail-active-fg)]"
              : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white"
          }`}
        >
          <ItemIcon
            size={19}
            weight={itemActive ? "fill" : "duotone"}
            className={itemActive ? "text-[var(--rail-accent)]" : RAIL_ICON}
          />
          {/* The panel has the width the rail does not, so labels are
              not truncated and a Soon badge does not have to shrink to 9px to
              fit beside one. */}
          <span className="flex-1">{item.label}</span>
          {item.badge === "new" && (
            <span className="tag shrink-0 uppercase tracking-wider text-[var(--rail-badge-new)]">
              New
            </span>
          )}
          {item.badge === "soon" && (
            <span className="tag shrink-0 uppercase tracking-wider text-[var(--rail-badge-soon)]">
              Soon
            </span>
          )}
        </Link>
      </li>
    );
  };

  const panel = (
    <div
      ref={panelRef}
      id={panelId}
      style={{ top: top ?? 0, visibility: top === null ? "hidden" : "visible" }}
      onPointerEnter={cancelClose}
      onPointerLeave={scheduleClose}
      /* The wrapper is the hover bridge and starts flush with the rail; the
         drawn panel inside it rests 8px clear, on the same line as MoreMenu's.
         The 8px between them is transparent and belongs to this element, so
         the pointer never leaves the panel on its way across. */
      className={`${NAV_PANEL_BRIDGE} z-[70]`}
    >
      <div className={NAV_PANEL}>
        {/* The rail row normally says what opened this; collapsed, it is a
            bare icon, so the group's name moves to the top of the panel. */}
        {collapsed && (
          <p className="px-2 pt-1.5 pb-1 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--rail-dim)]">
            {group.label}
          </p>
        )}
        {group.panel.map((section, sIdx) => (
          <div key={section.header ?? `panel-${sIdx}`}>
            {showHeaders && section.header && (
              <p className="px-2 pt-1.5 pb-1 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--rail-dim)]">
                {section.header}
              </p>
            )}
            <ul className="flex flex-col gap-0.5">
              {section.items
                .filter((i): i is NavItem => !isNavGroup(i))
                .map((item) => renderItem(item))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      ref={rootRef}
      onPointerEnter={() => {
        cancelClose();
        onOpenChange(group.label);
      }}
      onPointerLeave={scheduleClose}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? close(false) : onOpenChange(group.label))}
        onKeyDown={(e) => {
          if (
            e.key === "ArrowRight" ||
            (!open && (e.key === "Enter" || e.key === " "))
          ) {
            e.preventDefault();
            focusOnOpen.current = true;
            onOpenChange(group.label);
          }
        }}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`group flex w-full items-center gap-2 rounded-lg py-2 pl-2 pr-1 text-left text-[15px] font-semibold transition-all rail-collapsed:justify-center rail-collapsed:px-0 ${
          active || open
            ? "bg-[var(--rail-active-bg)] text-[var(--rail-active-fg)]"
            : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white"
        }`}
      >
        <Icon
          size={20}
          weight={active ? "fill" : "duotone"}
          className={active || open ? "text-[var(--rail-accent)]" : RAIL_ICON}
        />
        <div className="flex min-w-0 flex-1 items-center gap-1 rail-collapsed:sr-only">
          <span className="truncate">{group.label}</span>
          {/* A collapsed group speaks for its children — see groupBadge. Only
              "new" surfaces here: "soon" on a closed row would advertise a
              shell without saying which one. */}
          {badge === "new" && (
            <span className="tag shrink-0 uppercase tracking-wider text-[var(--rail-badge-new)]">
              New
            </span>
          )}
        </div>
        <CaretRight
          size={13}
          weight="bold"
          className={`shrink-0 transition-transform rail-collapsed:hidden ${open ? "translate-x-0.5" : ""} ${
            active || open ? "text-[var(--rail-accent)]" : "text-[var(--rail-dim)]"
          }`}
        />
      </button>

      {open && createPortal(panel, document.body)}
    </div>
  );
}
