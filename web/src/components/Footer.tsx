import { Wordmark } from "./Logo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__grid">
          <div style={{ display: "grid", gap: 14 }}>
            <Wordmark />
            <p>Dark-pattern scanner for Indian checkouts. Built on the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023.</p>
            <p>Replica apps (ZipKart, LearnPro, ShowTix, FairMart) are fictional brands. Results are technical evidence, not a legal finding.</p>
          </div>
          <div>
            <h2>Product</h2>
            <ul>
              <li><a href="/scoreboard/">Scoreboard</a></li>
              <li><a href="/extension/">Chrome and Brave extension</a></li>
              <li><a href="/companies/">Rule 4(15) audits</a></li>
              <li><a href="/#patterns">The 13 patterns</a></li>
            </ul>
          </div>
          <div>
            <h2>Source</h2>
            <ul>
              <li><a href="https://github.com/holybeefeater/zhapto">Code on GitHub</a></li>
              <li><a href="https://github.com/holybeefeater/zhapto/blob/main/SPEC.md">Method and spec</a></li>
              <li><a href="https://github.com/holybeefeater/zhapto/blob/main/EVIDENCE.md">Test evidence</a></li>
              <li><a href="/privacy/">Privacy policy</a></li>
            </ul>
          </div>
        </div>
        <div className="footnotes" id="sources">
          <p>1. CCPA penalty orders, August 2026, as reported by <a href="https://www.business-standard.com/industry/news/ccpa-fines-indigo-zepto-bookmyshow-dark-patterns-quick-commerce-penalty-126080600580_1.html">Business Standard</a> and <a href="https://inc42.com/buzz/ccpa-slaps-inr-7-lakh-penalty-on-zepto-over-dark-patterns/">Inc42</a>.</p>
          <p>2. Consumer Protection (E-Commerce) (Amendment) Rules, 2026, Rule 4(15), effective 1 January 2027, per <a href="https://triumvirlaw.com/insights/decoding-the-consumer-protection-(e-commerce)-(amendment)-rules-2026">Triumvir Law</a> and <a href="https://lawbeat.in/news-updates/consumer-protection-e-commerce-rules-2026-govt-mandates-annual-dark-pattern-audits-prior-price-disclosures-1630683">LawBeat</a>.</p>
          <p>3. LocalCircles national survey of 290 platforms: 48% use drip pricing (<a href="https://www.localcircles.com/a/press/page/ccpa-dark-patterns-survey">LocalCircles</a>).</p>
          <p>© 2026 Zhapto</p>
        </div>
      </div>
    </footer>
  );
}
