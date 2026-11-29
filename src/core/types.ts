/** Shared domain types for the resource sniffer. */

export type ResourceKind = 'image' | 'video' | 'audio' | 'link';

export type ResourceSource = 'dom' | 'network' | 'css';

/** A resource that was discovered somewhere in the page. */
export interface RawResource {
  url: string;
  /** Kind hint from the sniffing source (DOM element, MIME type, ...). */
  kind?: ResourceKind;
  /** MIME type when it is known (e.g. from `<source type="...">`). */
  mime?: string;
  /** Size in bytes, `-1` when unknown. */
  size?: number;
  source: ResourceSource;
}

/** A resource as kept in the panel store. */
export interface ResourceItem {
  url: string;
  kind: ResourceKind;
  /** Lower-case extension without the dot, `''` when unknown. */
  ext: string;
  size: number;
  mime: string;
  source: ResourceSource;
  selected: boolean;
  discoveredAt: number;
}

export type MatchMode = 'contains' | 'regex';

export type SortKey = 'url' | 'type' | 'size';

export type SortDir = 'asc' | 'desc';

export type CopyFormat = 'text' | 'markdown' | 'html' | 'json';

export interface SortState {
  key: SortKey;
  dir: SortDir;
}

export interface FilterState {
  keyword: string;
  mode: MatchMode;
  caseSensitive: boolean;
  /** Minimum file size in bytes, `0` disables the filter. */
  minSize: number;
  /** Hide resources whose size could not be determined. */
  hideUnknownSize: boolean;
}

export interface ExtensionStat {
  /** Extension without dot, `''` for unknown. */
  ext: string;
  label: string;
  /** Number of items with this extension after filtering. */
  count: number;
  /** Number of selected items with this extension after filtering. */
  selected: number;
  /** Number of items with this extension ignoring the filter. */
  total: number;
}
