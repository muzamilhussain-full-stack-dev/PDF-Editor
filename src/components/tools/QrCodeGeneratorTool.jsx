"use client";

import { useMemo, useState } from "react";
import {
  QrCode,
  Download,
  ShieldCheck,
  Link2,
  Type,
  Wifi,
  Mail,
  Phone,
} from "lucide-react";
import { downloadBlob } from "@/lib/zip-store";
import { encodeQr, qrToSvg, qrToPngBlob, QR_SHAPE_DESIGNS, QR_MODULE_STYLES, QR_EYE_STYLES } from "@/lib/qr-code";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const TYPES = [
  { id: "link", label: "Link", icon: Link2 },
  { id: "text", label: "Text", icon: Type },
  { id: "wifi", label: "Wi-Fi", icon: Wifi },
  { id: "email", label: "Email", icon: Mail },
  { id: "phone", label: "Phone", icon: Phone },
];

const CENTER_EMOJIS = ["❤️", "😀", "🔥", "⭐", "👍", "📱", "💬", "🌐", "🛍️", "🍔", "☕", "🎵"];

const COLOR_PRESETS = [
  { label: "Black", fg: "#111111", bg: "#ffffff" },
  { label: "DocuPulce Orange", fg: "#c2410c", bg: "#ffffff" },
  { label: "Navy", fg: "#1e3a8a", bg: "#ffffff" },
  { label: "Dark Green", fg: "#14532d", bg: "#ffffff" },
  { label: "White on Black", fg: "#ffffff", bg: "#111111" },
];

