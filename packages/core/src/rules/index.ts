import type { Rule } from "../engine/types.ts";
import { clientServerBoundary, importBoundaries, importCycles } from "./architecture.ts";
import {
  clientBoundarySize,
  componentComplexity,
  componentLength,
  duplicateImplementations,
} from "./react.ts";
import {
  duplicateTokenSources,
  hardcodedComponentColors,
  hardcodedStylesheetColors,
} from "./design.ts";
import {
  committedEnvFiles,
  dynamicCodeExecution,
  hardcodedSecrets,
  htmlInjectionSinks,
  publicEnvSecrets,
  securityHeaders,
} from "./security.ts";
import { gitleaks, osvScanner, semgrep } from "./external.ts";
import { serverEntryAuthentication } from "./authorization.ts";
import { vueAngularComponentLength } from "./component-size.ts";
import {
  expressSecurityHeaders,
  nosqlInjection,
  prismaForeignKeyIndexes,
  sensitiveLogging,
  sqlInjection,
} from "./backend.ts";
import {
  appRouterErrorBoundary,
  containerPinning,
  containerSecrets,
  containerUser,
} from "./deployment.ts";
import { lockfilePresent, unboundedVersions } from "./dependency.ts";
import {
  baseMetadata,
  duplicateTitles,
  privateRoutesIndexable,
  robotsTxt,
  sitemap,
} from "./seo.ts";
import { documentLanguage, imageAlt, positiveTabindex } from "./accessibility.ts";
import { testsPresent } from "./testing.ts";
import {
  renderedMetadata,
  renderedPrivateRoutes,
  responseHeaders,
  structuredData,
} from "./rendered.ts";
import { axeViolations, lighthouseLab } from "./browser.ts";
import { bundleBudget } from "./performance.ts";

/** Registry order = report order. IDs are stable forever; retired IDs are never reused. */
export const RULES: readonly Rule[] = [
  hardcodedSecrets,
  committedEnvFiles,
  publicEnvSecrets,
  htmlInjectionSinks,
  dynamicCodeExecution,
  securityHeaders,
  responseHeaders,
  sqlInjection,
  nosqlInjection,
  expressSecurityHeaders,
  containerUser,
  containerSecrets,
  serverEntryAuthentication,
  gitleaks,
  semgrep,
  importCycles,
  clientServerBoundary,
  importBoundaries,
  componentLength,
  vueAngularComponentLength,
  componentComplexity,
  clientBoundarySize,
  duplicateImplementations,
  appRouterErrorBoundary,
  hardcodedStylesheetColors,
  duplicateTokenSources,
  hardcodedComponentColors,
  baseMetadata,
  robotsTxt,
  sitemap,
  duplicateTitles,
  privateRoutesIndexable,
  renderedMetadata,
  renderedPrivateRoutes,
  structuredData,
  imageAlt,
  documentLanguage,
  positiveTabindex,
  axeViolations,
  bundleBudget,
  lighthouseLab,
  prismaForeignKeyIndexes,
  lockfilePresent,
  unboundedVersions,
  containerPinning,
  osvScanner,
  testsPresent,
  sensitiveLogging,
];

export function ruleById(id: string): Rule | undefined {
  return RULES.find((r) => r.id === id);
}
