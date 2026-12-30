import { Icon } from './Controls';
import { featured } from './ecosystem';
import { Link } from './router';

export function Mark({ logo }: { logo?: string }) {
  return logo ? <img className="resource-mark" src={import.meta.env.BASE_URL + 'marks/' + logo} alt="" width="28" height="28" /> : null;
}

export function FeaturedLinks() {
  return (
    <nav className="featured-links" aria-label="Find Hooklink on">
      <div>
        <strong>Find Hooklink on</strong>
        <Link to="ecosystem">Explore the ecosystem <Icon id="arrow" /></Link>
      </div>
      <div className="featured-sites">
        {featured.map(({ name, logo, href }) => (
          <a key={name} href={href}><Mark logo={logo} />{name}</a>
        ))}
      </div>
    </nav>
  );
}