function escapeWifi(value) {
  return value.replace(/([\\;,":])/g, "\\$1");
}

export default function QrCodeGeneratorTool() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("link");
  const [link, setLink] = useState("https://docupulce.dev");
  const [text, setText] = useState("");
  const [ssid, setSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiSecurity, setWifiSecurity] = useState("WPA");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [foreground, setForeground] = useState("#111111");
  const [background, setBackground] = useState("#ffffff");
  const [pngSize, setPngSize] = useState(1024);
  const [shape, setShape] = useState("none");
  const [moduleStyle, setModuleStyle] = useState("square");
  const [eyeStyle, setEyeStyle] = useState("square");
  const [centerEmoji, setCenterEmoji] = useState("");
  const [centerLogo, setCenterLogo] = useState("");
  const [centerSize, setCenterSize] = useState(20);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const payload = useMemo(() => {
    switch (type) {
      case "link": {
        const value = link.trim();
        if (!value) return "";
        return /^https?:\/\//i.test(value) ? value : `https://${value}`;
      }
      case "text":
        return text.trim();
      case "wifi":
        return ssid.trim()
          ? `WIFI:T:${wifiSecurity};S:${escapeWifi(ssid.trim())};P:${escapeWifi(wifiPassword)};;`
          : "";
      case "email":
        return email.trim() ? `mailto:${email.trim()}` : "";
      case "phone":
        return phone.trim() ? `tel:${phone.replace(/[\s()-]/g, "")}` : "";
      default:
        return "";
    }
  }, [type, link, text, ssid, wifiPassword, wifiSecurity, email, phone]);

  const hasCenter = Boolean(centerEmoji || centerLogo);
  const { qr, qrError } = useMemo(() => {
    if (!payload) return { qr: null, qrError: "" };
    try {
      // A centre emoji or logo covers the middle of the code, so use
      // the strongest error correction (H, about 30% recovery). That
      // is what lets the centre badge go much bigger and still scan.
      return { qr: encodeQr(payload, { ecc: hasCenter ? "H" : "M" }), qrError: "" };
    } catch (error) {
      return { qr: null, qrError: error.message };
    }
  }, [payload, hasCenter]);

  const center = centerLogo
    ? { image: centerLogo, size: centerSize / 100 }
    : centerEmoji
      ? { emoji: centerEmoji, size: centerSize / 100 }
      : null;
  const svgMarkup = qr ? qrToSvg(qr, { foreground, background, shape, moduleStyle, eyeStyle, center }) : "";

  const downloadPng = async () => {
    if (!qr) return;
    const scale = Math.max(4, Math.round(pngSize / (qr.size + 8)));
    const blob = await qrToPngBlob(qr, { foreground, background, scale, shape, moduleStyle, eyeStyle, center });
    downloadBlob(blob, "docupulce-qr-code.png");
    setSuccessMessage("QR code PNG downloaded. Test it with your phone camera before printing.");
  };

  const downloadSvg = () => {
    if (!qr) return;
    downloadBlob(
      new Blob([svgMarkup], { type: "image/svg+xml" }),
      "docupulce-qr-code.svg"
    );
    setSuccessMessage("QR code SVG downloaded. It stays sharp at any print size.");
  };

  const inputClass =
    "w-full rounded-lg border border-line bg-app px-3 py-2 text-sm font-semibold text-ink";

  const typeFields = (
    <>
      {type === "link" ? (
        <div className="dp-fs-prop">
          <label htmlFor="qr-link" className="dp-fs-prop-label">Website Link</label>
          <input
            id="qr-link"
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://your-website.com"
            className={inputClass}
          />
          <p className="text-xs leading-relaxed text-ink-muted">
            Scanning opens this link. Shorter links make a simpler QR code that scans from further away.
          </p>
        </div>
      ) : null}
      {type === "text" ? (
        <div className="dp-fs-prop">
          <label htmlFor="qr-text" className="dp-fs-prop-label">Text</label>
          <textarea
            id="qr-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type any message, note or payment detail"
            rows={4}
            className={inputClass}
          />
          <p className="text-xs leading-relaxed text-ink-muted">
            Up to about 210 characters. Keep it short for easy scanning.
          </p>
        </div>
      ) : null}
      {type === "wifi" ? (
        <>
          <div className="dp-fs-prop">
            <label htmlFor="qr-ssid" className="dp-fs-prop-label">Wi-Fi Name (SSID)</label>
            <input id="qr-ssid" value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="Home Wi-Fi" className={inputClass} />
          </div>
          <div className="dp-fs-prop">
            <label htmlFor="qr-wifi-password" className="dp-fs-prop-label">Wi-Fi Password</label>
            <input id="qr-wifi-password" value={wifiPassword} onChange={(e) => setWifiPassword(e.target.value)} placeholder="Password" className={inputClass} />
            <p className="text-xs leading-relaxed text-ink-muted">
              Guests scan and join without typing. The password stays in your browser, it is only inside the QR code you download.
            </p>
          </div>
          <div className="dp-fs-prop">
            <label htmlFor="qr-wifi-security" className="dp-fs-prop-label">Security</label>
            <select id="qr-wifi-security" value={wifiSecurity} onChange={(e) => setWifiSecurity(e.target.value)} className="dp-fs-select">
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP (old routers)</option>
              <option value="nopass">No password</option>
            </select>
          </div>
        </>
      ) : null}
      {type === "email" ? (
        <div className="dp-fs-prop">
          <label htmlFor="qr-email" className="dp-fs-prop-label">Email Address</label>
          <input id="qr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass} />
          <p className="text-xs leading-relaxed text-ink-muted">Scanning opens a new email to this address.</p>
        </div>
      ) : null}
      {type === "phone" ? (
        <div className="dp-fs-prop">
          <label htmlFor="qr-phone" className="dp-fs-prop-label">Phone Number</label>
          <input id="qr-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 1234567" className={inputClass} />
          <p className="text-xs leading-relaxed text-ink-muted">Scanning offers to call this number. Include the country code.</p>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="space-y-6">
      {!open ? (
        <div className="dp-dropzone dp-dropzone-idle dp-dropzone-start">
          <div className="dp-dropzone-icon">
            <QrCode className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Create a QR code, free
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Turn a link, Wi-Fi password, email or phone number into a QR
            code you can print or share. No expiry, no watermark, and it
            is made in your browser, nothing is uploaded.
          </p>
          <div className="mt-6">
            <button type="button" onClick={() => setOpen(true)} className="dp-btn-primary">
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Make My QR Code</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="QR Code Generator"
          subtitle={payload || "Add your link or text"}
          onClose={() => setOpen(false)}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">QR Code Type</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TYPES.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setType(id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        type === id
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {typeFields}
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">QR Shape</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {QR_SHAPE_DESIGNS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setShape(d.id)}
                      aria-pressed={shape === d.id}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                        shape === d.id
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {qr ? (
                        <span
                          aria-hidden="true"
                          className="block h-11 w-11 overflow-hidden rounded [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                          dangerouslySetInnerHTML={{
                            __html: qrToSvg(qr, { foreground, background, shape: d.id, moduleStyle, eyeStyle, margin: 2 }),
                          }}
                        />
                      ) : null}
                      {d.label}
                    </button>
                  ))}
                </div>
                <span className="dp-fs-prop-label">Pixel Style</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {QR_MODULE_STYLES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setModuleStyle(d.id)}
                      aria-pressed={moduleStyle === d.id}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                        moduleStyle === d.id
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {qr ? (
                        <span
                          aria-hidden="true"
                          className="block h-11 w-11 overflow-hidden rounded [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                          dangerouslySetInnerHTML={{
                            __html: qrToSvg(qr, { foreground, background, shape, moduleStyle: d.id, eyeStyle, margin: 2 }),
                          }}
                        />
                      ) : null}
                      {d.label}
                    </button>
                  ))}
                </div>
                <span className="dp-fs-prop-label">Corner Eyes</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {QR_EYE_STYLES.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEyeStyle(e.id)}
                      aria-pressed={eyeStyle === e.id}
                      className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold transition-colors ${
                        eyeStyle === e.id
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {e.label}
                    </button>
                  ))}
                </div>
                <span className="dp-fs-prop-label">Centre Emoji or Logo</span>
                <div className="grid grid-cols-6 gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setCenterEmoji(""); setCenterLogo(""); }}
                    aria-pressed={!centerEmoji && !centerLogo}
                    className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold transition-colors ${
                      !centerEmoji && !centerLogo
                        ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                        : "border-line bg-app text-ink hover:bg-card-hover"
                    }`}
                  >
                    None
                  </button>
                  {CENTER_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => { setCenterEmoji(emoji); setCenterLogo(""); }}
                      aria-pressed={centerEmoji === emoji && !centerLogo}
                      aria-label={`Centre emoji ${emoji}`}
                      className={`rounded-lg border px-1 py-1 text-base leading-tight transition-colors ${
                        centerEmoji === emoji && !centerLogo
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10"
                          : "border-line bg-app hover:bg-card-hover"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <label className="relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-app px-2 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover">
                  {centerLogo ? "Change Logo" : "Upload Your Logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = "";
                      if (!picked) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        setCenterLogo(String(reader.result || ""));
                        setCenterEmoji("");
                      };
                      reader.readAsDataURL(picked);
                    }}
                  />
                </label>
                {centerEmoji || centerLogo ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <span className="whitespace-nowrap">Centre size</span>
                    <input
                      type="range"
                      min={12}
                      max={32}
                      value={centerSize}
                      onChange={(e) => setCenterSize(Number(e.target.value))}
                      className="w-full accent-tangerine-dream-500"
                      aria-label="Centre emoji or logo size"
                    />
                    <span>{centerSize}%</span>
                  </label>
                ) : null}
                {hasCenter && payload.length > 90 ? (
                  <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs font-semibold leading-relaxed text-amber-700 dark:text-amber-400">
                    Long text makes a dense QR code, and a centre logo on top can stop some cameras scanning it. Shorten the link if you can, keep the centre at 24% or under, and test with your phone before printing.
                  </p>
                ) : null}
                {hasCenter && centerSize > 24 ? (
                  <p className={`rounded-lg px-2.5 py-2 text-xs font-semibold leading-relaxed ${centerSize > 28 ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}>
                    {centerSize > 28
                      ? "Very big centre: scan risk. Some phone cameras may fail, especially on small prints or long links. Test it with your phone before printing, or bring it back to 24% or under."
                      : "Big centre: still scannable with strong error correction, but test it with your phone camera before printing, especially for small prints."}
                  </p>
                ) : null}
                <p className="text-xs leading-relaxed text-ink-muted">
                  Mix them freely, with Heart, Circle, Star, Flower, Shield and Leaf the QR code itself becomes that shape with no empty gap, and the pixels inside can be Classic, Rounded, Dots, little Hearts, Diamond or Fluid. Add a centre emoji or logo, up to a big 32% of the code, and change the colours too. A centre badge switches on the strongest error correction so it stays scannable, 24% or under is the safest size. For very small prints, Square shape with Classic or Rounded pixels scans most easily.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Colours</span>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setForeground(preset.fg);
                        setBackground(preset.bg);
                      }}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        foreground === preset.fg && background === preset.bg
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold text-ink">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="color" value={foreground} onChange={(e) => setForeground(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-app" aria-label="QR colour" />
                    QR
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="color" value={background} onChange={(e) => setBackground(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-app" aria-label="Background colour" />
                    Background
                  </label>
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Keep strong contrast, dark QR on a light background scans best. Light colours can fail in poor light.
                </p>
              </div>
              <div className="dp-fs-prop">
                <label htmlFor="qr-png-size" className="dp-fs-prop-label">PNG Size</label>
                <select id="qr-png-size" value={pngSize} onChange={(e) => setPngSize(Number(e.target.value))} className="dp-fs-select">
                  <option value={512}>512 px, screen and chat</option>
                  <option value={1024}>1024 px, print small</option>
                  <option value={2048}>2048 px, posters and boards</option>
                </select>
                <p className="text-xs leading-relaxed text-ink-muted">
                  For big printing, download the SVG instead, it never goes blurry.
                </p>
              </div>
              {qrError ? (
                <p className="text-xs font-semibold text-tangerine-dream-500">{qrError}</p>
              ) : (
                <p className="text-xs leading-relaxed text-ink-muted">
                  {qr
                    ? "Your QR code updates live. It never expires and has no scan limit, test it with your phone camera before printing."
                    : "Fill in the field above and your QR code appears here."}
                </p>
              )}
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  disabled={!qr}
                  onClick={downloadSvg}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download SVG</span>
                </button>
                <button
                  type="button"
                  disabled={!qr}
                  onClick={downloadPng}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download PNG</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace flex h-full max-h-full flex-col items-center justify-center gap-4 overflow-hidden">
            {qr ? (
              <>
                <div
                  style={{ width: "min(28rem, 100%, calc(100dvh - 13rem))" }}
                  className="shrink-0 overflow-hidden rounded-2xl border border-line shadow-sm [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                  role="img"
                  aria-label={`QR code for ${payload}`}
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
                <p className="line-clamp-2 max-w-md break-all text-center text-sm font-semibold text-ink">
                  {payload}
                </p>
              </>
            ) : (
              <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-app px-6 py-14 text-center">
                <QrCode className="h-10 w-10 text-ink-muted" aria-hidden="true" />
                <p className="text-sm font-semibold text-ink">
                  {qrError || "Your QR code will appear here"}
                </p>
              </div>
            )}
          </div>
        </ToolFullscreenPanel>
      )}

      <StatusToast message={successMessage} type="success" onClose={() => setSuccessMessage("")} />
      <StatusToast message={errorMessage} type="error" onClose={() => setErrorMessage("")} />
    </div>
  );
}
