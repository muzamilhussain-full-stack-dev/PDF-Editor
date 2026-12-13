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
          backgroundColor: "#0f1e3a",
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
            backgroundColor: "#f04a38",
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
                backgroundColor: "#182a47",
                border: "2px solid #60a5fa",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#60a5fa",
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
                color: "#f2f6ff",
                display: "flex",
              }}
            >
              <span>Docu</span>
              <span style={{ color: "#f04a38" }}>Pulce</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: "#182a47",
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
              color: "#f2f6ff",
            }}
          >
            Free Online PDF Editor &amp; Browser Toolkit
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#a8b6cf",
            }}
          >
            Edit, sign, merge, split, rotate, watermark, convert and add page
            numbers — locally in your browser.
          </div>
        </div>

        {/* Footer Pill Strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "20px",
            color: "#60a5fa",
            fontWeight: 600,
          }}
        >
          <span>10 Free PDF Tools</span>
          <span>•</span>
          <span>No Watermarks</span>
          <span>•</span>
          <span>Runs in Your Browser</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

