import { Fragment, useId } from 'react';
import { Icon } from './Controls';
import { featured, type PackageListing, type Resource } from './ecosystem';
import { Link } from './router';

function Mark({ logo }: { logo?: string }) {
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

export function Directory({ resources, packageLabel }: { resources: Resource[]; packageLabel?: string }) {
  return (
    <ul className="resource-list">
      {resources.map(({ name, href, logo, description }) => (
        <li key={name}>
          <a href={href}>
            <Mark logo={logo} />
            <strong>{packageLabel && <>View <span>{packageLabel}</span> on </>}{name}</strong>
            <span>{description}</span>
            <Icon id="external" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Native radios keep every package reachable even before hydration or without JavaScript. */
export function PackageDirectory({ packages }: { packages: PackageListing[] }) {
  const group = useId();
  return (
    <fieldset className="package-choices">
      <legend>Select a package to update the links below.</legend>
      {packages.map(({ label, name, resources }, index) => (
        <Fragment key={name}>
          <input className="sr" type="radio" name={group} id={group + label} value={name} defaultChecked={index === 0} />
          <label htmlFor={group + label} data-package={label}>{label}</label>
          <div className="package-links" data-package={label}>
            <code>{name}</code>
            <Directory resources={resources} packageLabel={label} />
          </div>
        </Fragment>
      ))}
    </fieldset>
  );
}
