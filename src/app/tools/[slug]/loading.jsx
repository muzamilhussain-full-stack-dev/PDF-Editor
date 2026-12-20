import BrandedLoader from "@/components/ui/BrandedLoader";

export default function Loading() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-6xl items-center justify-center px-4 py-16">
      <BrandedLoader label="Loading DocuPulce…" />
    </div>
  );
}
