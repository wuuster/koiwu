import {useAnnouncer, useClipboard} from '@koiwu/react-hooklink';
import {track} from './analytics';
const paths = {
  share:'M12 16V3m-5 5 5-5 5 5M5 13H3v8h18v-8h-2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  external:'M14 3h7v7m0-7L10 14M10 3H3v18h18v-7',
  ask:'M4 4h16v12H10l-5 4v-4H4ZM8 9h8M8 12h5',
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  down:'M6 9l6 6 6-6',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
  close:'M6 6l12 12M18 6 6 18',
  edit:'m4 16 12-12 4 4-12 12-5 1zM14 6l4 4',
  minus:'M5 12h14',
  plus:'M5 12h14M12 5v14',
  settings:'M10 2h4l.6 2.6 2.2 1.3 2.6-.7 2 3.5-1.9 1.9v2.8l1.9 1.9-2 3.5-2.6-.7-2.2 1.3L14 22h-4l-.6-2.6-2.2-1.3-2.6.7-2-3.5 1.9-1.9v-2.8L2.6 8.7l2-3.5 2.6.7 2.2-1.3L10 2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon:'M20.8 14.4A9 9 0 0 1 9.6 3.2 9 9 0 1 0 20.8 14.4Z',
  menu:'M4 6h16M4 12h16M4 18h16',
  link:'M9 15l6-6 M10 6l2-2a5.66 5.66 0 0 1 8 8l-3 3 M14 18l-2 2a5.66 5.66 0 0 1-8-8l3-3',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  pause:'M9 5v14M15 5v14',
  play:'M7 5l12 7-12 7Z',
  code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  reset:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  copy:'M9 9h11v12H9zM15 6V3H4v12h2',
  check:'m4 12 5 5L20 6'
};
export function Icon({id}:{id:keyof typeof paths}){
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[id]}/></svg>
}
export function Copy({value, label, description}:{value:string;label:string;description?:string}){
  const {copy, copied}=useClipboard(1800);
  const announce=useAnnouncer();
  return <button className="copy" title={description ?? `Copy: ${value}`} aria-label={description} onClick={async()=>{
    if (await copy(value)) { announce('Copied to the clipboard'); track('copy', {kind: 'snippet'}); }
    else window.prompt('Copy this text',value);
  }}><span className="copy-text">{copied?'Copied':label}</span><Icon id={copied?'check':'copy'}/></button>
}

/** A header link that copies the command which adds Hooklink's docs server to Claude Code. */
export function McpCopy({command}:{command:string}){
  const {copy, copied}=useClipboard(1800);
  const announce=useAnnouncer();
  return <button type="button" className="link mcp-copy" title={`Copy: ${command}`} aria-label={copied?'Copied':`Copy the MCP command: ${command}`} onClick={async()=>{
    if (await copy(command)) { announce('Copied to the clipboard'); track('copy', {kind: 'snippet'}); }
    else window.prompt('Copy this text',command);
  }}>{copied?'Copied':<><span className="mcp-short">MCP</span><span className="mcp-long">{command}</span></>}<Icon id={copied?'check':'copy'}/></button>
}
