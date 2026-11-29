export {};

declare global {
  interface ResourceHelperApi {
    version: string;
    open: () => void;
    close: () => void;
    toggle: () => void;
    rescan: () => void;
  }

  interface Window {
    /** Small public API exposed by the userscript (also used by the e2e tests). */
    ResourceHelper?: ResourceHelperApi;
  }
}
