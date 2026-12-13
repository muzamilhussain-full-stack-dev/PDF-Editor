"use client";

import PdfEditorWorkspace from "@/components/tools/PdfEditorWorkspace";
import MergePdfTool from "@/components/tools/MergePdfTool";
import SplitPdfTool from "@/components/tools/SplitPdfTool";
import OrganizePdfTool from "@/components/tools/OrganizePdfTool";
import RotatePdfTool from "@/components/tools/RotatePdfTool";
import WatermarkPdfTool from "@/components/tools/WatermarkPdfTool";
import ImageToPdfTool from "@/components/tools/ImageToPdfTool";
import PdfToJpgTool from "@/components/tools/PdfToJpgTool";
import PageNumbersTool from "@/components/tools/PageNumbersTool";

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
