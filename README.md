# Candidate File — ATS Resume Analyzer

A client-side resume ↔ job description keyword matcher, in the same spirit as the
Resume Parsing and Analysis System project — paste a resume and a job posting and
get the kind of keyword match an applicant-tracking system runs before a human
ever opens the file.

**Live concept:** paste/upload a resume, paste a job posting, hit **Run Analysis**.
The page extracts likely keywords from the job posting, checks which ones show up
in the resume, and returns a match score, a found/missing keyword breakdown, and a
quick resume-format checklist (email/phone present, bullet points, action verbs,
section headings, length).

Everything runs locally in the browser — there's no backend, no API calls, no
analytics. PDF text extraction uses [pdf.js](https://mozilla.github.io/pdf.js/)
loaded from a CDN; nothing is uploaded anywhere.

## Files

```
index.html    page structure
styles.css    design system (all styling, no inline styles)
app.js        keyword extraction, scoring, and rendering logic
```

No build step, no dependencies to install — it's a static site.

## Run it locally

Just open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy to GitHub Pages

1. Create a new repository on GitHub (e.g. `resume-analyzer`) and push these
   three files to the `main` branch:

   ```bash
   git init
   git add .
   git commit -m "Add resume analyzer"
   git branch -M main
   git remote add origin https://github.com/<your-username>/resume-analyzer.git
   git push -u origin main
   ```

2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Pick **main** and **/ (root)**, then **Save**.
5. After a minute or two, your site will be live at:
   `https://<your-username>.github.io/resume-analyzer/`

## Customizing the keyword dictionary

`app.js` includes a `SKILL_DICTIONARY` array of common resume/job keywords
(MS Office, data handling, CRM tools, programming languages, soft skills, etc.).
Extraction is a two-pass approach: dictionary phrase matches first, then a word-
frequency pass over the job posting to catch role-specific terms not already in
the dictionary. Add or remove terms in that array to tune it for a particular
field.
