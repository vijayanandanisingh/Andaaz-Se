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
