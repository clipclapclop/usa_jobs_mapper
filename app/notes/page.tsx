import Link from "next/link";

export default function NotesPage() {
  return (
    <>
      <nav className="navbar">
        <div className="container-xl nav-inner">
          <div>
            <Link href="/" className="h1 mapper">
              USAJOBSmapper
            </Link>
          </div>
        </div>
      </nav>
      <div className="container-xl my-4">
        <ul className="notes-list">
          <li>This site is quirky on desktops and laptops, and extra quirky on phones.</li>
          <li>
            While the Location &amp; Radius are applicable globally, the &quot;Zoom to fit Location and Radius&quot;
            feature presently works best for US locations.
          </li>
          <li>
            Blue map markers denote locations where jobs are available and likely correctly located. Red markers are
            jobs where latitude and longitude could not be resolved.
          </li>
          <li>
            Hovering over field labels shows additional information for each field. Hover details are not available on
            most mobile browsers.
          </li>
          <li>Adding more search criteria generally reduces the number of returned jobs.</li>
          <li>Hovering or clicking on map markers shows additional information.</li>
          <li>
            Positions shown outside the Radius circle are additional locations for jobs where at least one location is
            in radius.
          </li>
          <li>All locations for returned jobs are mapped, even if they are outside the initial map view.</li>
          <li>
            This site is not affiliated with <a href="https://www.usajobs.gov/">USAJOBS</a>.
          </li>
          <li>
            Do not assume this site always returns all results or the exact same results as USAJOBS.gov for the same
            query.
          </li>
        </ul>

        <h3>Fields</h3>
        <ul className="notes-list">
          <li>Keywords: more words yields fewer results.</li>
          <li>Position Title: more words yields more results.</li>
          <li>Hiring Path: more selections yields more results.</li>
          <li>Grade: enter lowest and/or highest acceptable grade.</li>
          <li>Department &amp; Agency: more selections yields more results.</li>
          <li>Series: enter as many 4-digit codes as desired.</li>
          <li>Work Schedule: more selections yields more results.</li>
          <li>Location: format like Seattle, WA. Multiple locations can be semi-colon delimited.</li>
          <li>Radius: radius in miles around Location. If Location is entered, default is 25.</li>
        </ul>
      </div>
    </>
  );
}
