"use client";

import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

export function CreateSheet({
  title,
  triggerLabel,
  triggerVariant = "default",
  children,
  footer,
  side = "right",
}: {
  title: string;
  triggerLabel: string;
  triggerVariant?: "default" | "secondary" | "ghost";
  children: ReactNode;
  footer?: ReactNode;
  side?: "right" | "bottom";
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant={triggerVariant} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={title} footer={footer} side={side}>
        {children}
      </Sheet>
    </>
  );
}

export function CreateSheetTrigger({
  title,
  triggerLabel,
  children,
  footer,
}: {
  title: string;
  triggerLabel: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <CreateSheet title={title} triggerLabel={triggerLabel} footer={footer}>
      {children}
    </CreateSheet>
  );
}
