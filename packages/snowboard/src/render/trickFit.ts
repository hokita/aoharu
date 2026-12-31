type TrickLine = Pick<
  HTMLElement,
  'scrollWidth' | 'clientWidth' | 'toggleAttribute' | 'textContent'
>;

export function showTrick(element: TrickLine | null, text: string) {
  if (!element || element.textContent === text) return;
  element.textContent = text;
  element.toggleAttribute('data-small', false);
  element.toggleAttribute('data-small', element.scrollWidth > element.clientWidth);
}
