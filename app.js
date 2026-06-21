/* ===========================================================
   Candidate File — ATS Resume Analyzer
   All parsing and scoring happens client-side. Nothing here
   ever leaves the browser — there is no server, no fetch to
   any backend, no analytics.
   =========================================================== */

(function () {
  "use strict";

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  /* ---------------- dictionaries ---------------- */

  const STOPWORDS = new Set(
    ("a about above after again against all am an and any are aren't as at be " +
     "because been before being below between both but by can't cannot could " +
     "couldn't did didn't do does doesn't doing don't down during each few for " +
     "from further had hadn't has hasn't have haven't having he he'd he'll he's " +
     "her here here's hers herself him himself his how how's i i'd i'll i'm i've " +
     "if in into is isn't it it's its itself let's me more most mustn't my myself " +
     "no nor not of off on once only or other ought our ours ourselves out over " +
     "own same shan't she she'd she'll she's should shouldn't so some such than " +
     "that that's the their theirs them themselves then there there's these they " +
     "they'd they'll they're they've this those through to too under until up " +
     "very was wasn't we we'd we'll we're we've were weren't what what's when " +
     "when's where where's which while who who's whom why why's with won't " +
     "would wouldn't you you'd you'll you're you've your yours yourself yourselves " +
     "etc role job team work using strong including years experience " +
     "will must able skills across within into via per ability good high low " +
     "new also use used like make made one two best may might shall therefore " +
     "company position candidate applicant looking seeking responsible required " +
     "preferred plus duties day related support environment").split(/\s+/)
  );

  // Curated terms that bias extraction toward genuine resume/job keywords
  // rather than arbitrary frequent nouns.
  const SKILL_DICTIONARY = [
    "ms office","microsoft office","excel","advanced excel","pivot tables","vlookup",
    "macros","vba","dashboards","word","powerpoint","outlook","google sheets",
    "data entry","data collection","data organization","data validation","data analysis",
    "data security","data integrity","data management","data processing","data cleaning",
    "centralized data repository","reporting","report generation","weekly reports",
    "monthly reports","business reports","analytical skills","analytical thinking",
    "attention to detail","problem solving","critical thinking","decision making",
    "cross-functional","cross-department","cross functional","collaboration",
    "teamwork","communication skills","verbal communication","written communication",
    "time management","stakeholder management","project management","organization skills",
    "multitasking","adaptability","sql","mysql","database","crm","salesforce",
    "erp","sap","quickbooks","tableau","power bi","python","java","javascript",
    "html","css","api","apis","cloud","aws","azure","git","github","agile","scrum",
    "nlp","machine learning","artificial intelligence","automation","quality assurance",
    "quality control","compliance","auditing","documentation","record keeping",
    "confidentiality","customer service","client coordination","vendor coordination",
    "scheduling","forecasting","budgeting","kpi","kpis","metrics","dashboard reporting",
    "presentation skills","leadership","mentoring","training","onboarding",
    "research","market research","data structures","algorithms","statistics",
    "spreadsheets","invoicing","inventory management","supply chain","logistics",
    "hr","human resources","recruitment","payroll","typing speed","accuracy",
    "graduate","bachelor's degree","hybrid","remote","analytics"
  ];

  const ACTION_VERBS = [
    "developed","led","managed","built","designed","implemented","created",
    "analyzed","analysed","coordinated","organized","organised","collected",
    "validated","processed","maintained","improved","collaborated","integrated",
    "automated","resolved","supported","delivered","executed","streamlined",
    "generated","prepared","conducted","performed","reduced","increased",
    "achieved","monitored","trained","assisted","handled","drove","launched"
  ];

  const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
  const PHONE_RE = /(\+?\d[\d\s\-().]{8,}\d)/;

  /* ---------------- DOM refs ---------------- */

  const resumeText = document.getElementById("resumeText");
  const jobText = document.getElementById("jobText");
  const resumeCount = document.getElementById("resumeCount");
  const jobCount = document.getElementById("jobCount");
  const resumeFile = document.getElementById("resumeFile");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const errorMsg = document.getElementById("errorMsg");
  const scanStage = document.getElementById("scanStage");
  const scanLines = document.getElementById("scanLines");
  const results = document.getElementById("results");

  const gaugeFill = document.getElementById("gaugeFill");
  const scorePct = document.getElementById("scorePct");
  const verdictStamp = document.getElementById("verdictStamp");
  const verdictText = document.getElementById("verdictText");
  const verdictSub = document.getElementById("verdictSub");
  const foundTags = document.getElementById("foundTags");
  const missingTags = document.getElementById("missingTags");
  const foundCount = document.getElementById("foundCount");
  const missingCount = document.getElementById("missingCount");
  const checklist = document.getElementById("checklist");

  const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 52;

  /* ---------------- word counters ---------------- */

  function wordCount(str) {
    const m = str.trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function refreshCounts() {
    resumeCount.textContent = wordCount(resumeText.value) + " words";
    jobCount.textContent = wordCount(jobText.value) + " words";
  }

  resumeText.addEventListener("input", refreshCounts);
  jobText.addEventListener("input", refreshCounts);

  /* ---------------- PDF upload ---------------- */

  resumeFile.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!window.pdfjsLib) {
      showError("PDF reader didn't load — paste your resume text instead.");
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      let full = "";
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        full += content.items.map((it) => it.str).join(" ") + "\n";
      }
      resumeText.value = full.trim();
      refreshCounts();
      hideError();
    } catch (err) {
      showError("Couldn't read that PDF — try pasting the resume text instead.");
    }
  });

  /* ---------------- keyword extraction ---------------- */

  function cleanWord(w) {
    return w.toLowerCase().replace(/[^a-z0-9+#./-]/g, "").replace(/^[-.]+|[-.]+$/g, "");
  }

  function extractKeywords(text) {
    const found = new Set();

    // 1. dictionary phrase matches (multi-word first, so they aren't
    //    shadowed by their own single-word substrings)
    const sortedDict = [...SKILL_DICTIONARY].sort((a, b) => b.length - a.length);
    sortedDict.forEach((term) => {
      const re = new RegExp("\\b" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
      if (re.test(text)) found.add(term);
    });

    // 2. frequency pass over remaining significant words, to surface
    //    role-specific terms not in the dictionary (tools, domains, etc.)
    const freq = {};
    const rawWords = text.split(/[^A-Za-z0-9+#./-]+/);
    rawWords.forEach((raw) => {
      const w = cleanWord(raw);
      if (w.length < 4 || STOPWORDS.has(w)) return;
      if ([...found].some((f) => f.includes(w))) return;
      freq[w] = (freq[w] || 0) + 1;
    });

    const frequent = Object.entries(freq)
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, Math.max(0, 22 - found.size))
      .map(([w]) => w);

    frequent.forEach((w) => found.add(w));

    return [...found].slice(0, 24);
  }

  function isPresent(term, resumeLower) {
    const re = new RegExp("\\b" + term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
    return re.test(resumeLower);
  }

  /* ---------------- format checklist ---------------- */

  function buildChecklist(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const wc = wordCount(text);
    const items = [];

    items.push({
      pass: EMAIL_RE.test(text),
      label: EMAIL_RE.test(text)
        ? "Email address detected"
        : "No email address detected — add one near the top"
    });

    items.push({
      pass: PHONE_RE.test(text),
      label: PHONE_RE.test(text)
        ? "Phone number detected"
        : "No phone number detected — add one near the top"
    });

    const bulletish = lines.filter(
      (l) => /^[•▪◦*\-–]/.test(l) || (l.length < 140 && wordCount(l) <= 22)
    ).length;
    items.push({
      pass: bulletish >= 4,
      label: bulletish >= 4
        ? "Uses short, scannable bullet points"
        : "Mostly long paragraphs — ATS parsers and recruiters both prefer short bullets"
    });

    const verbHits = lines.filter((l) => {
      const firstWord = cleanWord((l.replace(/^[•▪◦*\-–]\s*/, "").split(/\s+/)[0] || ""));
      return ACTION_VERBS.includes(firstWord);
    }).length;
    items.push({
      pass: verbHits >= 2,
      label: verbHits >= 2
        ? "Bullets lead with strong action verbs"
        : "Few bullets start with an action verb (e.g. \"Managed\", \"Built\", \"Analyzed\")"
    });

    const hasHeadings = ["experience", "education", "skills"].filter((h) =>
      new RegExp("\\b" + h + "\\b", "i").test(text)
    ).length;
    items.push({
      pass: hasHeadings >= 2,
      label: hasHeadings >= 2
        ? "Standard section headings found (Experience / Education / Skills)"
        : "Missing standard section headings an ATS looks for (Experience, Education, Skills)"
    });

    items.push({
      pass: wc >= 200 && wc <= 1100,
      label: wc >= 200 && wc <= 1100
        ? `Length looks reasonable (${wc} words)`
        : wc < 200
        ? `Resume is quite short (${wc} words) — there may not be enough for the parser to match against`
        : `Resume is quite long (${wc} words) — consider trimming to the most relevant points`
    });

    return items;
  }

  /* ---------------- scanning animation ---------------- */

  function buildScanLines() {
    scanLines.innerHTML = "";
    const widths = [92, 70, 84, 60, 95, 55, 78, 88, 65, 90, 50, 80];
    widths.forEach((w) => {
      const span = document.createElement("span");
      span.style.width = w + "%";
      scanLines.appendChild(span);
    });
  }

  /* ---------------- rendering ---------------- */

  function renderTags(container, terms, emptyText) {
    container.innerHTML = "";
    if (!terms.length) {
      const p = document.createElement("p");
      p.className = "kw-empty";
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }
    terms.forEach((t) => {
      const span = document.createElement("span");
      span.className = "tag";
      span.textContent = t;
      container.appendChild(span);
    });
  }

  function renderChecklist(items) {
    checklist.innerHTML = "";
    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = item.pass ? "pass" : "warn";
      const mark = document.createElement("span");
      mark.className = "mark";
      mark.textContent = item.pass ? "✓" : "!";
      const label = document.createElement("span");
      label.textContent = item.label;
      li.appendChild(mark);
      li.appendChild(label);
      checklist.appendChild(li);
    });
  }

  function setVerdict(pct) {
    verdictStamp.classList.remove("is-strong", "is-partial", "is-weak");
    // restart the stamp-in animation each run
    verdictStamp.style.animation = "none";
    void verdictStamp.offsetWidth;
    verdictStamp.style.animation = "";

    if (pct >= 75) {
      verdictStamp.classList.add("is-strong");
      verdictText.textContent = "Strong Match";
      verdictSub.textContent = "Your resume covers most of what this posting is scanning for.";
    } else if (pct >= 45) {
      verdictStamp.classList.add("is-partial");
      verdictText.textContent = "Partial Match";
      verdictSub.textContent = "A decent overlap, but a few of the posting's keywords are missing below.";
    } else {
      verdictStamp.classList.add("is-weak");
      verdictText.textContent = "Needs Work";
      verdictSub.textContent = "Most of the posting's keywords aren't showing up in your resume yet.";
    }
  }

  /* ---------------- main flow ---------------- */

  function showError(msg) {
    errorMsg.textContent = msg;
    errorMsg.hidden = false;
  }
  function hideError() {
    errorMsg.hidden = true;
  }

  async function runAnalysis() {
    const rText = resumeText.value.trim();
    const jText = jobText.value.trim();

    if (!rText || !jText) {
      showError("Add text to both the resume and the job posting first.");
      return;
    }
    hideError();

    results.hidden = true;
    scanStage.hidden = false;
    buildScanLines();
    scanStage.scrollIntoView({ behavior: "smooth", block: "center" });

    // small delay so the scan animation actually reads as "doing work"
    await new Promise((res) => setTimeout(res, 1100));

    const keywords = extractKeywords(jText);
    const resumeLower = rText.toLowerCase();
    const found = keywords.filter((k) => isPresent(k, resumeLower));
    const missing = keywords.filter((k) => !found.includes(k));
    const pct = keywords.length ? Math.round((found.length / keywords.length) * 100) : 0;

    scanStage.hidden = true;
    results.hidden = false;

    const offset = GAUGE_CIRCUMFERENCE * (1 - pct / 100);
    gaugeFill.style.stroke =
      pct >= 75 ? "var(--good)" : pct >= 45 ? "var(--highlight)" : "var(--redpen)";
    requestAnimationFrame(() => {
      gaugeFill.style.strokeDashoffset = offset;
    });
    scorePct.textContent = pct + "%";

    setVerdict(pct);

    renderTags(foundTags, found, "No overlap found yet.");
    renderTags(missingTags, missing, "Nothing missing — great coverage.");
    foundCount.textContent = String(found.length);
    missingCount.textContent = String(missing.length);

    renderChecklist(buildChecklist(rText));

    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  analyzeBtn.addEventListener("click", runAnalysis);

  refreshCounts();
})();
