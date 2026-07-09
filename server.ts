import express, { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import mammoth from "mammoth";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Lazy initializer for Google Gen AI to prevent crashes if key is missing during startup
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is missing. Please configure it in your Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Extract Guidelines Endpoint
app.post("/api/extract-guidelines", async (req: Request, res: Response) => {
  try {
    const { files } = req.body;
    if (!files || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: "No guidelines files provided" });
      return;
    }

    const ai = getAiClient();
    const contents: any[] = [];

    // System instruction to emphasize strict, literal extraction
    const systemInstruction = `You are an expert academic compliance assistant. Your task is to extract journal manuscript preparation guidelines from the provided files.
    
CRITICAL: Capture ONLY what is explicitly stated in the guidelines. If a requirement (such as font, size, line spacing, margins, page size, alignment, figure limits, table limits, or required declarations) is not explicitly mentioned, you MUST output "not_specified" or "false" (for declarations).
Never assume typical journal guidelines or infer guidelines from general academic knowledge.

Your response must be a JSON object adhering exactly to the requested schema.`;

    // Process uploaded files
    for (const file of files) {
      if (file.type === "pdf") {
        // PDF files can be processed directly by Gemini's native document understanding
        contents.push({
          inlineData: {
            mimeType: "application/pdf",
            data: file.content, // base64 encoded pdf
          }
        });
      } else if (file.type === "docx") {
        // For DOCX, we decode on server and extract raw text using mammoth
        const docBuffer = Buffer.from(file.content, "base64");
        const extracted = await mammoth.extractRawText({ buffer: docBuffer });
        contents.push({
          text: `Guidelines Extracted from DOCX file [${file.name}]:\n\n${extracted.value}`
        });
      } else {
        // Plain text / pasted content
        contents.push({
          text: `Guidelines Paste/Text [${file.name}]:\n\n${file.content}`
        });
      }
    }

    contents.push({
      text: "Based on the provided guidelines files above, extract all explicit author instructions and structure them into the requested JSON schema."
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            journalName: { type: Type.STRING, description: "The name of the journal if mentioned explicitly, otherwise 'Unknown Journal'" },
            formatting: {
              type: Type.OBJECT,
              properties: {
                font: { type: Type.STRING, description: "Required font family (e.g. Times New Roman, Arial) or 'not_specified'" },
                size: { type: Type.STRING, description: "Required font size (e.g. 12pt, 11pt) or 'not_specified'" },
                lineSpacing: { type: Type.STRING, description: "Required line spacing (e.g. double, 1.5, single) or 'not_specified'" },
                margins: { type: Type.STRING, description: "Required page margins (e.g. 1 inch, 2.5cm) or 'not_specified'" },
                pageSize: { type: Type.STRING, description: "Required page size (e.g. Letter, A4) or 'not_specified'" },
                alignment: { type: Type.STRING, description: "Required paragraph alignment (e.g. justified, left-aligned) or 'not_specified'" }
              },
              required: ["font", "size", "lineSpacing", "margins", "pageSize", "alignment"]
            },
            structure: {
              type: Type.OBJECT,
              properties: {
                requiredSections: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "List of required section/heading names explicitly demanded by guidelines."
                },
                sectionOrder: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Explicit required order of sections. List them in order."
                },
                headingRules: { type: Type.STRING, description: "Formatting rules for headings (e.g. bold, capitalized, numbered) or 'not_specified'" }
              },
              required: ["requiredSections", "sectionOrder", "headingRules"]
            },
            limits: {
              type: Type.OBJECT,
              properties: {
                totalWordCount: { type: Type.STRING, description: "Explicit overall manuscript word count limit (e.g. 5000, 3000-8000) or 'not_specified'" },
                abstractWordCount: { type: Type.STRING, description: "Explicit abstract word count limit (e.g. 250, 150-250) or 'not_specified'" },
                figureCount: { type: Type.STRING, description: "Explicit limit on count of figures or 'not_specified'" },
                tableCount: { type: Type.STRING, description: "Explicit limit on count of tables or 'not_specified'" }
              },
              required: ["totalWordCount", "abstractWordCount", "figureCount", "tableCount"]
            },
            citationStyle: { type: Type.STRING, description: "Required citation/reference style (e.g. APA, Vancouver, Harvard, Chicago, numbered, author-date) or 'not_specified'" },
            declarations: {
              type: Type.OBJECT,
              properties: {
                ethicsApproval: { type: Type.STRING, description: "Is ethics approval explicitly required? 'true', 'false', or 'not_specified'" },
                funding: { type: Type.STRING, description: "Is funding declaration explicitly required? 'true', 'false', or 'not_specified'" },
                conflictOfInterest: { type: Type.STRING, description: "Is Conflict of Interest declaration explicitly required? 'true', 'false', or 'not_specified'" },
                dataAvailability: { type: Type.STRING, description: "Is Data Availability declaration explicitly required? 'true', 'false', or 'not_specified'" },
                authorContributions: { type: Type.STRING, description: "Is Author Contributions declaration explicitly required? 'true', 'false', or 'not_specified'" }
              },
              required: ["ethicsApproval", "funding", "conflictOfInterest", "dataAvailability", "authorContributions"]
            },
            figureTableRules: { type: Type.STRING, description: "Rules for figures/tables placements, captions, files or 'not_specified'" },
            anonymizationRequired: { type: Type.STRING, description: "Is double-blind anonymization explicitly required? 'true', 'false', or 'not_specified'" }
          },
          required: [
            "journalName", "formatting", "structure", "limits", "citationStyle", "declarations", "figureTableRules", "anonymizationRequired"
          ]
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("Empty response from Gemini");
    }

    const guidelinesJson = JSON.parse(resultText);

    // Normalize declaration values to match typescript client types
    const declarations: any = {};
    for (const key of ["ethicsApproval", "funding", "conflictOfInterest", "dataAvailability", "authorContributions"]) {
      const val = guidelinesJson.declarations[key];
      if (val === "true") declarations[key] = true;
      else if (val === "false") declarations[key] = false;
      else declarations[key] = "not_specified";
    }
    guidelinesJson.declarations = declarations;

    const isAnonymizeVal = guidelinesJson.anonymizationRequired;
    if (isAnonymizeVal === "true") guidelinesJson.anonymizationRequired = true;
    else if (isAnonymizeVal === "false") guidelinesJson.anonymizationRequired = false;
    else guidelinesJson.anonymizationRequired = "not_specified";

    res.json({ guidelines: guidelinesJson });
  } catch (err: any) {
    console.error("Error extracting guidelines:", err);
    res.status(500).json({ error: err.message || "Failed to extract guidelines" });
  }
});

