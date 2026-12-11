export interface ParsedStudentCsvRow {
  name: string;
  email: string;
  phone?: string;
  regNum?: string;
  password?: string;
}

export interface ParseStudentCsvResult {
  rows: ParsedStudentCsvRow[];
  error?: string;
}

/**
 * Splits a single CSV line into unquoted, trimmed fields while respecting quoted commas.
 */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses student CSV uploads regardless of column ordering (e.g., email, name, phone number)
 * and normalizes common header variants and UTF-8 BOMs.
 */
export function parseStudentCsv(text: string): ParseStudentCsvResult {
  const cleanedText = text.replace(/^\uFEFF/, "");
  const lines = cleanedText.split(/\r?\n/).filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return { rows: [], error: "CSV file seems empty or missing data rows." };
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);

  const emailIdx = headers.findIndex(
    (h) => h === "email" || h === "email id" || h === "email address" || h === "e mail" || h.includes("email")
  );
  const fullNameIdx = headers.findIndex(
    (h) => h === "name" || h === "full name" || h === "student name" || h === "user name" || h === "username"
  );
  const firstNameIdx = headers.findIndex((h) => h === "first name" || h === "firstname");
  const lastNameIdx = headers.findIndex((h) => h === "last name" || h === "lastname");
  const phoneIdx = headers.findIndex(
    (h) =>
      h === "phone" ||
      h === "phone number" ||
      h === "phonenumber" ||
      h === "phone no" ||
      h === "mobile" ||
      h === "mobile number" ||
      h === "contact" ||
      h === "contact number" ||
      h.includes("phone") ||
      h.includes("mob")
  );
  const regIdx = headers.findIndex(
    (h) => h.includes("reg") || h.includes("roll")
  );
  const passwordIdx = headers.findIndex((h) => h === "password" || h === "pass");

  const hasNameColumn = fullNameIdx !== -1 || firstNameIdx !== -1;
  if (!hasNameColumn || emailIdx === -1) {
    return {
      rows: [],
      error: "CSV must contain 'name' and 'email' columns (e.g., Name, Email, Phone Number).",
    };
  }

  const rows: ParsedStudentCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const email = (cols[emailIdx] || "").trim();
    if (!email) continue;

    let name = fullNameIdx !== -1 ? (cols[fullNameIdx] || "").trim() : "";
    if (!name && firstNameIdx !== -1) {
      const first = (cols[firstNameIdx] || "").trim();
      const last = lastNameIdx !== -1 ? (cols[lastNameIdx] || "").trim() : "";
      name = `${first} ${last}`.trim();
    }

    const phone = phoneIdx !== -1 ? (cols[phoneIdx] || "").trim() : "";
    const regNum = regIdx !== -1 ? (cols[regIdx] || "").trim() : "";
    const password = passwordIdx !== -1 ? (cols[passwordIdx] || "").trim() : "";

    rows.push({
      name: name || "Student",
      email,
      phone: phone || undefined,
      regNum: regNum || undefined,
      password: password || undefined,
    });
  }

  return { rows };
}
