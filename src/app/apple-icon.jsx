import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

// Same logo mark as icon.jsx, scaled up for Apple touch icons:
// white document on the tangerine brand square (Apple masks the corners).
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
          backgroundColor: "#f04a38",
        }}
      >
        <div
          style={{
            width: "80px",
            height: "104px",
            borderRadius: "14px",
            border: "13px solid #ffffff",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: "15px",
            padding: "14px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "11px",
              backgroundColor: "#ffffff",
              borderRadius: "6px",
            }}
          />
          <div
            style={{
              width: "70%",
              height: "11px",
              backgroundColor: "#ffffff",
              borderRadius: "6px",
            }}
          />
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
