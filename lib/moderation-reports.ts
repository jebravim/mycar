export const reportCategories = {
  abuse: "Ofensa grave ou assédio",
  spam: "Spam",
  fraud: "Golpe ou fraude",
  privacy: "Dados pessoais expostos",
  explicit: "Conteúdo explícito",
  other: "Outro motivo",
} as const;

export const reportTargetLabels = { post: "Publicação", comment: "Comentário" } as const;
export const reportStatusLabels = { open: "Em aberto", resolved: "Atendidas", all: "Todas" } as const;
export const reportContentLabels = { visible: "Visível", hidden: "Oculto", removed: "Removido" } as const;
export const reportSortLabels = { recent: "Mais recentes primeiro", oldest: "Mais antigas primeiro" } as const;

export type ReportCategory = keyof typeof reportCategories;
type ReportFilterCategory = ReportCategory | "uncategorized";
type ReportTarget = keyof typeof reportTargetLabels;
type ReportStatus = keyof typeof reportStatusLabels;
type ReportContentState = keyof typeof reportContentLabels;

export type ReportFilters = {
  status: ReportStatus;
  target: ReportTarget | "";
  category: ReportFilterCategory | "";
  from: string;
  to: string;
  visibility: ReportContentState | "";
  search: string;
  sort: keyof typeof reportSortLabels;
};

export type ModerationReport = {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  userId: string;
  author: string;
  body: string | null;
  reason: string;
  category: ReportCategory | null;
  createdAt: string;
  resolvedAt: string | null;
  hidden: boolean;
  contentState: ReportContentState;
};

export type ReportPage = { items: ModerationReport[]; next: string | null };

export const initialReportFilters: ReportFilters = {
  status: "open", target: "", category: "", from: "", to: "", visibility: "", search: "", sort: "recent",
};

export function isReportCategory(value: unknown): value is ReportCategory {
  return typeof value === "string" && Object.hasOwn(reportCategories, value);
}

function isFilterValue<T extends string>(value: string, labels: Record<T, string>): value is T {
  return Object.hasOwn(labels, value);
}

function validDateFilter(value: string) {
  if (value === "") return true;
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseReportFilters(params: URLSearchParams): ReportFilters | null {
  const { status, target, category, from, to, visibility, search, sort } = {
    ...initialReportFilters, ...Object.fromEntries(params),
  };
  const query = search.trim();
  if (!isFilterValue(status, reportStatusLabels) || (target !== "" && !isFilterValue(target, reportTargetLabels))
    || (category !== "" && category !== "uncategorized" && !isReportCategory(category))
    || (visibility !== "" && !isFilterValue(visibility, reportContentLabels))
    || !isFilterValue(sort, reportSortLabels) || !validDateFilter(from) || !validDateFilter(to)
    || (from && to && from > to) || query.length > 100 || query.includes("\u0000")) return null;

  return { status, target, category, from, to, visibility, search: query, sort };
}
