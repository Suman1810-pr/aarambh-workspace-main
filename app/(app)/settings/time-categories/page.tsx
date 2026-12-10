import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { upsertTimeCategoryAction } from "@/app/actions/settings-admin";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { TimeCategoryCreateSheet } from "@/components/settings/time-category-create-sheet";

export default async function TimeCategoriesSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "time_category:manage")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Time categories" />
        <EmptyState title="No access" description="time_category:manage required." />
      </div>
    );
  }
  const cats = await prisma.timeCategory.findMany({ orderBy: { key: "asc" } });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Time categories"
        description="Productive vs non-task category catalog."
        actions={<TimeCategoryCreateSheet />}
      />
      <div className="grid gap-2">
        {cats.map((c) => (
          <Card key={c.id} elevated>
            <CardBody>
              <form action={upsertTimeCategoryAction} className="flex flex-wrap gap-2 items-center text-xs">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="key" value={c.key} />
                <span className="font-mono">{c.key}</span>
                <Input name="name" defaultValue={c.name} className="w-40" />
                <label className="flex items-center gap-1">
                  <input type="checkbox" name="isProductive" defaultChecked={c.isProductive} />{" "}
                  Productive
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" name="requiresTask" defaultChecked={c.requiresTask} /> Task
                </label>
                <Button type="submit" size="sm" variant="secondary">
                  Save
                </Button>
              </form>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
