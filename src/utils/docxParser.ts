import JSZip from "jszip";

export interface DocxMetadata {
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

// Extract formatting details from the DOCX file client-side by unzipping and parsing XML
export async function parseDocxFormatting(file: File): Promise<DocxMetadata> {
  const defaultMeta: DocxMetadata = {
    fontFamily: "Calibri", // default fallback
    fontSize: "11pt",
    lineSpacing: "1.15",
    margins: { top: "1.0 in", bottom: "1.0 in", left: "1.0 in", right: "1.0 in" },
    alignment: "left"
  };

  try {
    const zip = await JSZip.loadAsync(file);
    const documentXmlPath = "word/document.xml";
    const stylesXmlPath = "word/styles.xml";

    if (!zip.files[documentXmlPath]) {
      return defaultMeta;
    }

    const docXmlStr = await zip.files[documentXmlPath].async("text");
    const parser = new DOMParser();
    const docDom = parser.parseFromString(docXmlStr, "application/xml");

    // 1. Margins & Page Size (contained in pgMar element within last sectPr of body)
    const pgMarNode = docDom.getElementsByTagName("w:pgMar")[0];
    if (pgMarNode) {
      const top = pgMarNode.getAttribute("w:top") || "1440";
      const bottom = pgMarNode.getAttribute("w:bottom") || "1440";
      const left = pgMarNode.getAttribute("w:left") || "1440";
      const right = pgMarNode.getAttribute("w:right") || "1440";

      // 1440 twips = 1 inch
      defaultMeta.margins = {
        top: `${(parseInt(top, 10) / 1440).toFixed(2)} in`,
        bottom: `${(parseInt(bottom, 10) / 1440).toFixed(2)} in`,
        left: `${(parseInt(left, 10) / 1440).toFixed(2)} in`,
        right: `${(parseInt(right, 10) / 1440).toFixed(2)} in`
      };
    }

    // 2. Alignment & Fonts inside paragraphs
    const paragraphs = docDom.getElementsByTagName("w:p");
    const fontCounts: Record<string, number> = {};
    const sizeCounts: Record<string, number> = {};
    const alignmentCounts: Record<string, number> = {};
    const spacingCounts: Record<string, number> = {};

    let count = 0;
    for (let i = 0; i < paragraphs.length && count < 100; i++) {
      const p = paragraphs[i];
      count++;

      // Check alignment
      const jcNode = p.getElementsByTagName("w:jc")[0];
      if (jcNode) {
        const align = jcNode.getAttribute("w:val") || "left";
        alignmentCounts[align] = (alignmentCounts[align] || 0) + 1;
      } else {
        alignmentCounts["left"] = (alignmentCounts["left"] || 0) + 1;
      }

      // Check Spacing
      const spacingNode = p.getElementsByTagName("w:spacing")[0];
      if (spacingNode) {
        const line = spacingNode.getAttribute("w:line") || "240";
        let lineVal = "1.0";
        if (line === "240") lineVal = "1.0";
        else if (line === "360") lineVal = "1.5";
        else if (line === "480") lineVal = "2.0";
        else {
          const lNum = parseInt(line, 10);
          lineVal = isNaN(lNum) ? "1.15" : (lNum / 240).toFixed(2);
        }
        spacingCounts[lineVal] = (spacingCounts[lineVal] || 0) + 1;
      }

      // Check font and size inside runs
      const runs = p.getElementsByTagName("w:r");
      for (let j = 0; j < runs.length; j++) {
        const r = runs[j];
        const fontNode = r.getElementsByTagName("w:rFonts")[0];
        if (fontNode) {
          const font = fontNode.getAttribute("w:ascii") || fontNode.getAttribute("w:hAnsi") || "Calibri";
          fontCounts[font] = (fontCounts[font] || 0) + 1;
        }

        const sizeNode = r.getElementsByTagName("w:sz")[0];
        if (sizeNode) {
          const val = sizeNode.getAttribute("w:val");
          if (val) {
            const pt = `${parseInt(val, 10) / 2}pt`;
            sizeCounts[pt] = (sizeCounts[pt] || 0) + 1;
          }
        }
      }
    }

    // Pick most frequent
    const getMostFrequent = (record: Record<string, number>, fallback: string): string => {
      let maxCount = 0;
      let result = fallback;
      for (const key in record) {
        if (record[key] > maxCount) {
          maxCount = record[key];
          result = key;
        }
      }
      return result;
    };

    defaultMeta.fontFamily = getMostFrequent(fontCounts, "Calibri");
    defaultMeta.fontSize = getMostFrequent(sizeCounts, "11pt");
    defaultMeta.lineSpacing = getMostFrequent(spacingCounts, "1.15");
    defaultMeta.alignment = getMostFrequent(alignmentCounts, "left");

    // Inspect word/styles.xml as fallback for document-wide font defaults if needed
    if (zip.files[stylesXmlPath]) {
      const stylesStr = await zip.files[stylesXmlPath].async("text");
      const stylesDom = parser.parseFromString(stylesStr, "application/xml");
      const docDefaults = stylesDom.getElementsByTagName("w:docDefaults")[0];
      if (docDefaults) {
        const rPrDefault = docDefaults.getElementsByTagName("w:rPrDefault")[0];
        if (rPrDefault) {
          const rFonts = rPrDefault.getElementsByTagName("w:rFonts")[0];
          if (rFonts && Object.keys(fontCounts).length === 0) {
            defaultMeta.fontFamily = rFonts.getAttribute("w:ascii") || defaultMeta.fontFamily;
          }
          const sz = rPrDefault.getElementsByTagName("w:sz")[0];
          if (sz && Object.keys(sizeCounts).length === 0) {
            defaultMeta.fontSize = `${parseInt(sz.getAttribute("w:val") || "22", 10) / 2}pt`;
          }
        }
      }
    }

    return defaultMeta;
  } catch (err) {
    console.error("Error parsing DOCX style metadata:", err);
    return defaultMeta;
  }
}

// Deterministically apply formatting (Tier 1) and approved structural (Tier 2) corrections
export async function applyCorrectionsToDocx(
  originalFile: File,
  report: any,
  approvedSuggestionIds: string[],
  authorAnonymizedList: string[] = []
): Promise<Blob> {
  try {
    const arrayBuffer = await originalFile.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);
    const documentXmlPath = "word/document.xml";
    const stylesXmlPath = "word/styles.xml";

    if (!zip.files[documentXmlPath]) {
      return originalFile;
    }

    let docXmlStr = await zip.files[documentXmlPath].async("text");

    // 1. Apply Tier 1: Font Family (e.g. from Calibri/Arial to Times New Roman)
    const fontItem = report.items.find((i: any) => i.tier === 1 && i.category === "Formatting" && i.status === "auto_fixed" && i.title.toLowerCase().includes("font"));
    if (fontItem) {
      const targetFont = fontItem.guidelineValue !== "not_specified" ? fontItem.guidelineValue : "Times New Roman";
      // Replace ascii, hAnsi, cs and eastAsia fonts with target font
      docXmlStr = docXmlStr.replace(/w:ascii="[^"]+"/g, `w:ascii="${targetFont}"`);
      docXmlStr = docXmlStr.replace(/w:hAnsi="[^"]+"/g, `w:hAnsi="${targetFont}"`);
      docXmlStr = docXmlStr.replace(/w:cs="[^"]+"/g, `w:cs="${targetFont}"`);
    }

    // 2. Apply Tier 1: Font Size
    const sizeItem = report.items.find((i: any) => i.tier === 1 && i.category === "Formatting" && i.status === "auto_fixed" && i.title.toLowerCase().includes("size"));
    if (sizeItem) {
      const targetSizePt = parseFloat(sizeItem.guidelineValue);
      if (!isNaN(targetSizePt)) {
        const val = Math.round(targetSizePt * 2); // DOCX uses half points
        docXmlStr = docXmlStr.replace(/<w:sz w:val="[^"]+"/g, `<w:sz w:val="${val}"`);
        docXmlStr = docXmlStr.replace(/<w:szCs w:val="[^"]+"/g, `<w:szCs w:val="${val}"`);
      }
    }

    // 3. Apply Tier 1: Margins
    const marginItem = report.items.find((i: any) => i.tier === 1 && i.category === "Formatting" && i.status === "auto_fixed" && i.title.toLowerCase().includes("margin"));
    if (marginItem) {
      // Set to standard 1 inch margins (1440 twips) if guidelines demand 1 inch / 2.54cm
      const twips = "1440";
      docXmlStr = docXmlStr.replace(
        /<w:pgMar w:top="[^"]+" w:bottom="[^"]+" w:left="[^"]+" w:right="[^"]+"/g,
        `<w:pgMar w:top="${twips}" w:bottom="${twips}" w:left="${twips}" w:right="${twips}"`
      );
    }

    // 4. Apply Tier 1: Line Spacing
    const spacingItem = report.items.find((i: any) => i.tier === 1 && i.category === "Formatting" && i.status === "auto_fixed" && (i.title.toLowerCase().includes("spacing") || i.title.toLowerCase().includes("lead")));
    if (spacingItem) {
      let lineVal = "480"; // double spacing default
      if (spacingItem.guidelineValue.includes("single") || spacingItem.guidelineValue === "1") {
        lineVal = "240";
      } else if (spacingItem.guidelineValue.includes("1.5")) {
        lineVal = "360";
      }
      docXmlStr = docXmlStr.replace(/<w:spacing w:line="[^"]+"/g, `<w:spacing w:line="${lineVal}"`);
    }

    // 5. Apply Approved Tier 2 Suggestions
    for (const suggestion of report.tier2Suggestions) {
      if (approvedSuggestionIds.includes(suggestion.id)) {
        if (suggestion.fixAction.type === "relabel_heading") {
          // Rename heading runs inside XML
          const searchHeading = suggestion.diffBefore;
          const replaceHeading = suggestion.diffAfter;
          // Simple replace inside <w:t> tags
          const searchPattern = new RegExp(`<w:t>(${searchHeading})</w:t>`, "g");
          docXmlStr = docXmlStr.replace(searchPattern, `<w:t>${replaceHeading}</w:t>`);
        } else if (suggestion.fixAction.type === "anonymize_text") {
          // Anonymize author details inside <w:t> text nodes
          const originalNames = authorAnonymizedList.length > 0 ? authorAnonymizedList : [suggestion.diffBefore];
          for (const name of originalNames) {
            if (name && name.trim().length > 2) {
              const regex = new RegExp(escapeRegExp(name), "g");
              docXmlStr = docXmlStr.replace(regex, "[ANONYMIZED]");
            }
          }
        }
      }
    }

    // Update the XML inside JSZip
    zip.file(documentXmlPath, docXmlStr);

    // Also update word/styles.xml defaults for fonts if they were modified
    if (zip.files[stylesXmlPath] && fontItem) {
      const targetFont = fontItem.guidelineValue !== "not_specified" ? fontItem.guidelineValue : "Times New Roman";
      let stylesXmlStr = await zip.files[stylesXmlPath].async("text");
      stylesXmlStr = stylesXmlStr.replace(/w:ascii="[^"]+"/g, `w:ascii="${targetFont}"`);
      stylesXmlStr = stylesXmlStr.replace(/w:hAnsi="[^"]+"/g, `w:hAnsi="${targetFont}"`);
      zip.file(stylesXmlPath, stylesXmlStr);
    }

    // Return the re-zipped blob
    return await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  } catch (err) {
    console.error("Error applying corrections:", err);
    return originalFile; // Fallback to original
  }
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
