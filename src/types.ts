export interface GuidelineFormatting {
  font: string; // e.g., "Times New Roman" or "not_specified"
  size: string; // e.g., "12pt" or "not_specified"
  lineSpacing: string; // e.g., "double" or "not_specified"
  margins: string; // e.g., "1 inch" or "not_specified"
  pageSize: string; // e.g., "letter" or "not_specified"
  alignment: string; // e.g., "justified" or "not_specified"
}

export interface GuidelineStructure {
  requiredSections: string[]; // e.g., ["Introduction", "Methods", "Results", "Discussion"]
  sectionOrder: string[]; // e.g., ["Introduction", "Methods", "Results", "Discussion"]
  headingRules: string; // description or "not_specified"
}

export interface GuidelineLimits {
  totalWordCount: string; // e.g., "5000" or "not_specified"
  abstractWordCount: string; // e.g., "250" or "not_specified"
  figureCount: string; // e.g., "5" or "not_specified"
  tableCount: string; // e.g., "not_specified"
}

export interface GuidelineDeclarations {
  ethicsApproval: boolean | "not_specified";
  funding: boolean | "not_specified";
  conflictOfInterest: boolean | "not_specified";
  dataAvailability: boolean | "not_specified";
  authorContributions: boolean | "not_specified";
}

export interface JournalGuidelines {
  journalName: string;
  formatting: GuidelineFormatting;
  structure: GuidelineStructure;
  limits: GuidelineLimits;
  citationStyle: string; // e.g., "APA", "Vancouver", "not_specified"
  declarations: GuidelineDeclarations;
  figureTableRules: string; // description or "not_specified"
  anonymizationRequired: boolean | "not_specified";
}

export interface ManuscriptSection {
  name: string;
  wordCount: number;
  text: string; // preview or full text
}

export interface ManuscriptFormatting {
  fontFamily: string;
  fontSize: string;
  lineSpacing: string;
  margins: {
    top: string;
    bottom: string;
    left: string;
    right: string;
  };
  alignment: string;
}

export interface ManuscriptMetadata {
  title: string;
  authors: string[];
  affiliations: string[];
  sections: ManuscriptSection[];
  totalWordCount: number;
  formatting: ManuscriptFormatting;
  citationStyleDetected: string;
  referenceCount: number;
  referenceFormat: string;
  figuresCount: number;
  tablesCount: number;
  declarationsPresent: {
    ethicsApproval: boolean;
    funding: boolean;
    conflictOfInterest: boolean;
    dataAvailability: boolean;
    authorContributions: boolean;
  };
}

export type ComplianceStatus = "pass" | "auto_fixed" | "suggested" | "action_needed";

export interface ComplianceItem {
  id: string;
  category: "Formatting" | "Structure" | "Citations" | "Length" | "Declarations" | "Figures/Tables" | "Blinding";
  title: string;
  description: string;
  status: ComplianceStatus;
  tier: 1 | 2 | 3;
  guidelineValue: string;
  manuscriptValue: string;
  explanation: string;
  suggestedFix?: string;
  // details for applying the fix
  fixType?: string;
}

export interface Tier2Suggestion {
  id: string;
  category: string;
  title: string;
  description: string;
  diffBefore: string;
  diffAfter: string;
  status: "pending" | "approved" | "rejected";
  fixAction: {
    type: "reorder_sections" | "relabel_heading" | "anonymize_text" | "restructure_references";
    params: any;
  };
}

export interface Tier3ActionItem {
  id: string;
  category: string;
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  currentValue: string;
  requiredValue: string;
  location: string;
  guidance: string;
}

export interface ComplianceReport {
  timestamp: string;
  guidelinesDocName: string;
  manuscriptDocName: string;
  overallScore: number;
  categoryScores: {
    Formatting: number;
    Structure: number;
    Citations: number;
    Length: number;
    Declarations: number;
    "Figures/Tables": number;
    Blinding: number;
  };
  items: ComplianceItem[];
  tier2Suggestions: Tier2Suggestion[];
  tier3Actions: Tier3ActionItem[];
}
