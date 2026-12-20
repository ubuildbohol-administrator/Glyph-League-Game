"use client";

import { useEffect } from "react";

export default function Page() {
  useEffect(() => {
    let disposed = false;
    let stop: undefined | (() => void);
    import("../client/boot.js").then(({mount}) => {
      if (!disposed) stop = mount();
    });
    return () => { disposed = true; stop?.(); }
  }, []);
  return <main id="glyph" data-screen="loading">
    <canvas id="arena" width={1600} height={900} role="application" tabIndex={0} aria-label="Glyph"/>
    <div id="lobby"/>
    <div id="loading" role="status">Opening the gate…</div>
  </main>
}
