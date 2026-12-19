import type { Plugin } from 'vite';
import { PRODUCT_NAME } from './src/brand';

/** Replaces every %PRODUCT_NAME% placeholder in index.html with the product name. */
export function applyBrand(html: string, name: string): string {
  return html.replaceAll('%PRODUCT_NAME%', name);
}

export function brandPlugin(): Plugin {
  return {
    name: 'product-name',
    transformIndexHtml: (html) => applyBrand(html, PRODUCT_NAME),
  };
}
