const NO_TOUCH_SELECTION = {
  '-webkit-user-select': 'none',
  'user-select': 'none',
  '-webkit-touch-callout': 'none',
  '-webkit-tap-highlight-color': 'transparent',
};

export interface StyledRoot {
  style: {
    getPropertyValue(name: string): string;
    setProperty(name: string, value: string): void;
    removeProperty(name: string): string;
  };
}

export function blockTouchSelection(root: StyledRoot): () => void {
  const before = Object.keys(NO_TOUCH_SELECTION).map(
    (name) => [name, root.style.getPropertyValue(name)] as const,
  );
  for (const [name, value] of Object.entries(NO_TOUCH_SELECTION))
    root.style.setProperty(name, value);
  return () => {
    for (const [name, value] of before) {
      if (value === '') root.style.removeProperty(name);
      else root.style.setProperty(name, value);
    }
  };
}
