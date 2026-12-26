export type PublicListing = {
  name: string;
  office: string;
  chamber: "House" | "Senate";
  role: string;
  phone?: string | null;
  website?: string | null;
  contact?: string | null;
};
export type DirectoryPage = {
  rows: PublicListing[];
  total: number;
  sources: {
    chamber?: "House" | "Senate";
    label: string;
    url: string;
    checked: string | null;
    published?: string | null;
    count?: number;
  }[];
  note: string | null;
};
export const pageSize = 24;
