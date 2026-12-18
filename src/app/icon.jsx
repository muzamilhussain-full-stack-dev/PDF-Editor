import { ImageResponse } from "next/og";

export const size = {
  width: 32,
  height: 32,
};

export const contentType = "image/png";

// Matches the navbar logo: white document mark on the tangerine brand square.
export default function Icon() {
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
          borderRadius: "9px",
        }}
      >
        <div
          style={{
            width: "14px",
            height: "18px",
            borderRadius: "3px",
            border: "2.5px solid #ffffff",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: "3px",
            padding: "3px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "2px",
              backgroundColor: "#ffffff",
              borderRadius: "1px",
            }}
          />
          <div
            style={{
              width: "70%",
              height: "2px",
              backgroundColor: "#ffffff",
              borderRadius: "1px",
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
