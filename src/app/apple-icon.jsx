import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

// Same document mark as icon.jsx, scaled up for Apple touch icons and
// recoloured to the red/navy brand palette.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0f1e3a",
          position: "relative",
        }}
      >
        <div
          style={{
            width: "88px",
            height: "112px",
            borderRadius: "16px",
            border: "12px solid #60a5fa",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: "16px",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "10px",
              backgroundColor: "#60a5fa",
              borderRadius: "5px",
            }}
          />
          <div
            style={{
              width: "70%",
              height: "10px",
              backgroundColor: "#60a5fa",
              borderRadius: "5px",
            }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            top: "24px",
            right: "24px",
            width: "32px",
            height: "32px",
            borderRadius: "9999px",
            backgroundColor: "#f04a38",
          }}
        />
      </div>
    ),
    {
      ...size,
    }
  );
}
