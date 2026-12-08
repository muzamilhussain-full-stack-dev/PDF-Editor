import { ImageResponse } from "next/og";

export const alt = "DocuPulce — Free Online PDF Editor & Browser Toolkit";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#170d12",
          padding: "64px 72px",
          position: "relative",
        }}
      >
        {/* Top Accent Bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "10px",
            backgroundColor: "#f15a0e",
          }}
        />

        {/* Brand Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                backgroundColor: "#211219",
                border: "2px solid #3bc4bd",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#3bc4bd",
                fontSize: "26px",
                fontWeight: 800,
              }}
            >
              DP
            </div>
            <div
              style={{
                fontSize: "34px",
                fontWeight: 800,
                color: "#ebf9f8",
                display: "flex",
              }}
            >
              <span>Docu</span>
              <span style={{ color: "#f15a0e" }}>Pulce</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: "#211219",
              border: "2px solid #9fd85a",
              borderRadius: "9999px",
              padding: "10px 24px",
              color: "#9fd85a",
              fontSize: "22px",
              fontWeight: 700,
            }}
          >
            100% Private • Zero File Uploads
          </div>
        </div>

        {/* Main Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.1,
              color: "#ebf9f8",
            }}
          >
            Free Online PDF Editor &amp; Browser Toolkit
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#c89db2",
            }}
          >
            Edit, sign, merge, split, rotate, watermark, and convert PDFs
            locally in your browser.
          </div>
        </div>

        {/* Footer Pill Strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "20px",
            color: "#3bc4bd",
            fontWeight: 600,
          }}
        >
          <span>8 Free PDF Tools</span>
          <span>•</span>
          <span>No Watermarks</span>
          <span>•</span>
          <span>WebAssembly Powered</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

