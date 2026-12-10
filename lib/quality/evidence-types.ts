export const EVIDENCE_TYPES = [
  "screenshot",
  "document",
  "repository_url",
  "website_url",
  "design_link",
  "seo_report",
  "content_document",
] as const;

export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  screenshot: "Screenshot",
  document: "Document",
  repository_url: "Repository URL",
  website_url: "Website URL",
  design_link: "Design link",
  seo_report: "SEO report",
  content_document: "Content document",
};

export function isEvidenceType(v: string): v is EvidenceType {
  return (EVIDENCE_TYPES as readonly string[]).includes(v);
}

export function isUrlEvidenceType(t: EvidenceType): boolean {
  return (
    t === "repository_url" ||
    t === "website_url" ||
    t === "design_link" ||
    t === "seo_report"
  );
}

export function isFileEvidenceType(t: EvidenceType): boolean {
  return t === "screenshot" || t === "document" || t === "content_document";
}
