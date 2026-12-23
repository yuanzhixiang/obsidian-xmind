const ALLOWED_TAGS = new Set([
    'div',
    'p',
    'span',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'ul',
    'ol',
    'li',
    'br',
    'blockquote',
    'code',
    'pre',
    'h1',
    'h2',
    'h3',
    'h4',
]);

function finiteOr(value: number | undefined, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
        ? value
        : fallback;
}

let closeOpenPopover: (() => void) | undefined;

/**
 * Copies the allowed tags of an XMind note (`realHTML`) into `target`.
 * Attributes are dropped on purpose; unknown tags keep only their text.
 */
function copySanitized(
    source: Node,
    target: Node,
    ownerDocument: Document
): void {
    source.childNodes.forEach((child) => {
        if (child.nodeType === 3) {
            target.appendChild(
                ownerDocument.createTextNode(child.textContent ?? '')
            );
            return;
        }

        if (child.nodeType !== 1) {
            return;
        }

        const tag = (child as Element).tagName.toLowerCase();
        if (tag === 'script' || tag === 'style') {
            return;
        }

        if (!ALLOWED_TAGS.has(tag)) {
            copySanitized(child, target, ownerDocument);
            return;
        }

        const copy = ownerDocument.createElement(tag);
        copySanitized(child, copy, ownerDocument);
        target.appendChild(copy);
    });
}

function fillContent(
    body: HTMLElement,
    noteHtml: string | undefined,
    noteText: string
): void {
    const ownerDocument = body.ownerDocument;
    if (noteHtml) {
        const parsed = new DOMParser().parseFromString(noteHtml, 'text/html');
        copySanitized(parsed.body, body, ownerDocument);
        return;
    }

    for (const line of noteText.split('\n')) {
        const paragraph = ownerDocument.createElement('p');
        paragraph.textContent = line;
        body.appendChild(paragraph);
    }
}

/** Opens the note of a topic in a popover under `anchor`; one popover at a time. */
export function openNotePopover(
    anchor: Element,
    point: { x: number; y: number },
    title: string,
    noteHtml: string | undefined,
    noteText: string
): void {
    closeOpenPopover?.();

    const ownerDocument = anchor.ownerDocument;
    const popover = ownerDocument.createElement('div');
    popover.className = 'xmind-note-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', title);

    const heading = ownerDocument.createElement('div');
    heading.className = 'xmind-note-popover-title';
    heading.textContent = title;
    popover.appendChild(heading);

    const body = ownerDocument.createElement('div');
    body.className = 'xmind-note-popover-body';
    fillContent(body, noteHtml, noteText);
    popover.appendChild(body);

    ownerDocument.body.appendChild(popover);

    // The click point, not the icon: selecting the topic can redraw the map
    // and detach the icon, whose rectangle would then be empty.
    const view = ownerDocument.defaultView;
    const root = ownerDocument.documentElement;
    const viewportWidth = finiteOr(
        view?.innerWidth,
        finiteOr(root.clientWidth, 1024)
    );
    const viewportHeight = finiteOr(
        view?.innerHeight,
        finiteOr(root.clientHeight, 768)
    );
    // Layout is set inline: a host may apply the stylesheet only after the
    // popover is in the page (scoped plugin CSS), and `offsetWidth` would then
    // measure an unstyled, full-width element.
    const width = Math.min(420, viewportWidth - 16);
    popover.style.setProperty('position', 'fixed');
    popover.style.setProperty('box-sizing', 'border-box');
    popover.style.setProperty('z-index', '1000');
    popover.style.setProperty('width', `${Math.round(width)}px`);
    const pointX = finiteOr(point.x, 0);
    const pointY = finiteOr(point.y, 0);
    const left = Math.max(8, Math.min(pointX - 16, viewportWidth - width - 8));
    const top = Math.min(pointY + 14, Math.max(8, viewportHeight - 120));
    popover.style.setProperty('right', 'auto');
    popover.style.setProperty('bottom', 'auto');
    popover.style.setProperty('left', `${Math.round(left)}px`);
    popover.style.setProperty('top', `${Math.round(top)}px`);
    popover.style.setProperty(
        'max-height',
        `${Math.round(Math.max(120, viewportHeight - top - 12))}px`
    );

    const controller = new AbortController();
    const close = (): void => {
        popover.remove();
        controller.abort();
        if (closeOpenPopover === close) {
            closeOpenPopover = undefined;
        }
    };
    ownerDocument.addEventListener(
        'pointerdown',
        (event: Event) => {
            const target = event.target as Node | null;
            if (
                target &&
                (popover.contains(target) ||
                    anchor.contains(target) ||
                    (target instanceof Element &&
                        target.closest('.xmind-topic-note')))
            ) {
                return;
            }
            close();
        },
        { capture: true, signal: controller.signal }
    );
    ownerDocument.addEventListener(
        'keydown',
        (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
            }
        },
        { capture: true, signal: controller.signal }
    );
    closeOpenPopover = close;
}

export function closeNotePopover(): void {
    closeOpenPopover?.();
}
