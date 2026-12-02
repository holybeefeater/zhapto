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
              <li><a href="/self-audit/">Audit a checkout with your account</a></li>
              <li><a href="/android/">Android app</a></li>
              <li><a href="/companies/">Yearly audits for companies</a></li>
              <li><a href="/patterns/">The 13 patterns, with examples</a></li>
            </ul>
          </div>
          <div>
            <h2>Source</h2>
            <ul>
              <li><a href="https://github.com/holybeefeater/zhapto">Code on GitHub</a></li>
              <li><a href="https://github.com/holybeefeater/zhapto/blob/main/SPEC.md">Method and spec</a></li>
              <li><a href="https://github.com/holybeefeater/zhapto/blob/main/EVIDENCE.md">Test evidence</a></li>
              <li><a href="/sources/">Sources</a></li>
              <li><a href="/privacy/">Privacy policy</a></li>
            </ul>
          </div>
        </div>
        <div className="footnotes">
          <p>Every figure on this site links to its source. Government of India notices, press releases and the parliamentary
            reply are listed on <a href="/sources/">Sources</a>, with how to check each one yourself.</p>
          <p>© 2026 Zhapto</p>
        </div>
      </div>
    </footer>
  );
}
