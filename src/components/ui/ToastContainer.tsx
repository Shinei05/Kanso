import { useEffect, useRef } from "react";
import { ToastContainer as ReactToastifyContainer, toast } from "react-toastify";
import { useKanbanStore } from "@/store/useKanbanStore";
import "react-toastify/dist/ReactToastify.css";

export function ToastContainer() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const selectedCardId = useKanbanStore((s) => s.selectedCardId);
  const isSettingsOpen = useKanbanStore((s) => s.isSettingsOpen);
  const isCommandPaletteOpen = useKanbanStore((s) => s.isCommandPaletteOpen);
  const isShortcutsModalOpen = useKanbanStore((s) => s.isShortcutsModalOpen);
  const confirmDialog = useKanbanStore((s) => s.confirmDialog);

  // Promote the toast host to the top of the browser's Top Layer so toasts
  // always render above native `<dialog>` modals and their `::backdrop` blur.
  const promoteToTopLayer = () => {
    const el = hostRef.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (el.matches(":popover-open")) {
        el.hidePopover();
      }
      el.showPopover();
    } catch {
      // Ignore if popover API is unsupported
    }
  };

  useEffect(() => {
    promoteToTopLayer();
    // Re-promote after a microtask whenever any modal opens via showModal()
    const timer = setTimeout(promoteToTopLayer, 20);
    return () => clearTimeout(timer);
  }, [
    selectedCardId,
    isSettingsOpen,
    isCommandPaletteOpen,
    isShortcutsModalOpen,
    confirmDialog,
  ]);

  useEffect(() => {
    const unsubscribe = toast.onChange((payload) => {
      if (payload.status === "added") {
        promoteToTopLayer();
      }
    });
    return () => {
      unsubscribe();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      {...({ popover: "manual" } as Record<string, string>)}
      className="fixed inset-0 m-0 h-screen w-screen border-0 bg-transparent p-0 pointer-events-none overflow-visible z-[99999]"
    >
      <ReactToastifyContainer
        position="top-right"
        autoClose={3500}
        limit={3}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss={false}
        draggable={false}
        pauseOnHover
        theme="colored"
        className="!top-11 !right-4 !z-[99999] pointer-events-auto"
        toastClassName="!rounded-xl !px-4 !py-3.5 !shadow-xl !font-sans pointer-events-auto"
      />
    </div>
  );
}
