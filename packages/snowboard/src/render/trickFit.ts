type TrickLine = Pick<
  HTMLElement,
  'scrollWidth' | 'clientWidth' | 'toggleAttribute' | 'textContent'
>;

export function fitTrick(element: TrickLine | null) {
  if (!element) return;
  element.toggleAttribute('data-small', false);
  element.toggleAttribute('data-small', element.scrollWidth > element.clientWidth);
}

export function showTrick(element: TrickLine | null, text: string) {
  if (!element || element.textContent === text) return;
  element.textContent = text;
  fitTrick(element);
}
