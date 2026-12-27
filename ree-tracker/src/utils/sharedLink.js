// What a link people share opens, for the sign-in screen: someone sent one in the class
// chat met "Sign in to continue your board-exam prep", with no sign of what was waiting.
// The router isn't up yet there, so this reads the address itself. Null for any other page.
export function sharedLinkOpens({ pathname, search } = window.location) {
  if (/^\/battle-night\/[^/]/.test(pathname)) return 'a battle night';
  if (/^\/battle\/[^/]/.test(pathname)) return 'a battle';
  if (/^\/daily-five\/?$/.test(pathname)) return 'today’s five questions';
  const params = new URLSearchParams(search);
  if (pathname === '/exams' && params.get('tab') === 'assigned' && params.get('start')) return 'an exam from your reviewer';
  return null;
}
