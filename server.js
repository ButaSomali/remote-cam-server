/**
 * Server relay sederhana.
 * - HP (sender) connect ke:  wss://HOST/sender?token=RAHASIA
 * - Laptop (viewer) connect ke: wss://HOST/viewer?token=RAHASIA
 * Server hanya meneruskan data dari sender ke semua viewer dengan token yang SAMA.
 * Tidak ada data yang disimpan di server.
 */

const WebSocket = require("ws");
const http = require("http");

const PORT = process.env.PORT || 8080;

// pairs[token] = { sender: ws|null, viewers: Set<ws> }
const pairs = new Map();

function getPair(token) {
  if (!pairs.has(token)) {
    pairs.set(token, { sender: null, viewers: new Set() });
  }
  return pairs.get(token);
}

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end("Remote camera relay server aktif.\n");
});

const wss = new WebSocket.Server({ server });

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const role = url.pathname.replace("/", ""); // "sender" atau "viewer"
  const token = url.searchParams.get("token");

  if (!token || (role !== "sender" && role !== "viewer")) {
    ws.close(1008, "token atau role tidak valid");
    return;
  }

  const pair = getPair(token);

  if (role === "sender") {
    // Hanya izinkan satu sender aktif per token
    if (pair.sender) {
      ws.close(1008, "sudah ada sender lain memakai token ini");
      return;
    }
    pair.sender = ws;
    console.log(`[sender] terhubung (token=${token})`);

    ws.on("message", (data, isBinary) => {
      // Teruskan apa adanya ke semua viewer: frame JPEG (binary) atau lokasi (JSON text)
      for (const viewer of pair.viewers) {
        if (viewer.readyState === WebSocket.OPEN) {
          viewer.send(data, { binary: isBinary });
        }
      }
    });

    ws.on("close", () => {
      console.log(`[sender] terputus (token=${token})`);
      if (pair.sender === ws) pair.sender = null;
    });
  }

  if (role === "viewer") {
    pair.viewers.add(ws);
    console.log(`[viewer] terhubung (token=${token}), total viewer=${pair.viewers.size}`);

    ws.on("close", () => {
      pair.viewers.delete(ws);
      console.log(`[viewer] terputus (token=${token})`);
    });
  }
});

server.listen(PORT, () => {
  console.log(`Relay server jalan di port ${PORT}`);
});
