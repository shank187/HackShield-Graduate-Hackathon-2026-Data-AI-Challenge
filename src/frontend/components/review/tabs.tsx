"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; label: string; content: ReactNode };

// Every panel stays in the page, so a source link can point into a closed one: the tab that holds
// the target is opened first.
export function ClaimTabs({ tabs, action }: { tabs: Tab[]; action?: ReactNode }) {
  const [active, setActive] = useState(tabs[0].id);

  useEffect(() => {
    const reveal = (hash: string) => {
      const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      const tab = target?.closest<HTMLElement>("[role=tabpanel]")?.dataset.tab;
      if (!target || !tab) return;
      setActive(tab);
      setTimeout(() => {
        target.scrollIntoView({ block: "center" });
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }, 50);
    };
    const onHash = () => reveal(location.hash);
    // A second click on the same link changes no hash, so clicks are watched too.
    const onClick = (event: MouseEvent) => {
      const href = (event.target as Element).closest?.('a[href^="#"]')?.getAttribute("href");
      if (href) reveal(href);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  const move = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    setActive(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <>
      <div className="sticky top-0 z-20 mt-4 flex flex-wrap items-center justify-between gap-x-3 border-b border-line bg-desk">
      <div role="tablist" aria-label="Claim details" className="flex max-w-full gap-1 overflow-x-auto">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => move(event, index)}
            className="cursor-pointer border-b-[3px] border-transparent px-3 py-2.5 sm:px-4 text-sm font-medium whitespace-nowrap text-soft hover:text-ink aria-selected:border-ice-600 aria-selected:text-ink aria-selected:font-semibold"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {action}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`panel-${tab.id}`} role="tabpanel" data-tab={tab.id} aria-labelledby={`tab-${tab.id}`} hidden={active !== tab.id} className="pt-4">
          {tab.content}
        </div>
      ))}
    </>
  );
}
