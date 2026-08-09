/**
 * Petites aides d'interface communes au panneau, au popup et aux options.
 * Pas de framework : DOM natif, création d'éléments sans `innerHTML` pour
 * éviter toute injection depuis un contenu de page analysé.
 */
import { getSettings } from './storage.js';

/** Crée un élément. `children` accepte des nœuds ou des chaînes. */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Vide un conteneur. */
export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/** Appelle le service worker et déballe la réponse. */
export async function call(type, payload = {}) {
  const response = await chrome.runtime.sendMessage({ type, payload });
  if (!response?.ok) throw new Error(response?.error ?? 'Le service worker n\'a pas répondu');
  return response.result;
}

/** Applique le thème enregistré (`auto` suit le système). */
export async function applyTheme() {
  const { theme } = await getSettings();
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

/** Barre d'état : message éphémère. */
export function makeStatus(node) {
  let timer = null;
  return (message, tone = 'info', sticky = false) => {
    if (!node) return;
    node.textContent = message ?? '';
    node.dataset.tone = tone;
    clearTimeout(timer);
    if (message && !sticky) timer = setTimeout(() => { node.textContent = ''; node.dataset.tone = 'info'; }, 4000);
  };
}

/** Copie dans le presse-papiers, avec repli si l'API est refusée. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', { class: 'visually-hidden' });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand?.('copy') ?? false;
    area.remove();
    return ok;
  }
}

/** Déclenche le téléchargement d'un contenu texte. */
export function downloadText(fileName, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Date courte lisible. */
export function shortDate(value) {
  return new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Vérifie l'accès à la page active (permission d'hôte facultative). */
export async function hasBroadHostAccess() {
  try {
    return await chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] });
  } catch {
    return false;
  }
}

/** Demande la permission d'hôte facultative (doit venir d'un clic). */
export async function requestBroadHostAccess() {
  try {
    return await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] });
  } catch {
    return false;
  }
}
