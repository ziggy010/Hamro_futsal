"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils/cn";

type ModalShellProps = {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  panelClassName?: string;
  position?: "center" | "bottom";
  closeOnBackdrop?: boolean;
};

const noSubscription = () => () => {};

/**
 * Every pop-up goes through here. It renders at the end of <body> so nothing on
 * the page can cover it, stops the page behind from scrolling, and scrolls
 * inside itself when it's taller than the screen.
 */
export default function ModalShell({
  open,
  onClose,
  children,
  className,
  panelClassName,
  position = "center",
  closeOnBackdrop = true,
}: ModalShellProps) {
  const shouldReduceMotion = useReducedMotion();
  const isBrowser = useSyncExternalStore(noSubscription, () => true, () => false);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const { overflow } = root.style;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !onClose) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [open, onClose]);

  if (!isBrowser) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className={cn(
            "fixed inset-0 z-[120] flex bg-black/75 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]",
            position === "center"
              ? "items-end justify-center md:items-center"
              : "items-end justify-center",
            className,
          )}
          // Not onClick: dragging a text selection out of the pop-up would close it.
          onMouseDown={(event) => {
            if (closeOnBackdrop && event.target === event.currentTarget) {
              onClose?.();
            }
          }}
        >
          <motion.div
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : position === "center"
                  ? { opacity: 0, y: 10 }
                  : { opacity: 0, y: 16 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : position === "center"
                  ? { opacity: 0 }
                  : { opacity: 0 }
            }
            transition={{
              duration: shouldReduceMotion ? 0.1 : 0.16,
              ease: [0.16, 1, 0.3, 1],
            }}
            className={cn("max-h-full w-full overflow-y-auto overscroll-contain rounded-[26px]", panelClassName)}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
