import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Theme-aware AarambhGrow logo. Switches between light and dark variants via
 * `[data-theme="dark"]` CSS rules so SSR and initial paint never flash.
 */
export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    return (
      <span className={cn("inline-flex items-center shrink-0", className)}>
        <Image
          src="/brand-mark-light.png"
          alt="Aarambh Grow"
          width={128}
          height={128}
          priority
          className="brand-logo-light h-8 w-8 object-contain"
        />
        <Image
          src="/brand-mark-dark.png"
          alt="Aarambh Grow"
          width={128}
          height={128}
          priority
          className="brand-logo-dark h-8 w-8 object-contain"
        />
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center shrink-0", className)}>
      <Image
        src="/brand-logo-light.png"
        alt="Aarambh Grow — Group of Companies"
        width={1024}
        height={305}
        priority
        className="brand-logo-light h-full w-auto object-contain"
      />
      <Image
        src="/brand-logo-dark.png"
        alt="Aarambh Grow — Group of Companies"
        width={1024}
        height={305}
        priority
        className="brand-logo-dark h-full w-auto object-contain"
      />
    </span>
  );
}
