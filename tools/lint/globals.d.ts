// What the type check cannot see in the sources.
declare var margo: any; // the editor's namespace, filled file by file (src/editor/core.js)
declare var PagedModule: any; // vendor/paged.min.js
interface Window { __margo?: boolean } // set while the editor runs in a tab
