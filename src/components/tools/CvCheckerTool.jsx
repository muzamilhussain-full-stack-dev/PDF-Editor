"use client";

import { useMemo, useRef, useState } from "react";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  ClipboardPaste,
  Briefcase,
  Sparkles,
  Copy,
  Check,
  X,
  Lightbulb,
} from "lucide-react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  extractPdfText,
  embedTexts,
  cosine,
  extractKeywords,
  checkCvSections,
} from "@/lib/ai-text-tools";

function verdictFor(score) {
  if (score === null) return "Add a job description to get a match score.";
  if (score >= 70)
    return "Strong match. Your CV already speaks the language of this job, polish the gaps below and apply.";
  if (score >= 50)
    return "Decent match. A few missing keywords and stronger results could move you up the pile.";
  if (score >= 35)
    return "Partial match. The role asks for things your CV does not show yet, check the missing keywords below.";
  return "Low match for this job. Either the role is a stretch, or your CV is not showing the skills you actually have.";
}

function buildTips({ sections, wordCount, missing, hasJob }) {
  const tips = [];
  const missingSections = sections.filter((section) => !section.ok);
  for (const section of missingSections) {
    if (section.id === "contact")
      tips.push(
        "Add clear contact details at the top, a professional email and a phone number a recruiter can actually reach."
      );
    else if (section.id === "summary")
      tips.push(
        "Add a short summary of 2 to 3 lines at the top that names your role, your years of experience and your strongest skill."
      );
    else if (section.id === "experience")
      tips.push(
        "Add a clear Work Experience section with job titles, company names and dates, most recent first."
      );
    else if (section.id === "education")
      tips.push(
        "Add an Education section with your degree, institution and graduation year."
      );
    else if (section.id === "skills")
      tips.push(
        "Add a Skills section listing the tools and skills you can genuinely use on day one."
      );
    else if (section.id === "numbers")
      tips.push(
        "Add numbers to your results, for example sales up 20%, 50 plus clients served, or a process made 2 hours faster. Numbers make claims believable."
      );
  }
  if (wordCount > 900)
    tips.push(
      `Your CV is ${wordCount} words, which is long. Trim it towards 1 to 2 pages by cutting old or unrelated duties and keeping results.`
    );
  if (wordCount > 0 && wordCount < 250)
    tips.push(
      `Your CV is only ${wordCount} words, which looks thin. Add your key duties, tools and results for each role so recruiters can judge your fit.`
    );
  if (hasJob && missing.length)
    tips.push(
      "Mirror the job description wording for skills you truly have. Recruiters and screening software both search for those exact words."
    );
  if (!hasJob)
    tips.push(
      "Paste the job description next time to get a match score and the exact keywords that job is screening for."
    );
  tips.push(
    "Tailor the top third of your CV for each job. Recruiters decide in seconds whether to keep reading."
  );
  return tips;
}

function ScoreRing({ score }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const filled = score === null ? 0 : (score / 100) * circumference;
  return (
    <div className="relative h-32 w-32 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="12"
          className="stroke-line"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className="stroke-tangerine-dream-500 transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold tracking-tight text-ink">
          {score === null ? "?" : `${score}%`}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
          Match
        </span>
      </div>
    </div>
  );
}

