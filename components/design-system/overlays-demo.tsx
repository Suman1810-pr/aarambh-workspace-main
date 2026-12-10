"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";

export function OverlaysDemo() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" onClick={() => setDialogOpen(true)}>
        Open dialog
      </Button>
      <Button type="button" variant="secondary" onClick={() => setSheetOpen(true)}>
        Open sheet
      </Button>
      <Button type="button" variant="secondary" onClick={() => toast.success("Saved")}>
        Toast success
      </Button>
      <Button type="button" variant="secondary" onClick={() => toast.error("Failed")}>
        Toast error
      </Button>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen} title="Confirm action">
        <p className="text-sm text-[var(--text-muted)]">
          Consequence summary goes here. Escape or Close dismisses.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => setDialogOpen(false)}>
            Confirm
          </Button>
        </div>
      </Dialog>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title="Drawer">
        <p className="text-sm text-[var(--text-muted)]">
          Right-side sheet on desktop. Use Escape to close.
        </p>
      </Sheet>
    </div>
  );
}
