"use client";

import { useEffect, useLayoutEffect, useState, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; label: string; content: ReactNode };

export function ClaimTabs({ tabs, action }: { tabs: Tab[]; action?: ReactNode }) {
  const initialTab = tabs[0].id;
  const [active, setActive] = useState(initialTab);
  const [reference, setReference] = useState<{ target: HTMLElement; tab: string }>();

  // All panels stay mounted so a source link can reveal the tab that owns its target.
  useEffect(() => {
    const reveal = (hash: string) => {
      const target = document.getElementById(hash.slice(1));
      const tab = target?.closest<HTMLElement>("[role=tabpanel]")?.dataset.tab;
      if (!target || !tab) return;
      setActive(tab);
      setReference({ target, tab });
    };
    const onHash = () => {
      if (location.hash) reveal(location.hash);
      else {
        setActive(initialTab);
        setReference(undefined);
      }
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const href = event.target instanceof Element && event.target.closest('a[href^="#"]')?.getAttribute("href");
      if (href && href === location.hash) reveal(href);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, [initialTab]);

  useLayoutEffect(() => {
    if (reference?.tab !== active) return;
    const { target } = reference;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", inline: "nearest" });
  }, [active, reference]);

  const select = (id: string) => {
    setReference(undefined);
    setActive(id);
  };

  const move = (event: KeyboardEvent, index: number) => {
    const last = tabs.length - 1;
    const nextIndex = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    select(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <>
      <div className="z-20 mt-5 flex flex-wrap-reverse items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-desk lg:sticky lg:top-0">
        <div role="tablist" aria-label="Claim details" className="flex max-w-full flex-wrap">
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active === tab.id}
              aria-controls={`panel-${tab.id}`}
              tabIndex={active === tab.id ? 0 : -1}
              onClick={() => select(tab.id)}
              onKeyDown={(event) => move(event, index)}
              className="min-h-11 cursor-pointer rounded-t-md border-b-2 border-transparent px-2 text-sm font-semibold whitespace-nowrap text-soft outline-offset-[-2px] hover:bg-band hover:text-ice-950 aria-selected:border-primary aria-selected:bg-band aria-selected:text-ice-800 sm:px-4"
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="self-center lg:py-1.5">{action}</div>
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`panel-${tab.id}`} role="tabpanel" data-tab={tab.id} aria-labelledby={`tab-${tab.id}`} hidden={active !== tab.id} tabIndex={0} className="mt-5">
          {tab.content}
        </div>
      ))}
    </>
  );
}
