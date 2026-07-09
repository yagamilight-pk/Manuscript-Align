import React, { useState, useEffect } from "react";
import { BookOpen, Layers, CheckCircle2, ShieldAlert, Sparkles, FileText, ArrowRight, Activity, Award, Download } from "lucide-react";
import UploadStage from "./components/UploadStage";
import ReportDashboard from "./components/ReportDashboard";
import GuidelineLibrary from "./components/GuidelineLibrary";
import { parseDocxFormatting, applyCorrectionsToDocx } from "./utils/docxParser";
import { JournalGuidelines, ComplianceReport } from "./types";

export default function App() {
  const [currentStep, setCurrentStep] = useState<"upload" | "analyzing" | "dashboard">("upload");
  const [analyzingStageText, setAnalyzingStageText] = useState("");

  // Extracted Guidelines State
  const [guidelines, setGuidelines] = useState<JournalGuidelines | null>(null);
  const [guidelinesDocName, setGuidelinesDocName] = useState("");

  // Uploaded Manuscript State
  const [manuscriptFile, setManuscriptFile] = useState<File | null>(null);
  const [manuscriptText, setManuscriptText] = useState("");
  const [manuscriptName, setManuscriptName] = useState("");
  const [manuscriptFormatting, setManuscriptFormatting] = useState<any>(null);

  // Compliance Report Output State
  const [report, setReport] = useState<ComplianceReport | null>(null);

  // Profiles saving state
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  // Selected saved profile state
  const [activeJournalName, setActiveJournalName] = useState<string>("");

  // Auto trigger analysis if both guideline and manuscript are uploaded
  useEffect(() => {
    if (guidelines && manuscriptFile && manuscriptText && currentStep === "upload") {
      runComplianceAnalysis();
    }
  }, [guidelines, manuscriptFile, manuscriptText]);

  // Guidelines Extracted callback
  const handleGuidelinesExtracted = (extracted: JournalGuidelines, docNames: string) => {
    setGuidelines(extracted);
    setGuidelinesDocName(docNames);
    setActiveJournalName(extracted.journalName);
    setProfileSaved(false);
  };

  // Saved Profile Selected callback
  const handleSelectSavedProfile = (profile: JournalGuidelines) => {
    setGuidelines(profile);
    setGuidelinesDocName("Loaded Saved Journal Profile");
    setActiveJournalName(profile.journalName);
    setProfileSaved(true);
  };

  // Manuscript Uploaded callback
  const handleManuscriptUploaded = async (file: File, text: string, name: string) => {
    setManuscriptFile(file);
    setManuscriptText(text);
    setManuscriptName(name);

    if (name.endsWith(".docx")) {
      const formatting = await parseDocxFormatting(file);
      setManuscriptFormatting(formatting);
    } else {
      // PDF or txt formatting default fallback
      setManuscriptFormatting({
        fontFamily: "not_specified",
        fontSize: "not_specified",
        lineSpacing: "not_specified",
        margins: { top: "not_specified", bottom: "not_specified", left: "not_specified", right: "not_specified" },
        alignment: "not_specified",
      });
    }
  };

  // Run the core Compliance Analysis
  const runComplianceAnalysis = async () => {
    if (!guidelines || !manuscriptText) return;

    setCurrentStep("analyzing");
    setAnalyzingStageText("AI Compliance Engine: Comparing guidelines with manuscript elements...");

    try {
      const response = await fetch("/api/analyze-manuscript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guidelines,
          manuscriptText,
          manuscriptFormatting,
          manuscriptFileName: manuscriptName,
          guidelinesDocName,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Compliance comparison analysis failed.");
      }

      setReport(data.report);
      setCurrentStep("dashboard");
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to analyze manuscript. Please check server status or API configurations.");
      setCurrentStep("upload");
    }
  };

  // Local Profile Saving
  const handleSaveProfile = () => {
    if (!guidelines) return;
    setIsSavingProfile(true);

    try {
      const stored = localStorage.getItem("manuscript_align_journal_profiles");
      let profiles: JournalGuidelines[] = [];
      if (stored) {
        profiles = JSON.parse(stored);
      }

      // Check if already exists and update, or push new
      const index = profiles.findIndex((p) => p.journalName === guidelines.journalName);
      if (index > -1) {
        profiles[index] = guidelines;
      } else {
        profiles.push(guidelines);
      }

      localStorage.setItem("manuscript_align_journal_profiles", JSON.stringify(profiles));
      setProfileSaved(true);
    } catch (err) {
      console.error("Failed to save guidelines profile:", err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Tier 2 approvals state modifiers
  const handleAcceptSuggestion = (id: string) => {
    if (!report) return;
    const updatedSuggestions = report.tier2Suggestions.map((s) => {
      if (s.id === id) {
        return { ...s, status: "approved" as const };
      }
      return s;
    });

    setReport({
      ...report,
      tier2Suggestions: updatedSuggestions,
    });
  };

  const handleRejectSuggestion = (id: string) => {
    if (!report) return;
    const updatedSuggestions = report.tier2Suggestions.map((s) => {
      if (s.id === id) {
        return { ...s, status: "rejected" as const };
      }
      return s;
    });

    setReport({
      ...report,
      tier2Suggestions: updatedSuggestions,
    });
  };

  const handleAcceptAllSuggestions = () => {
    if (!report) return;
    const updatedSuggestions = report.tier2Suggestions.map((s) => {
      if (s.status === "pending") {
        return { ...s, status: "approved" as const };
      }
      return s;
    });

    setReport({
      ...report,
      tier2Suggestions: updatedSuggestions,
    });
  };

  // Perform client-side XML modification & prompt browser download of the corrected DOCX
  const handleDownloadCorrected = async () => {
    if (!report || !manuscriptFile) return;

    // Capture approved suggestions list
    const approvedIds = report.tier2Suggestions
      .filter((s) => s.status === "approved")
      .map((s) => s.id);

    // Identify detected authors for blinding/anonymization if required
    let authorNames: string[] = [];
    const blindingSugg = report.tier2Suggestions.find(
      (s) => s.fixAction.type === "anonymize_text" && s.status === "approved"
    );
    if (blindingSugg) {
      // Use author names from guidelines or manuscript metadata if available
      authorNames = [blindingSugg.diffBefore];
    }

    const correctedBlob = await applyCorrectionsToDocx(
      manuscriptFile,
      report,
      approvedIds,
      authorNames
    );

    // Prompt browser file download
    const url = URL.createObjectURL(correctedBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ManuscriptAlign_${manuscriptName}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setGuidelines(null);
    setGuidelinesDocName("");
    setManuscriptFile(null);
    setManuscriptText("");
    setManuscriptName("");
    setManuscriptFormatting(null);
    setReport(null);
    setProfileSaved(false);
    setCurrentStep("upload");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased pb-12">
      {/* Header bar */}
      <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-50 px-4 sm:px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center shadow-sm">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 flex items-center">
            ManuscriptAlign 
            <span className="font-normal text-slate-300 mx-2 hidden sm:inline">|</span> 
            <span className="text-xs sm:text-sm font-medium text-slate-500 hidden sm:inline">Compliance Assistant</span>
          </h1>
        </div>

        {activeJournalName && (
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end text-right">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Target Journal</span>
              <span className="text-xs sm:text-sm font-semibold text-slate-700">{activeJournalName}</span>
            </div>
            <div className="w-px h-8 bg-slate-200 hidden sm:block"></div>
            <div className="hidden sm:block">
              <span className="px-3 py-1 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded text-xs font-semibold">
                Guidelines Active
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Navigation flow tracker */}
      <nav className="h-12 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center shrink-0 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-4 sm:gap-8 w-full justify-center text-xs sm:text-sm">
          <div className={`flex items-center gap-2 ${currentStep !== "upload" ? "text-indigo-600 font-medium" : "text-slate-900 font-bold"}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${currentStep !== "upload" ? "bg-indigo-50 border border-indigo-600 text-indigo-700" : "bg-slate-900 text-white font-bold"}`}>
              1
            </span>
            <span>Guidelines Uploaded</span>
          </div>
          <div className={`h-px w-8 sm:w-12 shrink-0 ${currentStep !== "upload" ? "bg-indigo-200" : "bg-slate-200"}`} />

          <div className={`flex items-center gap-2 ${currentStep === "analyzing" ? "text-slate-900 font-bold" : currentStep === "dashboard" ? "text-indigo-600 font-medium" : "text-slate-400 font-medium"}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${currentStep === "dashboard" ? "bg-indigo-50 border border-indigo-600 text-indigo-700 font-semibold" : currentStep === "analyzing" ? "bg-slate-900 text-white font-bold" : "bg-slate-100 border border-slate-300 text-slate-400"}`}>
              2
            </span>
            <span>Manuscript Analyzed</span>
          </div>
          <div className={`h-px w-8 sm:w-12 shrink-0 ${currentStep === "dashboard" ? "bg-indigo-200" : "bg-slate-200"}`} />

          <div className={`flex items-center gap-2 ${currentStep === "dashboard" ? "text-slate-900 font-bold" : "text-slate-400 font-medium"}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${currentStep === "dashboard" ? "bg-slate-900 text-white font-bold" : "bg-slate-100 border border-slate-300 text-slate-400"}`}>
              3
            </span>
            <span>Dashboard & Review</span>
          </div>
        </div>
      </nav>

      {/* Main Body Stage */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {currentStep === "upload" && (
          <div className="space-y-8 animate-fade-in">
            {/* App Introduction Hero Banner */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="space-y-1.5 max-w-2xl">
                <span className="inline-flex items-center text-[11px] font-bold tracking-wider uppercase bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-3.5 h-3.5 mr-1" /> New Submission Audit
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">Prepare your manuscript for flawless submission.</h2>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Upload your journal's author guidelines alongside your manuscript draft. 
                  ManuscriptAlign checks all formatting guidelines, applies pure cosmetic styles automatically, and outlines structural adjustments without ever changing research content.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 shrink-0 w-full md:w-auto">
                <div className="p-3 bg-slate-50 rounded-xl text-center">
                  <div className="font-bold text-slate-800 text-lg">100%</div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold mt-0.5">Meaning Safe</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl text-center">
                  <div className="font-bold text-indigo-600 text-lg">3 Tiers</div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold mt-0.5">Clear Gaps</div>
                </div>
              </div>
            </div>

            {/* Upload Stage slots */}
            <UploadStage
              onGuidelinesExtracted={handleGuidelinesExtracted}
              onManuscriptUploaded={handleManuscriptUploaded}
              onExtractingStart={(stage) => {
                setCurrentStep("analyzing");
                setAnalyzingStageText(stage);
              }}
              onExtractingEnd={() => {}}
              onSelectSavedProfile={handleSelectSavedProfile}
            />

            {/* Guideline Library slot */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <GuidelineLibrary
                onSelectProfile={handleSelectSavedProfile}
                activeJournalName={activeJournalName}
              />
            </div>
          </div>
        )}

        {currentStep === "analyzing" && (
          <div className="py-24 flex flex-col items-center justify-center space-y-4 animate-pulse">
            <div className="relative">
              <Activity className="w-12 h-12 text-indigo-600 animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-indigo-400" />
              </div>
            </div>
            <div className="text-center space-y-1.5 max-w-sm">
              <h3 className="font-bold text-slate-800 text-base">Running Compliance Audit</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{analyzingStageText}</p>
            </div>
          </div>
        )}

        {currentStep === "dashboard" && report && (
          <div className="space-y-6 animate-fade-in">
            {/* Header reset button */}
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Compliance & Submission-Readiness Audit</h2>
                <p className="text-xs text-slate-500 mt-0.5">Detailed diagnostics for {report.manuscriptDocName}</p>
              </div>
              <button
                id="reset-audit-btn"
                onClick={handleReset}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              >
                Start Over
              </button>
            </div>

            {/* Fully Compliant ready to submit splash screen if score is 100% and no action required */}
            {report.overallScore === 100 && report.tier3Actions.length === 0 && (
              <div id="ready-to-submit-splash" className="p-8 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-4 animate-fade-in">
                <Award className="w-16 h-16 text-emerald-500 mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="text-xl font-bold text-emerald-950">Your manuscript is 100% submission ready!</h3>
                  <p className="text-sm text-emerald-700 max-w-lg mx-auto">
                    Excellent job! Your manuscript meets all formatted author instructions, structural rules, declarations, and citation guidelines perfectly.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    onClick={handleDownloadCorrected}
                    className="px-5 py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl hover:bg-emerald-500 transition shadow-sm inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download Submission Manuscript
                  </button>
                </div>
              </div>
            )}

            {/* Report Dashboard Main */}
            <ReportDashboard
              report={report}
              manuscriptText={manuscriptText}
              onAcceptSuggestion={handleAcceptSuggestion}
              onRejectSuggestion={handleRejectSuggestion}
              onAcceptAllSuggestions={handleAcceptAllSuggestions}
              onDownloadCorrected={handleDownloadCorrected}
              onRecheck={runComplianceAnalysis}
              onSaveProfile={handleSaveProfile}
              isSavingProfile={isSavingProfile}
              profileSaved={profileSaved}
            />
          </div>
        )}
      </main>
    </div>
  );
}
