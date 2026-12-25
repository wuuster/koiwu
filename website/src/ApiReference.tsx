import type { HookName } from './catalog';
import { Code } from './Code';
import { Inline } from './Inline';
import { descriptionOf, exampleOf, signatureOf, typesFor } from './library';
import { reference } from './reference';

export function ApiReference({ name }: { name: HookName }) {
  const { params, returns } = reference[name];
  const types = typesFor(name);
  const example = exampleOf(name);

  return (
    <section className="reference">
      <h2 id="api">API reference</h2>
      {descriptionOf(name).map((paragraph) =>
        paragraph.startsWith('- ') ? (
          <ul key={paragraph}>
            {paragraph.slice(2).split('\n- ').map((item) => <li key={item}><Inline text={item} /></li>)}
          </ul>
        ) : (
          <p key={paragraph}><Inline text={paragraph} /></p>
        ),
      )}

      {example && (
        <>
          <h3>Example</h3>
          <Code code={example} />
        </>
      )}

      <h3>Signature</h3>
      <Code code={signatureOf(name)} />

      {params.length > 0 && (
        <>
          <h3>Parameters</h3>
          <dl>
            {params.map(([param, description]) => (
              <div key={param}>
                <dt><code>{param}</code></dt>
                <dd><Inline text={description} /></dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <h3>{name === 'FormPathError' ? 'Thrown error' : 'Returns'}</h3>
      <p className="returns"><Inline text={returns} /></p>

      {types && (
        <>
          <h3>Types</h3>
          <Code code={types} />
        </>
      )}
    </section>
  );
}
