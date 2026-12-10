import { ReportPageShell } from "../_shared";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; month?: string }>;
}) {
  return ReportPageShell({ reportKey: "performance", searchParams });
}
