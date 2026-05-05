"use client";
import { useState, useRef, useCallback, useEffect } from "react";

const MODES = [
  { id: "crossfade", label: "Crossfade", desc: "Smooth blend at seams" },
  { id: "mirror", label: "Mirror Fold", desc: "Symmetric reflection" },
  { id: "wrap", label: "Hard Wrap", desc: "Raw offset, no blend" },
];

export default function SeamlessTileGenerator() {
  const [src, setSrc] = useState(null);
  const [img, setImg] = useState(null);
  const [tiles, setTiles] = useState([]);
  const [blend, setBlend] = useState(25);
  const [cols, setCols] = useState(40);
  const [threshold, setThreshold] = useState(128);
  const [bwMode, setBwMode] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  // Listen for paste events globally
  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) loadImage(file);
          return;
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const loadImage = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const image = new Image();
      image.onload = () => {
        setSrc(e.target.result);
        setImg(image);
        setTiles([]);
      };
      image.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  const toBW = (canvas, thresh) => {
    const ctx = canvas.getContext("2d");
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const gray = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
      const val = gray >= thresh ? 255 : 0;
      px[i] = val;
      px[i + 1] = val;
      px[i + 2] = val;
      px[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  };

  const makeTile = useCallback(
    (image, tileMode, bw, applyBW, thresh) => {
      const w = image.width;
      const h = image.height;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");

      if (tileMode === "mirror") {
        const hw = Math.floor(w / 2);
        const hh = Math.floor(h / 2);
        ctx.drawImage(image, 0, 0, hw, hh, 0, 0, hw, hh);
        ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1);
        ctx.drawImage(image, 0, 0, hw, hh, 0, 0, hw, hh);
        ctx.restore();
        ctx.save(); ctx.translate(0, h); ctx.scale(1, -1);
        ctx.drawImage(image, 0, 0, hw, hh, 0, 0, hw, hh);
        ctx.restore();
        ctx.save(); ctx.translate(w, h); ctx.scale(-1, -1);
        ctx.drawImage(image, 0, 0, hw, hh, 0, 0, hw, hh);
        ctx.restore();
        if (applyBW) toBW(c, thresh);
        return c.toDataURL("image/png");
      }

      if (tileMode === "wrap") {
        const hw = Math.floor(w / 2);
        const hh = Math.floor(h / 2);
        ctx.drawImage(image, hw, hh, w - hw, h - hh, 0, 0, w - hw, h - hh);
        ctx.drawImage(image, 0, hh, hw, h - hh, w - hw, 0, hw, h - hh);
        ctx.drawImage(image, hw, 0, w - hw, hh, 0, h - hh, w - hw, hh);
        ctx.drawImage(image, 0, 0, hw, hh, w - hw, h - hh, hw, hh);
        if (applyBW) toBW(c, thresh);
        return c.toDataURL("image/png");
      }

      // crossfade
      const hw = Math.floor(w / 2);
      const hh = Math.floor(h / 2);
      const blendPx = Math.floor(Math.min(w, h) * (bw / 100) * 0.5);
      ctx.drawImage(image, hw, hh, w - hw, h - hh, 0, 0, w - hw, h - hh);
      ctx.drawImage(image, 0, hh, hw, h - hh, w - hw, 0, hw, h - hh);
      ctx.drawImage(image, hw, 0, w - hw, hh, 0, h - hh, w - hw, hh);
      ctx.drawImage(image, 0, 0, hw, hh, w - hw, h - hh, hw, hh);

      const cy = Math.floor(h / 2);
      for (let y = Math.max(0, cy - blendPx); y < Math.min(h, cy + blendPx); y++) {
        const t = 1 - Math.abs((y - cy) / blendPx);
        ctx.globalAlpha = t * 0.5;
        ctx.drawImage(image, 0, y, w, 1, 0, y, w, 1);
      }
      const cx = Math.floor(w / 2);
      for (let x = Math.max(0, cx - blendPx); x < Math.min(w, cx + blendPx); x++) {
        const t = 1 - Math.abs((x - cx) / blendPx);
        ctx.globalAlpha = t * 0.5;
        ctx.drawImage(image, x, 0, 1, h, x, 0, 1, h);
      }
      ctx.globalAlpha = 1;
      if (applyBW) toBW(c, thresh);
      return c.toDataURL("image/png");
    },
    []
  );

  const generate = useCallback(() => {
    if (!img) return;
    setProcessing(true);
    requestAnimationFrame(() => {
      const results = MODES.map((m) => ({
        mode: m.label,
        id: m.id,
        url: makeTile(img, m.id, blend, bwMode, threshold),
      }));
      setTiles(results);
      setProcessing(false);
    });
  }, [img, blend, bwMode, threshold, makeTile]);

  useEffect(() => {
    if (!img) return;
    const timer = setTimeout(() => {
      const results = MODES.map((m) => ({
        mode: m.label,
        id: m.id,
        url: makeTile(img, m.id, blend, bwMode, threshold),
      }));
      setTiles(results);
    }, 50);
    return () => clearTimeout(timer);
  }, [blend, cols, bwMode, threshold, img, makeTile]);

  const downloadFile = (url, name) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadRepeat = (tileUrl, name, repeatCount) => {
    const tileImg = new Image();
    tileImg.onload = () => {
      const c = document.createElement("canvas");
      c.width = tileImg.width * repeatCount;
      c.height = tileImg.height * repeatCount;
      const ctx = c.getContext("2d");
      for (let row = 0; row < repeatCount; row++) {
        for (let col = 0; col < repeatCount; col++) {
          ctx.drawImage(tileImg, col * tileImg.width, row * tileImg.height);
        }
      }
      downloadFile(c.toDataURL("image/png"), name);
    };
    tileImg.src = tileUrl;
  };

  const S = {
    label: { fontSize: 9, letterSpacing: "0.25em", color: "#fff", display: "block", marginBottom: 6, fontWeight: 700 },
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "#000",
      color: "#fff",
      fontFamily: "'Courier New', monospace",
      padding: "32px",
    }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <h1 style={{ fontSize: 11, letterSpacing: "0.4em", color: "#fff", fontWeight: 700, margin: 0 }}>
            SEAMLESS TILE GENERATOR
          </h1>
          {src && (
            <button
              onClick={() => { setSrc(null); setImg(null); setTiles([]); }}
              style={{
                background: "#000", border: "1px solid #fff", color: "#fff",
                padding: "6px 18px", fontSize: 9, letterSpacing: "0.2em",
                cursor: "pointer", fontFamily: "'Courier New', monospace", fontWeight: 700,
              }}>
              NEW IMAGE
            </button>
          )}
        </div>

        {/* Drop zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files[0]) loadImage(e.dataTransfer.files[0]);
          }}
          onClick={() => fileRef.current?.click()}
          style={{
            border: `2px dashed ${dragOver ? "#fff" : "#fff"}`,
            padding: src ? 16 : 64,
            textAlign: "center",
            cursor: "pointer",
            marginBottom: 24,
            background: "#000",
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => e.target.files[0] && loadImage(e.target.files[0])}
          />
          {src ? (
            <img src={src} alt="Source" style={{ maxWidth: "100%", maxHeight: 200 }} />
          ) : (
            <div>
              <span style={{ color: "#fff", fontSize: 12, fontWeight: 700, display: "block", marginBottom: 8 }}>DROP IMAGE HERE OR CMD+V TO PASTE</span>
              <button
                onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
                style={{
                  background: "#fff", color: "#000", border: "none",
                  padding: "10px 28px", fontSize: 10, letterSpacing: "0.25em",
                  cursor: "pointer", fontFamily: "'Courier New', monospace", fontWeight: 700,
                }}>
                UPLOAD IMAGE
              </button>
            </div>
          )}
        </div>

        {/* Controls */}
        {src && (
          <div style={{ display: "flex", gap: 24, alignItems: "flex-end", marginBottom: 32, flexWrap: "wrap" }}>
            <div>
              <label style={S.label}>BLEND WIDTH — {blend}%</label>
              <input type="range" min={5} max={50} value={blend}
                onChange={(e) => setBlend(Number(e.target.value))}
                style={{ width: 140, accentColor: "#fff" }} />
            </div>

            <div>
              <label style={S.label}>REPEAT — {cols}×{cols}</label>
              <input type="range" min={2} max={40} value={cols}
                onChange={(e) => setCols(Number(e.target.value))}
                style={{ width: 140, accentColor: "#fff" }} />
            </div>

            <div>
              <label style={S.label}>
                <span onClick={() => setBwMode(!bwMode)} style={{ cursor: "pointer" }}>
                  {bwMode ? "■" : "□"} BLACK/WHITE MODE
                </span>
              </label>
              {bwMode && (
                <div>
                  <label style={{ fontSize: 8, color: "#fff", letterSpacing: "0.15em" }}>THRESHOLD — {threshold}</label>
                  <input type="range" min={1} max={254} value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    style={{ width: 140, accentColor: "#fff", display: "block" }} />
                </div>
              )}
            </div>

            <button onClick={generate} disabled={processing}
              style={{
                background: "#fff",
                color: "#000",
                border: "none",
                padding: "10px 28px",
                fontSize: 10,
                letterSpacing: "0.25em",
                cursor: processing ? "wait" : "pointer",
                fontFamily: "'Courier New', monospace",
                fontWeight: 700,
              }}>
              {processing ? "PROCESSING..." : "GENERATE ALL MODES"}
            </button>
          </div>
        )}

        {/* Results */}
        {tiles.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 56 }}>
            {tiles.map((tile, i) => (
              <div key={i}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <span style={{ fontSize: 11, letterSpacing: "0.25em", color: "#fff", fontWeight: 700 }}>
                    {tile.mode.toUpperCase()}
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => downloadFile(tile.url, `tile-${tile.id}.png`)}
                      style={{
                        background: "#000", border: "1px solid #fff", color: "#fff",
                        padding: "4px 14px", fontSize: 9, letterSpacing: "0.15em",
                        cursor: "pointer", fontFamily: "'Courier New', monospace",
                      }}>
                      DOWNLOAD TILE
                    </button>
                    <button
                      onClick={() => downloadRepeat(tile.url, `repeat-${tile.id}-${cols}x${cols}.png`, cols)}
                      style={{
                        background: "#fff", border: "1px solid #fff", color: "#000",
                        padding: "4px 14px", fontSize: 9, letterSpacing: "0.15em",
                        cursor: "pointer", fontFamily: "'Courier New', monospace", fontWeight: 700,
                      }}>
                      DOWNLOAD {cols}×{cols} REPEAT PNG
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
                  <div style={{ flex: "0 0 auto" }}>
                    <div style={{ fontSize: 9, color: "#fff", marginBottom: 4, letterSpacing: "0.15em", fontWeight: 700 }}>TILE</div>
                    <img src={tile.url} alt={tile.mode} style={{
                      width: 140, height: 140, objectFit: "cover", border: "1px solid #fff",
                    }} />
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 9, color: "#fff", marginBottom: 4, letterSpacing: "0.15em", fontWeight: 700 }}>
                      {cols}×{cols} REPEAT PREVIEW
                    </div>
                    <div style={{
                      display: "grid",
                      gridTemplateColumns: `repeat(${cols}, 1fr)`,
                      gap: 0,
                      border: "1px solid #fff",
                      maxWidth: 700,
                    }}>
                      {Array.from({ length: cols * cols }).map((_, j) => (
                        <img key={j} src={tile.url} alt="" style={{ width: "100%", display: "block" }} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
