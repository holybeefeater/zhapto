/** Every fact the site states, with where to check it. Government of India sources come first; press reports are
 *  listed only where the official text is not online as a single page (for example a written reply in Parliament). */

export type Link = { label: string; url: string; official: boolean };
export type Source = {
  id: string;
  claim: string;
  cite: string; // short label shown next to the fact
  date: string;
  links: Link[];
  verify?: string; // how to check it yourself when the official text has no single page
  caveat?: string;
};

export const SOURCES: Source[] = [
  {
    id: "guidelines",
    claim: "The CCPA notified the Guidelines for Prevention and Regulation of Dark Patterns, 2023, on 30 November 2023. Annexure 1 lists 13 dark patterns.",
    cite: "PIB, 30 Nov 2023",
    date: "30 November 2023",
    links: [
      { label: "PIB press release: CCPA issues the Dark Patterns Guidelines, 2023", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1983994", official: true },
      { label: "Department of Consumer Affairs: the Guidelines (PDF attached)", url: "https://consumeraffairs.nic.in/theconsumerprotection/guidelines-prevention-and-regulation-dark-patterns-2023", official: true },
      { label: "CCPA: guidelines and advisories", url: "https://ccpa.doca.gov.in/guidelines.php", official: true },
    ],
  },
  {
    id: "amendment-2026",
    claim: "The Consumer Protection (E-Commerce) Rules, 2020 were amended in 2026. From 1 January 2027 every e-commerce entity must comply with the 2023 Guidelines, self-audit for dark patterns every year and prominently display a certificate of compliance.",
    cite: "PIB, 10 Sep 2026",
    date: "10 September 2026",
    links: [
      { label: "PIB press release: Government amends E-Commerce Rules", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2308759", official: true },
      { label: "e-Gazette of India (search “Consumer Protection (E-Commerce) (Amendment) Rules, 2026”)", url: "https://egazette.gov.in/", official: true },
    ],
    caveat: "The press release states the obligations. Quote the gazette notification itself for the exact rule and sub-rule numbers.",
  },
  {
    id: "advisory-2025",
    claim: "On 5 June 2025 the CCPA advised e-commerce platforms to self-audit for dark patterns within three months.",
    cite: "PIB, 5 Jun 2025",
    date: "5 June 2025",
    links: [{ label: "PIB press release: CCPA advisory on self-audit", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2134765", official: true }],
  },
  {
    id: "penalties-2026",
    claim: "The CCPA has fined nine platforms about ₹20 lakh in total for dark patterns. Zepto was fined ₹7 lakh for a handling fee that appeared only at checkout (drip pricing) and a paid Zepto Pass ticked by default (basket sneaking).",
    cite: "Rajya Sabha reply, 6 Aug 2026",
    date: "6 August 2026",
    links: [
      { label: "Rajya Sabha questions and answers (official search)", url: "https://sansad.in/rs/questions/questions-and-answers", official: true },
      { label: "ANI: Govt says CCPA imposes ₹20 lakh for dark patterns", url: "https://www.aninews.in/news/business/govt-says-ccpa-imposes-rs-20-lakh-for-dark-patterns-steps-up-action-against-deceptive-online-practices20260806161831/", official: false },
      { label: "Business Standard: CCPA fines IndiGo, Zepto, BookMyShow and six others", url: "https://www.business-standard.com/industry/news/ccpa-fines-indigo-zepto-bookmyshow-dark-patterns-quick-commerce-penalty-126080600580_1.html", official: false },
    ],
    verify: "On sansad.in, open Rajya Sabha questions and answers, choose the Ministry of Consumer Affairs, Food and Public Distribution, set the answer date to 6 August 2026 and search “dark patterns”. The written reply is by Minister of State B. L. Verma.",
    caveat: "The CCPA's order against Zepto was not on the CCPA website when it was first reported; the platform-wise figures come from the written reply as reported.",
  },
  {
    id: "orders-june-2026",
    claim: "On 3 June 2026 the CCPA fined PhysicsWallah ₹5 lakh and McAfee ₹1 lakh for dark patterns and directed both to stop the practices.",
    cite: "PIB, 3 Jun 2026",
    date: "3 June 2026",
    links: [{ label: "PIB press release: CCPA acts against dark patterns on digital platforms", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2268302", official: true }],
  },
  {
    id: "localcircles",
    claim: "A LocalCircles study of 228 Indian platforms found drip pricing on 109 of them, 48%.",
    cite: "LocalCircles, May 2025",
    date: "May 2025",
    links: [
      { label: "Business Today: report on the LocalCircles study", url: "https://www.businesstoday.in/latest/corporate/story/hidden-fees-subscription-traps-fake-urgency-these-dark-tricks-are-used-by-apps-study-shows-478285-2025-05-29", official: false },
      { label: "LocalCircles", url: "https://www.localcircles.com/", official: false },
    ],
    caveat: "An independent citizen survey, not a government figure.",
  },
  {
    id: "helpline",
    claim: "The National Consumer Helpline takes complaints on 1915 (toll-free) and on WhatsApp at 88000 01915.",
    cite: "consumerhelpline.gov.in",
    date: "current",
    links: [{ label: "National Consumer Helpline", url: "https://consumerhelpline.gov.in/", official: true }],
  },
];

export const source = (id: string) => {
  const s = SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`unknown source ${id}`);
  return s;
};
