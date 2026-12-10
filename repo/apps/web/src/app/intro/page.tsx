"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function IntroPage() {
  const router = useRouter();

  useEffect(() => {
    const timeout = window.setTimeout(() => router.replace("/dashboard"), 3800);
    return () => window.clearTimeout(timeout);
  }, [router]);

  return (
    <iframe
      src="/VajaBaki_Intro.html"
      title="VajaBaki introduction"
      className="h-[100dvh] w-full border-0"
    />
  );
}
