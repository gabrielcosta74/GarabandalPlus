import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MENU,
  currentPage,
  entryWith,
  searchMenu,
} from "../components/admin/sidebar/menu";

const entries = MENU.flatMap((section) => section.entries);
const hrefs = entries.flatMap((entry) => [
  ...(entry.href ? [entry.href] : []),
  ...(entry.pages || []).map((page) => page.href),
]);

describe("admin menu", () => {
  it("only leads to pages that exist, each one once", () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(
      hrefs.filter((href) => !existsSync(`src/app${href}/page.tsx`)),
    ).toEqual([]);
  });
  it("marks the most specific page, also on detail pages", () => {
    expect(currentPage("/admin/membros/123")).toBe("/admin/membros");
    expect(currentPage("/admin/membros/atividade/conteudos")).toBe(
      "/admin/membros/atividade",
    );
    expect(currentPage("/admin/emails")).toBe("/admin/emails");
    expect(currentPage("/admin")).toBeNull();
    expect(entryWith("/admin/casa")).toBe("Membros");
    expect(entryWith("/admin/membros")).toBeNull();
  });
  it("finds pages without accents, by area and by their old names", () => {
    const find = (query: string) => searchMenu(query).map((page) => page.href);
    expect(find("oracoes")).toContain("/admin/prayers");
    expect(find("audit logs")).toEqual(["/admin/logs"]);
    expect(find("configurações")).toEqual(["/admin/configuracoes"]);
    expect(find("cms")).toContain("/admin/cms/posts");
    expect(find("site art")).toEqual(["/admin/cms/posts"]);
    expect(find("  ")).toEqual([]);
  });
});
