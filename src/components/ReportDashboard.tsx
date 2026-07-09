import React, { useState } from "react";
import {
  CheckCircle2,
  Wrench,
  HelpCircle,
  AlertTriangle,
  Download,
  RotateCcw,
  BookOpen,
  ArrowRight,
  Info,
  Calendar,
  Sparkles,
  ChevronDown,
  ChevronUp,
  FileText
} from "lucide-react";
import { ComplianceReport, ComplianceItem, Tier2Suggestion, Tier3ActionItem } from "../types";

interface ReportDashboardProps {
  report: ComplianceReport;
  onAcceptSuggestion: (id: string) => void;
  onRejectSuggestion: (id: string) => void;
  onAcceptAllSuggestions: () => void;
  onDownloadCorrected: () => void;
  onRecheck: () => void;
  onSaveProfile: () => void;
  isSavingProfile: boolean;
  profileSaved: boolean;
}

export default function ReportDashboard({
  report,
  onAcceptSuggestion,
  onRejectSuggestion,
  onAcceptAllSuggestions,
  onDownloadCorrected,
  onRecheck,
  onSaveProfile,
  isSavingProfile,
  profileSaved,
}: ReportDashboardProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [qaQuery, setQaQuery] = useState("");
  const [qaAnswer, setQaAnswer] = useState("");
  const [isAskingQa, setIsAskingQa] = useState(false);
  const [qaError, setQaError] = useState("");

  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const categories = ["All", "Formatting", "Structure", "Citations", "Length", "Declarations", "Figures/Tables", "Blinding"];

  // Filter checklist items based on category selection
  const filteredItems = selectedCategory === "All"
    ? report.items
    : report.items.filter((item) => item.category === selectedCategory);

  // Stats
  const totalItems = report.items.length;
  const passedItems = report.items.filter((i) => i.status === "pass").length;
  const autoFixedItems = report.items.filter((i) => i.status === "auto_fixed").length;
  const suggestedItems = report.items.filter((i) => i.status === "suggested").length;
  const actionItems = report.items.filter((i) => i.status === "action_needed").length;

  const handleAskQuestion = async () => {
    if (!qaQuery.trim()) return;
    setIsAskingQa(true);
    setQaError("");
    setQaAnswer("");

    try {
      const response = await fetch("/api/ask-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: qaQuery,
          guidelines: report.items, // guidelines details are in checklist items
          reportContext: {
            tier2Suggestions: report.tier2Suggestions,
            tier3Actions: report.tier3Actions,
            overallScore: report.overallScore
          }
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to retrieve Q&A guidance");
      }

      setQaAnswer(data.answer);
    } catch (err: any) {
      console.error(err);
      setQaError(err.message || "An error occurred while communicating with the advisory AI.");
    } finally {
      setIsAskingQa(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pass":
        return (
          <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 mr-1" /> Pass
          </span>
        );
      case "auto_fixed":
        return (
          <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            <Wrench className="w-3 h-3 mr-1" /> Auto-Fixed
          </span>
        );
      case "suggested":
        return (
          <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
            <HelpCircle className="w-3 h-3 mr-1" /> Suggestion Pending
          </span>
        );
      case "action_needed":
        return (
          <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
            <AlertTriangle className="w-3 h-3 mr-1" /> Action Needed
          </span>
        );
      default:
        return null;
    }
  };

  // Score Color helper
  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-emerald-600 bg-emerald-50 border-emerald-100";
    if (score >= 70) return "text-amber-600 bg-amber-50 border-amber-100";
    return "text-red-600 bg-red-50 border-red-100";
  };

  const getScoreProgressBarColor = (score: number) => {
    if (score >= 90) return "bg-emerald-500";
    if (score >= 70) return "bg-amber-500";
    return "bg-red-500";
  };

  return (
    <div id="report-dashboard" className="space-y-6">
      {/* Primary Actions panel */}
      <div id="primary-actions" className="flex flex-col sm:flex-row justify-between items-center bg-slate-950 text-white p-5 rounded-2xl gap-4 shadow-md border border-slate-800">
        <div className="text-center sm:text-left">
          <h4 className="font-bold text-sm tracking-wide text-white">Download Corrected Manuscript</h4>
          <p className="text-slate-400 text-xs mt-0.5">
            {report.manuscriptDocName.endsWith(".pdf")
              ? "PDF manuscripts do not support direct style editing. Re-upload as DOCX for automatic formatting."
              : "Reflects all auto-applied styling plus approved suggestions below."}
          </p>
        </div>
        <div className="flex gap-2.5 shrink-0 w-full sm:w-auto justify-center sm:justify-end">
          <button
            id="recheck-btn"
            onClick={onRecheck}
            className="px-4 py-2 bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Recheck
          </button>
          <button
            id="download-corrected-btn"
            onClick={onDownloadCorrected}
            disabled={report.manuscriptDocName.endsWith(".pdf")}
            className="px-5 py-2.5 bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-indigo-950"
          >
            <Download className="w-4 h-4" /> Download Corrected (.docx)
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Main Column */}
        <div className="flex-1 space-y-6 w-full min-w-0">
          {/* Tier 2: Inline Diff Suggestions Review (Approval Board) */}
          {report.tier2Suggestions.length > 0 && (
            <div id="tier2-approval-board" className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Tier 2 Suggested Adjustments</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Requires your explicit approval before application in export draft.</p>
                </div>
                <button
                  id="approve-all-suggestions"
                  onClick={onAcceptAllSuggestions}
                  className="px-3.5 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-xs font-semibold rounded-xl transition"
                >
                  Accept All Suggestions
                </button>
              </div>

              <div className="space-y-4">
                {report.tier2Suggestions.map((suggestion) => (
                  <div
                    key={suggestion.id}
                    id={`suggestion-card-${suggestion.id}`}
                    className={`border rounded-xl overflow-hidden transition ${
                      suggestion.status === "approved"
                        ? "border-emerald-200 bg-emerald-50/20"
                        : suggestion.status === "rejected"
                        ? "border-slate-200 opacity-60 bg-slate-50"
                        : "border-slate-200"
                    }`}
                  >
                    {/* Header */}
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex justify-between items-center flex-wrap gap-2">
                      <div>
                        <span className="text-[10px] font-bold tracking-wider uppercase bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-md mr-2">
                          {suggestion.category}
                        </span>
                        <span className="font-semibold text-slate-800 text-sm">{suggestion.title}</span>
                      </div>

                      {/* Accept/Reject Buttons */}
                      <div className="flex gap-2">
                        {suggestion.status === "pending" ? (
                          <>
                            <button
                              id={`reject-suggestion-${suggestion.id}`}
                              onClick={() => onRejectSuggestion(suggestion.id)}
                              className="px-2.5 py-1 text-xs border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-md transition"
                            >
                              Reject
                            </button>
                            <button
                              id={`approve-suggestion-${suggestion.id}`}
                              onClick={() => onAcceptSuggestion(suggestion.id)}
                              className="px-3 py-1 text-xs bg-emerald-600 text-white hover:bg-emerald-700 rounded-md transition font-medium"
                            >
                              Approve
                            </button>
                          </>
                        ) : (
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            suggestion.status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                          }`}>
                            {suggestion.status === "approved" ? "Approved" : "Rejected"}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Diff Comparison Board */}
                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                      {/* Before */}
                      <div className="space-y-1">
                        <span className="font-bold text-slate-400 block mb-1">ORIGINAL:</span>
                        <div className="p-3 bg-red-50 text-red-800 rounded-lg border border-red-100 line-through whitespace-pre-wrap">
                          {suggestion.diffBefore || "[Empty section or missing element]"}
                        </div>
                      </div>

                      {/* After */}
                      <div className="space-y-1">
                        <span className="font-bold text-slate-400 block mb-1">PROPOSED:</span>
                        <div className="p-3 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-100 whitespace-pre-wrap">
                          {suggestion.diffAfter}
                        </div>
                      </div>
                    </div>
                    <div className="px-4 pb-3.5 text-xs text-slate-500 italic flex gap-1 items-start">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{suggestion.description}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Compliance Detailed Checklist */}
          <div id="compliance-checklist" className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="font-bold text-slate-800 text-base">Guidelines Compliance Audit Checklist</h3>
                <p className="text-xs text-slate-400 mt-0.5">Filter guidelines by requirement category to check details.</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[10px] inline-flex items-center gap-1 bg-green-50 text-green-700 px-2 py-0.5 rounded-full border border-green-200 font-medium">Pass</span>
                <span className="text-[10px] inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200 font-medium">Auto-Fixed</span>
                <span className="text-[10px] inline-flex items-center gap-1 bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200 font-medium font-semibold">Suggested</span>
                <span className="text-[10px] inline-flex items-center gap-1 bg-red-50 text-red-700 px-2 py-0.5 rounded-full border border-red-200 font-medium font-bold">Action Required</span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Tab filters */}
              <div id="checklist-tabs" className="flex flex-wrap gap-1 border-b border-slate-100 pb-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    id={`tab-${cat.replace(/\s+/g, "-")}`}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs rounded-lg transition font-medium cursor-pointer ${
                      selectedCategory === cat
                        ? "bg-slate-900 text-white font-bold shadow-sm"
                        : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Checklist details list */}
              <div className="space-y-2">
                {filteredItems.map((item) => {
                  const isExpanded = expandedItem === item.id;
                  return (
                    <div
                      key={item.id}
                      id={`checklist-row-${item.id}`}
                      className="border border-slate-100 rounded-xl hover:bg-slate-50/50 transition duration-150 overflow-hidden"
                    >
                      <div
                        onClick={() => setExpandedItem(isExpanded ? null : item.id)}
                        className="p-3 flex items-center justify-between cursor-pointer gap-4 flex-wrap"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {getStatusBadge(item.status)}
                          <div className="truncate pr-4">
                            <h4 className="font-semibold text-slate-700 text-xs truncate">{item.title}</h4>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase bg-slate-100 px-1.5 py-0.5 rounded-md shrink-0">
                            Tier {item.tier}
                          </span>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-1 bg-slate-50/50 border-t border-slate-100 text-xs text-slate-600 space-y-3 animate-fade-in">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <span className="font-bold text-slate-400 uppercase tracking-wide block mb-1">Guideline Requirement</span>
                              <div className="p-2.5 bg-white border border-slate-200 rounded-lg font-medium text-slate-700">
                                {item.guidelineValue === "not_specified" ? "Not specified in rules document" : item.guidelineValue}
                              </div>
                            </div>
                            <div>
                              <span className="font-bold text-slate-400 uppercase tracking-wide block mb-1">Detected Manuscript Value</span>
                              <div className="p-2.5 bg-white border border-slate-200 rounded-lg font-medium text-slate-700">
                                {item.manuscriptValue}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="font-bold text-slate-400 uppercase tracking-wide block">Auditor's Explanation</span>
                            <p className="leading-relaxed text-slate-600 bg-white p-2.5 border border-slate-200 rounded-lg">
                              {item.explanation}
                            </p>
                          </div>

                          {item.suggestedFix && (
                            <div className="p-2.5 bg-indigo-50/50 border border-indigo-100 rounded-lg text-indigo-950 flex items-start gap-2">
                              <Wrench className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                              <div>
                                <strong className="font-bold text-indigo-900 block text-[11px] uppercase tracking-wide mb-0.5">Proposed Modification</strong>
                                {item.suggestedFix}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Advisory Q&A panel */}
          <div id="advisory-qa-panel" className="p-5 bg-gradient-to-br from-indigo-500 to-indigo-600 text-white rounded-2xl shadow-md space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 shrink-0 text-white" />
              <div>
                <h3 className="font-bold text-base">Advisory AI Q&A Panel</h3>
                <p className="text-indigo-100 text-xs">Ask specific questions about any formatting requirement, discrepancy explanation, or review policy.</p>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                id="qa-input-field"
                type="text"
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                placeholder="e.g. Why is my citation style flagged? or How do I formulate the declarations section?"
                className="flex-1 px-3.5 py-2.5 bg-white/10 placeholder-indigo-200/70 border border-white/20 focus:border-white focus:ring-1 focus:ring-white rounded-xl text-xs outline-none focus:outline-none"
                onKeyDown={(e) => e.key === "Enter" && handleAskQuestion()}
              />
              <button
                id="ask-qa-btn"
                onClick={handleAskQuestion}
                disabled={isAskingQa}
                className="px-4 py-2 bg-white text-indigo-600 hover:bg-slate-100 disabled:opacity-50 text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
              >
                {isAskingQa ? "Thinking..." : "Submit Question"}
              </button>
            </div>

            {qaError && (
              <div id="qa-error" className="p-3 bg-red-500/20 text-white border border-red-500/30 text-xs rounded-xl">
                {qaError}
              </div>
            )}

            {qaAnswer && (
              <div id="qa-response-area" className="p-4 bg-white text-slate-800 rounded-xl border border-indigo-100 shadow-inner text-xs leading-relaxed space-y-2 animate-fade-in">
                <h4 className="font-bold text-indigo-950 flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" /> Advisory Guidance
                </h4>
                <p className="whitespace-pre-wrap">{qaAnswer}</p>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar Column */}
        <aside className="w-full lg:w-80 shrink-0 space-y-6">
          {/* Compliance Meter */}
          <div id="compliance-meter" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col items-center shrink-0">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Compliance Score</span>
            <div className="relative flex items-center justify-center mt-4 mb-2">
              <svg className="w-32 h-32 transform -rotate-90">
                <circle cx="64" cy="64" r="58" stroke="#f1f5f9" strokeWidth="8" fill="transparent" />
                <circle
                  cx="64"
                  cy="64"
                  r="58"
                  stroke={report.overallScore >= 90 ? "#10b981" : report.overallScore >= 70 ? "#6366f1" : "#ef4444"}
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray="364.42"
                  strokeDashoffset={364.42 * (1 - report.overallScore / 100)}
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <span className="absolute text-3xl font-black text-slate-800">{report.overallScore}%</span>
            </div>
            <span className="text-xs font-bold text-slate-500 mt-2">
              {report.overallScore >= 90 ? "Excellent Alignment" : report.overallScore >= 70 ? "Moderate Alignment" : "Needs Attention"}
            </span>

            {/* Micro statistics */}
            <div className="grid grid-cols-4 gap-1 pt-4 mt-4 text-center text-[10px] border-t border-slate-100 w-full font-sans">
              <div>
                <div className="font-bold text-slate-700">{passedItems}</div>
                <div className="text-slate-400 font-semibold">Pass</div>
              </div>
              <div>
                <div className="font-bold text-blue-600">{autoFixedItems}</div>
                <div className="text-slate-400 font-semibold">Fixed</div>
              </div>
              <div>
                <div className="font-bold text-amber-600">{suggestedItems}</div>
                <div className="text-slate-400 font-semibold">Staged</div>
              </div>
              <div>
                <div className="font-bold text-red-600">{actionItems}</div>
                <div className="text-slate-400 font-semibold">Action</div>
              </div>
            </div>
          </div>

          {/* Category Breakdown list */}
          <div id="category-breakdown" className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">Scores by Area</h4>
            <div className="space-y-2.5 max-h-[160px] overflow-y-auto pr-1">
              {Object.entries(report.categoryScores).map(([category, score]) => (
                <div key={category} className="flex justify-between items-center text-xs">
                  <span className="text-slate-600 font-medium truncate max-w-[120px]">{category}</span>
                  <div className="flex items-center gap-2 w-1/2 justify-end">
                    <div className="w-14 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${getScoreProgressBarColor(score)}`}
                        style={{ width: `${score}%` }}
                      />
                    </div>
                    <span className="font-bold text-slate-700 w-8 text-right">{score}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Audit trail & Actions */}
          <div id="audit-trail" className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">Document Audit</h4>
              <div className="space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-1.5 truncate">
                  <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="font-medium text-slate-400">Rules:</span>
                  <span className="truncate font-semibold text-slate-700" title={report.guidelinesDocName}>{report.guidelinesDocName}</span>
                </div>
                <div className="flex items-center gap-1.5 truncate">
                  <FileText className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="font-medium text-slate-400">Manuscript:</span>
                  <span className="truncate font-semibold text-slate-700" title={report.manuscriptDocName}>{report.manuscriptDocName}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="font-medium text-slate-400">Time:</span>
                  <span className="font-mono text-[11px] text-slate-500">{new Date(report.timestamp).toLocaleDateString()}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <button
                id="save-profile-btn"
                onClick={onSaveProfile}
                disabled={isSavingProfile || profileSaved}
                className={`w-full py-1.5 px-3 text-xs font-semibold rounded-lg border transition-all flex items-center justify-center gap-1.5 ${
                  profileSaved
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {profileSaved ? "Guidelines Saved" : "Save Journal Profile"}
              </button>
            </div>
          </div>

          {/* Tier 3: Critical Tasks Checklist */}
          {report.tier3Actions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col overflow-hidden">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Tier 3 Critical Tasks</h3>
              <div className="overflow-y-auto max-h-[300px] flex flex-col gap-3 pr-1">
                {report.tier3Actions.map((action) => (
                  <div key={action.id} className="p-3 bg-red-50/70 border-l-4 border-red-500 rounded-r text-xs">
                    <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider">{action.category}</span>
                    <h5 className="font-bold text-slate-800 mt-0.5">{action.title}</h5>
                    <p className="text-slate-600 mt-1 leading-relaxed text-[11px]">{action.description}</p>
                    <div className="mt-1 text-[10px] text-slate-400 italic">Location: {action.location}</div>
                  </div>
                ))}
              </div>
              <a href="#advisory-qa-panel" className="mt-3 w-full py-2 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl text-center text-xs font-semibold hover:bg-slate-100 transition block">
                Ask AI Advisor about these
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