export default function CvCheckerTool() {
  const inputRef = useRef(null);
  const [cvMode, setCvMode] = useState("pdf"); // "pdf" | "paste"
  const [file, setFile] = useState(null);
  const [cvPaste, setCvPaste] = useState("");
  const [jobText, setJobText] = useState("");
  const [result, setResult] = useState(null);
  const [started, setStarted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [warningMessage, setWarningMessage] = useState("");

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose your CV as a PDF file, or paste its text instead.");
      return;
    }
    setErrorMessage("");
    setFile(picked);
    setCvMode("pdf");
  };

  const analyze = async () => {
    if (isAnalyzing) return;
    setErrorMessage("");
    setWarningMessage("");
    setCopied(false);

    if (cvMode === "pdf" && !file) {
      setErrorMessage("Add your CV first, drop the PDF or switch to paste text.");
      return;
    }
    if (cvMode === "paste" && cvPaste.trim().length < 80) {
      setErrorMessage(
        "Paste more of your CV text first, a few lines is not enough to check properly."
      );
      return;
    }

    setStarted(true);
    setIsAnalyzing(true);
    setResult(null);
    setProgress(0);
    try {
      let cvText = cvPaste.trim();
      if (cvMode === "pdf") {
        setStatus("Reading your CV PDF on your device");
        const { pages } = await extractPdfText(file, setProgress);
        cvText = pages.map((page) => page.text).join("\n").trim();
        if (cvText.length < 80) {
          setErrorMessage(
            "Almost no selectable text was found in that PDF, it may be a scanned image. Run it through OCR PDF first, or paste your CV text instead."
          );
          return;
        }
      }

      const jdText = jobText.trim();
      const hasJob = jdText.length >= 40;
      const wordCount = cvText.split(/\s+/).filter(Boolean).length;
      const sections = checkCvSections(cvText);
      const keywords = hasJob ? extractKeywords(jdText, 30) : [];
      const cvLower = cvText.toLowerCase();
      const matched = keywords.filter((keyword) =>
        cvLower.includes(keyword.toLowerCase())
      );
      const missing = keywords.filter(
        (keyword) => !cvLower.includes(keyword.toLowerCase())
      );

      let score = null;
      if (hasJob) {
        try {
          setStatus(
            "Loading the AI model, about 23 MB first time, then cached"
          );
          const [cvVector, jdVector] = await embedTexts(
            [cvText.slice(0, 6000), jdText.slice(0, 6000)],
            setStatus,
            setProgress
          );
          score = Math.max(
            0,
            Math.min(98, Math.round(cosine(cvVector, jdVector) * 100))
          );
        } catch (error) {
          console.error(error);
          setWarningMessage(
            "The AI match score could not load, check your connection and try again. The keyword and sections check below still works, the model is about 23 MB the first time and is cached after that."
          );
        }
      } else if (jdText) {
        setWarningMessage(
          "That job description looks too short for a fair match score, so only the sections and length check was done. Paste the full job description for a score."
        );
      }

      const tips = buildTips({ sections, wordCount, missing, hasJob });
      setResult({
        score,
        hasJob,
        wordCount,
        sections,
        matched,
        missing,
        tips,
        verdict: verdictFor(score),
      });
      setStatus("");
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That CV could not be read. Please choose a valid, unprotected PDF, or paste your CV text instead."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const reportText = useMemo(() => {
    if (!result) return "";
    const lines = [
      "CV Checker report from DocuPulce",
      "",
      result.score === null
        ? "Match score: not calculated, add a job description for a score."
        : `Match score: ${result.score}%`,
      result.verdict,
      `CV length: ${result.wordCount} words`,
      "",
      "Sections check:",
      ...result.sections.map(
        (section) => `${section.ok ? "[OK]" : "[Missing]"} ${section.label}`
      ),
    ];
    if (result.hasJob) {
      lines.push(
        "",
        `Keywords already in your CV (${result.matched.length}):`,
        result.matched.join(", ") || "None found",
        "",
        `Keywords missing from your CV (${result.missing.length}):`,
        result.missing.join(", ") || "None, great coverage",
        "Only add a missing keyword if you truly have that skill."
      );
    }
    lines.push(
      "",
      "Practical tips:",
      ...result.tips.map((tip, index) => `${index + 1}. ${tip}`),
      "",
      "Guidance only, this is not a guarantee of an interview or a job. Your CV was checked in your browser and never uploaded."
    );
    return lines.join("\n");
  }, [result]);

  const copyReport = async () => {
    if (!reportText) return;
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Copy was blocked by the browser, download the report instead.");
    }
  };

  const downloadReport = () => {
    if (!reportText) return;
    downloadBlob(
      new Blob([reportText], { type: "text/plain;charset=utf-8" }),
      "cv-checker-report.txt"
    );
  };

  const reset = () => {
    setFile(null);
    setCvPaste("");
    setJobText("");
    setResult(null);
    setStarted(false);
    setIsAnalyzing(false);
    setStatus("");
    setProgress(0);
    setCopied(false);
    setErrorMessage("");
    setWarningMessage("");
    setCvMode("pdf");
  };

  const inputs = (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
          <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
            <FileText
              className="h-4 w-4 text-tangerine-dream-600 dark:text-tangerine-dream-400"
              aria-hidden="true"
            />
            Your CV
          </h3>
          <div
            className="inline-flex rounded-full border border-line bg-card p-0.5"
            role="tablist"
            aria-label="CV input method"
          >
            {[
              ["pdf", "PDF file"],
              ["paste", "Paste text"],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={cvMode === mode}
                onClick={() => setCvMode(mode)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  cvMode === mode
                    ? "bg-tangerine-dream-500 text-white shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 py-4 sm:px-5">
          {cvMode === "pdf" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                isDragging
                  ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
                  : "border-line bg-app/50"
              }`}
            >
              <Upload
                className="mx-auto h-8 w-8 text-tangerine-dream-500"
                aria-hidden="true"
              />
              {file ? (
                <>
                  <p className="mt-3 break-all text-sm font-bold text-ink">
                    {file.name}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {formatFileSize(file.size)}, ready to check
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm font-semibold text-ink">
                  Drop your CV PDF here
                </p>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="dp-btn-primary mt-4"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{file ? "Choose a different CV" : "Select CV PDF"}</span>
              </button>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
                <span>Your CV is read in your browser, never uploaded</span>
              </p>
            </div>
          ) : (
            <label className="block">
              <span className="sr-only">Paste your CV text</span>
              <textarea
                value={cvPaste}
                onChange={(e) => setCvPaste(e.target.value)}
                rows={10}
                placeholder="Paste your full CV text here, summary, experience, education and skills..."
                className="w-full resize-y rounded-xl border border-line bg-app/50 px-3.5 py-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-tangerine-dream-400 focus:outline-none"
              />
              <span className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                {cvPaste.trim()
                  ? `${cvPaste.trim().split(/\s+/).length} words pasted`
                  : "Copy from Word or Google Docs and paste it here"}
              </span>
            </label>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <div className="border-b border-line bg-app/60 px-4 py-3 sm:px-5">
          <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
            <Briefcase
              className="h-4 w-4 text-tangerine-dream-600 dark:text-tangerine-dream-400"
              aria-hidden="true"
            />
            Job description
            <span className="rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-tangerine-dream-600 dark:text-tangerine-dream-400">
              For match score
            </span>
          </h3>
        </div>
        <div className="px-4 py-4 sm:px-5">
          <label className="block">
            <span className="sr-only">Paste the job description</span>
            <textarea
              value={jobText}
              onChange={(e) => setJobText(e.target.value)}
              rows={10}
              placeholder="Paste the job description here, duties, requirements and skills. Leave it empty and we will still check your CV sections and length, then add the job description for a match score."
              className="w-full resize-y rounded-xl border border-line bg-app/50 px-3.5 py-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-tangerine-dream-400 focus:outline-none"
            />
            <span className="mt-1.5 block text-xs text-ink-muted">
              {jobText.trim()
                ? `${jobText.trim().split(/\s+/).length} words pasted`
                : "Optional, but the score and keyword check need it"}
            </span>
          </label>
        </div>
      </section>
    </div>
  );

  const resultView = result ? (
    <div className="space-y-5" data-tour="cv-result">
      <section className="rounded-2xl border border-line bg-card px-5 py-6 shadow-sm sm:px-7">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
          <ScoreRing score={result.score} />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <h3 className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              {result.score === null
                ? "CV sections checked"
                : `${result.score}% match with this job`}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {result.verdict}
            </p>
            <div
              className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={result.score ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="CV match score"
            >
              <div
                className="h-full rounded-full bg-tangerine-dream-500 transition-all duration-700"
                style={{ width: `${result.score ?? 0}%` }}
              />
            </div>
            <p className="mt-3 text-xs font-semibold text-ink-muted">
              CV length: {result.wordCount} words
              {result.hasJob
                ? ` · ${result.matched.length} of ${result.matched.length + result.missing.length} job keywords found in your CV`
                : " · add a job description above for a match score and keyword check"}
            </p>
          </div>
        </div>
      </section>

      {result.hasJob ? (
        <section className="rounded-2xl border border-line bg-card px-5 py-5 shadow-sm sm:px-7">
          <h3 className="text-sm font-bold uppercase tracking-widest text-ink-muted">
            Keywords already in your CV ({result.matched.length})
          </h3>
          {result.matched.length ? (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {result.matched.map((keyword) => (
                <li
                  key={keyword}
                  className="inline-flex items-center gap-1 rounded-full border border-tea-green-500/40 bg-tea-green-500/10 px-2.5 py-1 text-xs font-bold text-tea-green-700 dark:text-tea-green-300"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  {keyword}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">
              None of the main job keywords appear in your CV yet. If you
              have those skills, name them in the same words the job uses.
            </p>
          )}

          <h3 className="mt-6 text-sm font-bold uppercase tracking-widest text-ink-muted">
            Missing keywords ({result.missing.length})
          </h3>
          {result.missing.length ? (
            <>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {result.missing.map((keyword) => (
                  <li
                    key={keyword}
                    className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300"
                  >
                    {keyword}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                Add a missing keyword only if you truly have that skill or
                experience, and show where you used it. Stuffing in skills
                you do not have will be found out in the interview.
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
              No missing keywords. Your CV covers the main words this job
              is screening for.
            </p>
          )}
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-card px-5 py-5 shadow-sm sm:px-6">
          <h3 className="text-sm font-bold uppercase tracking-widest text-ink-muted">
            Sections checklist
          </h3>
          <ul className="mt-3 space-y-2.5">
            {result.sections.map((section) => (
              <li
                key={section.id}
                className="flex items-center gap-2.5 text-sm font-semibold text-ink"
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    section.ok
                      ? "bg-tea-green-500/15 text-tea-green-700 dark:text-tea-green-300"
                      : "bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                  }`}
                >
                  {section.ok ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
                <span>{section.label}</span>
                <span className="ml-auto text-xs font-bold text-ink-muted">
                  {section.ok ? "Found" : "Missing"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
            Word count: {result.wordCount} words.{" "}
            {result.wordCount > 900
              ? "That is long for most roles, aim for 1 to 2 focused pages."
              : result.wordCount < 250
                ? "That is short, add duties, tools and results so your fit is clear."
                : "That length is in a healthy range for most roles."}
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-card px-5 py-5 shadow-sm sm:px-6">
          <h3 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-ink-muted">
            <Lightbulb
              className="h-4 w-4 text-tangerine-dream-600 dark:text-tangerine-dream-400"
              aria-hidden="true"
            />
            Practical tips
          </h3>
          <ol className="mt-3 space-y-3">
            {result.tips.map((tip, index) => (
              <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-ink">
                <span className="shrink-0 font-extrabold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  {index + 1}.
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <p className="rounded-lg border border-line bg-app/60 px-4 py-3 text-xs leading-relaxed text-ink-muted">
        Honest note: this is guidance only, based on wording similarity
        and common CV structure. It is not a guarantee of an interview or
        a job, and a human recruiter still makes the decision. Your CV
        was checked in your browser and never uploaded.
      </p>
    </div>
  ) : null;

  const messages = (
    <>
      {warningMessage ? (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-700 dark:text-amber-300">
          {warningMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p className="rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </>
  );

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!started ? (
        <div className="space-y-5">
          <div className="text-center">
            <h2 className="text-xl font-bold text-ink sm:text-2xl">
              Check your CV against the job you want
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
              Add your CV and paste the job description. AI on your device
              scores the match, finds the keywords you are missing and
              checks your CV sections, free with no uploads. First use
              downloads the AI model, about 23 MB, then it is cached.
            </p>
          </div>

          {inputs}
          {messages}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={analyze}
              disabled={isAnalyzing}
              className="dp-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <span>Analyze my CV</span>
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
          <p className="text-center text-xs text-ink-muted">
            No job description yet? Analyze anyway for the sections and
            length check, then add one for the match score.
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="CV Checker"
          subtitle={
            file && cvMode === "pdf"
              ? `${file.name} · ${formatFileSize(file.size)}`
              : "Pasted CV text"
          }
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Your CV is checked on your device and never uploaded. The AI model downloads about 23 MB the first time, then it is cached for next time.",
            },
            {
              selector: "[data-tour='cv-result'], .dp-fs-main",
              title: "Score and keywords",
              text: "The score shows how closely your CV wording matches the job. Green keywords are already in your CV, amber ones are missing. Add a missing keyword only if you truly have that skill.",
            },
            {
              selector: "[data-tour='cv-actions'], [aria-label='Toggle options panel']",
              title: "Report and retry",
              text: "Copy the report or download it as a text file, edit your CV or the job description, then analyze again to watch the score move. On a phone, open these options with the sliders button at the top.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Result</span>
                {isAnalyzing ? (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {status || "Analyzing on your device"}
                    {progress ? `, ${progress}%` : ""}
                  </p>
                ) : result ? (
                  <ul className="space-y-1.5 text-xs font-semibold text-ink">
                    <li className="flex items-center justify-between gap-2">
                      <span>Match score</span>
                      <span className="rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                        {result.score === null ? "Add a job" : `${result.score}%`}
                      </span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>CV words</span>
                      <span>{result.wordCount}</span>
                    </li>
                    {result.hasJob ? (
                      <>
                        <li className="flex items-center justify-between gap-2">
                          <span>Keywords found</span>
                          <span>{result.matched.length}</span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <span>Keywords missing</span>
                          <span>{result.missing.length}</span>
                        </li>
                      </>
                    ) : null}
                    <li className="flex items-center justify-between gap-2">
                      <span>Sections found</span>
                      <span>
                        {result.sections.filter((section) => section.ok).length} of{" "}
                        {result.sections.length}
                      </span>
                    </li>
                  </ul>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Fix the message in the main area, then analyze again.
                  </p>
                )}
              </div>

              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Honest note</span>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Guidance only, based on wording similarity and CV
                  structure. No score can guarantee an interview or a
                  job. Your CV never leaves your device, and the AI
                  model is about 23 MB on first use, then cached.
                </p>
              </div>

              <div className="mt-auto flex flex-col gap-2" data-tour="cv-actions">
                <button
                  type="button"
                  onClick={analyze}
                  disabled={isAnalyzing}
                  className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isAnalyzing ? "Analyzing..." : "Analyze again"}</span>
                </button>
                <button
                  type="button"
                  onClick={copyReport}
                  disabled={!result || isAnalyzing}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
                >
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? "Copied" : "Copy report"}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadReport}
                  disabled={!result || isAnalyzing}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download report (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={reset}
                  disabled={isAnalyzing}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Start over</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace space-y-5">
            {isAnalyzing ? (
              <div className="py-10 text-center">
                <BrandedLoader hideLabel />
                <p className="mx-auto mt-4 max-w-md text-sm font-medium text-ink">
                  {status || "Analyzing your CV on your device"}
                  {progress ? `... ${progress}%` : "..."}
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${Math.max(progress, 8)}%` }}
                  />
                </div>
                <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
                  First use downloads the AI model, about 23 MB, then it
                  is cached and runs straight away. Your CV is never
                  uploaded.
                </p>
              </div>
            ) : (
              <>
                {resultView}
                {messages}
                <details className="rounded-2xl border border-line bg-card px-5 py-4 shadow-sm" open={!result}>
                  <summary className="cursor-pointer text-sm font-bold text-ink">
                    Edit CV or job description, then analyze again
                  </summary>
                  <div className="mt-4">{inputs}</div>
                </details>
              </>
            )}
          </div>
        </ToolFullscreenPanel>
      )}
    </div>
  );
}
