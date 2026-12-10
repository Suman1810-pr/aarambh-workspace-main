export default function AppRouteTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="anim-page flex flex-col gap-6">{children}</div>;
}
