export function Sandbox() {
  const inner = new URLSearchParams(location.search).get('inner');

  // Without allow-same-origin, the frame may not use cookies or storage.
  return <iframe title="sandboxed" sandbox="allow-scripts" src={`?case=${inner}`} />;
}
