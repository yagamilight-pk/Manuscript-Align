import React, { useState, useRef } from "react";
import { FileUp, FileText, CheckCircle, Info, ArrowLeftRight, HelpCircle, Save, BookOpen } from "lucide-react";
import { JournalGuidelines } from "../types";

interface UploadStageProps {
  onGuidelinesExtracted: (guidelines: JournalGuidelines, docNames: string) => void;
  onManuscriptUploaded: (file: File, text: string, name: string) => void;
  onExtractingStart: (stage: string) => void;
  onExtractingEnd: () => void;
  onSelectSavedProfile: (guidelines: JournalGuidelines) => void;
}

export default function UploadStage({
  onGuidelinesExtracted,
  onManuscriptUploaded,
  onExtractingStart,
  onExtractingEnd,
  onSelectSavedProfile,
}: UploadStageProps) {
  // Guidelines upload state
  const [guidelinesFiles, setGuidelinesFiles] = useState<{ name: string; type: string; content: string }[]>([]);
  const [pastedGuidelines, setPastedGuidelines] = useState("");
  const [showPasteArea, setShowPasteArea] = useState(false);
  const [guidelinesDocNames, setGuidelinesDocNames] = useState<string[]>([]);

  // Manuscript upload state
  const [manuscriptFile, setManuscriptFile] = useState<File | null>(null);
  const [manuscriptName, setManuscriptName] = useState("");

  // Error and warnings (e.g. swapped order detection)
  const [swappedWarning, setSwappedWarning] = useState<{
    show: boolean;
    detectedType: "guidelines_in_manuscript" | "manuscript_in_guidelines" | "both_swapped";
    guidelineFile?: File;
    manuscriptFile?: File;
  } | null>(null);

  const [generalError, setGeneralError] = useState("");

  const guidelinesInputRef = useRef<HTMLInputElement>(null);
  const manuscriptInputRef = useRef<HTMLInputElement>(null);

  // File Upload Handlers with Base64 Conversion
  const handleGuidelinesFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    setGeneralError("");
    const filesArray = Array.from(e.target.files) as File[];
    await processGuidelinesFiles(filesArray);
  };

  const processGuidelinesFiles = async (filesArray: File[]) => {
    const loadedFiles: { name: string; type: string; content: string }[] = [];
    const names: string[] = [];

    // Swapped order detection check for Guidelines slot
    const possibleManuscriptFile = filesArray.find(file => {
      const name = file.name.toLowerCase();
      return name.includes("manuscript") || name.includes("paper") || name.includes("draft") || name.includes("article");
    });

    if (possibleManuscriptFile) {
      // Flag swap detection
      setSwappedWarning({
        show: true,
        detectedType: "manuscript_in_guidelines",
        guidelineFile: possibleManuscriptFile
      });
      return;
    }

    onExtractingStart("Extracting journal guidelines text...");

    try {
      for (const file of filesArray) {
        const fileType = file.name.endsWith(".pdf") ? "pdf" : file.name.endsWith(".docx") ? "docx" : "txt";
        names.push(file.name);

        if (fileType === "pdf" || fileType === "docx") {
          // Convert to base64
          const base64 = await fileToBase64(file);
          loadedFiles.push({ name: file.name, type: fileType, content: base64 });
        } else {
          // Plain text
          const text = await file.text();
          loadedFiles.push({ name: file.name, type: "txt", content: text });
        }
      }

      setGuidelinesFiles((prev) => [...prev, ...loadedFiles]);
      setGuidelinesDocNames((prev) => [...prev, ...names]);

      // Call Express server to extract structured guidelines via Gemini
      const response = await fetch("/api/extract-guidelines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: [...guidelinesFiles, ...loadedFiles] }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to extract guidelines");
      }

      onGuidelinesExtracted(data.guidelines, [...guidelinesDocNames, ...names].join(", "));
    } catch (err: any) {
      console.error(err);
      setGeneralError(err.message || "Could not analyze the journal guidelines. Please verify file sizes or network connection.");
    } finally {
      onExtractingEnd();
    }
  };

  const handleManuscriptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setGeneralError("");
    const file = e.target.files[0];

    // Swapped order detection check for Manuscript slot
    const nameLower = file.name.toLowerCase();
    const isGuidelineInManuscript = nameLower.includes("guideline") || nameLower.includes("instruction") || nameLower.includes("author") || nameLower.includes("checklist");

    if (isGuidelineInManuscript) {
      setSwappedWarning({
        show: true,
        detectedType: "guidelines_in_manuscript",
        manuscriptFile: file
      });
      return;
    }

    await processManuscript(file);
  };

  const processManuscript = async (file: File) => {
    onExtractingStart("Extracting manuscript document...");
    try {
      setManuscriptFile(file);
      setManuscriptName(file.name);

      let text = "";
      if (file.name.endsWith(".docx")) {
        // Parse raw text on the server
        const base64 = await fileToBase64(file);
        const res = await fetch("/api/extract-docx-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ base64 }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        text = data.text;
      } else if (file.name.endsWith(".pdf")) {
        // PDF analysis text is extracted using standard PDF file reader base64 content
        text = "PDF Manuscript - Base64 Ready"; // Gemini handles PDF natively
      } else {
        text = await file.text();
      }

      onManuscriptUploaded(file, text, file.name);
    } catch (err: any) {
      console.error(err);
      setGeneralError(err.message || "Failed to parse manuscript file.");
    } finally {
      onExtractingEnd();
    }
  };

  // Submit Pasted Guidelines Text
  const handlePastedGuidelinesSubmit = async () => {
    if (!pastedGuidelines.trim()) return;
    onExtractingStart("Structuring pasted guidelines...");
    setGeneralError("");

    try {
      const pasteFile = { name: "Pasted Guidelines", type: "txt", content: pastedGuidelines };
      setGuidelinesFiles([pasteFile]);
      setGuidelinesDocNames(["Pasted Text Guidelines"]);

      const response = await fetch("/api/extract-guidelines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: [pasteFile] }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to extract guidelines");
      }

      onGuidelinesExtracted(data.guidelines, "Pasted Text Guidelines");
      setShowPasteArea(false);
    } catch (err: any) {
      console.error(err);
      setGeneralError(err.message || "Could not analyze the pasted text.");
    } finally {
      onExtractingEnd();
    }
  };

  // Helper Base64 converter
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(",")[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Safe swap files routine
  const executeFileSwap = () => {
    if (!swappedWarning) return;
    const { guidelineFile, manuscriptFile } = swappedWarning;

    // Reset warnings
    setSwappedWarning(null);

    // Swap files to correct places
    if (guidelineFile) {
      // User put manuscript in guidelines, swap it to manuscript
      processManuscript(guidelineFile);
    }
    if (manuscriptFile) {
      // User put guidelines in manuscript, swap to guidelines
      processGuidelinesFiles([manuscriptFile]);
    }
  };

  return (
    <div id="upload-stage" className="space-y-6">
      {/* Swap Warning Alert */}
      {swappedWarning?.show && (
        <div id="swap-warning-banner" className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-3 animate-fade-in">
          <div className="flex gap-3">
            <ArrowLeftRight className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-amber-900 text-sm">Potential Mismatch Detected</h4>
              <p className="text-xs text-amber-700 mt-1">
                It looks like guidelines or manuscript files were uploaded in the wrong order. 
                Would you like ManuscriptAlign to swap them automatically?
              </p>
            </div>
          </div>
          <div className="flex gap-2 self-end md:self-auto shrink-0">
            <button
              id="decline-swap"
              onClick={() => {
                const f = swappedWarning.guidelineFile || swappedWarning.manuscriptFile;
                setSwappedWarning(null);
                if (f && swappedWarning.detectedType === "manuscript_in_guidelines") {
                  onExtractingStart("Extracting...");
                  processGuidelinesFiles([f]).finally(() => onExtractingEnd());
                } else if (f && swappedWarning.detectedType === "guidelines_in_manuscript") {
                  onExtractingStart("Extracting...");
                  processManuscript(f).finally(() => onExtractingEnd());
                }
              }}
              className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs rounded-lg hover:bg-amber-100 transition"
            >
              No, Keep
            </button>
            <button
              id="confirm-swap"
              onClick={executeFileSwap}
              className="px-3 py-1.5 bg-amber-600 text-white text-xs rounded-lg hover:bg-amber-700 transition font-medium"
            >
              Yes, Swap Order
            </button>
          </div>
        </div>
      )}

      {/* General Error Alert */}
      {generalError && (
        <div id="general-error-banner" className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl flex gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{generalError}</div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Slot 1: Guidelines Dropzone */}
        <div id="guidelines-slot" className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm relative space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-semibold text-slate-800 text-base">1. Author Guidelines</h3>
              <p className="text-xs text-slate-500 mt-0.5">Upload journal specifications or guidelines</p>
            </div>
            {guidelinesFiles.length > 0 && (
              <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" /> Parsed
              </span>
            )}
          </div>

          {/* Files dropzone */}
          <div
            onClick={() => guidelinesInputRef.current?.click()}
            className="group py-8 px-4 border-2 border-dashed border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 rounded-xl text-center cursor-pointer transition-all duration-200"
          >
            <input
              type="file"
              ref={guidelinesInputRef}
              onChange={handleGuidelinesFileChange}
              multiple
              className="hidden"
              accept=".pdf,.docx,.txt"
            />
            <FileUp className="w-8 h-8 mx-auto text-slate-400 group-hover:text-slate-500 mb-2 transition-colors" />
            <div className="font-medium text-slate-700 text-sm">Select guidelines files</div>
            <p className="text-xs text-slate-400 mt-1">Supports PDF, DOCX, or TXT (Multiple files merged)</p>
          </div>

          {guidelinesDocNames.length > 0 && (
            <div className="p-2.5 bg-slate-50 rounded-lg text-xs text-slate-600 truncate flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold">Source(s):</span> {guidelinesDocNames.join(", ")}
            </div>
          )}

          {/* Pasted text toggle */}
          <div className="pt-2 text-center">
            <button
              id="toggle-pasted-guidelines"
              onClick={() => setShowPasteArea(!showPasteArea)}
              className="text-xs text-slate-500 hover:text-indigo-600 transition underline cursor-pointer"
            >
              {showPasteArea ? "Cancel Pasting text" : "Or paste guidelines text directly"}
            </button>
          </div>

          {showPasteArea && (
            <div className="space-y-2 animate-fade-in pt-1">
              <textarea
                id="guidelines-paste-textarea"
                rows={4}
                value={pastedGuidelines}
                onChange={(e) => setPastedGuidelines(e.target.value)}
                placeholder="Paste the guidelines document raw text here..."
                className="w-full p-2.5 text-xs border border-slate-200 rounded-lg focus:ring-1 focus:ring-slate-300 focus:outline-none"
              />
              <button
                id="submit-pasted-guidelines"
                onClick={handlePastedGuidelinesSubmit}
                className="w-full py-2 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-500 transition font-bold shadow-sm cursor-pointer"
              >
                Analyze Pasted Text
              </button>
            </div>
          )}
        </div>

        {/* Slot 2: Manuscript Dropzone */}
        <div id="manuscript-slot" className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm relative space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-semibold text-slate-800 text-base">2. Your Manuscript</h3>
              <p className="text-xs text-slate-500 mt-0.5">Upload your research article document</p>
            </div>
            {manuscriptFile && (
              <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" /> Loaded
              </span>
            )}
          </div>

          {/* Files dropzone */}
          <div
            onClick={() => manuscriptInputRef.current?.click()}
            className="group py-8 px-4 border-2 border-dashed border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 rounded-xl text-center cursor-pointer transition-all duration-200"
          >
            <input
              type="file"
              ref={manuscriptInputRef}
              onChange={handleManuscriptFileChange}
              className="hidden"
              accept=".docx,.pdf,.txt"
            />
            <FileText className="w-8 h-8 mx-auto text-slate-400 group-hover:text-slate-500 mb-2 transition-colors" />
            <div className="font-medium text-slate-700 text-sm">Select manuscript file</div>
            <p className="text-xs text-slate-400 mt-1">DOCX preferred (enables auto-corrections); PDF accepted for audit only</p>
          </div>

          {manuscriptName && (
            <div className="p-2.5 bg-slate-50 rounded-lg text-xs text-slate-600 truncate flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold">Loaded:</span> {manuscriptName}
            </div>
          )}

          <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-500 flex gap-1.5 items-start">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Hard Rule Compliance:</strong> The assistant will never shorten text, delete wording, or alter scientific findings directly. Length and claims are flagged as action items for your review.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
