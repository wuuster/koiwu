import { useAnnouncer, useResettableState } from '@koiwu/react-hooklink';
import { RadioGroup, Tooltip } from '@koiwu/react-hooklink-ui/forms';
import { Icon } from './Controls';
import { Mark } from './Directory';
import type { PackageListing, Resource } from './ecosystem';
import type { Block } from './guides';

function Directory({ resources, packageLabel }: { resources: Resource[]; packageLabel?: string }) {
  // A keyboard user can focus a different link while the pointer still rests on a card.
  const [destination, show, hide] = useResettableState<string | null>(null);
  return (
    <ul className="resource-list">
      {resources.map(({ name, href, logo, description }) => (
        <li key={name}>
          <Tooltip
            className="resource-host"
            content={new URL(href).hostname}
            open={destination === href}
            onOpenChange={(open) => {
              if (open) show(href);
              else if (destination === href) hide();
            }}
          >
            {(trigger) => (
              <a href={href} {...trigger}>
                <Mark logo={logo} />
                <strong>{packageLabel && <>View <span>{packageLabel}</span> on </>}{name}</strong>
                <span>{description}</span>
                <Icon id="external" />
              </a>
            )}
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}

/** RadioGroup renders native inputs. CSS follows the checked input even before hydration. */
function PackageDirectory({ packages }: { packages: PackageListing[] }) {
  const announce = useAnnouncer();
  return (
    <div className="package-choices">
      <RadioGroup
        label="Select a package to update the links below."
        classNames={{ root: 'package-picker', input: 'sr' }}
        options={packages.map(({ label, name }) => ({
          value: name,
          label: <span data-package={label}>{label}</span>,
        }))}
        defaultValue={packages[0].name}
        onValueChange={(name) => announce(`Showing links for ${name}.`)}
      />
      {packages.map(({ label, name, resources }) => (
        <div className="package-links" data-package={label} key={name}>
          <code>{name}</code>
          <Directory resources={resources} packageLabel={label} />
        </div>
      ))}
    </div>
  );
}

export type DirectoryProps = { block: Extract<Block, { type: 'directory' | 'package-directory' }> };

export default function DirectoryBlock({ block }: DirectoryProps) {
  return block.type === 'directory'
    ? <Directory resources={block.resources} />
    : <PackageDirectory packages={block.packages} />;
}
