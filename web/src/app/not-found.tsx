export default function NotFound() {
  return (
    <section className="wrap page-head" style={{ minHeight: "60vh", alignContent: "center" }}>
      <h1 className="display h1 striped">Page not found</h1>
      <p className="lede muted">This film is blank. The scoreboard lists every audit we have published.</p>
      <div className="hero__actions"><a className="btn btn--ghost" href="/scoreboard/">See the scoreboard</a></div>
    </section>
  );
}
