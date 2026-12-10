import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/app/(auth)/change-password/change-password-form";

export default async function SettingsPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!can(user, "profile:update", { isSelf: true })) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Change password" />
        <EmptyState title="No access" description="profile:update permission required." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Change password"
        description="Update your own sign-in password."
        actions={
          <Link
            href="/settings"
            className="text-sm text-[var(--text-muted)] no-underline hover:underline"
          >
            Back to settings
          </Link>
        }
      />
      <Card className="max-w-md">
        <CardHeader>
          <h2 className="text-sm font-medium">Password</h2>
        </CardHeader>
        <CardBody>
          <ChangePasswordForm />
        </CardBody>
      </Card>
    </div>
  );
}
