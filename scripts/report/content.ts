import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import type { UnitBundle } from "../../domain/content.ts";
import {
  type ItemTemplate,
  type SkillTemplates,
  topLevel,
} from "../../domain/item.ts";
import type { MisconceptionLibrary } from "../../domain/misconception-library.ts";
import { buildContent } from "../content/build.ts";
import { ReportError } from "./report-error.ts";

export type ReportContent = {
  units: UnitBundle[];
  templates: SkillTemplates[];
  misconceptions: MisconceptionLibrary[];
  topLevelOf: (unit: UnitBundle, skill: string) => ReturnType<typeof topLevel>;
};

/**
 * The published units of a content root, checked and built in memory:
 * `.content/`, which the app uses, stays as it is.
 */
export async function loadContent(root: string): Promise<ReportContent> {
  const built = await buildContent({
    root: resolve(root),
    includeDrafts: false,
  });
  if (!built.ok) {
    throw new ReportError(
      `The content in ${root} has ${built.problems.length} problem(s). Run pnpm content:build to see them.`,
    );
  }
  const templates = await Promise.all(
    built.templateFiles.map(async ({ path, ...place }) => {
      const file = (await import(pathToFileURL(resolve(path)).href)) as {
        default: readonly ItemTemplate[];
      };
      return { ...place, templates: file.default };
    }),
  );
  return {
    units: built.bundles,
    templates,
    misconceptions: built.misconceptions,
    topLevelOf: (unit, skill) =>
      topLevel(
        templates.find(
          (t) =>
            t.curriculum === unit.curriculum &&
            t.subject === unit.subject &&
            t.grade === unit.grade &&
            t.unit === unit.unit &&
            t.skill === skill,
        )?.templates ?? [],
      ),
  };
}
