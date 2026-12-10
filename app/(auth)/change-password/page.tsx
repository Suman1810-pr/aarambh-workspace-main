import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) redirect("/settings/password");

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="absolute top-3 right-3">
        <ThemeToggle />
      </div>
      <Card elevated className="anim-dialog w-full max-w-md shadow-[var(--shadow-3)]">
        <CardHeader>
          <div className="flex flex-col gap-2">
            <BrandLogo className="h-10 w-auto" />
            <h1 className="font-semibold tracking-tight text-base">Change your password</h1>
            <div className="text-sm text-[var(--text-muted)]">
              You must set a new password before continuing.
            </div>
          </div>
        </CardHeader>
        <CardBody>
          <ChangePasswordForm />
        </CardBody>
      </Card>
    </div>
  );
}
