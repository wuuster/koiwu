import { useElement, useElementSize, useScroll } from '@koiwu/react-hooklink';

export function Measure() {
  const [box, boxRef] = useElement<HTMLDivElement>();
  const page = useScroll();
  const inner = useScroll(box);
  const { ref: acrossRef, ...across } = useElementSize<HTMLDivElement>();
  const { ref: downRef, ...down } = useElementSize<HTMLDivElement>();

  return (
    <>
      <p id="page-scroll">
        {page.x},{page.y}
      </p>
      <p id="box-scroll">
        {inner.x},{inner.y}
      </p>
      <div id="box" ref={boxRef} style={{ width: 100, height: 100, overflow: 'auto' }}>
        <div style={{ width: 400, height: 400 }} />
      </div>
      <div ref={acrossRef} style={{ width: 200, height: 50, padding: 10, border: '5px solid' }} />
      <p id="across">
        {across.width}x{across.height}
      </p>
      <div ref={downRef} style={{ width: 60, height: 120, writingMode: 'vertical-rl' }} />
      <p id="down">
        {down.width}x{down.height}
      </p>
      <div style={{ height: 3000 }} />
    </>
  );
}
