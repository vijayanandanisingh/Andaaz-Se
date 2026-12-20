import type { SavedRecipeRecord } from "../types/andaaz";

export function formatRecipeAsMarkdown(record: SavedRecipeRecord): string {
  const { result, meta, cookName, regionHint, resolvedClarifications } = record;
  const lines: string[] = [];

  lines.push(`# ${result.recipeInfo.dishName}`);
  lines.push("");
  lines.push(`**Recorded by / Cook:** ${cookName || "Not specified"}`);
  lines.push(`**Regional / Cultural Origin:** ${result.recipeInfo.regionalOrigin || regionHint || "Needs clarification"}`);
  lines.push(`**Languages Detected:** ${result.recipeInfo.sourceLanguages.join(", ") || "Not specified"}`);
  lines.push(`**Prep Time:** ${result.recipeInfo.estimatedPrepTime}`);
  lines.push(`**Cook Time:** ${result.recipeInfo.estimatedCookTime}`);
  lines.push(`**Servings:** ${result.recipeInfo.servings}`);
  lines.push("");
  lines.push(`> ${result.recipeInfo.cookVoiceSummary}`);
  lines.push("");

  lines.push("## Ingredients");
  lines.push("");
  for (const ing of result.ingredients) {
    const flag = ing.needsClarification ? " *(Needs clarification)*" : "";
    lines.push(
      `- **${ing.name}** — ${ing.finalQuantity}${ing.preparation ? `, ${ing.preparation}` : ""} [${ing.source}, ${ing.confidence} confidence]${flag}`
    );
    if (ing.clarificationNote) lines.push(`  - Note: ${ing.clarificationNote}`);
  }
  lines.push("");

  lines.push("## Step-by-Step Method");
  lines.push("");
  for (const step of result.steps) {
    lines.push(`### ${step.stepNumber}. ${step.title} (${step.timestamp})`);
    lines.push(step.instruction);
    lines.push("");
    lines.push(`- **Heat:** ${step.heatLevel} | **Duration:** ${step.duration} | **Source:** ${step.source} (${step.confidence})`);
    if (step.technique) lines.push(`- **Technique:** ${step.technique}`);
    if (step.visualIndicator) lines.push(`- **Visual indicator of completion:** ${step.visualIndicator}`);
    if (step.originalCue) lines.push(`- **Original expression:** "${step.originalCue}"`);
    if (step.warning) lines.push(`- **Warning:** ${step.warning}`);
    if (step.needsClarification && step.clarificationQuestion) {
      lines.push(`- **Needs clarification:** ${step.clarificationQuestion}`);
    }
    lines.push("");
  }

  lines.push("## Cultural Knowledge & Traditional Techniques");
  lines.push("");
  if (result.culturalKnowledge.originalTips.length > 0) {
    lines.push("### Cook's Original Tips");
    for (const t of result.culturalKnowledge.originalTips) {
      lines.push(`- **${t.tip}** — ${t.context}${t.sourceQuote ? ` ("${t.sourceQuote}")` : ""}`);
    }
    lines.push("");
  }
  if (result.culturalKnowledge.traditionalTechniques.length > 0) {
    lines.push("### Traditional Techniques");
    for (const tt of result.culturalKnowledge.traditionalTechniques) {
      lines.push(`- **${tt.name}:** ${tt.explanation} *(Why it matters: ${tt.whyItMatters})*`);
    }
    lines.push("");
  }
  if (result.culturalKnowledge.regionalExpressions.length > 0) {
    lines.push("### Regional Expressions Glossary");
    for (const r of result.culturalKnowledge.regionalExpressions) {
      lines.push(`- **"${r.expression}"** (${r.language}): ${r.meaning} — *${r.contextInDish}*`);
    }
    lines.push("");
  }
  if (result.culturalKnowledge.commonMistakesAndWarnings.length > 0) {
    lines.push("### Common Mistakes & Warnings");
    for (const w of result.culturalKnowledge.commonMistakesAndWarnings) {
      lines.push(`- **${w.issue}:** ${w.consequence}. *Avoid by:* ${w.howToAvoid}`);
    }
    lines.push("");
  }

  lines.push("## Audio-Visual Sync Timeline");
  lines.push("");
  for (const ev of result.avSyncTimeline) {
    lines.push(`- \`${ev.timestamp}\` [${ev.status.toUpperCase()} · ${ev.source} · ${ev.confidence}] **${ev.aiInterpretation}**`);
    if (ev.spokenInstruction) lines.push(`  - Spoken: ${ev.spokenInstruction}`);
    if (ev.visualEvidence) lines.push(`  - Visual: ${ev.visualEvidence}`);
    if (ev.discrepancyDetail) lines.push(`  - Discrepancy: ${ev.discrepancyDetail}`);
  }
  lines.push("");

  lines.push("## Uncertainty Report");
  lines.push("");
  if (result.uncertaintyReport.missingQuantities.length) {
    lines.push("**Missing quantities:** " + result.uncertaintyReport.missingQuantities.join("; "));
  }
  if (result.uncertaintyReport.unclearIngredients.length) {
    lines.push("**Unclear ingredients:** " + result.uncertaintyReport.unclearIngredients.join("; "));
  }
  if (result.uncertaintyReport.contradictoryInstructions.length) {
    lines.push("**Contradictory instructions:** " + result.uncertaintyReport.contradictoryInstructions.join("; "));
  }
  if (result.uncertaintyReport.followUpQuestions.length) {
    lines.push("");
    lines.push("**Open questions requiring confirmation:**");
    for (const q of result.uncertaintyReport.followUpQuestions) {
      lines.push(`- [${q.priority}] ${q.question}`);
    }
  }
  if (resolvedClarifications.length) {
    lines.push("");
    lines.push("**Resolved clarifications:**");
    for (const c of resolvedClarifications) {
      lines.push(`- Q: ${c.question} -> A: ${c.answer}`);
    }
  }

  lines.push("");
  lines.push(`---`);
  lines.push(`*Archived with Andaaz Se · ${meta.inputMode} · ${new Date(meta.analyzedAt).toLocaleString()}*`);
  return lines.join("\n");
}

