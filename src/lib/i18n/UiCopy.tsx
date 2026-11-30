'use client';

import { cloneElement, isValidElement, type ReactNode } from 'react';
import { useUiLanguage } from './language';
import { translateUi } from './messages';

const displayAttributes = ['aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'title', 'alt', 'label'];
const renderText = (value: string) => translateUi(value, 'en');

function localize(node: ReactNode): ReactNode {
  if (typeof node === 'string') return renderText(node);
  if (Array.isArray(node)) {
    if (node.length > 1 && node.every(child => typeof child === 'string' || typeof child === 'number')) {
      const sentence = node.join('');
      const localized = renderText(sentence);
      if (sentence !== localized) return localized;
    }
    let changed = false;
    const children = node.map(child => {
      const next = localize(child);
      if (next !== child) changed = true;
      return next;
    });
    return changed ? children : node;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  const props = node.props;
  if (node.type === UiCopy || props.translate === 'no' || props.lang === 'ko') return node;
  if (typeof node.type === 'string' && ['code', 'pre', 'script', 'style'].includes(node.type)) return node;
  const updates: Record<string, unknown> = {};
  for (const attribute of displayAttributes) {
    // Components may use title or label for selection, layout or storage.
    // Their own presentation boundary translates these at the final element.
    if (typeof node.type !== 'string' && (attribute === 'title' || attribute === 'label')) continue;
    const value = props[attribute];
    if (typeof value !== 'string') continue;
    const localized = renderText(value);
    if (value !== localized) updates[attribute] = localized;
  }
  if (node.type !== 'textarea' && props.children != null) {
    const original = props.children as ReactNode;
    const children = localize(original);
    if (children !== original) {
      // The DOM uses the label as an option's implicit submitted value.
      if (node.type === 'option' && props.value === undefined && typeof original === 'string') updates.value = original;
      // Preserve authored JSX siblings as static children, including their implicit keys.
      return Array.isArray(children)
        ? cloneElement(node, updates, ...children)
        : cloneElement(node, updates, children);
    }
  }
  return Object.keys(updates).length ? cloneElement(node, updates) : node;
}

/** Localize rendered interface copy while preserving form values, links and event handlers. */
export function UiCopy({ children }: { children: ReactNode }) {
  const { lang } = useUiLanguage();
  return <>{lang === 'en' ? localize(children) : children}</>;
}
