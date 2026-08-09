/**
 * Collecteur de page.
 *
 * `collectPage` est injectée dans l'onglet actif via `chrome.scripting.executeScript`
 * (permission `activeTab`, donc uniquement sur action explicite de l'analyste).
 * Chrome sérialise la fonction : elle doit rester **totalement autonome**,
 * sans variable de fermeture ni import.
 *
 * Elle ne fait que collecter du texte brut ; l'extraction des indicateurs a
 * lieu côté service worker, avec le moteur commun.
 */

/** @returns {{url:string,title:string,text:string,links:string[],metas:string[],truncated:boolean}} */
export function collectPage() {
  const MAX_TEXT = 500_000;
  const MAX_LINKS = 3000;

  const pick = (selector, attribute) =>
    [...document.querySelectorAll(selector)]
      .map((element) => element.getAttribute(attribute) || '')
      .filter(Boolean);

  const rawText = document.body?.innerText ?? document.documentElement?.textContent ?? '';
  const truncated = rawText.length > MAX_TEXT;

  const links = [...new Set([...pick('a[href]', 'href'), ...pick('[src]', 'src')])].slice(0, MAX_LINKS);

  const metas = [...document.querySelectorAll('meta[name], meta[property]')]
    .map((meta) => {
      const key = meta.getAttribute('name') || meta.getAttribute('property') || '';
      const content = meta.getAttribute('content') || '';
      return content ? `${key}: ${content}` : '';
    })
    .filter(Boolean);

  // Commentaires HTML : y traînent souvent des chemins internes ou des adresses.
  const comments = [];
  try {
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_COMMENT);
    let node;
    let guard = 0;
    while ((node = walker.nextNode()) && guard < 500) {
      const value = (node.nodeValue || '').trim();
      if (value) comments.push(value);
      guard += 1;
    }
  } catch {
    /* certains documents (XML, sandbox) refusent le TreeWalker */
  }

  return {
    url: location.href,
    title: document.title || location.hostname,
    text: rawText.slice(0, MAX_TEXT),
    links,
    metas,
    comments,
    truncated,
  };
}
