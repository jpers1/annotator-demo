import CanvasPlaceholder from './editor/CanvasPlaceholder';

/**
 * WO-01 workspace shell: header, canvas placeholder and an honest status bar.
 * No tools, no persistence and no network calls exist yet.
 */
export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Image Annotation Prototype</h1>
        <p className="app-subtitle">
          WO-01 scaffold: renderer-independent domain foundation. The canvas editor
          (WO-02), grouping (WO-03) and persistence (WO-04) are not implemented yet.
        </p>
      </header>
      <main className="workspace">
        <CanvasPlaceholder />
      </main>
      <footer className="status-bar" role="status">
        Scaffold status: no tools, no persistence, no network calls.
      </footer>
    </div>
  );
}
