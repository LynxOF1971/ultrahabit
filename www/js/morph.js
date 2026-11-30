// Updates the page in place instead of replacing it.
//
// The screens are written as HTML strings. Swapping them in with innerHTML throws
// every element away, so switches, checkboxes and glass panels flash instead of
// moving. morph() walks the old and new trees side by side and only changes what
// differs: elements that stay keep their state, so CSS transitions play
// (a switch slides, a tick draws, a pill glides).
//
// Matching: elements with data-key (or id) are matched by key, so list items keep
// their identity when they move. Others are matched in order by tag name.
// Elements marked data-keep (e.g. the sliding pill) are left alone.
// Returns the set of newly inserted top-level elements, so they can animate in.

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || n.id || null : null);
const keep = (n) => n.nodeType === 1 && n.hasAttribute('data-keep');
const same = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);

export function morph(target, html) {
  const next = typeof html === 'string' ? Object.assign(document.createElement('template'), { innerHTML: html }).content : html;
  const inserted = new Set();
  morphChildren(target, next, inserted);
  return inserted;
}

function morphChildren(a, b, inserted) {
  const oldNodes = [...a.childNodes].filter((n) => !keep(n));
  const keyed = new Map();
  for (const n of oldNodes) {
    const k = keyOf(n);
    if (k) keyed.set(k, n);
  }
  const used = new Set();
  const result = [];
  let cursor = 0;

  for (const nb of [...b.childNodes]) {
    const k = keyOf(nb);
    let match = null;
    if (k) {
      const c = keyed.get(k);
      if (c && !used.has(c) && same(c, nb)) match = c;
    } else {
      while (cursor < oldNodes.length) {
        const c = oldNodes[cursor++];
        if (used.has(c) || keyOf(c)) continue;
        if (same(c, nb)) {
          match = c;
          break;
        }
      }
    }
    if (match) {
      used.add(match);
      morphNode(match, nb, inserted);
      result.push(match);
    } else {
      if (nb.nodeType === 1) inserted.add(nb);
      result.push(nb);
    }
  }

  for (const n of oldNodes) if (!used.has(n)) n.remove();

  // Put everything in the new order (after any kept nodes at the start).
  let prev = null;
  for (const node of result) {
    let want = prev ? prev.nextSibling : a.firstChild;
    while (want && keep(want)) want = want.nextSibling;
    if (node !== want) a.insertBefore(node, want);
    prev = node;
  }
}

function morphNode(a, b, inserted) {
  if (a.nodeType !== 1) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }

  // attributes
  for (const { name } of [...a.attributes]) {
    if (!b.hasAttribute(name)) a.removeAttribute(name);
  }
  for (const { name, value } of [...b.attributes]) {
    if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  }

  // live form state follows the new markup, like a fresh render would
  if (a.tagName === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') {
      if (a.checked !== b.defaultChecked) a.checked = b.defaultChecked;
    } else if (a.type !== 'file' && a.value !== b.defaultValue) {
      a.value = b.defaultValue;
    }
    if (a.disabled !== b.disabled) a.disabled = b.disabled;
  } else if (a.tagName === 'TEXTAREA' && a.value !== b.defaultValue) {
    a.value = b.defaultValue;
  } else if (a.tagName === 'SELECT') {
    morphChildren(a, b, inserted);
    a.value = b.value;
    return;
  }

  morphChildren(a, b, inserted);
}
