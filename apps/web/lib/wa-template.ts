export type WaVariable = {
  component: "header" | "body" | "button";
  name: string;
  named: boolean;
  index: number;
  button_index?: number;
};

export type WaTemplate = {
  id: string;
  name: string;
  language: string;
  headerText: string | null;
  bodyText: string;
  footerText: string | null;
  variables: WaVariable[];
};

const GREETING = /^(?:hi|hello|hey|dear|namaste|good morning|good afternoon|good evening)\b/i;

export function startsWithGreeting(template: WaTemplate): boolean {
  const header = (template.headerText ?? "").trim();
  const opening = header || template.bodyText.trim();
  if (!GREETING.test(opening)) return false;
  const match = /\{\{\s*[A-Za-z0-9_]+\s*\}\}/.exec(opening);
  return Boolean(match && match.index <= 40);
}

export function initialValues(template: WaTemplate | undefined, contactName: string | null): string[] {
  if (!template) return [];
  const name = contactName?.trim() ?? "";
  const greet = Boolean(name) && startsWithGreeting(template);
  return template.variables.map((_, index) => (index === 0 && greet ? name : ""));
}

export function previewParts(template: WaTemplate, values: string[]): { header: string; body: string; footer: string } {
  return {
    header: fill(template.headerText ?? "", template, values, "header"),
    body: fill(template.bodyText, template, values, "body"),
    footer: template.footerText ?? "",
  };
}

export function readWaTemplates(rows: unknown): WaTemplate[] {
  if (!Array.isArray(rows)) return [];
  const usable: WaTemplate[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    if (item.status !== "approved" || item.needs_media === true) continue;
    if (typeof item.id !== "string" || typeof item.name !== "string" || typeof item.language !== "string") continue;
    usable.push({
      id: item.id,
      name: item.name,
      language: item.language,
      headerText: typeof item.header_text === "string" ? item.header_text : null,
      bodyText: typeof item.body_text === "string" ? item.body_text : "",
      footerText: typeof item.footer_text === "string" ? item.footer_text : null,
      variables: readVariables(item.variables),
    });
  }
  return usable;
}

function fill(text: string, template: WaTemplate, values: string[], component: WaVariable["component"]): string {
  let result = text;
  template.variables.forEach((variable, index) => {
    if (variable.component !== component) return;
    const value = values[index]?.trim();
    result = result.replace(new RegExp(`\\{\\{\\s*${escapeRegExp(variable.name)}\\s*\\}\\}`, "g"), () => value || "____");
  });
  return result;
}

function readVariables(value: unknown): WaVariable[] {
  if (!Array.isArray(value)) return [];
  const variables: WaVariable[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.component !== "header" && row.component !== "body" && row.component !== "button") continue;
    if (typeof row.name !== "string" || !row.name) continue;
    const variable: WaVariable = {
      component: row.component,
      name: row.name,
      named: row.named === true,
      index: variables.length,
    };
    if (typeof row.button_index === "number") variable.button_index = row.button_index;
    variables.push(variable);
  }
  return variables;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
