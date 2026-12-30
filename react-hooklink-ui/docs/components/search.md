<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Search

`SearchField` is an `<input type="search">`. Its clear button is shown only when there is something to clear, is
at least 24 pixels square, and puts focus back in the field. Escape also clears. `onSearch(value)` is called when
Enter is pressed. It works bound, controlled and uncontrolled.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function SearchField<T extends object>(props: SearchFieldProps<T>): react.ReactNode

type SearchFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type' | 'classNames'> & {
    /** The name of the button that empties the field. Default: "Clear search". */
    clearLabel?: string;
    /** Called with the text when Enter is pressed. */
    onSearch?: (value: string) => void;
    classNames?: ClassNames<SearchFieldPart>;
}

type TextFieldProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    type?: 'text' | 'email' | 'tel' | 'url' | 'search' | 'password';
    classNames?: ClassNames<TextFieldPart>;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type SearchFieldPart = TextFieldPart | 'search' | 'clear'
```
