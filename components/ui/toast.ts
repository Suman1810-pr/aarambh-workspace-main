import { toast as sonnerToast } from "sonner";

export const toast = {
  info: (message: string) => sonnerToast.message(message),
  success: (message: string) => sonnerToast.success(message),
  error: (message: string) => sonnerToast.error(message),
  undo: (message: string, onUndo: () => void) =>
    sonnerToast(message, {
      action: {
        label: "Undo",
        onClick: onUndo,
      },
    }),
};
