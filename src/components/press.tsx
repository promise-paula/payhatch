/** A button that can be busy. Unlike `disabled`, being busy doesn't drop the keyboard's place on the page. */
export function Press({ busy = false, onClick, ...rest }: Omit<React.ComponentProps<"button">, "onClick" | "disabled"> & { busy?: boolean; onClick?: () => void }) {
  return <button type="button" {...rest} aria-disabled={busy || undefined} onClick={(e) => { if (busy) e.preventDefault(); else onClick?.(); }} />;
}
