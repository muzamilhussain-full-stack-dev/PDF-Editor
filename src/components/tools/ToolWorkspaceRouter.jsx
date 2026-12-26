"use client";

import dynamic from "next/dynamic";
import BrandedLoader from "@/components/ui/BrandedLoader";

function ToolLoading() {
  return (
    <div className="dp-workspace flex items-center justify-center">
      <BrandedLoader label="Loading PDF tool workspace…" />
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
const CompressPdfTool = dynamic(
  () => import("@/components/tools/CompressPdfTool"),
  { loading: ToolLoading }
);
const CropPdfTool = dynamic(() => import("@/components/tools/CropPdfTool"), {
  loading: ToolLoading,
});
const PdfToPngTool = dynamic(() => import("@/components/tools/PdfToPngTool"), {
  loading: ToolLoading,
});
const ExtractImagesTool = dynamic(
  () => import("@/components/tools/ExtractImagesTool"),
  { loading: ToolLoading }
);
const PdfToWordTool = dynamic(
  () => import("@/components/tools/PdfToWordTool"),
  { loading: ToolLoading }
);
const PdfToExcelTool = dynamic(
  () => import("@/components/tools/PdfToExcelTool"),
  { loading: ToolLoading }
);
const PdfToMarkdownTool = dynamic(
  () => import("@/components/tools/PdfToMarkdownTool"),
  { loading: ToolLoading }
);
const UnlockPdfTool = dynamic(
  () => import("@/components/tools/UnlockPdfTool"),
  { loading: ToolLoading }
);
const ProtectPdfTool = dynamic(
  () => import("@/components/tools/ProtectPdfTool"),
  { loading: ToolLoading }
);
const RedactPdfTool = dynamic(
  () => import("@/components/tools/RedactPdfTool"),
  { loading: ToolLoading }
);
const WordToPdfTool = dynamic(
  () => import("@/components/tools/WordToPdfTool"),
  { loading: ToolLoading }
);
const DeletePdfPagesTool = dynamic(
  () => import("@/components/tools/DeletePdfPagesTool"),
  { loading: ToolLoading }
);
const VideoLockerTool = dynamic(
  () => import("@/components/tools/VideoLockerTool"),
  { loading: ToolLoading }
);
const CompressVideoTool = dynamic(
  () => import("@/components/tools/CompressVideoTool"),
  { loading: ToolLoading }
);
const HeicToJpgTool = dynamic(
  () => import("@/components/tools/HeicToJpgTool"),
  { loading: ToolLoading }
);
const CompressImageTool = dynamic(
  () => import("@/components/tools/CompressImageTool"),
  { loading: ToolLoading }
);
const OcrPdfTool = dynamic(() => import("@/components/tools/OcrPdfTool"), {
  loading: ToolLoading,
});
const RemoveSignatureBackgroundTool = dynamic(
  () => import("@/components/tools/RemoveSignatureBackgroundTool"),
  { loading: ToolLoading }
);
const QrCodeGeneratorTool = dynamic(
  () => import("@/components/tools/QrCodeGeneratorTool"),
  { loading: ToolLoading }
);
const BackgroundRemoverTool = dynamic(
  () => import("@/components/tools/BackgroundRemoverTool"),
  { loading: ToolLoading }
);
const AiImageUpscalerTool = dynamic(
  () => import("@/components/tools/AiImageUpscalerTool"),
  { loading: ToolLoading }
);
const AiObjectRemoverTool = dynamic(
  () => import("@/components/tools/AiObjectRemoverTool"),
  { loading: ToolLoading }
);

const SpeechToTextTool = dynamic(
  () => import("@/components/tools/SpeechToTextTool"),
  { loading: ToolLoading }
);
const AskPdfTool = dynamic(() => import("@/components/tools/AskPdfTool"), {
  loading: ToolLoading,
});
const PdfSummarizerTool = dynamic(
  () => import("@/components/tools/PdfSummarizerTool"),
  { loading: ToolLoading }
);
const PdfToAudioTool = dynamic(
  () => import("@/components/tools/PdfToAudioTool"),
  { loading: ToolLoading }
);
const SmartRedactTool = dynamic(
  () => import("@/components/tools/SmartRedactTool"),
  { loading: ToolLoading }
);
const CvCheckerTool = dynamic(
  () => import("@/components/tools/CvCheckerTool"),
  { loading: ToolLoading }
);
const RemovePdfMetadataTool = dynamic(
  () => import("@/components/tools/RemovePdfMetadataTool"),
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
    case "compress-pdf":
      return <CompressPdfTool />;
    case "crop-pdf":
      return <CropPdfTool />;
    case "pdf-to-png":
      return <PdfToPngTool />;
    case "extract-images-from-pdf":
      return <ExtractImagesTool />;
    case "pdf-to-word":
      return <PdfToWordTool />;
    case "pdf-to-excel":
      return <PdfToExcelTool />;
    case "pdf-to-markdown":
      return <PdfToMarkdownTool />;
    case "unlock-pdf":
      return <UnlockPdfTool />;
    case "protect-pdf":
      return <ProtectPdfTool />;
    case "redact-pdf":
      return <RedactPdfTool />;
    case "word-to-pdf":
      return <WordToPdfTool />;
    case "delete-pdf-pages":
      return <DeletePdfPagesTool />;
    case "protect-video":
      return <VideoLockerTool />;
    case "compress-video":
      return <CompressVideoTool />;
    case "heic-to-jpg":
      return <HeicToJpgTool />;
    case "compress-image":
      return <CompressImageTool />;
    case "ocr-pdf":
      return <OcrPdfTool />;
    case "remove-signature-background":
      return <RemoveSignatureBackgroundTool />;
    case "qr-code-generator":
      return <QrCodeGeneratorTool />;
    case "background-remover":
      return <BackgroundRemoverTool />;
    case "ai-image-upscaler":
      return <AiImageUpscalerTool />;
    case "ai-object-remover":
      return <AiObjectRemoverTool />;
    case "speech-to-text":
      return <SpeechToTextTool />;
    case "ask-pdf":
      return <AskPdfTool />;
    case "pdf-summarizer":
      return <PdfSummarizerTool />;
    case "pdf-to-audio":
      return <PdfToAudioTool />;
    case "smart-redact":
      return <SmartRedactTool />;
    case "cv-checker":
      return <CvCheckerTool />;
    case "remove-pdf-metadata":
      return <RemovePdfMetadataTool />;
    default:
      return null;
  }
}
