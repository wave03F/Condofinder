import { CrowdCanvas } from "@/components/ui/skiper39";

export default function HomePage() {
  return (
    <div className="relative h-[calc(100vh-3.5rem)] w-full overflow-hidden bg-background text-foreground">
      {/* skiper39 crowd canvas as the hero backdrop (original, full height). */}
      <div className="pointer-events-none absolute inset-0">
        <CrowdCanvas
          src="https://cdn.21st.dev/assets/localized/abdb8990a7bef8c2f5af3e45f0a3c969c4b0603fba8be92e81347de4ea4e1ed7.png"
          rows={15}
          cols={7}
        />
      </div>

      {/* Just the headline, near the top so it sits above the crowd. */}
      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-6 pt-16 text-center">
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
          Find the right condo,
          <br /> without the guesswork.
        </h1>
      </div>
    </div>
  );
}
