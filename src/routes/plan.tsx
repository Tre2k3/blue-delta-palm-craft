import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { again } from "../game-v2/core/again";

const PlanApp = lazy(() => again(() => import("../planning/PlanApp")).then((m) => ({ default: m.PlanApp })));

export const Route = createFileRoute("/plan")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Block Lab: learn city planning by planning a street" },
      { name: "description", content: "Plan one Memphis street in 3D, hear from the neighbors, and write your own planning lessons without code. An independent demonstration." },
      // Reading comes first here, so the page may be zoomed.
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#f6efdf" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <Suspense fallback={<div className="flex h-dvh items-center justify-center bg-[#f6efdf] font-display text-4xl tracking-wide text-[#14202a]">Block Lab</div>}>
      <PlanApp />
    </Suspense>
  ),
});
