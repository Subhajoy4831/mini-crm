export type Citation = {
  documentId: string;
  name: string;
  page: number;
  quote: string;
  passage: string;
  expired: boolean;
  image: boolean;
};

export function citationLabel(citation: Citation): string {
  const place = citation.page > 0 ? `${citation.name} · p.${citation.page}` : citation.name;
  return citation.expired ? `${place} · from an expired document` : place;
}

export function readCitation(value: unknown): Citation | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.document_id !== "string" || typeof row.name !== "string" || typeof row.quote !== "string") return null;
  const page = typeof row.page === "number" ? row.page : 0;
  const passage = typeof row.passage === "string" && row.passage ? row.passage : row.quote;
  return {
    documentId: row.document_id,
    name: row.name,
    page,
    quote: row.quote,
    passage,
    expired: row.expired === true,
    image: row.image === true,
  };
}