export function formatRecipeAsCanonicalJson(record: SavedRecipeRecord) {
  const { result, meta, cookName, regionHint } = record;

  const parseNumericIfExplicit = (raw: string | undefined): number | null => {
    if (!raw) return null;
    const lower = raw.toLowerCase();
    if (
      lower.includes("thoda") ||
      lower.includes("andaaz") ||
      lower.includes("mutthi") ||
      lower.includes("chutki") ||
      lower.includes("needs clarification") ||
      lower.includes("zarurat") ||
      lower.includes("taste")
    ) {
      return null;
    }
    const match = raw.match(/^\s*(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : null;
  };

  return {
    recipe_name: result.recipeInfo.dishName,
    description: result.recipeInfo.cookVoiceSummary,
    cuisine: {
      value: result.recipeInfo.regionalOrigin || regionHint || "",
      evidence_status:
        result.recipeInfo.regionalOriginEvidence ||
        (result.recipeInfo.regionalOrigin &&
        !result.recipeInfo.regionalOrigin.toLowerCase().includes("needs clarification")
          ? "INFERRED"
          : "UNKNOWN"),
    },
    ingredients: result.ingredients.map((ing) => ({
      name: ing.name,
      quantity: parseNumericIfExplicit(ing.finalQuantity),
      unit: ing.unit || ing.finalQuantity || "",
      preparation: ing.preparation || "",
      evidence_status:
        ing.evidenceStatus ||
        (ing.needsClarification ? "UNKNOWN" : ing.confidence === "high" ? "OBSERVED" : "INFERRED"),
      timestamp: ing.timestamp || "",
    })),
    preparation_steps: result.recipeInfo.preparationSteps || [],
    cooking_steps: result.steps.map((s) => ({
      step_number: s.stepNumber,
      action: s.instruction,
      technique: s.technique || "",
      heat_level: {
        value:
          s.heatLevel && !s.heatLevel.toLowerCase().includes("needs clarification")
            ? s.heatLevel
            : null,
        evidence_status:
          s.heatEvidenceStatus ||
          (s.heatLevel && !s.heatLevel.toLowerCase().includes("needs clarification")
            ? "INFERRED"
            : "UNKNOWN"),
      },
      duration: {
        value:
          s.duration && !s.duration.toLowerCase().includes("needs clarification")
            ? s.duration
            : null,
        evidence_status:
          s.durationEvidenceStatus ||
          (s.duration && !s.duration.toLowerCase().includes("needs clarification")
            ? "INFERRED"
            : "UNKNOWN"),
      },
      visual_cue: s.visualIndicator || "",
      timestamp: s.timestamp || "",
      evidence_status:
        s.evidenceStatus ||
        (s.needsClarification ? "UNKNOWN" : s.confidence === "high" ? "OBSERVED" : "INFERRED"),
    })),
    traditional_tips: [
      ...result.culturalKnowledge.originalTips.map((t) => t.tip),
      ...result.culturalKnowledge.traditionalTechniques.map((t) => `${t.name}: ${t.explanation}`),
    ],
    uncertainties: [
      ...result.uncertaintyReport.missingQuantities,
      ...result.uncertaintyReport.unclearIngredients,
      ...result.uncertaintyReport.contradictoryInstructions,
      ...result.uncertaintyReport.unreconstructableSteps,
      ...result.uncertaintyReport.followUpQuestions.map((q) => q.question),
    ],
    audio_visual_discrepancies: result.avSyncTimeline
      .filter((e) => e.status === "discrepancy")
      .map((e) => ({
        timestamp: e.timestamp,
        spoken: e.spokenInstruction,
        visual: e.visualEvidence,
        detail: e.discrepancyDetail,
      })),
    source_summary: `${cookName ? `Cook: ${cookName}. ` : ""}Input mode: ${meta.inputMode}. Model: ${meta.model}. Analyzed: ${meta.analyzedAt}.`,
  };
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
