// What the type check cannot see in the sources.
declare var varimargo: any; // the editor's namespace, filled file by file (src/editor/core.js)
declare var PagedModule: any; // vendor/paged.min.js
interface Window { __varimargo?: boolean } // set while the editor runs in a tab
