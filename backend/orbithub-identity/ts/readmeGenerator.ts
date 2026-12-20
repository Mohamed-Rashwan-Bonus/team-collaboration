export interface SpecializationResult {
  name: string;
  percentage: number;
  reason: string;
}

export interface ChecklistItemResult {
  item: string;
  passed: boolean;
  suggestion: string;
}

export interface IdentityAnalysisOutput {
  specializations: SpecializationResult[];
  topSpecialization: string;
  confidenceScore: number;
  profileChecklist: ChecklistItemResult[];
}

export function generateProfileReadme(
  username: string,
  analysis: IdentityAnalysisOutput
): string {
  const specsList = analysis.specializations
    .map((s) => `- **${s.name}:** ${s.percentage}% — _${s.reason}_`)
    .join("\n");

  const improvements = analysis.profileChecklist
    .filter((c) => !c.passed)
    .map((c) => `- [ ] **${c.item}:** ${c.suggestion}`)
    .join("\n");

  return `# Hi there, I'm ${username} 👋

## 🎯 Focus & Identity
- **Primary Track:** ${analysis.topSpecialization} (Confidence: ${analysis.confidenceScore}%)

### Specialization Breakdown
${specsList}

${improvements ? `## ✨ Profile Improvement Suggestions\n${improvements}` : "## ✅ Profile Looks Great!"}
`;
}