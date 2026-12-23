/** Written by client/docs/build.ts when the site is built. */
declare module "virtual:docs" {
  export type DocHtml = { html: string; headings: { id: string; text: string; level: number }[] };
  export const contents: { slug: string; title: string; summary: string; group: string }[];
  export const load: Record<string, () => Promise<DocHtml>>;
}
