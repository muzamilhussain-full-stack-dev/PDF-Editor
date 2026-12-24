// Daily trending blogs (started 2026-12-24): exact-job PDF/IT topics
// people actively search for, written to solve the problem end to end
// and route readers to the matching free browser tool.
export const BLOG_POSTS_PART_4 = [
  {
    slug: "why-ai-cannot-read-scanned-pdf-fix",
    title: "Why AI Tools Cannot Read Your Scanned PDF, and the 2-Minute Fix",
    seoTitle: "AI Cannot Read Scanned PDF? Fix It With OCR",
    metaDescription:
      "AI chatbots and search often return nothing from scanned PDFs because the pages are pictures, not text. Test your PDF in 30 seconds and fix it with OCR.",
    targetKeyword: "ai cannot read scanned pdf",
    secondaryKeywords: [
      "why cant ai read my pdf",
      "scanned pdf text not found ctrl f",
      "make pdf readable for ai",
      "pdf has no text layer fix",
    ],
    category: "Trending Tips",
    publishedAt: "2026-12-24",
    readTime: "5 min read",
    excerpt:
      "You upload a scanned contract to an AI tool and it answers as if the pages are blank. The file is not broken, it has no text layer. Here is the 30-second test and the fix.",
    relatedToolSlug: "ocr-pdf",
    sections: [
      {
        heading: "The 30-Second Test: Does Your PDF Contain Real Text?",
        paragraphs: [
          "Open the PDF and press Ctrl+F (Command+F on a Mac), then search for a word you can clearly see on the page. If the viewer finds it, the PDF has a real text layer and AI tools, search engines and converters can read it. If it finds nothing, every page is a photograph of paper, readable by your eyes, invisible to software.",
          "A second check takes five seconds: drag your mouse across a sentence. Real text highlights letter by letter. A scanned page either selects nothing or selects the whole page as one picture. That one test explains most 'the AI ignored my document' complaints, failed PDF to Word conversions, and empty Ctrl+F results.",
        ],
        bullets: [
          "Ctrl+F finds visible words: text layer present, no OCR needed.",
          "Ctrl+F finds nothing: image-only scan, OCR required first.",
          "Some pages work and others do not: a mixed PDF, OCR only the scanned pages if your tool allows page selection, or OCR the whole file.",
        ],
      },
      {
        heading: "Why Scans Are Pictures, Not Documents",
        paragraphs: [
          "A scanner or phone camera records pixels, not letters. When that image is wrapped in a PDF, the file contains page photographs and no character data at all. Software that extracts embedded text, most document parsers, knowledge-base indexers and many AI upload pipelines, therefore extracts exactly zero words, even though the page looks crisp and complete to you.",
          "This is also why a stamped, signed policy can upload 'successfully' and still produce useless AI answers: the upload worked, the reading never happened. Vision-capable AI can sometimes look at page images directly, but page limits, cost and accuracy make that unreliable for long documents. A real text layer is the durable fix because every tool downstream can then read the file.",
        ],
      },
      {
        heading: "The Fix: Add a Text Layer With OCR",
        paragraphs: [
          "OCR, optical character recognition, reads the printed letters in each page image and writes them back as a hidden text layer behind the scan. The document looks unchanged, stamps and signatures stay exactly where they were, but now Ctrl+F works, text can be copied, and AI tools can actually read what you uploaded.",
          "Any OCR tool can do this step. The free OCR PDF tool on this site is one option: drop in the scanned file and choose the document language first, such as English, Urdu, or English + Urdu for mixed documents. For contracts, CNIC copies and bank documents, prefer a tool that processes the file on your own device instead of uploading it to a server.",
          "Download the searchable PDF for AI tools and archives, or copy the plain text if you only need the words. Then repeat the Ctrl+F test on the new file: the same search that found nothing should now jump straight to the word.",
        ],
        tip: "Password-protected scan? Remove the password first, because OCR cannot read pages it cannot open.",
      },
      {
        heading: "Getting OCR Accurate Enough to Trust",
        paragraphs: [
          "OCR quality follows scan quality. Straight, flat, high-contrast pages at a sensible resolution read very accurately; angled phone photos, shadows, tiny print and handwriting produce mistakes. If a page reads badly, re-scan it flat in good light with the page filling the frame rather than fighting the result.",
          "Always proofread the fields that carry consequences, names, dates, account numbers, amounts and CNIC digits, against the original. OCR is strong on body text, but one misread digit in a number is exactly the kind of error an AI answer will then repeat confidently.",
        ],
        bullets: [
          "Match the OCR language to the printed page, not the file name.",
          "Keep the original scan; OCR output is a working copy, not a replacement record.",
          "For tables, OCR first, then convert to Excel so numbers land in real cells.",
          "For editable wording, OCR first, then convert to Word. Converting an image-only PDF directly gives you pictures in a Word file.",
        ],
      },
      {
        heading: "When You Do Not Need OCR at All",
        paragraphs: [
          "If Ctrl+F already finds the words, skip OCR completely. Born-digital PDFs from Word, Google Docs or accounting software carry a clean text layer, and running OCR over them only adds errors. Convert directly to Word, Excel or Markdown instead, since those converters read the existing text more accurately.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why does an AI tool say my PDF is empty?",
        answer:
          "Most likely the PDF is an image-only scan with no text layer, so the AI's text extractor found zero characters. Run the Ctrl+F test; if nothing is found, add a text layer with OCR and upload the searchable version.",
      },
      {
        question: "Will OCR change how my scanned PDF looks?",
        answer:
          "No. The searchable PDF shows the same scanned pages, including stamps and signatures, with recognised text hidden behind them for search, copying and AI reading. The file grows slightly because of the added text layer.",
      },
      {
        question: "Is it safe to OCR a contract or CNIC copy online?",
        answer:
          "It depends on the tool. For identity documents and contracts, choose one that processes files on your own device, and avoid uploading private scans to a server you do not trust.",
      },
      {
        question: "Can OCR read Urdu or mixed English-Urdu documents?",
        answer:
          "Many OCR tools support Urdu and mixed English-Urdu pages. Pick the language option that matches the document. Printed text from a clear scan reads well; handwriting will contain mistakes.",
      },
    ],
  },
  {
    slug: "pdf-file-too-large-portal-rejected-fix",
    title: "PDF File Too Large? Fix a Rejected Upload Without Ruining Your CV",
    seoTitle: "PDF File Too Large to Upload? Fix It in Order",
    metaDescription:
      "Job, exam and admission portals reject PDFs over 100KB-2MB. Find the heavy page, shrink only what is heavy, and keep your CV text readable by hiring systems.",
    targetKeyword: "pdf file too large to upload fix",
    secondaryKeywords: [
      "file size exceeds limit job application pdf",
      "compress cv pdf under 200kb",
      "portal rejected pdf too large",
      "reduce pdf size for online application",
    ],
    category: "Trending Tips",
    publishedAt: "2026-12-24",
    readTime: "5 min read",
    excerpt:
      "The portal says 'file size exceeds the limit' an hour before the deadline. Do not crush the whole application, find the one heavy page, shrink only that, and keep your CV readable.",
    relatedToolSlug: "compress-pdf",
    sections: [
      {
        heading: "First, Read the Limit Properly",
        paragraphs: [
          "Before changing anything, note three things beside the upload button: the maximum size, the accepted format, and whether the limit is per file or for all attachments together. Portals commonly allow 100KB, 200KB, 500KB, 1MB or 2MB per file, and some government forms also set a minimum size, so a file squeezed too small can be rejected as well.",
          "Then aim a little under the number, not exactly on it. Websites and Windows do not always count kilobytes the same way, so for a 200KB limit, landing near 180-190KB avoids a second rejection over a rounding difference.",
        ],
        bullets: [
          "KB is not MB: a 1.2MB file is six times over a 200KB limit.",
          "Check whether the cap covers one file or the whole application.",
          "A minimum size, where one exists, matters as much as the maximum.",
        ],
      },
      {
        heading: "Find the Heavy Page Before You Compress Anything",
        paragraphs: [
          "A typed CV exported from Word or Google Docs is usually well under 500KB. When an application PDF is several megabytes, the weight is almost always one scanned certificate, a colour scan saved at very high resolution, or a designed template with a large photo and background graphics.",
          "Check each file's size separately before merging. If the CV is 180KB and the degree scan is 6MB, compressing the combined file punishes the CV for the certificate's weight, and can turn selectable CV text into a picture, which matters because many hiring systems read CV text automatically to match keywords.",
        ],
        tip: "Shrink only the heavy scan, then merge. Your CV keeps its selectable text and the bundle still fits the limit.",
      },
      {
        heading: "The Fix, in the Right Order",
        paragraphs: [
          "Step one: remove pages the portal never asked for. Blank backs of scanned pages and extra certificates are pure weight; Removing them leaves the remaining pages untouched.",
          "Step two: compress what is actually heavy, usually the scanned certificate. The free Compress PDF tool on this site shows the size before and after, which makes it easy to check you are under the limit. Zoom the result to about 150% and confirm names, grades, dates and seals are still readable, a file that fits but cannot be read helps no one.",
          "Step three: if the portal accepts only one document, merge the cover letter, CV and the compressed certificate in that order. Merging copies pages without re-rendering them, so the CV text stays selectable. Finally, check the merged size against the limit and name the file professionally, such as firstname-lastname-cv.pdf.",
        ],
      },
      {
        heading: "If It Still Does Not Fit",
        paragraphs: [
          "Re-scan at a sensible resolution. Office scanners often default to 600 DPI colour, far more detail than any reviewer needs. Typed documents stay readable at 150-200 DPI, and grayscale is enough when colour carries no meaning. That single change can cut a scan to a fraction of its size before any compression.",
          "For a designed CV template, replace an oversized headshot with a smaller version, or re-export from Word using its minimum-size publishing option. And if the portal offers separate upload slots, split the bundle into separate files instead of forcing everything into one, separate limits are usually easier to meet than one combined cap.",
        ],
        bullets: [
          "150-200 DPI grayscale beats 600 DPI colour for typed scans.",
          "Keep the untouched original; compress a copy for the portal.",
          "Never compress twice, always start again from the original file.",
          "Zoom in and check names, grades and seals are still readable before you submit.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compress my CV PDF under 200KB?",
        answer:
          "Check whether the CV itself is heavy or a scanned certificate is. Compress only the heavy file, aim near 180KB for a 200KB limit, then merge if the portal wants one document. Keep the CV's selectable text intact where possible.",
      },
      {
        question: "Why is a two-page PDF several megabytes?",
        answer:
          "Almost always a scanned page or large image. A colour scan at 600 DPI or a template with a high-resolution photo and background can outweigh pages of typed text many times over.",
      },
      {
        question: "Will compressing make my certificate unreadable?",
        answer:
          "Not if you check. Compress, then zoom to about 150% and verify names, grades and seals. If text is soft, remove unneeded pages or re-scan at 200 DPI grayscale instead of compressing harder.",
      },
      {
        question: "Is it safe to compress certificates and ID scans online?",
        answer:
          "Prefer a tool that processes the file on your own device, and avoid uploading identity documents to a server you do not trust. The original scan should stay untouched either way.",
      },
    ],
  },
];
