import Link from "next/link";
import { ShieldCheck, Cpu, HeartHandshake, ArrowRight } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { socialMetadata } from "@/lib/seo";

const ABOUT_TITLE = "About Us, Privacy-First Browser PDF Toolkit";
const ABOUT_DESCRIPTION = `DocuPulce was founded by Muzamil Hussain to deliver fast, free, and 100% client-side PDF editing and document tools without server uploads.`;

export const metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  alternates: {
    canonical: "/about",
  },
  ...socialMetadata({
    title: ABOUT_TITLE,
    description: ABOUT_DESCRIPTION,
    url: "/about",
  }),
};

function AboutHeroVisual() {
  return (
    <figure className="relative mb-10 overflow-hidden rounded-3xl border border-orange-200/70 shadow-[0_24px_60px_-24px_rgba(240,74,56,0.45)] dark:border-orange-400/20">
      <svg
        viewBox="0 0 1200 520"
        role="img"
        aria-label="Warm illustration of PDF documents floating safely around a shield, with the DocuPulce pulse"
        className="block h-auto w-full"
      >
        <defs>
          <linearGradient id="aboutSky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff7ed" />
            <stop offset="45%" stopColor="#ffedd5" />
            <stop offset="100%" stopColor="#ffe4e6" />
          </linearGradient>
          <radialGradient id="aboutSun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fdba74" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#fb923c" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="aboutDoc" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#fff7ed" />
          </linearGradient>
          <linearGradient id="aboutBrand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fb923c" />
            <stop offset="100%" stopColor="#f04a38" />
          </linearGradient>
          <linearGradient id="aboutHill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fed7aa" />
            <stop offset="100%" stopColor="#fdba74" />
          </linearGradient>
          <pattern id="aboutDots" width="34" height="34" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="2" fill="#f04a38" opacity="0.14" />
          </pattern>
        </defs>

        <rect width="1200" height="520" fill="url(#aboutSky)" />
        <rect width="1200" height="520" fill="url(#aboutDots)" />
        <circle cx="600" cy="235" r="250" fill="url(#aboutSun)" />
        <circle cx="600" cy="235" r="92" fill="#ffedd5" opacity="0.75" />

        {/* soft hills */}
        <path d="M0 430 C 180 375, 330 455, 520 425 C 710 395, 850 460, 1200 405 L1200 520 L0 520 Z" fill="url(#aboutHill)" opacity="0.65" />
        <path d="M0 475 C 220 430, 420 495, 650 468 C 880 442, 1010 492, 1200 462 L1200 520 L0 520 Z" fill="#fb923c" opacity="0.28" />

        {/* sparkles */}
        {[
          [150, 105], [300, 70], [905, 82], [1055, 140], [985, 300], [205, 300], [430, 88], [770, 66],
        ].map(([x, y], i) => (
          <path
            key={i}
            d={`M${x} ${y - 13} L${x + 4} ${y - 4} L${x + 13} ${y} L${x + 4} ${y + 4} L${x} ${y + 13} L${x - 4} ${y + 4} L${x - 13} ${y} L${x - 4} ${y - 4} Z`}
            fill={i % 2 ? "#f04a38" : "#fb923c"}
            opacity="0.75"
          />
        ))}

        {/* left document */}
        <g transform="rotate(-8 285 265)">
          <rect x="185" y="130" width="200" height="270" rx="18" fill="url(#aboutDoc)" stroke="#fed7aa" strokeWidth="2" />
          <path d="M185 148 a18 18 0 0 1 18-18 h164 a18 18 0 0 1 18 18 v34 H185 Z" fill="url(#aboutBrand)" />
          <text x="212" y="164" fontFamily="system-ui, sans-serif" fontSize="21" fontWeight="800" fill="#fff">PDF</text>
          {[215, 248, 281, 314].map((y, i) => (
            <rect key={y} x="212" y={y} width={i === 3 ? 92 : 146} height="11" rx="5.5" fill="#e7e5e4" />
          ))}
          <polyline points="212,362 245,362 260,338 278,382 292,362 358,362" fill="none" stroke="#f04a38" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* right document */}
        <g transform="rotate(8 915 265)">
          <rect x="815" y="130" width="200" height="270" rx="18" fill="url(#aboutDoc)" stroke="#fed7aa" strokeWidth="2" />
          <path d="M815 148 a18 18 0 0 1 18-18 h164 a18 18 0 0 1 18 18 v34 H815 Z" fill="#2563eb" />
          <text x="842" y="164" fontFamily="system-ui, sans-serif" fontSize="21" fontWeight="800" fill="#fff">PDF</text>
          {[215, 248, 281].map((y) => (
            <rect key={y} x="842" y={y} width="146" height="11" rx="5.5" fill="#e7e5e4" />
          ))}
          <path d="M845 345 c28-34 58 22 88-12 c14-16 30-8 55-20" fill="none" stroke="#2563eb" strokeWidth="5" strokeLinecap="round" />
          <circle cx="958" cy="362" r="17" fill="#dcfce7" />
          <path d="M949 362 l7 7 l13-14" fill="none" stroke="#16a34a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* centre shield with logo pulse */}
        <g>
          <path d="M600 112 L712 152 V262 C712 348 664 402 600 432 C536 402 488 348 488 262 V152 Z" fill="url(#aboutBrand)" />
          <path d="M600 132 L690 164 V262 C690 334 652 380 600 406 C548 380 510 334 510 262 V164 Z" fill="#ffffff" opacity="0.16" />
          <polyline points="535,272 575,272 592,228 615,318 632,272 668,272" fill="none" stroke="#ffffff" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="600" cy="195" r="27" fill="#ffffff" />
          <path d="M600 210 c-16-11-22-19-22-27 a11 11 0 0 1 22-4 a11 11 0 0 1 22 4 c0 8-6 16-22 27Z" fill="#f04a38" />
        </g>

        {/* small floating chips */}
        <g fontFamily="system-ui, sans-serif" fontSize="17" fontWeight="700">
          <rect x="392" y="398" width="150" height="42" rx="21" fill="#ffffff" opacity="0.92" />
          <circle cx="418" cy="419" r="7" fill="#22c55e" />
          <text x="434" y="425" fill="#44403c">Private</text>
          <rect x="662" y="398" width="146" height="42" rx="21" fill="#ffffff" opacity="0.92" />
          <circle cx="688" cy="419" r="7" fill="#fb923c" />
          <text x="704" y="425" fill="#44403c">Free forever</text>
        </g>
      </svg>
      <figcaption className="absolute bottom-3 left-3 rounded-full bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-stone-700 shadow-sm backdrop-blur sm:bottom-4 sm:left-4 sm:text-sm">
        Your documents stay with you.
      </figcaption>
    </figure>
  );
}

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Our Mission</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          About {SITE_CONFIG.name}
        </h1>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          {SITE_CONFIG.name} was built on a straightforward principle: you should
          never have to upload private contracts, tax records, medical forms, or
          identity documents to a stranger&apos;s server just to merge, sign, or
          edit a PDF.
        </p>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          {SITE_CONFIG.name} is an independent project, built and maintained
          as a small, focused toolkit rather than a large software company,
          which is exactly why it can stay simple, free and private.
        </p>
      </header>

      <AboutHeroVisual />

      <section className="mb-8 rounded-2xl border border-line bg-card p-6 sm:p-8">
        <h2 className="text-xl font-bold text-ink">Meet the Founder</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
          DocuPulce was founded by <strong className="text-ink">Muzamil Hussain</strong>,
          who builds and maintains the site as an independent project. It started
          from a simple frustration: fixing one wrong word in a PDF, shrinking a
          file for a job portal, or removing a photo background usually meant
          uploading a private document to an unknown server, creating an account,
          and then meeting a paywall at the download button.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
          So DocuPulce takes the opposite approach. Every tool, including the
          AI tools, runs inside your own browser using open source models and
          libraries that download to your device. Your files are never uploaded,
          there is no sign-up, and the tools stay free because your device does
          the work instead of an expensive cloud server. Muzamil reads the
          feedback sent through the contact page and uses it to decide which
          tools and guides to build next. You can reach him at
          support@docupulce.dev.
        </p>
      </section>

      <div className="space-y-8">
        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pearl-aqua-500/15 text-pearl-aqua-600 dark:text-pearl-aqua-400">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">
                100% Client-Side Document Architecture
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Every tool on {SITE_CONFIG.name} runs directly inside your
                browser using modern JavaScript PDF engines running on your
                own device.
                When you open a file, it stays in your device&apos;s temporary
                memory. No document bytes are ever transmitted to our servers,
                and closing your browser tab immediately clears your session.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tangerine-dream-500/15 text-tangerine-dream-600 dark:text-tangerine-dream-400">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">
                Free, Accessible, and Watermark-Free
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Because your browser performs the computation rather than
                expensive cloud processing clusters, we can keep all our PDF
                tools free without artificial page caps, login walls, or
                watermarked exports.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <h2 className="text-xl font-bold text-ink">Ready to Get Started?</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Explore our full suite of local PDF tools or reach out to{" "}
            {SITE_CONFIG.author} if you have feature requests or accessibility
            feedback.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/tools/edit-pdf"
              className="inline-flex items-center gap-2 rounded-xl bg-cta px-5 py-2.5 text-sm font-semibold text-pearl-aqua-50 transition-colors hover:bg-cta-hover"
            >
              <span>Open PDF Editor</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-app px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
            >
              <span>Contact Us</span>
            </Link>
          </div>
        </section>
      </div>
    </article>
  );
}