// Analyze Manuscript & Generate Compliance Report Endpoint
app.post("/api/analyze-manuscript", async (req: Request, res: Response) => {
  try {
    const { guidelines, manuscriptText, manuscriptFormatting, manuscriptFileName } = req.body;

    if (!guidelines || !manuscriptText) {
      res.status(400).json({ error: "Missing guidelines or manuscript text" });
      return;
    }

    const ai = getAiClient();

    const systemInstruction = `You are an expert academic editor and compliance auditor.
Your job is to compare an uploaded academic manuscript against a journal's specific guidelines, detect all discrepancies, and categorize them into a compliance report.

CRITICAL DIRECTIVES:
1. NEVER suggest, recommend, or perform any content-altering or shortening changes by yourself (such as shortening text to meet word limits, changing research claims, or converting units of results). These MUST be categorized as Tier 3 issues requiring the author's own active editing and scientific judgment.
2. Under no circumstances should you ever rewrite, summarize, or truncate the author's scientific content or data.
3. Every issue detected must be classified into one of these three tiers exactly:
   - **Tier 1 — Auto-applied (Pure formatting)**: Issues that can be fixed with 100% safety and zero content risk (font style, size, page size, line spacing, margins, paragraph alignment, mechanical citation conversions e.g. '(Smith, 2020)' to '[1]', table of contents, page numbers, heading capitalization style).
   - **Tier 2 — Suggested with approval (Structural layout or text-adjacent areas)**: Reordering sections to match the required journal layout, renaming section headers (e.g. 'Methods and Materials' to 'Materials and Methods'), anonymizing author names and affiliations (substituting with '[ANONYMIZED]'), or restructuring the reference list layout. Show a before/after text diff for each item.
   - **Tier 3 — Flagged only (Requires author's judgment)**: Exceeded word limits (overall or abstract), exceeded figure/table count limits, missing declarations (ethics approval, funding, conflicts of interest, etc.), missing required sections, numeric/statistical content, scientific claims, result unit conversions. State exactly what's wrong and provide exact numbers (e.g., 'Current: 4,820 words, Limit: 4,000 words.Discussion is the longest section relative to expectations...'). Never auto-apply.

4. Formulate the compliance scores carefully:
   - Calculate an overall compliance score (percentage, 0-100) based on checked rules.
   - Calculate category compliance scores (Formatting, Structure, Citations, Length, Declarations, Figures/Tables, Blinding) out of 100.
   
Your response MUST be a JSON object matching the requested schema exactly.`;

    const prompt = `Journal Guidelines Rules:
${JSON.stringify(guidelines, null, 2)}

Manuscript File Name: ${manuscriptFileName || "manuscript.docx"}
Manuscript Detected Formatting (Client-Side):
${JSON.stringify(manuscriptFormatting, null, 2)}

Manuscript Text:
${manuscriptText.substring(0, 150000)} // Ensure we fit within comfortable model limits while keeping core text.

Perform the compliance comparison, identify all rules that pass, require auto-formatting (Tier 1), suggested adjustments (Tier 2), or manual actions (Tier 3), and output the comprehensive compliance report JSON object.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER, description: "Overall compliance percentage (0 to 100)" },
            categoryScores: {
              type: Type.OBJECT,
              properties: {
                Formatting: { type: Type.INTEGER },
                Structure: { type: Type.INTEGER },
                Citations: { type: Type.INTEGER },
                Length: { type: Type.INTEGER },
                Declarations: { type: Type.INTEGER },
                "Figures/Tables": { type: Type.INTEGER },
                Blinding: { type: Type.INTEGER }
              },
              required: ["Formatting", "Structure", "Citations", "Length", "Declarations", "Figures/Tables", "Blinding"]
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING, description: "Must be Formatting, Structure, Citations, Length, Declarations, Figures/Tables, or Blinding" },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  status: { type: Type.STRING, description: "Must be pass, auto_fixed, suggested, or action_needed" },
                  tier: { type: Type.INTEGER, description: "1, 2, or 3" },
                  guidelineValue: { type: Type.STRING },
                  manuscriptValue: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  suggestedFix: { type: Type.STRING },
                  fixType: { type: Type.STRING, description: "Optional machine identifier for what format change to execute" }
                },
                required: ["id", "category", "title", "description", "status", "tier", "guidelineValue", "manuscriptValue", "explanation"]
              }
            },
            tier2Suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  diffBefore: { type: Type.STRING, description: "Text or fragment of original text to be changed" },
                  diffAfter: { type: Type.STRING, description: "Text or fragment of proposed changed text" },
                  status: { type: Type.STRING, description: "Must be 'pending'" },
                  fixAction: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, description: "reorder_sections, relabel_heading, anonymize_text, restructure_references" },
                      params: { type: Type.OBJECT, description: "Any parameters needed (e.g., targetName, list of elements)" }
                    },
                    required: ["type"]
                  }
                },
                required: ["id", "category", "title", "description", "diffBefore", "diffAfter", "status", "fixAction"]
              }
            },
            tier3Actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  severity: { type: Type.STRING, description: "high, medium, or low" },
                  currentValue: { type: Type.STRING },
                  requiredValue: { type: Type.STRING },
                  location: { type: Type.STRING, description: "Where in the manuscript this occurs" },
                  guidance: { type: Type.STRING, description: "Helpful pointer on how the author can manually resolve this" }
                },
                required: ["id", "category", "title", "description", "severity", "currentValue", "requiredValue", "location", "guidance"]
              }
            }
          },
          required: ["overallScore", "categoryScores", "items", "tier2Suggestions", "tier3Actions"]
        }
      }
    });

    const reportText = response.text;
    if (!reportText) {
      throw new Error("Empty analysis output from Gemini");
    }

    const report = JSON.parse(reportText);
    report.timestamp = new Date().toISOString();
    report.guidelinesDocName = req.body.guidelinesDocName || "Guidelines Document";
    report.manuscriptDocName = manuscriptFileName || "manuscript.docx";

    res.json({ report });
  } catch (err: any) {
    console.error("Error analyzing manuscript:", err);
    res.status(500).json({ error: err.message || "Failed to analyze manuscript" });
  }
});

// Q&A Advisory Panel Endpoint
app.post("/api/ask-question", async (req: Request, res: Response) => {
  try {
    const { question, guidelines, reportContext, manuscriptSnippet } = req.body;
    if (!question) {
      res.status(400).json({ error: "Missing question" });
      return;
    }

    const ai = getAiClient();

    const systemInstruction = `You are a helpful, authoritative, and friendly academic compliance advisor.
Your goal is to answer the author's question regarding their manuscript's compliance or formatting issues, based ONLY on the provided guidelines context, compliance report context, and snippet of their manuscript.

CRITICAL SAFETY DIRECTIVES:
1. You must only offer read-only advice and explanations.
2. Never perform or trigger direct edits to the manuscript text.
3. Be professional, scannable, and extremely clear. Use markdown tables or lists if helpful.`;

    const prompt = `User's Question:
"${question}"

Journal Guidelines Context:
${JSON.stringify(guidelines, null, 2)}

Compliance Issues Context:
${JSON.stringify(reportContext, null, 2)}

Manuscript Segment/Snippet Context:
${manuscriptSnippet || "Not provided"}

Provide a helpful, precise explanation on why this requirement was flagged, what exactly the guideline demands, and what steps the author should take to resolve it directly.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: { systemInstruction }
    });

    res.json({ answer: response.text });
  } catch (err: any) {
    console.error("Error answering query:", err);
    res.status(500).json({ error: err.message || "Failed to answer question" });
  }
});

// Extract DOCX plain text helper for server-side
app.post("/api/extract-docx-text", async (req: Request, res: Response) => {
  try {
    const { base64 } = req.body;
    if (!base64) {
      res.status(400).json({ error: "No base64 content provided" });
      return;
    }
    const buffer = Buffer.from(base64, "base64");
    const extracted = await mammoth.extractRawText({ buffer });
    res.json({ text: extracted.value });
  } catch (err: any) {
    console.error("Error parsing docx text:", err);
    res.status(500).json({ error: err.message || "Failed to parse DOCX text" });
  }
});

// Vite & Static file handler
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ManuscriptAlign server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
