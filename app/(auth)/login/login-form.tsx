"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo } from "@/components/layout/brand-logo";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const raw = await res.text();
      let json: { message?: string; data?: { mustChangePassword?: boolean } } | null = null;
      if (raw) {
        try {
          json = JSON.parse(raw) as {
            message?: string;
            data?: { mustChangePassword?: boolean };
          };
        } catch {
          json = null;
        }
      }
      if (!res.ok || !json) {
        setError(json?.message ?? `Sign in failed (HTTP ${res.status})`);
        return;
      }
      if (json?.data?.mustChangePassword) {
        router.replace("/change-password");
      } else {
        const next = params.get("next");
        router.replace(
          next && next !== "/change-password" ? next : "/dashboard",
        );
      }
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen grid place-items-center p-4 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 20%, transparent 75%)",
        }}
      />
      <div className="absolute top-3 right-3 z-10">
        <ThemeToggle />
      </div>
      <Card elevated className="anim-dialog relative w-full max-w-md shadow-[var(--shadow-3)]">
        <CardHeader>
          <div className="flex flex-col gap-2">
            <BrandLogo className="h-11 w-auto" />
            <h1 className="sr-only">AarambhGrow Performance OS</h1>
            <div className="text-sm text-[var(--text-muted)]">Sign in to continue</div>
          </div>
        </CardHeader>
        <CardBody>
          <form className="flex flex-col gap-3" onSubmit={onSubmit}>
            <label className="flex flex-col gap-1 text-sm">
              Email
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Password
              <PasswordInput
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            {error ? (
              <p className="text-sm text-[var(--danger-fg)]" role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={loading} className="mt-1">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </CardBody>
      </Card>
    </main>
  );
}
