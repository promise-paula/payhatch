import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="page lost">
      <div className="frame" aria-hidden="true"><div className="mouth"><div className="slats" /></div></div>
      <div><h1>This hatch is closed</h1><p className="lede">There&rsquo;s no page at this address.</p><Link href="/" className="keycap">Go to the front</Link></div>
    </main>
  );
}
