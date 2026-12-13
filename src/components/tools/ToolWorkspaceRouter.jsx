"use client";

import dynamic from "next/dynamic";

function ToolLoading() {
  return (
    <div
      className="dp-workspace flex items-center justify-center text-sm text-ink-muted"
      role="status"
    >
      Loading PDF tool workspace...
    </div>
  );
}

// Each tool is code-split so a tool page only downloads its own workspace
// bundle. SSR stays enabled so the drop zone still prerenders.
const PdfEditorWorkspace = dynamic(
  () => import("@/components/tools/PdfEditorWorkspace"),
  { loading: ToolLoading }
);
const MergePdfTool = dynamic(() => import("@/components/tools/MergePdfTool"), {
  loading: ToolLoading,
});
const SplitPdfTool = dynamic(() => import("@/components/tools/SplitPdfTool"), {
  loading: ToolLoading,
});
const OrganizePdfTool = dynamic(
  () => import("@/components/tools/OrganizePdfTool"),
  { loading: ToolLoading }
);
const RotatePdfTool = dynamic(
  () => import("@/components/tools/RotatePdfTool"),
  { loading: ToolLoading }
);
const WatermarkPdfTool = dynamic(
  () => import("@/components/tools/WatermarkPdfTool"),
  { loading: ToolLoading }
);
const ImageToPdfTool = dynamic(
  () => import("@/components/tools/ImageToPdfTool"),
  { loading: ToolLoading }
);
const PdfToJpgTool = dynamic(() => import("@/components/tools/PdfToJpgTool"), {
  loading: ToolLoading,
});
const PageNumbersTool = dynamic(
  () => import("@/components/tools/PageNumbersTool"),
  { loading: ToolLoading }
);

export default function ToolWorkspaceRouter({ slug }) {
  switch (slug) {
    case "edit-pdf":
      return <PdfEditorWorkspace initialTool="text" />;
    case "sign-pdf":
      return <PdfEditorWorkspace initialTool="signature" />;
    case "merge-pdf":
      return <MergePdfTool />;
    case "split-pdf":
      return <SplitPdfTool />;
    case "organize-pdf":
      return <OrganizePdfTool />;
    case "rotate-pdf":
      return <RotatePdfTool />;
    case "watermark-pdf":
      return <WatermarkPdfTool />;
    case "image-to-pdf":
      return <ImageToPdfTool />;
    case "pdf-to-jpg":
      return <PdfToJpgTool />;
    case "add-page-numbers":
      return <PageNumbersTool />;
    default:
      return null;
  }
}
