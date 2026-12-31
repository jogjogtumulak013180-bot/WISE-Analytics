export const INQUIRY_STATUSES = ["new", "contacted", "quoted", "won", "lost"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export interface Inquiry {
  id: string;
  created_at: string;
  name: string;
  organization: string | null;
  email: string;
  phone: string | null;
  service: string | null;
  message: string;
  source: string;
  status: InquiryStatus | string;
  quoted_amount: number | null;
  decided_on: string | null;
  decided_reason: string | null;
  form_2307_received: boolean;
  notes: string | null;
}

export function isInquiryStatus(value: string): value is InquiryStatus {
  return (INQUIRY_STATUSES as readonly string[]).includes(value);
}

export function formatReceived(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatPeso(amount: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  return `₱ ${amount.toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;
}
