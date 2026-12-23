import { XMindDocumentSheet, XMindTopicNode } from '../xmind-document';
import {
    translateXMind,
    XMindLocale,
} from '../../i18n';
import {
    createXMindStyleResolver,
    XMindResolvedTopicStyle,
    XMindStyleResolver,
    XMindTopicStyleRole,
} from './style-resolver';

/** A run of a text line that has its own style (XMind `attributedTitle` span). */
export interface MindMapTextSegment {
    text: string;
    color?: string;
    textDecoration?: string;
    fontWeight?: string;
    fontStyle?: string;
    fontFamily?: string;
    fontSize?: string;
}

export interface MindMapTextLine {
    text: string;
    x: number;
    y: number;
    /** Only set when the topic has styled spans; the texts add up to `text`. */
    segments?: MindMapTextSegment[];
}

export interface MindMapLabelLine {
    text: string;
    x: number;
    y: number;
    width: number;
}

export interface MindMapImageLayout {
    dataUrl: string;
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * Where the icons that sit in the text line are drawn, relative to the topic
 * centre. Markers go in front of the text, link, note and other icons at the
 * end, as in XMind.
 */
export interface MindMapInlineIcons {
    leftX: number;
    rightX: number;
    y: number;
}

export type MindMapToggleControlKind = 'count' | 'ellipsis' | 'collapse';
export type MindMapLayoutTopicRole = 'topic' | 'floatingTopic' | 'calloutTopic';

export interface MindMapLayoutTopic {
    topic: XMindTopicNode;
    x: number;
    y: number;
    width: number;
    height: number;
    depth: number;
    direction: -1 | 0 | 1;
    branchIndex: number;
    role: MindMapLayoutTopicRole;
    hiddenDescendantCount: number;
    canToggleChildren: boolean;
    isExpanded: boolean;
    hasHiddenChildren: boolean;
    toggleControlX: number;
    toggleControlY: number;
    toggleControlKind: MindMapToggleControlKind | null;
    resolvedStyle: XMindResolvedTopicStyle;
    markerIds: string[];
    numberingText?: string;
    numberingWidth: number;
    taskText?: string;
    taskWidth: number;
    attachmentCount: number;
    equationText?: string;
    audioText?: string;
    hasLink: boolean;
    noteText?: string;
    noteHtml?: string;
    inlineIcons: MindMapInlineIcons;
    labels: MindMapLabelLine[];
    image?: MindMapImageLayout;
    lines: MindMapTextLine[];
    children: MindMapLayoutTopic[];
    callouts: MindMapLayoutTopic[];
}

export interface MindMapBounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface MindMapLayout {
    root: MindMapLayoutTopic;
    floatingTopics: MindMapLayoutTopic[];
    bounds: MindMapBounds;
}

export interface MindMapLayoutOptions {
    expandedTopicIds?: ReadonlySet<string>;
    collapsedTopicIds?: ReadonlySet<string>;
    locale?: XMindLocale;
}

interface DraftTopic {
    topic: XMindTopicNode;
    width: number;
    height: number;
    lines: string[];
    branchIndex: number;
    role: MindMapLayoutTopicRole;
    hiddenDescendantCount: number;
    canToggleChildren: boolean;
    isExpanded: boolean;
    hasHiddenChildren: boolean;
    toggleControlX: number;
    toggleControlY: number;
    toggleControlKind: MindMapToggleControlKind | null;
    resolvedStyle: XMindResolvedTopicStyle;
    markerIds: string[];
    numberingText?: string;
    numberingWidth: number;
    taskText?: string;
    taskWidth: number;
    attachmentCount: number;
    equationText?: string;
    audioText?: string;
    extraIconCount: number;
    hasLink: boolean;
    noteText?: string;
    noteHtml?: string;
    leftIconWidth: number;
    rightIconWidth: number;
    horizontalPadding: number;
    textWidth: number;
    labelTexts: string[];
    labelWidths: number[];
    imageDataUrl?: string;
    imageWidth: number;
    imageHeight: number;
    subtreeHeight: number;
    children: DraftTopic[];
    callouts: DraftTopic[];
}

const RIGHT_SIDE_ROOT_STRUCTURES = new Set([
    'org.xmind.ui.map.clockwise',
    'org.xmind.ui.logic.right',
]);
const FOLDED_TOPIC_BRANCH = 'folded';
const MIN_NODE_WIDTH = 104;
const ROOT_MIN_NODE_WIDTH = 220;
const MAX_NODE_WIDTH = 400;
const ROOT_MAX_NODE_WIDTH = 480;
const HORIZONTAL_PADDING = 18;
const VERTICAL_PADDING = 8;
const ROOT_HORIZONTAL_PADDING = 26;
const ROOT_VERTICAL_PADDING = 16;
const HORIZONTAL_GAP = 92;
const VERTICAL_GAP = 14;
const ROOT_BRANCH_GAP = 72;
const SUMMARY_MARKER_OUTSET = 34;
const SUMMARY_LABEL_OUTSET = 220;
const CALLOUT_GAP = 48;
const FLOATING_FALLBACK_GAP = 140;
const MARKER_ROW_HEIGHT = 18;
const LABEL_ROW_HEIGHT = 20;
const LABEL_HORIZONTAL_PADDING = 8;
const LABEL_GAP = 6;
const MAX_RENDERED_MARKERS = 6;
const NUMBERING_HORIZONTAL_PADDING = 12;
const MIN_NUMBERING_WIDTH = 26;
const TASK_HORIZONTAL_PADDING = 10;
const MIN_TASK_WIDTH = 34;
const IMAGE_DEFAULT_WIDTH = 120;
const IMAGE_DEFAULT_HEIGHT = 80;
const IMAGE_GAP = 8;
const INLINE_ICON_SLOT = 16;
const INLINE_ICON_GAP = 4;
const INLINE_ICON_TEXT_GAP = 6;

function inlineIconsWidth(count: number): number {
    return count > 0
        ? count * INLINE_ICON_SLOT +
              (count - 1) * INLINE_ICON_GAP +
              INLINE_ICON_TEXT_GAP
        : 0;
}

function measureCharacter(char: string, fontSize: number): number {
    const baseWidth = char.charCodeAt(0) > 255 ? 0.92 : 0.52;
    return fontSize * baseWidth;
}

function measureText(text: string, fontSize: number): number {
    return Array.from(text).reduce(
        (width, char) => width + measureCharacter(char, fontSize),
        0
    );
}

function labelWidth(text: string): number {
    return Math.max(
        24,
        measureText(text, 11) + LABEL_HORIZONTAL_PADDING * 2
    );
}

function numberingWidth(text: string | undefined): number {
    return text
        ? Math.max(
              MIN_NUMBERING_WIDTH,
              measureText(text, 10) + NUMBERING_HORIZONTAL_PADDING * 2
          )
        : 0;
}

function taskWidth(text: string | undefined): number {
    return text
        ? Math.max(
              MIN_TASK_WIDTH,
              measureText(text, 10) + TASK_HORIZONTAL_PADDING * 2
          )
        : 0;
}

function resolveImageSize(
    topic: XMindTopicNode,
    maxWidth: number
): { width: number; height: number } | undefined {
    if (!topic.image?.dataUrl) {
        return undefined;
    }

    const rawWidth = Math.max(1, topic.image.width ?? IMAGE_DEFAULT_WIDTH);
    const rawHeight = Math.max(1, topic.image.height ?? IMAGE_DEFAULT_HEIGHT);
    const scale = Math.min(1, maxWidth / rawWidth);

    return {
        width: rawWidth * scale,
        height: rawHeight * scale,
    };
}

function wrapParagraph(
    text: string,
    maxWidth: number,
    fontSize: number
): string[] {
    const lines: string[] = [];
    let current = '';
    let currentWidth = 0;
    // Index in `current` after the last space, where a line may be broken.
    let breakAt = -1;

    for (const char of Array.from(text)) {
        const charWidth = measureCharacter(char, fontSize);
        if (current && currentWidth + charWidth > maxWidth) {
            if (char === ' ') {
                lines.push(current.replace(/\s+$/, ''));
                current = '';
                currentWidth = 0;
                breakAt = -1;
                continue;
            }

            if (breakAt > 0) {
                // Break at the last space instead of inside a word.
                lines.push(current.slice(0, breakAt).replace(/\s+$/, ''));
                current = current.slice(breakAt);
            } else {
                lines.push(current);
                current = '';
            }
            currentWidth = measureText(current, fontSize);
            breakAt = -1;
        }

        current += char;
        currentWidth += charWidth;
        if (char === ' ') {
            breakAt = current.length;
        }
    }

    if (current) {
        lines.push(current);
    }

    return lines;
}

function wrapText(
    text: string,
    maxWidth: number,
    fontSize: number,
    locale: XMindLocale
): string[] {
    const fallbackText = translateXMind(locale, 'newTopicTitle');
    const lines: string[] = [];
    for (const paragraph of (text || fallbackText)
        .replace(/\r\n?/g, '\n')
        .split('\n')) {
        lines.push(
            ...(paragraph === ''
                ? ['']
                : wrapParagraph(paragraph, maxWidth, fontSize))
        );
    }

    // A trailing line break in the title does not add an empty line.
    while (lines.length > 1 && lines[lines.length - 1] === '') {
        lines.pop();
    }

    return lines.length > 0 ? lines : [fallbackText];
}

function countDescendants(topic: XMindTopicNode): number {
    return topic.children.reduce(
        (sum, child) => sum + 1 + countDescendants(child),
        0
    );
}

function isTopicExpanded(
    topic: XMindTopicNode,
    expandedTopicIds: ReadonlySet<string>,
    collapsedTopicIds: ReadonlySet<string>
): boolean {
    if (topic.children.length === 0) {
        return false;
    }

    if (collapsedTopicIds.has(topic.id)) {
        return false;
    }

    if (expandedTopicIds.has(topic.id)) {
        return true;
    }

    return topic.branch !== FOLDED_TOPIC_BRANCH;
}

function getVisibleChildren(
    topic: XMindTopicNode,
    expandedTopicIds: ReadonlySet<string>,
    collapsedTopicIds: ReadonlySet<string>
): XMindTopicNode[] {
    return isTopicExpanded(topic, expandedTopicIds, collapsedTopicIds)
        ? topic.children
        : [];
}

function getToggleControlKind(
    isExpanded: boolean,
    hiddenDescendantCount: number
): MindMapToggleControlKind | null {
    if (isExpanded) {
        return 'collapse';
    }

    if (hiddenDescendantCount > 999) {
        return 'ellipsis';
    }

    if (hiddenDescendantCount > 0) {
        return 'count';
    }

    return null;
}

function createDraft(
    topic: XMindTopicNode,
    depth: number,
    styleResolver: XMindStyleResolver,
    expandedTopicIds: ReadonlySet<string>,
    collapsedTopicIds: ReadonlySet<string>,
    locale: XMindLocale,
    branchIndex = 0,
    role: XMindTopicStyleRole = 'topic'
): DraftTopic {
    const isRoot = depth === 0;
    const style = styleResolver.resolveTopicStyle(
        topic,
        depth,
        branchIndex,
        role
    );
    const canToggleChildren = !isRoot && topic.children.length > 0;
    const isExpanded =
        canToggleChildren &&
        isTopicExpanded(topic, expandedTopicIds, collapsedTopicIds);
    const horizontalPadding = isRoot
        ? ROOT_HORIZONTAL_PADDING
        : HORIZONTAL_PADDING;
    const verticalPadding = isRoot ? ROOT_VERTICAL_PADDING : VERTICAL_PADDING;
    const lineHeight = style.lineHeight;
    const markerIds = topic.markerIds.slice(0, MAX_RENDERED_MARKERS);
    const numberingText = topic.numberingText;
    const resolvedNumberingWidth = numberingWidth(numberingText);
    const taskText = topic.taskInfo?.text;
    const resolvedTaskWidth = taskWidth(taskText);
    const attachmentCount = topic.attachmentCount;
    const equationText = topic.equationText;
    const audioText = topic.audioText;
    const extraIconCount =
        (attachmentCount > 0 ? 1 : 0) +
        (equationText ? 1 : 0) +
        (audioText ? 1 : 0);
    const hasLink = topic.href !== undefined;
    const noteText = topic.noteText;
    const noteHtml = topic.noteHtml;
    const labelTexts = topic.labelTexts;
    const labelWidths = labelTexts.map(labelWidth);
    const labelRowWidth =
        labelWidths.reduce((sum, width) => sum + width, 0) +
        Math.max(0, labelWidths.length - 1) * LABEL_GAP;
    // Markers sit in front of the text, link/note/attachment icons at the end;
    // only numbering and task info keep a row of their own above the text.
    const leftIconWidth = inlineIconsWidth(markerIds.length);
    const rightIconWidth = inlineIconsWidth(
        extraIconCount + (hasLink ? 1 : 0) + (noteText ? 1 : 0)
    );
    const metadataItemCount = (numberingText ? 1 : 0) + (taskText ? 1 : 0);
    const markerRowWidth =
        resolvedNumberingWidth +
        resolvedTaskWidth +
        Math.max(0, metadataItemCount - 1) * 4;
    const minWidth = isRoot ? ROOT_MIN_NODE_WIDTH : MIN_NODE_WIDTH;
    const customWidth =
        topic.customWidth !== undefined && topic.customWidth > 0
            ? Math.max(40, topic.customWidth)
            : undefined;
    const maxTextWidth = Math.max(
        8,
        (customWidth ?? (isRoot ? ROOT_MAX_NODE_WIDTH : MAX_NODE_WIDTH)) -
            horizontalPadding * 2 -
            leftIconWidth -
            rightIconWidth
    );
    const imageSize = resolveImageSize(topic, maxTextWidth);
    const imageBlockHeight = imageSize ? imageSize.height + IMAGE_GAP : 0;
    // An untitled topic that shows an image draws no placeholder text.
    const lines =
        topic.title || !imageSize
            ? wrapText(topic.title, maxTextWidth, style.fontSize, locale)
            : [];
    const textWidth = Math.max(
        0,
        ...lines.map((line) => measureText(line, style.fontSize))
    );
    const width =
        customWidth ??
        Math.max(
            minWidth,
            Math.max(
                textWidth + leftIconWidth + rightIconWidth,
                labelRowWidth,
                markerRowWidth,
                imageSize?.width ?? 0
            ) +
                horizontalPadding * 2
        );
    const markerHeight = metadataItemCount > 0 ? MARKER_ROW_HEIGHT : 0;
    const labelsHeight = labelTexts.length > 0 ? LABEL_ROW_HEIGHT : 0;
    const height =
        markerHeight +
        lines.length * lineHeight +
        imageBlockHeight +
        labelsHeight +
        verticalPadding * 2;
    const children = getVisibleChildren(
        topic,
        expandedTopicIds,
        collapsedTopicIds
    ).map((child, index) =>
        createDraft(
            child,
            depth + 1,
            styleResolver,
            expandedTopicIds,
            collapsedTopicIds,
            locale,
            depth === 0 ? index : branchIndex
        )
    );
    const callouts = (topic.childrenByType.callout ?? []).map(
        (callout, index) =>
            createDraft(
                callout,
                depth + 1,
                styleResolver,
                expandedTopicIds,
                collapsedTopicIds,
                locale,
                depth === 0 ? index : branchIndex,
                'calloutTopic'
            )
    );
    const childrenHeight =
        children.reduce((sum, child) => sum + child.subtreeHeight, 0) +
        Math.max(0, children.length - 1) * VERTICAL_GAP;
    const hiddenDescendantCount =
        canToggleChildren && !isExpanded ? countDescendants(topic) : 0;
    const hasHiddenChildren = hiddenDescendantCount > 0;

    return {
        topic,
        width,
        height,
        lines,
        branchIndex,
        role,
        hiddenDescendantCount,
        canToggleChildren,
        isExpanded,
        hasHiddenChildren,
        toggleControlX: 0,
        toggleControlY: 0,
        toggleControlKind: getToggleControlKind(
            isExpanded,
            hiddenDescendantCount
        ),
        resolvedStyle: style,
        markerIds,
        numberingText,
        numberingWidth: resolvedNumberingWidth,
        taskText,
        taskWidth: resolvedTaskWidth,
        attachmentCount,
        equationText,
        audioText,
        extraIconCount,
        hasLink,
        noteText,
        noteHtml,
        leftIconWidth,
        rightIconWidth,
        horizontalPadding,
        textWidth,
        labelTexts,
        labelWidths,
        imageDataUrl: topic.image?.dataUrl,
        imageWidth: imageSize?.width ?? 0,
        imageHeight: imageSize?.height ?? 0,
        subtreeHeight: Math.max(height, childrenHeight),
        children,
        callouts,
    };
}

function splitRootChildren(children: DraftTopic[]): {
    left: DraftTopic[];
    right: DraftTopic[];
} {
    if (children.length <= 1) {
        return { left: [], right: children };
    }

    // XMind's clockwise map keeps about a third of the main topics on the
    // right (4 of 14, 2 of 6 in real files) and puts the rest on the left.
    const rightCount = Math.max(1, Math.floor(children.length / 3));
    return {
        left: children.slice(rightCount),
        right: children.slice(0, rightCount),
    };
}

function hasMetadataRow(draft: DraftTopic): boolean {
    return Boolean(draft.numberingText) || Boolean(draft.taskText);
}

function createTextLines(draft: DraftTopic): MindMapTextLine[] {
    const lineHeight = draft.resolvedStyle.lineHeight;
    const textHeight = draft.lines.length * lineHeight;
    const imageBlockHeight =
        draft.imageHeight > 0 ? draft.imageHeight + IMAGE_GAP : 0;
    const hasMarkerRow = hasMetadataRow(draft);
    const metadataHeight =
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        imageBlockHeight +
        (draft.labelTexts.length > 0 ? LABEL_ROW_HEIGHT : 0);
    const firstY =
        -(textHeight + metadataHeight) / 2 +
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        lineHeight * 0.72;
    // The text area lies between the icons at both ends of the line.
    const areaLeft =
        -draft.width / 2 + draft.horizontalPadding + draft.leftIconWidth;
    const areaRight =
        draft.width / 2 - draft.horizontalPadding - draft.rightIconWidth;
    const textAlign = draft.resolvedStyle.textAlign;
    const x =
        textAlign === 'left'
            ? areaLeft
            : textAlign === 'right'
              ? areaRight
              : (areaLeft + areaRight) / 2;

    const segmentsByLine = createLineSegments(
        draft.topic.attributedTitle,
        draft.lines
    );

    return draft.lines.map((text, index) => {
        const line: MindMapTextLine = {
            text,
            x,
            y: firstY + index * lineHeight,
        };
        const segments = segmentsByLine[index];
        if (segments) {
            line.segments = segments;
        }
        return line;
    });
}

function spanString(span: Record<string, unknown>, key: string): string | undefined {
    const value = span[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
}

/** `#RRGGBBAA` is written by XMind; SVG fill wants `#RRGGBB`. */
function spanColor(value: string | undefined): string | undefined {
    if (value && /^#[0-9a-fA-F]{8}$/.test(value)) {
        return value.slice(0, 7);
    }
    return value;
}

/**
 * Maps the styled spans of `attributedTitle` onto the wrapped lines. Returns
 * an empty array when no span carries a style or the spans do not match the
 * wrapped text, so the plain line is drawn instead.
 */
function createLineSegments(
    attributedTitle: unknown[] | undefined,
    lines: string[]
): Array<MindMapTextSegment[] | undefined> {
    if (!attributedTitle || attributedTitle.length === 0) {
        return [];
    }

    const chars: MindMapTextSegment[] = [];
    let fullText = '';
    let styled = false;
    for (const raw of attributedTitle) {
        if (typeof raw !== 'object' || raw === null) {
            continue;
        }
        const span = raw as Record<string, unknown>;
        const text = typeof span.text === 'string' ? span.text : '';
        const style: MindMapTextSegment = { text: '' };
        const color = spanColor(spanString(span, 'fo:color'));
        const decoration = spanString(span, 'fo:text-decoration');
        const weight = spanString(span, 'fo:font-weight');
        const fontStyle = spanString(span, 'fo:font-style');
        const family = spanString(span, 'fo:font-family');
        const size = spanString(span, 'fo:font-size');
        if (color) {style.color = color;}
        if (decoration) {style.textDecoration = decoration;}
        if (weight) {style.fontWeight = weight;}
        if (fontStyle) {style.fontStyle = fontStyle;}
        if (family) {style.fontFamily = family;}
        if (size) {style.fontSize = size;}
        styled = styled || Object.keys(style).length > 1;
        const length = Array.from(text).length;
        for (let index = 0; index < length; index += 1) {
            chars.push(style);
        }
        fullText += text;
    }
    if (!styled) {
        return [];
    }

    // Wrapping drops the blanks it breaks at, so find each line in the text.
    const result: Array<MindMapTextSegment[] | undefined> = [];
    let cursor = 0;
    for (const line of lines) {
        const start = fullText.indexOf(line, cursor);
        if (start < 0) {
            return [];
        }
        const segments: MindMapTextSegment[] = [];
        let current: MindMapTextSegment | undefined;
        let currentStyle: MindMapTextSegment | undefined;
        const lineChars = Array.from(line);
        const textChars = Array.from(fullText.slice(0, start)).length;
        lineChars.forEach((char, index) => {
            const style = chars[textChars + index] as MindMapTextSegment | undefined;
            if (!style) {
                return;
            }
            if (current && currentStyle === style) {
                current.text += char;
                return;
            }
            current = { ...style, text: char };
            currentStyle = style;
            segments.push(current);
        });
        result.push(segments);
        cursor = start + line.length;
    }
    return result;
}

function createInlineIcons(draft: DraftTopic): MindMapInlineIcons {
    const lineHeight = draft.resolvedStyle.lineHeight;
    const lines = createTextLines(draft);
    const y =
        lines.length > 0
            ? ((lines[0]?.y ?? 0) + (lines[lines.length - 1]?.y ?? 0)) / 2 -
              lineHeight * 0.22
            : 0;

    return {
        leftX: -draft.width / 2 + draft.horizontalPadding,
        rightX: draft.width / 2 - draft.horizontalPadding,
        y,
    };
}

function createLabelLines(draft: DraftTopic): MindMapLabelLine[] {
    if (draft.labelTexts.length === 0) {
        return [];
    }

    const textHeight = draft.lines.length * draft.resolvedStyle.lineHeight;
    const hasMarkerRow = hasMetadataRow(draft);
    const imageBlockHeight =
        draft.imageHeight > 0 ? draft.imageHeight + IMAGE_GAP : 0;
    const totalHeight =
        textHeight +
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        imageBlockHeight +
        LABEL_ROW_HEIGHT;
    const totalWidth =
        draft.labelWidths.reduce((sum, width) => sum + width, 0) +
        Math.max(0, draft.labelWidths.length - 1) * LABEL_GAP;
    let nextX = -totalWidth / 2;
    const y =
        -totalHeight / 2 +
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        textHeight +
        imageBlockHeight +
        LABEL_ROW_HEIGHT / 2;

    return draft.labelTexts.map((text, index) => {
        const width = draft.labelWidths[index] ?? labelWidth(text);
        const label = {
            text,
            x: nextX + width / 2,
            y,
            width,
        };
        nextX += width + LABEL_GAP;
        return label;
    });
}

function createImageLayout(draft: DraftTopic): MindMapImageLayout | undefined {
    if (!draft.imageDataUrl || draft.imageWidth <= 0 || draft.imageHeight <= 0) {
        return undefined;
    }

    const textHeight = draft.lines.length * draft.resolvedStyle.lineHeight;
    const hasMarkerRow = hasMetadataRow(draft);
    const totalHeight =
        textHeight +
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        draft.imageHeight +
        IMAGE_GAP +
        (draft.labelTexts.length > 0 ? LABEL_ROW_HEIGHT : 0);
    const y =
        -totalHeight / 2 +
        (hasMarkerRow ? MARKER_ROW_HEIGHT : 0) +
        textHeight +
        IMAGE_GAP +
        draft.imageHeight / 2;

    return {
        dataUrl: draft.imageDataUrl,
        x: 0,
        y,
        width: draft.imageWidth,
        height: draft.imageHeight,
    };
}

function placeDraft(
    draft: DraftTopic,
    x: number,
    y: number,
    depth: number,
    direction: -1 | 1
): MindMapLayoutTopic {
    const children: MindMapLayoutTopic[] = [];
    const totalChildrenHeight =
        draft.children.reduce((sum, child) => sum + child.subtreeHeight, 0) +
        Math.max(0, draft.children.length - 1) * VERTICAL_GAP;
    let nextY = y - totalChildrenHeight / 2;

    for (const child of draft.children) {
        const childY = nextY + child.subtreeHeight / 2;
        const childX =
            x +
            direction * (draft.width / 2 + HORIZONTAL_GAP + child.width / 2);
        children.push(placeDraft(child, childX, childY, depth + 1, direction));
        nextY += child.subtreeHeight + VERTICAL_GAP;
    }

    const callouts = placeCallouts(draft, x, y, depth, direction);

    return {
        topic: draft.topic,
        x,
        y,
        width: draft.width,
        height: draft.height,
        depth,
        direction,
        branchIndex: draft.branchIndex,
        role: draft.role,
        hiddenDescendantCount: draft.hiddenDescendantCount,
        canToggleChildren: draft.canToggleChildren,
        isExpanded: draft.isExpanded,
        hasHiddenChildren: draft.hasHiddenChildren,
        toggleControlX: direction * (draft.width / 2 + 14),
        toggleControlY: 0,
        toggleControlKind: draft.toggleControlKind,
        resolvedStyle: draft.resolvedStyle,
        markerIds: draft.markerIds,
        numberingText: draft.numberingText,
        numberingWidth: draft.numberingWidth,
        taskText: draft.taskText,
        taskWidth: draft.taskWidth,
        attachmentCount: draft.attachmentCount,
        equationText: draft.equationText,
        audioText: draft.audioText,
        hasLink: draft.hasLink,
        noteText: draft.noteText,
        noteHtml: draft.noteHtml,
        inlineIcons: createInlineIcons(draft),
        labels: createLabelLines(draft),
        image: createImageLayout(draft),
        lines: createTextLines(draft),
        children,
        callouts,
    };
}

function calloutDirection(
    draft: DraftTopic,
    parentDirection: -1 | 0 | 1
): -1 | 1 {
    const positionX = draft.topic.position?.x;
    if (positionX !== undefined && positionX < 0) {
        return -1;
    }

    if (positionX !== undefined && positionX > 0) {
        return 1;
    }

    return parentDirection < 0 ? -1 : 1;
}

function placeCallouts(
    draft: DraftTopic,
    x: number,
    y: number,
    depth: number,
    direction: -1 | 0 | 1
): MindMapLayoutTopic[] {
    return draft.callouts.map((callout, index) => {
        const resolvedDirection = calloutDirection(callout, direction);
        const fallbackX =
            x +
            resolvedDirection *
                (draft.width / 2 + CALLOUT_GAP + callout.width / 2);
        const fallbackY =
            y -
            draft.height / 2 -
            CALLOUT_GAP -
            index * (callout.subtreeHeight + VERTICAL_GAP);
        const calloutX =
            callout.topic.position?.x !== undefined
                ? x + callout.topic.position.x
                : fallbackX;
        const calloutY =
            callout.topic.position?.y !== undefined
                ? y + callout.topic.position.y
                : fallbackY;

        return placeDraft(
            callout,
            calloutX,
            calloutY,
            depth + 1,
            resolvedDirection
        );
    });
}

function layoutTopicSubtreeBounds(topic: MindMapLayoutTopic): MindMapBounds {
    const bounds: MindMapBounds = {
        minX: topic.x - topic.width / 2,
        minY: topic.y - topic.height / 2,
        maxX: topic.x + topic.width / 2,
        maxY: topic.y + topic.height / 2,
    };

    for (const child of topic.children) {
        const childBounds = layoutTopicSubtreeBounds(child);
        bounds.minX = Math.min(bounds.minX, childBounds.minX);
        bounds.minY = Math.min(bounds.minY, childBounds.minY);
        bounds.maxX = Math.max(bounds.maxX, childBounds.maxX);
        bounds.maxY = Math.max(bounds.maxY, childBounds.maxY);
    }

    for (const callout of topic.callouts) {
        const calloutBounds = layoutTopicSubtreeBounds(callout);
        bounds.minX = Math.min(bounds.minX, calloutBounds.minX);
        bounds.minY = Math.min(bounds.minY, calloutBounds.minY);
        bounds.maxX = Math.max(bounds.maxX, calloutBounds.maxX);
        bounds.maxY = Math.max(bounds.maxY, calloutBounds.maxY);
    }

    return bounds;
}

function collectBounds(topic: MindMapLayoutTopic, bounds: MindMapBounds): void {
    const markerOutset = topic.toggleControlKind ? SUMMARY_MARKER_OUTSET : 0;
    const minX =
        topic.x - topic.width / 2 - (topic.direction < 0 ? markerOutset : 0);
    const maxX =
        topic.x + topic.width / 2 + (topic.direction >= 0 ? markerOutset : 0);

    bounds.minX = Math.min(bounds.minX, minX);
    bounds.maxX = Math.max(bounds.maxX, maxX);
    bounds.minY = Math.min(bounds.minY, topic.y - topic.height / 2);
    bounds.maxY = Math.max(bounds.maxY, topic.y + topic.height / 2);

    if (topic.topic.summaries.length > 0 && topic.children.length > 0) {
        const direction = topic.direction || 1;
        const childBounds = topic.children.reduce<MindMapBounds>(
            (currentBounds, child) => {
                const subtreeBounds = layoutTopicSubtreeBounds(child);
                return {
                    minX: Math.min(currentBounds.minX, subtreeBounds.minX),
                    minY: Math.min(currentBounds.minY, subtreeBounds.minY),
                    maxX: Math.max(currentBounds.maxX, subtreeBounds.maxX),
                    maxY: Math.max(currentBounds.maxY, subtreeBounds.maxY),
                };
            },
            {
                minX: Number.POSITIVE_INFINITY,
                minY: Number.POSITIVE_INFINITY,
                maxX: Number.NEGATIVE_INFINITY,
                maxY: Number.NEGATIVE_INFINITY,
            }
        );
        if (direction > 0) {
            bounds.maxX = Math.max(
                bounds.maxX,
                childBounds.maxX + SUMMARY_LABEL_OUTSET
            );
        } else {
            bounds.minX = Math.min(
                bounds.minX,
                childBounds.minX - SUMMARY_LABEL_OUTSET
            );
        }
    }

    for (const child of topic.children) {
        collectBounds(child, bounds);
    }

    for (const callout of topic.callouts) {
        collectBounds(callout, bounds);
    }
}

function isRightSideRootStructure(sheet: XMindDocumentSheet): boolean {
    return RIGHT_SIDE_ROOT_STRUCTURES.has(
        sheet.structureClass ?? sheet.rootTopic.structureClass ?? ''
    );
}

function placeRightSideRootChildren(
    rootDraft: DraftTopic,
    root: MindMapLayoutTopic
): void {
    const totalHeight =
        rootDraft.children.reduce(
            (sum, child) => sum + child.subtreeHeight,
            0
        ) +
        Math.max(0, rootDraft.children.length - 1) * ROOT_BRANCH_GAP;
    let nextY = -totalHeight / 2;

    for (const child of rootDraft.children) {
        const childY = nextY + child.subtreeHeight / 2;
        const childX = rootDraft.width / 2 + HORIZONTAL_GAP + child.width / 2;
        root.children.push(placeDraft(child, childX, childY, 1, 1));
        nextY += child.subtreeHeight + ROOT_BRANCH_GAP;
    }
}

function placeSplitRootChildren(
    rootDraft: DraftTopic,
    root: MindMapLayoutTopic
): void {
    const { left, right } = splitRootChildren(rootDraft.children);

    // XMind runs clockwise: it starts at the top right, goes down the right
    // side, then continues at the bottom left and goes up the left side. The
    // left branches are therefore stacked bottom to top.
    for (const [direction, children] of [
        [1, right],
        [-1, left],
    ] as const) {
        const totalHeight =
            children.reduce((sum, child) => sum + child.subtreeHeight, 0) +
            Math.max(0, children.length - 1) * ROOT_BRANCH_GAP;
        const topToBottom = direction === 1 ? children : [...children].reverse();
        const placed: MindMapLayoutTopic[] = [];
        let nextY = -totalHeight / 2;

        for (const child of topToBottom) {
            const childY = nextY + child.subtreeHeight / 2;
            const childX =
                direction *
                (rootDraft.width / 2 + ROOT_BRANCH_GAP + child.width / 2);
            placed.push(placeDraft(child, childX, childY, 1, direction));
            nextY += child.subtreeHeight + ROOT_BRANCH_GAP;
        }

        // Keep the logical (document) order in `root.children`.
        root.children.push(...(direction === 1 ? placed : placed.reverse()));
    }
}

function createFloatingDrafts(
    sheet: XMindDocumentSheet,
    styleResolver: XMindStyleResolver,
    expandedTopicIds: ReadonlySet<string>,
    collapsedTopicIds: ReadonlySet<string>,
    locale: XMindLocale
): DraftTopic[] {
    return (sheet.rootTopic.childrenByType.detached ?? []).map(
        (topic, index) =>
            createDraft(
                topic,
                1,
                styleResolver,
                expandedTopicIds,
                collapsedTopicIds,
                locale,
                index,
                'floatingTopic'
            )
    );
}

function placeFloatingDraft(
    draft: DraftTopic,
    index: number,
    rootDraft: DraftTopic
): MindMapLayoutTopic {
    const fallbackDirection = index % 2 === 0 ? -1 : 1;
    const fallbackX =
        fallbackDirection *
        (rootDraft.width / 2 + FLOATING_FALLBACK_GAP + draft.width / 2);
    const fallbackY =
        rootDraft.height / 2 +
        FLOATING_FALLBACK_GAP +
        index * (draft.subtreeHeight + ROOT_BRANCH_GAP);
    const x = draft.topic.position?.x ?? fallbackX;
    const y = draft.topic.position?.y ?? fallbackY;
    const direction = x < 0 ? -1 : 1;

    return placeDraft(draft, x, y, 1, direction);
}

export function layoutMindMap(
    sheet: XMindDocumentSheet,
    options: MindMapLayoutOptions = {}
): MindMapLayout {
    const styleResolver = createXMindStyleResolver(sheet);
    const expandedTopicIds = options.expandedTopicIds ?? new Set<string>();
    const collapsedTopicIds = options.collapsedTopicIds ?? new Set<string>();
    const locale = options.locale ?? 'en';
    const rootDraft = createDraft(
        sheet.rootTopic,
        0,
        styleResolver,
        expandedTopicIds,
        collapsedTopicIds,
        locale
    );
    const floatingDrafts = createFloatingDrafts(
        sheet,
        styleResolver,
        expandedTopicIds,
        collapsedTopicIds,
        locale
    );
    const root: MindMapLayoutTopic = {
        topic: rootDraft.topic,
        x: 0,
        y: 0,
        width: rootDraft.width,
        height: rootDraft.height,
        depth: 0,
        direction: 0,
        branchIndex: 0,
        role: 'topic',
        hiddenDescendantCount: 0,
        canToggleChildren: rootDraft.canToggleChildren,
        isExpanded: rootDraft.isExpanded,
        hasHiddenChildren: rootDraft.hasHiddenChildren,
        toggleControlX: 0,
        toggleControlY: 0,
        toggleControlKind: null,
        resolvedStyle: rootDraft.resolvedStyle,
        markerIds: rootDraft.markerIds,
        numberingText: rootDraft.numberingText,
        numberingWidth: rootDraft.numberingWidth,
        taskText: rootDraft.taskText,
        taskWidth: rootDraft.taskWidth,
        attachmentCount: rootDraft.attachmentCount,
        equationText: rootDraft.equationText,
        audioText: rootDraft.audioText,
        hasLink: rootDraft.hasLink,
        noteText: rootDraft.noteText,
        noteHtml: rootDraft.noteHtml,
        inlineIcons: createInlineIcons(rootDraft),
        labels: createLabelLines(rootDraft),
        image: createImageLayout(rootDraft),
        lines: createTextLines(rootDraft),
        children: [],
        callouts: placeCallouts(rootDraft, 0, 0, 0, 1),
    };

    if (isRightSideRootStructure(sheet)) {
        placeRightSideRootChildren(rootDraft, root);
    } else {
        placeSplitRootChildren(rootDraft, root);
    }

    const floatingTopics = floatingDrafts.map((draft, index) =>
        placeFloatingDraft(draft, index, rootDraft)
    );
    const bounds: MindMapBounds = {
        minX: Number.POSITIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
        maxX: Number.NEGATIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY,
    };
    collectBounds(root, bounds);
    for (const floatingTopic of floatingTopics) {
        collectBounds(floatingTopic, bounds);
    }

    return { root, floatingTopics, bounds };
}
