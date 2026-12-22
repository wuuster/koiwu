import { useRovingTabIndex } from '@koiwu/react-hooklink';

const commands = ['bold', 'italic', 'underline', 'strike'] as const;

export function FormatToolbar({ onCommand }: { onCommand: (command: (typeof commands)[number]) => void }) {
  const { getContainerProps, getItemProps } = useRovingTabIndex<HTMLDivElement>();
  return (
    <div role="toolbar" aria-label="Formatting" {...getContainerProps()}>
      {commands.map((command, index) => (
        <button key={command} {...getItemProps(index)} onClick={() => onCommand(command)}>
          {command[0]!.toUpperCase() + command.slice(1)}
        </button>
      ))}
    </div>
  );
}
