import React, { useState, useEffect } from "react";
import { BookOpen, Check, Trash2, Calendar } from "lucide-react";
import { JournalGuidelines } from "../types";

interface GuidelineLibraryProps {
  onSelectProfile: (guidelines: JournalGuidelines) => void;
  activeJournalName?: string;
}

export default function GuidelineLibrary({ onSelectProfile, activeJournalName }: GuidelineLibraryProps) {
  const [profiles, setProfiles] = useState<JournalGuidelines[]>([]);

  useEffect(() => {
    loadProfiles();
  }, [activeJournalName]);

  const loadProfiles = () => {
    try {
      const stored = localStorage.getItem("manuscript_align_journal_profiles");
      if (stored) {
        setProfiles(JSON.parse(stored));
      }
    } catch (err) {
      console.error("Failed to load saved guidelines profiles:", err);
    }
  };

  const handleDeleteProfile = (e: React.MouseEvent, journalName: string) => {
    e.stopPropagation();
    try {
      const stored = localStorage.getItem("manuscript_align_journal_profiles");
      if (stored) {
        const parsed: JournalGuidelines[] = JSON.parse(stored);
        const filtered = parsed.filter((p) => p.journalName !== journalName);
        localStorage.setItem("manuscript_align_journal_profiles", JSON.stringify(filtered));
        setProfiles(filtered);
      }
    } catch (err) {
      console.error("Failed to delete guidelines profile:", err);
    }
  };

  if (profiles.length === 0) {
    return (
      <div id="guideline-library-empty" className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center text-slate-500 text-sm">
        <BookOpen className="w-5 h-5 mx-auto mb-1.5 text-slate-400" />
        No saved journal profiles. Upload guidelines to create one.
      </div>
    );
  }

  return (
    <div id="guideline-library" className="space-y-2">
      <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Saved Journal Profiles</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {profiles.map((profile) => {
          const isActive = profile.journalName === activeJournalName;
          return (
            <div
              key={profile.journalName}
              id={`profile-card-${profile.journalName.replace(/\s+/g, "-")}`}
              onClick={() => onSelectProfile(profile)}
              className={`group relative p-3.5 rounded-xl border text-left cursor-pointer transition-all duration-200 hover:shadow-md ${
                isActive
                  ? "bg-emerald-50/70 border-emerald-300 ring-2 ring-emerald-100"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="truncate pr-6">
                  <div className="font-semibold text-slate-800 text-sm truncate flex items-center gap-1.5">
                    {profile.journalName}
                    {isActive && <span className="inline-flex items-center text-xs text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded-md font-medium"><Check className="w-3.5 h-3.5" /> Selected</span>}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 line-clamp-2">
                    Font: {profile.formatting.font === "not_specified" ? "Not Specified" : profile.formatting.font} • Spacing: {profile.formatting.lineSpacing === "not_specified" ? "Not Specified" : profile.formatting.lineSpacing}
                  </div>
                </div>

                <button
                  id={`delete-profile-${profile.journalName.replace(/\s+/g, "-")}`}
                  type="button"
                  onClick={(e) => handleDeleteProfile(e, profile.journalName)}
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-100 rounded-md"
                  title="Delete Profile"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
