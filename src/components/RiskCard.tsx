import type { Issue } from "../lib/api";

const LEVEL: Record<Issue["severity"], { label: string; cls: string }> = {
  critical: { label: "High", cls: "fail" },
  major: { label: "Medium", cls: "warn" },
  minor: { label: "Low", cls: "pass" },
};

export default function RiskCard({ risk }: { risk: Issue }) {
  const lv = LEVEL[risk.severity] ?? LEVEL.minor;
  return (
    <li className="risk card">
      <div className="risk-top">
        <span className={`pill ${lv.cls}`}>{lv.label}</span>
        <span className="mono muted">{risk.area}</span>
        <span className="risk-by small muted">Raised by Devil&apos;s Advocate</span>
      </div>
      <p className="risk-evidence">{risk.evidence}</p>
      <p className="risk-fix">
        <span>Mitigation</span> {risk.suggestedFix}
      </p>
    </li>
  );
}
