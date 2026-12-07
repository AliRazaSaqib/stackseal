import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { ChecksSection } from "@/components/landing/checks-section";
import { CtaSection } from "@/components/landing/cta-section";
import { EvidenceSection } from "@/components/landing/evidence-section";
import { Hero } from "@/components/landing/hero";
import { OutputSection } from "@/components/landing/output-section";
import { ProofBand } from "@/components/landing/proof-band";
import { absolute, site } from "@/lib/site";
import { ruleRows } from "@/lib/rules-data";
import bench from "../../../benchmarks/results/latest.json";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  const rules = ruleRows();
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: site.name,
          description: site.description,
          applicationCategory: "DeveloperApplication",
          operatingSystem: "macOS, Linux, Windows",
          softwareVersion: site.version,
          license: `https://opensource.org/licenses/${site.license}`,
          codeRepository: site.repo,
          url: absolute("/"),
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />

      <Hero />
      <ProofBand rules={rules} precision={Math.round(bench.accuracy.precision * 100)} />
      <OutputSection />
      <ChecksSection rules={rules} />
      <EvidenceSection />
      <CtaSection />
    </>
  );
}
