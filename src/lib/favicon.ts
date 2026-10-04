/** Bitcoin logo favicon that follows the active platform accent color. */

const FAVICON_LINK_ID = "app-dynamic-favicon";

/**
 * Classic Bitcoin "B" mark on a filled circle.
 * Path adapted for a 32×32 viewBox.
 */
export function bitcoinFaviconSvg(accent: string): string {
  const fill = accent.replace(/[^#a-fA-F0-9(),.%\s]/g, "") || "#22c55e";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="16" fill="${fill}"/>
  <path fill="#ffffff" d="M22.5 14.2c.3-2.1-1.3-3.2-3.5-4l.7-2.9-1.7-.4-.7 2.8c-.5-.1-.9-.2-1.4-.3l.7-2.8-1.7-.4-.7 2.9c-.4-.1-.8-.2-1.1-.2l-2.4-.6-.5 1.8s1.3.3 1.3.3c.7.2.8.6.8 1l-.8 3.3h.2l-1.1 4.5c-.1.2-.3.6-.8.4 0 0-1.3-.3-1.3-.3l-.9 2 2.3.5c.4.1.8.2 1.2.3l-.7 2.9 1.7.4.7-2.9c.5.1 1 .2 1.4.3l-.7 2.8 1.7.4.7-2.9c3 .6 5.2.3 6.2-2.4.8-2.1 0-3.4-1.6-4.2 1.1-.3 2-1 2.2-2.6zm-3.9 5.5c-.5 2.2-4.2 1-5.4.7l1-3.9c1.2.3 5 .9 4.4 3.2zm.6-5.6c-.5 2-3.5 1-4.5.7l.9-3.5c1 .2 4.2.7 3.6 2.8z"/>
</svg>`;
}

export function bitcoinFaviconDataUrl(accent: string): string {
  return `data:image/svg+xml,${encodeURIComponent(bitcoinFaviconSvg(accent))}`;
}

export function applyFavicon(accent: string): void {
  if (typeof document === "undefined") return;

  const href = bitcoinFaviconDataUrl(accent);

  let link = document.getElementById(FAVICON_LINK_ID) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = FAVICON_LINK_ID;
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.appendChild(link);
  }
  link.href = href;

  // Keep any Next.js-injected icon links in sync so the tab updates reliably.
  document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]').forEach((el) => {
    if (el.id !== FAVICON_LINK_ID) {
      el.href = href;
      el.type = "image/svg+xml";
    }
  });
}
