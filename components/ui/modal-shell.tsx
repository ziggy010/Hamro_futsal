"use client";

import { useEffect, type ReactNode } from "react";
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

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className={cn(
            "fixed inset-0 z-[120] flex bg-black/70 p-3",
            position === "center"
              ? "items-end justify-center md:items-center"
              : "items-end justify-center",
            className,
          )}
          onClick={() => {
            if (closeOnBackdrop) {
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
            className={cn("w-full", panelClassName)}
            onClick={(event) => event.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
