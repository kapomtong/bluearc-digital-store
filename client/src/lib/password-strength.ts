export type PasswordRuleId = "length" | "lowercase" | "uppercase" | "number" | "special";

export interface PasswordRule {
  id: PasswordRuleId;
  label: string;
  met: boolean;
}

export interface PasswordStrength {
  score: number;
  label: string;
  rules: PasswordRule[];
}

/** A client-side guide only; Supabase remains authoritative for password policy. */
export function getPasswordStrength(password: string): PasswordStrength {
  const rules: PasswordRule[] = [
    { id: "length", label: "อย่างน้อย 8 ตัวอักษร", met: password.length >= 8 },
    { id: "lowercase", label: "มีตัวพิมพ์เล็ก (a–z)", met: /[a-z]/.test(password) },
    { id: "uppercase", label: "มีตัวพิมพ์ใหญ่ (A–Z)", met: /[A-Z]/.test(password) },
    { id: "number", label: "มีตัวเลข (0–9)", met: /[0-9]/.test(password) },
    { id: "special", label: "มีอักขระพิเศษ (!@#…) ", met: /[^A-Za-z0-9]/.test(password) },
  ];

  const lengthScore = Math.round((Math.min(password.length, 12) / 12) * 20);
  const varietyScore = rules.slice(1).filter((rule) => rule.met).length * 20;
  const score = password.length === 0 ? 0 : Math.min(100, lengthScore + varietyScore);
  const label = password.length === 0
    ? "ยังไม่เริ่ม"
    : score < 30
      ? "อ่อน"
      : score < 50
        ? "พอใช้"
        : score < 75
          ? "ดี"
          : "แข็งแรง";

  return { score, label, rules };
}

export function passwordConfirmationIssue(password: string, confirmation: string): "required" | "mismatch" | null {
  if (!confirmation) return "required";
  return password === confirmation ? null : "mismatch";
}
